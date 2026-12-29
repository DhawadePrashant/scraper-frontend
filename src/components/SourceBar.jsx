/**
 * Companies per source: magnitude across one dimension -> horizontal bars.
 * One series, so no legend; every bar carries its own value label, which also
 * covers the light-surface contrast relief rule. The results table below is
 * the table view for the same numbers.
 */
export default function SourceBar({ data, title = 'Companies by source', unit = 'companies' }) {
  if (!data?.length) return null;
  const max = Math.max(...data.map((d) => d.count), 1);
  const sorted = [...data].sort((a, b) => b.count - a.count);

  return (
    <section className="card">
      <header><h2>{title}</h2></header>
      <div className="body">
        <div className="bars">
          {sorted.map((d) => (
            <div className="bar-row" key={d.source}>
              <span className="bar-label">{d.source}</span>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{ width: `${(d.count / max) * 100}%` }}
                  title={`${d.source}: ${d.count.toLocaleString('en-IN')} ${unit}`}
                />
              </div>
              <span className="bar-value">{d.count.toLocaleString('en-IN')}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
