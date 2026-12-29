import { api } from '../api.js';

export default function ResultsTable({ data, query, setQuery, loading }) {
  const rows = data?.rows || [];
  const facets = data?.facets;
  const matched = data?.matched || 0;
  const size = Number(query.size) || 50;
  const page = Number(query.page) || 1;
  const pages = Math.max(1, Math.ceil(matched / size));

  const set = (patch) => setQuery((q) => ({ ...q, page: 1, ...patch }));

  // Export honours the filters on screen, minus pagination.
  const exportQuery = { ...query };
  delete exportQuery.page;
  delete exportQuery.size;

  return (
    <section className="card">
      <header>
        <h2>Companies</h2>
        <span className="spacer" />
        <div className="btn-row">
          <a href={api.exportUrl(exportQuery, 'txt')} download>
            <button type="button" className="primary" disabled={!matched}>Names only (.txt)</button>
          </a>
          <a href={api.exportUrl(exportQuery, 'csv')} download>
            <button type="button" disabled={!matched}>Download CSV</button>
          </a>
        </div>
      </header>

      <div className="toolbar">
        <div className="search">
          <label className="sr-only" htmlFor="search">Search company names</label>
          <input
            id="search" type="search" placeholder="Search company names…"
            value={query.search || ''}
            onChange={(e) => set({ search: e.target.value })}
          />
        </div>

        <div>
          <label className="sr-only" htmlFor="f-source">Source</label>
          <select id="f-source" value={query.source || 'all'} onChange={(e) => set({ source: e.target.value })}>
            <option value="all">All sources</option>
            {facets?.sources?.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>

        <div>
          <label className="sr-only" htmlFor="f-city">City</label>
          <select id="f-city" value={query.city || 'all'} onChange={(e) => set({ city: e.target.value })}>
            <option value="all">All cities</option>
            {facets?.cities?.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div>
          <label className="sr-only" htmlFor="f-type">Type</label>
          <select id="f-type" value={query.entity_type || 'all'} onChange={(e) => set({ entity_type: e.target.value })}>
            <option value="all">All types</option>
            {Object.entries(facets?.byType || {}).map(([t, n]) => (
              <option key={t} value={t}>{t} ({n})</option>
            ))}
          </select>
        </div>

        <label className="check" style={{ padding: '4px 8px' }}>
          <input
            type="checkbox"
            checked={query.keyword_only === 'true'}
            onChange={(e) => set({ keyword_only: e.target.checked ? 'true' : 'false' })}
          />
          <span className="name" style={{ whiteSpace: 'nowrap' }}>Real-estate word only</span>
        </label>
      </div>

      {matched === 0 ? (
        <div className="empty">
          <h2>{data?.total ? 'Nothing matches these filters' : 'No results saved yet'}</h2>
          <p>{data?.total
            ? 'Clear the search or widen the filters.'
            : 'Run a scrape, then the companies land here.'}</p>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Company name</th>
                  <th scope="col">Type</th>
                  <th scope="col">Sources</th>
                  <th scope="col">Cities</th>
                  <th scope="col">Listing type</th>
                  <th scope="col">Seen</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.sr}-${r.company_name}`}>
                    <td className="num">{r.sr}</td>
                    <td className="name">{r.company_name}</td>
                    <td><span className={`tag ${r.entity_type}`}>{r.entity_type}</span></td>
                    <td className="muted">{r.sources}</td>
                    <td className="muted">{r.cities}</td>
                    <td className="muted">{r.category}</td>
                    <td className="num">{r.times_seen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pager">
            <button type="button" onClick={() => setQuery((q) => ({ ...q, page: Math.max(1, page - 1) }))} disabled={page <= 1 || loading}>
              Previous
            </button>
            <span className="count">Page {page} of {pages} · {matched.toLocaleString('en-IN')} companies</span>
            <button type="button" onClick={() => setQuery((q) => ({ ...q, page: Math.min(pages, page + 1) }))} disabled={page >= pages || loading}>
              Next
            </button>
            <span className="spacer" />
            <label className="sr-only" htmlFor="pagesize">Rows per page</label>
            <select id="pagesize" value={size} onChange={(e) => set({ size: Number(e.target.value) })} style={{ width: 'auto' }}>
              {[25, 50, 100, 250, 500].map((n) => <option key={n} value={n}>{n} per page</option>)}
            </select>
          </div>
        </>
      )}
    </section>
  );
}
