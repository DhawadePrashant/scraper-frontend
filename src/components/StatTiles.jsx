const fmt = (n) => (n ?? 0).toLocaleString('en-IN');

/**
 * Hero numbers. No plot, so no hover layer needed.
 *
 * While a run is in flight the tiles read from the SSE progress object instead
 * of the files on disk, which are only rewritten when the run ends. Everything
 * shown live comes from the refine() pass the runner already does once per job,
 * so following along costs the scraper nothing.
 */
export default function StatTiles({ total, matched, facets, rawStats, progress, runStatus }) {
  const live = progress?.state === 'running' || progress?.state === 'stopping';
  const byType = facets?.byType || {};
  const liveTypes = progress?.byType || null;

  // Sources that have actually produced names in this run.
  const liveSources = progress?.siteStatus
    ? Object.values(progress.siteStatus).filter((s) => s.names > 0).length
    : null;

  const LIVE_NOTE = 'this run · live';

  const tiles = [
    {
      label: 'Companies found',
      value: fmt(runStatus?.totalUniqueCompanies ?? (live ? progress.unique : total)),
      note: live
        ? LIVE_NOTE
        : (matched !== total ? `${fmt(matched)} match the current filters` : 'in the saved results'),
      live
    },
    // byType arrives from the backend only once it has been restarted with the
    // live-breakdown change; until then this tile keeps showing the saved value.
    liveTypes?.company != null && live
      ? {
          label: 'Named as a company',
          value: fmt(liveTypes.company),
          note: liveTypes.unknown ? `+ ${fmt(liveTypes.unknown)} likely firms · live` : LIVE_NOTE,
          live: true
        }
      : {
          label: 'Named as a company',
          value: fmt(byType.company),
          note: live
            ? 'saved — updates when the run ends'
            : (byType.unknown ? `+ ${fmt(byType.unknown)} likely firms` : 'legal suffix or business marker'),
          live: false,
          stale: live
        },
    {
      label: 'Raw names scraped',
      value: live ? fmt(progress.stats?.raw) : fmt(rawStats?.rawCount),
      note: live ? `${LIVE_NOTE} · mostly repeats` : 'all runs, before cleaning and de-duplication',
      live
    },
    {
      label: 'Sources with data',
      value: live ? fmt(liveSources) : fmt(facets?.sources?.length),
      note: live
        ? `${fmt(progress.stats?.ok)} pages with data${progress.stats?.blocked ? ` · ${fmt(progress.stats.blocked)} blocked` : ''}`
        : 'in the saved results',
      live
    }
  ];

  return (
    <div className="tiles">
      {tiles.map((t) => (
        <div className={`tile${t.live ? ' is-live' : ''}`} key={t.label}>
          <div className="label">
            {t.label}
            {t.live && <span className="live-dot" aria-hidden="true" />}
            {t.live && <span className="sr-only"> (updating live)</span>}
          </div>
          <div className="value">{t.value}</div>
          <div className={`note${t.stale ? ' is-stale' : ''}`}>{t.note}</div>
        </div>
      ))}
    </div>
  );
}
