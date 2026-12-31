const STATUS_TONE = {
  Running: 'working',
  Completed: 'working',
  'Limit reached': 'throttled',
  Blocked: 'blocked',
  Error: 'blocked'
};

const num = (n) => (n == null || n === '' ? '—' : Number(n).toLocaleString('en-IN'));

export default function StatusPanel({ status, running }) {
  const sources = Array.isArray(status?.sources) ? status.sources : [];
  const round = status?.currentRound;
  const totalRounds = status?.totalRounds;
  const message = status?.message;

  return (
    <section className="card">
      <header>
        <h2>Status</h2>
        {running && (
          <span className="status working"><span className="dot" aria-hidden="true" />Running</span>
        )}
        <span className="spacer" />
        <span className="count" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          {num(status?.totalUniqueCompanies)} unique companies
          {round != null && totalRounds != null ? ` · round ${round} of ${totalRounds}` : round != null ? ` · round ${round}` : ''}
        </span>
      </header>

      <div className="body stack" style={{ gap: 12 }}>
        {status?.degraded && (
          <div className="banner">
            <span className="icon" aria-hidden="true">!</span>
            <span>{message || 'Database connection lost, retrying'}</span>
          </div>
        )}

        <div className="status-summary">
          <span><strong>{num(status?.totalUniqueCompanies)}</strong> total unique companies</span>
          <span><strong>{num(status?.needsReview)}</strong> needs review</span>
          <span><strong>{num(status?.rejected)}</strong> rejected</span>
          <span>
            <strong>{round != null ? round : '—'}</strong>
            {totalRounds != null ? ` / ${totalRounds}` : ''} current round
          </span>
        </div>

        {sources.length === 0 ? (
          <p className="hint">No source status yet. Start a scrape to see city, page and company counts.</p>
        ) : (
          <div className="table-wrap">
            <table className="status-table">
              <thead>
                <tr>
                  <th scope="col">Source</th>
                  <th scope="col">Status</th>
                  <th scope="col">City</th>
                  <th scope="col">Page</th>
                  <th scope="col">Cities</th>
                  <th scope="col">Active</th>
                  <th scope="col">Needs review</th>
                  <th scope="col">Duplicates skipped</th>
                  <th scope="col">Rejected</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((row) => (
                  <tr key={row.id || row.label}>
                    <td className="name">{row.label || row.id}</td>
                    <td>
                      <span className={`status ${STATUS_TONE[row.status] || 'unknown'}`}>
                        <span className="dot" aria-hidden="true" />
                        {row.status || 'Idle'}
                      </span>
                      {row.message && <div className="meta">{row.message}</div>}
                    </td>
                    <td>{row.currentCity || '—'}</td>
                    <td className="num">{row.page ? row.page : '—'}</td>
                    <td className="num">{num(row.citiesDone)} / {num(row.citiesTotal)}</td>
                    <td className="num">{num(row.activeCompanies)}</td>
                    <td className="num">{num(row.needsReview)}</td>
                    <td className="num">{num(row.duplicatesSkipped)}</td>
                    <td className="num">{num(row.rejected)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
