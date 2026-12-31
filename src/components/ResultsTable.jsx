import { api } from '../api.js';
import { displayCompanyName } from '../scrapeConfig.js';

function downloadText(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ResultsTable({ data, query, setQuery, loading }) {
  const rows = data?.rows || [];
  const facets = data?.facets;
  const matched = data?.matched || 0;
  const size = Number(query.size) || 50;
  const page = Number(query.page) || 1;
  const pages = Math.max(1, Math.ceil(matched / size));
  const status = query.status || 'Active';
  const reviewMode = status === 'Needs review' || status === 'Rejected';

  const set = (patch) => setQuery((q) => ({ ...q, page: 1, ...patch }));

  const exportQuery = { ...query };
  delete exportQuery.page;
  delete exportQuery.size;
  delete exportQuery.status;

  const exportReview = (kind) => {
    const list = data?.reviewRows || rows;
    if (kind === 'txt') {
      downloadText(
        `${status === 'Rejected' ? 'rejected' : 'needs-review'}-names.txt`,
        list.map((r) => displayCompanyName(r.company_name)).join('\n') + '\n',
        'text/plain'
      );
      return;
    }
    const header = 'company_name,status,phone,website,proof_url,city,source,reason';
    const body = list.map((r) => [r.company_name, r.lead_status, r.phone, r.website, r.proof_url, r.cities, r.sources, r.reason]
      .map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadText(`${status === 'Rejected' ? 'rejected' : 'needs-review'}.csv`, `${header}\n${body}\n`, 'text/csv');
  };

  return (
    <section className="card">
      <header>
        <h2>Companies</h2>
        <span className="spacer" />
        <div className="btn-row">
          {reviewMode ? (
            <>
              <button type="button" className="primary" disabled={!matched} onClick={() => exportReview('txt')}>
                Names only (.txt)
              </button>
              <button type="button" disabled={!matched} onClick={() => exportReview('csv')}>Download CSV</button>
            </>
          ) : (
            <>
              <a href={api.exportUrl(exportQuery, 'txt')} download>
                <button type="button" className="primary" disabled={!matched}>Names only (.txt)</button>
              </a>
              <a href={api.exportUrl(exportQuery, 'csv')} download>
                <button type="button" disabled={!matched}>Download CSV</button>
              </a>
            </>
          )}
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
          <label className="sr-only" htmlFor="f-status">Status</label>
          <select id="f-status" value={status} onChange={(e) => set({ status: e.target.value })}>
            <option value="Active">Active</option>
            <option value="Needs review">Needs review</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        {!reviewMode && (
          <>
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
          </>
        )}
      </div>

      {matched === 0 ? (
        <div className="empty">
          <h2>{data?.total ? 'Nothing matches these filters' : `No ${status.toLowerCase()} companies yet`}</h2>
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
                  <th scope="col">Status</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Website</th>
                  <th scope="col">Proof</th>
                  <th scope="col">Sources</th>
                  <th scope="col">Cities</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const name = displayCompanyName(r.company_name);
                  const proof = r.proof_url || r.source_url || '';
                  const site = r.website || '';
                  const href = site && !/^https?:\/\//i.test(site) ? `https://${site}` : site;
                  return (
                    <tr key={`${r.sr}-${name}`}>
                      <td className="num">{r.sr}</td>
                      <td className="name">{name}</td>
                      <td><span className={`tag ${r.lead_status === 'Needs review' ? 'unknown' : 'company'}`}>{r.lead_status || status}</span></td>
                      <td className="muted">{r.phone || '—'}</td>
                      <td className="muted">
                        {href ? <a href={href} target="_blank" rel="noreferrer">{site}</a> : '—'}
                      </td>
                      <td className="muted">
                        {proof ? <a href={proof} target="_blank" rel="noreferrer">Proof</a> : '—'}
                      </td>
                      <td className="muted">{r.sources}</td>
                      <td className="muted">{r.cities}</td>
                    </tr>
                  );
                })}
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
