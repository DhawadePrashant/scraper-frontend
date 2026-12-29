import { useMemo } from 'react';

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

export default function ScrapeForm({ sites, cities, config, setConfig, onStart, onStop, onRebuild, running, busy }) {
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

  const jobEstimate =
    config.sites.filter((id) => {
      const s = sites.find((x) => x.id === id);
      return s && s.categories.some((c) => !config.categories.length || config.categories.includes(c));
    }).length *
    Math.max(1, config.cities.length || cities.length) *
    Math.max(1, Number(config.pages) || 1);

  const pickGroup = (kind) => set({ sites: sites.filter((s) => s.kind === kind).map((s) => s.id) });

  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); onStart(); }}>
      <header><h2>Scrape settings</h2></header>
      <div className="body stack" style={{ gap: 18 }}>

        {/* ---------------- sources ---------------- */}
        <section>
          <h3 style={{ marginBottom: 8 }}>Sources</h3>
          <div className="btn-row" style={{ marginBottom: 8 }}>
            <button type="button" onClick={() => set({ sites: sites.filter((s) => s.status === 'working').map((s) => s.id) })}>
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
            <button type="button" onClick={() => set({ cities: [] })}>All</button>
            <button type="button" onClick={() => set({ cities: ['Delhi', 'Mumbai', 'Bangalore', 'Pune', 'Hyderabad', 'Chennai'] })}>
              Metros
            </button>
          </div>
          <div className="chips">
            {cities.map((c) => (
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
          <p className="hint">Nothing selected means every city in the list.</p>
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
              <input id="pages" type="number" min="1" max="50" value={config.pages}
                     onChange={(e) => set({ pages: Number(e.target.value) })} />
            </div>
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="conc">Parallel tabs</label>
              <input id="conc" type="number" min="1" max="8" value={config.concurrency}
                     onChange={(e) => set({ concurrency: Number(e.target.value) })} />
            </div>
            <div className="field" style={{ marginTop: 0 }}>
              <label htmlFor="delay">Delay between pages (ms)</label>
              <input id="delay" type="number" min="0" max="20000" step="100" value={config.delay}
                     onChange={(e) => set({ delay: Number(e.target.value) })} />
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
            About <strong>{jobEstimate.toLocaleString('en-IN')}</strong> page loads
            {workingPicked.length ? ` across ${workingPicked.length} working source${workingPicked.length > 1 ? 's' : ''}` : ''}
            {' '}— roughly {Math.ceil((jobEstimate * 3.5) / Math.max(1, config.concurrency) / 60)} min at this concurrency.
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
            <button type="button" onClick={onRebuild} disabled={running || busy} style={{ flex: 1 }}>
              Re-filter saved data
            </button>
            <button type="button" onClick={() => onStart({ probe: true })} disabled={running || busy} style={{ flex: 1 }}>
              Probe sources
            </button>
          </div>
          <p className="hint">
            <strong>Re-filter</strong> re-applies the keep/strict settings to data already scraped — instant, no network.
            <strong> Probe</strong> loads one page per source to see which are reachable today.
          </p>
        </section>
      </div>
    </form>
  );
}
