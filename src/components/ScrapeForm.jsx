import { useMemo, useState } from 'react';
import { LIMITS, bulkNamesPatch, validateConfig } from '../scrapeConfig.js';

const CATEGORY_LABELS = {
  agents: 'Agents',
  builders: 'Builders / developers',
  dealers: 'Property dealers',
  services: 'Real-estate services'
};

const ENTITY_LABELS = {
  company: 'Companies',
  unknown: 'Likely firms (no clear marker)',
  person: 'Individual agents',
  project: 'Projects / buildings'
};

const YIELD_NOTE = { high: 'high yield', good: 'good yield', moderate: 'moderate yield', low: 'low yield', none: 'no data' };

const METROS = ['Delhi', 'Mumbai', 'Bangalore', 'Pune', 'Hyderabad', 'Chennai'];

export default function ScrapeForm({ sites, cities, config, setConfig, onStart, onStop, onRebuild, running, busy }) {
  const [cityFilter, setCityFilter] = useState('');
  const set = (patch) => setConfig((c) => ({ ...c, ...patch }));

  const toggle = (key, value) => setConfig((c) => {
    const list = c[key];
    return { ...c, [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] };
  });

  const allCategories = useMemo(
    () => [...new Set(sites.flatMap((s) => s.categories))],
    [sites]
  );

  const blockedPicked = sites.filter((s) => s.status === 'blocked' && config.sites.includes(s.id));
  const workingPicked = sites.filter((s) => s.status === 'working' && config.sites.includes(s.id));
  const workingIds = sites.filter((s) => s.status === 'working').map((s) => s.id);

  const pagesCap = Math.min(Number(config.pages) || 1, Number(config.maxPagesPerSource) || 1);
  const jobEstimate =
    config.sites.filter((id) => {
      const s = sites.find((x) => x.id === id);
      return s && s.categories.some((c) => !config.categories.length || config.categories.includes(c));
    }).length *
    Math.max(1, config.cities.length || cities.length) *
    Math.max(1, pagesCap);

  const avgDelaySec = ((Number(config.minDelayMs) || 0) + (Number(config.maxDelayMs) || 0)) / 2000;
  const conc = Math.max(1, Number(config.concurrency) || 1);
  const estimateMin = Math.ceil((jobEstimate * (3.5 + avgDelaySec)) / conc / 60);

  const pickGroup = (kind) => set({ sites: sites.filter((s) => s.kind === kind).map((s) => s.id) });

  const visibleCities = useMemo(() => {
    const q = cityFilter.trim().toLowerCase();
    if (!q) return cities;
    return cities.filter((c) => c.name.toLowerCase().includes(q) || c.slug.includes(q));
  }, [cities, cityFilter]);

  const problems = validateConfig(config).filter((p) => !p.startsWith('Pick at least') && !p.startsWith('Keep at least'));

  const num = (key, raw) => {
    if (raw === '') return set({ [key]: '' });
    set({ [key]: Number(raw) });
  };

  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); onStart(); }}>
      <header><h2>Scrape settings</h2></header>
      <div className="body stack" style={{ gap: 18 }}>

        {/* ---------------- sources ---------------- */}
        <section>
          <h3 style={{ marginBottom: 8 }}>Sources</h3>
          <div className="btn-row" style={{ marginBottom: 8 }}>
            <button type="button" onClick={() => set({ sites: workingIds })}>
              Working only
            </button>
            <button type="button" onClick={() => pickGroup('portal')}>Portals</button>
            <button type="button" onClick={() => pickGroup('directory')}>Directories</button>
            <button type="button" onClick={() => set({ sites: [] })}>Clear</button>
          </div>

          <div className="checks">
            {sites.map((s) => (
              <label className="check" key={s.id}>
                <input
                  type="checkbox"
                  checked={config.sites.includes(s.id)}
                  onChange={() => toggle('sites', s.id)}
                />
                <span>
                  <span className="name">{s.label}</span>{' '}
                  <span className={`status ${s.status}`}>
                    <span className="dot" aria-hidden="true" />
                    {s.status === 'working' ? YIELD_NOTE[s.yield] || 'working' : s.status}
                  </span>
                  <span className="meta" style={{ display: 'block' }}>{s.detail}</span>
                </span>
              </label>
            ))}
          </div>

          {blockedPicked.length > 0 && (
            <div className="banner" style={{ marginTop: 10 }}>
              <span className="icon" aria-hidden="true">!</span>
              <span>
                <strong>{blockedPicked.map((s) => s.label).join(', ')}</strong> refuse automated access
                and will return no names. They stay selectable so you can re-check them, but this tool
                does not try to get around their blocking.
              </span>
            </div>
          )}
        </section>

        {/* ---------------- cities ---------------- */}
        <section>
          <h3 style={{ marginBottom: 8 }}>
            Cities <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>
              ({config.cities.length || 'all ' + cities.length})
            </span>
          </h3>
          <div className="btn-row" style={{ marginBottom: 8 }}>
            <button type="button" onClick={() => set({ cities: [] })}>All cities</button>
            <button type="button" onClick={() => set({ cities: METROS })}>
              Metros
            </button>
            <button type="button" onClick={() => set({ cities: cities.map((c) => c.name) })}>
              Select listed
            </button>
          </div>
          <div className="field" style={{ marginTop: 0, marginBottom: 8 }}>
            <label className="sr-only" htmlFor="city-filter">Filter cities</label>
            <input
              id="city-filter"
              type="search"
              placeholder="Filter cities…"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
            />
          </div>
          <div className="chips">
            {visibleCities.map((c) => (
              <button
                type="button"
                key={c.slug}
                className="chip"
                aria-pressed={config.cities.includes(c.name)}
                onClick={() => toggle('cities', c.name)}
              >
                {c.name}
              </button>
            ))}
          </div>
          <p className="hint">Nothing selected means every city in the list — the usual bulk names run.</p>
        </section>

        {/* ---------------- categories ---------------- */}
        <section>
          <h3 style={{ marginBottom: 8 }}>Listing types</h3>
          <div className="chips">
            {allCategories.map((cat) => (
              <button
                type="button"
                key={cat}
                className="chip"
                aria-pressed={config.categories.includes(cat)}
                onClick={() => toggle('categories', cat)}
              >
                {CATEGORY_LABELS[cat] || cat}
              </button>
            ))}
          </div>
          <p className="hint">Nothing selected means every type each source offers.</p>
        </section>

        {/* ---------------- what to keep ---------------- */}
        <section>
          <h3 style={{ marginBottom: 8 }}>Keep in the results</h3>
          <div className="checks">
            {Object.entries(ENTITY_LABELS).map(([type, label]) => (
              <label className="check" key={type}>
                <input
                  type="checkbox"
                  checked={config.include.includes(type)}
                  onChange={() => toggle('include', type)}
                />
                <span className="name">{label}</span>
              </label>
            ))}
          </div>
          <label className="check" style={{ marginTop: 4 }}>
            <input type="checkbox" checked={config.strict} onChange={(e) => set({ strict: e.target.checked })} />
            <span>
              <span className="name">Strict keyword match</span>
              <span className="meta" style={{ display: 'block' }}>
                Only names containing a real-estate word (realty, builders, properties…).
                Drops valid firms like “Sharma Associates”.
              </span>
            </span>
          </label>
        </section>

        {/* ---------------- depth ---------------- */}
        <section>
          <h3 style={{ marginBottom: 8 }}>Depth &amp; pace</h3>
          <div className="grid-2">
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="pages">Pages per city</label>
              <input id="pages" type="number" min={LIMITS.pages.min} max={LIMITS.pages.max} value={config.pages}
                     onChange={(e) => num('pages', e.target.value)} />
            </div>
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="max-pages">Max pages per source</label>
              <input id="max-pages" type="number" min={LIMITS.maxPagesPerSource.min} max={LIMITS.maxPagesPerSource.max}
                     value={config.maxPagesPerSource}
                     onChange={(e) => num('maxPagesPerSource', e.target.value)} />
            </div>
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="conc">Concurrency per source</label>
              <input id="conc" type="number" min={LIMITS.concurrency.min} max={LIMITS.concurrency.max} value={config.concurrency}
                     onChange={(e) => num('concurrency', e.target.value)} />
            </div>
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="retries">Max retries</label>
              <input id="retries" type="number" min={LIMITS.maxRetries.min} max={LIMITS.maxRetries.max} value={config.maxRetries}
                     onChange={(e) => num('maxRetries', e.target.value)} />
            </div>
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="min-delay">Min delay (ms)</label>
              <input id="min-delay" type="number" min={LIMITS.minDelayMs.min} max={LIMITS.minDelayMs.max} step="100"
                     value={config.minDelayMs}
                     onChange={(e) => num('minDelayMs', e.target.value)} />
            </div>
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="max-delay">Max delay (ms)</label>
              <input id="max-delay" type="number" min={LIMITS.maxDelayMs.min} max={LIMITS.maxDelayMs.max} step="100"
                     value={config.maxDelayMs}
                     onChange={(e) => num('maxDelayMs', e.target.value)} />
            </div>
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="limit">Stop after N companies</label>
              <input id="limit" type="number" min="0" placeholder="no limit" value={config.limit}
                     onChange={(e) => set({ limit: e.target.value })} />
            </div>
          </div>
          <label className="check" style={{ marginTop: 6 }}>
            <input type="checkbox" checked={config.resume} onChange={(e) => set({ resume: e.target.checked })} />
            <span>
              <span className="name">Add to previous results</span>
              <span className="meta" style={{ display: 'block' }}>Merge this run with what is already in raw.jsonl.</span>
            </span>
          </label>
          <p className="hint">
            Lower concurrency and a delay of a few seconds are safer against captchas and rate limits.
            Defaults are 1 request in flight per source and a 3–6 s random pause.
          </p>
          {problems.length > 0 && (
            <p className="hint field-error">{problems[0]}</p>
          )}
          <p className="hint">
            About <strong>{jobEstimate.toLocaleString('en-IN')}</strong> page loads
            {workingPicked.length ? ` across ${workingPicked.length} working source${workingPicked.length > 1 ? 's' : ''}` : ''}
            {' '}— roughly {estimateMin} min at this concurrency and delay.
          </p>
        </section>

        {/* ---------------- actions ---------------- */}
        <section>
          <div className="btn-row">
            {running ? (
              <button type="button" className="danger wide" onClick={onStop}>Stop after pages in flight</button>
            ) : (
              <button type="submit" className="primary wide" disabled={busy || !config.sites.length}>
                {busy ? 'Starting…' : 'Start scrape'}
              </button>
            )}
          </div>
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button
              type="button"
              onClick={() => set(bulkNamesPatch(workingIds))}
              disabled={running || busy}
              style={{ flex: 1 }}
            >
              Bulk names preset
            </button>
          </div>
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button type="button" onClick={onRebuild} disabled={running || busy} style={{ flex: 1 }}>
              Re-filter saved data
            </button>
            <button type="button" onClick={() => onStart({ probe: true })} disabled={running || busy} style={{ flex: 1 }}>
              Probe sources
            </button>
          </div>
          <p className="hint">
            <strong>Bulk names preset</strong> selects working sources, every city, company names only,
            and the conservative pace above. After a run, use <strong>Names only (.txt)</strong> to download the list.
            <strong> Re-filter</strong> re-applies the keep/strict settings to data already scraped — instant, no network.
            <strong> Probe</strong> loads one page per source to see which are reachable today.
          </p>
        </section>
      </div>
    </form>
  );
}
