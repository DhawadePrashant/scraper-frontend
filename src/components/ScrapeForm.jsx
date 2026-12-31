import { useMemo, useState } from 'react';
import { LIMITS, bulkNamesPatch, sourceHint, validateConfig } from '../scrapeConfig.js';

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

export default function ScrapeForm({
  sites, cities, config, setConfig, sourceSettings = [], runStatus,
  onSaveSourceSetting, onStart, onResume, onStop, onRebuild, running, busy
}) {
  const [cityFilter, setCityFilter] = useState('');
  const set = (patch) => setConfig((c) => ({ ...c, ...patch }));

  const toggle = (key, value) => setConfig((c) => {
    const list = c[key];
    const next = list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
    const patch = { ...c, [key]: next };
    if (key === 'cities') patch.citiesSelectAll = next.length === cities.length;
    return patch;
  });

  const allCategories = useMemo(
    () => [...new Set(sites.flatMap((s) => s.categories))],
    [sites]
  );

  const blockedPicked = sites.filter((s) => s.status === 'blocked' && config.sites.includes(s.id));
  const workingPicked = sites.filter((s) => s.status === 'working' && config.sites.includes(s.id));
  const workingIds = sites.filter((s) => s.status === 'working').map((s) => s.id);
  const statusById = Object.fromEntries((runStatus?.sources || []).map((s) => [s.id, s]));
  const settingsById = Object.fromEntries(sourceSettings.map((s) => [s.sourceId, s]));

  const pagesCap = Math.min(Number(config.pages) || 1, Number(config.maxPagesPerSource) || 1);
  const jobEstimate =
    config.sites.filter((id) => {
      const s = sites.find((x) => x.id === id);
      return s && s.categories.some((c) => !config.categories.length || config.categories.includes(c));
    }).length *
    Math.max(1, config.cities.length || cities.length) *
    Math.max(1, pagesCap);

  const avgDelaySec = ((Number(config.minDelayMs) || 0) + (Number(config.maxDelayMs) || 0)) / 2000;
  const conc = Math.max(1, Number(config.concurrency) || 2);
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
    const value = Number(raw);
    if (key === 'pages') return set({ pages: value, pagesPerCity: value });
    set({ [key]: value });
  };

  const cityNames = cities.map((c) => c.name);

  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); onStart(); }}>
      <header><h2>Scrape settings</h2></header>
      <div className="body stack" style={{ gap: 18 }}>

        <section>
          <h3 style={{ marginBottom: 8 }}>Sources</h3>
          <label className="check" style={{ marginBottom: 8 }}>
            <input
              type="checkbox"
              checked={!!config.workingOnly}
              onChange={(e) => set({ workingOnly: e.target.checked })}
            />
            <span>
              <span className="name">Working sources only</span>
              <span className="meta" style={{ display: 'block' }}>
                Uses the last live probe. Sources that did not return real companies are skipped.
              </span>
            </span>
          </label>
          <div className="btn-row" style={{ marginBottom: 8 }}>
            <button type="button" onClick={() => set({ sites: workingIds })}>
              Working only
            </button>
            <button type="button" onClick={() => pickGroup('portal')}>Portals</button>
            <button type="button" onClick={() => pickGroup('directory')}>Directories</button>
            <button type="button" onClick={() => set({ sites: [] })}>Clear</button>
          </div>

          <div className="checks">
            {sites.map((s) => {
              const hint = sourceHint(s, statusById[s.id]);
              const saved = settingsById[s.id];
              return (
                <div key={s.id}>
                  <label className="check">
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
                      {hint && <span className="meta" style={{ display: 'block' }}>{hint}</span>}
                    </span>
                  </label>
                  {saved && (
                    <div className="source-limits">
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={!!saved.enabled}
                          onChange={(e) => onSaveSourceSetting(s.id, { enabled: e.target.checked })}
                        />
                        <span className="name">Enabled</span>
                      </label>
                      <label>
                        Daily limit
                        <input
                          type="number" min="1" defaultValue={saved.dailyLimit ?? ''}
                          onBlur={(e) => onSaveSourceSetting(s.id, { dailyLimit: Number(e.target.value) })}
                        />
                      </label>
                      <label>
                        Per-run limit
                        <input
                          type="number" min="1" defaultValue={saved.perRunLimit ?? ''}
                          onBlur={(e) => onSaveSourceSetting(s.id, { perRunLimit: Number(e.target.value) })}
                        />
                      </label>
                      <label>
                        Delay (ms)
                        <input
                          type="number" min="0" defaultValue={saved.delayMs ?? ''}
                          onBlur={(e) => onSaveSourceSetting(s.id, { delayMs: Number(e.target.value) })}
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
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

        <section>
          <h3 style={{ marginBottom: 8 }}>
            Cities <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>
              ({config.cities.length || cities.length} of {cities.length})
            </span>
          </h3>
          <div className="btn-row" style={{ marginBottom: 8 }}>
            <button type="button" onClick={() => set({ cities: cityNames, citiesSelectAll: true })}>All cities</button>
            <button type="button" onClick={() => set({ cities: METROS.filter((n) => cityNames.includes(n)), citiesSelectAll: false })}>
              Metros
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
          <p className="hint">All cities are selected by default. A round covers {config.citiesPerRound || 4} cities.</p>
        </section>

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

        <section>
          <h3 style={{ marginBottom: 8 }}>Depth &amp; pace</h3>
          <div className="grid-2">
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="pages">Pages per city</label>
              <input id="pages" type="number" min={LIMITS.pages.min} max={LIMITS.pages.max} value={config.pages}
                     onChange={(e) => num('pages', e.target.value)} />
            </div>
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="max-pages">Max pages per source (per round)</label>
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
              <span className="meta" style={{ display: 'block' }}>Ask the backend to continue from saved results.</span>
            </span>
          </label>
          <p className="hint">
            Concurrency per source must be 2 or 3. The backend drops a source to 1 automatically only when that site rate-limits.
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

        <section>
          <div className="btn-row">
            {running ? (
              <button type="button" className="danger wide" onClick={onStop}>Stop</button>
            ) : (
              <button type="submit" className="primary wide" disabled={busy || (!config.workingOnly && !config.sites.length)}>
                {busy ? 'Starting…' : 'Start scrape'}
              </button>
            )}
          </div>
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button type="button" onClick={onResume} disabled={running || busy} style={{ flex: 1 }}>
              Resume
            </button>
            <button type="button" onClick={onStop} disabled={!running || busy} className="danger" style={{ flex: 1 }}>
              Stop
            </button>
          </div>
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button
              type="button"
              onClick={() => set(bulkNamesPatch(workingIds, cityNames))}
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
            <strong>Resume</strong> continues a saved run. <strong>Stop</strong> ends the active run after pages in flight.
            After a run, use <strong>Names only (.txt)</strong> to download Active company names.
          </p>
        </section>
      </div>
    </form>
  );
}
