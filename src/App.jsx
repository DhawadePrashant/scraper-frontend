import { useCallback, useEffect, useRef, useState } from 'react';
import { api, subscribe } from './api.js';
import ScrapeForm from './components/ScrapeForm.jsx';
import RunPanel from './components/RunPanel.jsx';
import StatTiles from './components/StatTiles.jsx';
import SourceBar from './components/SourceBar.jsx';
import ResultsTable from './components/ResultsTable.jsx';
import {
  buildScrapePayload,
  hasStoredConfig,
  loadStoredConfig,
  saveStoredConfig,
  validateConfig
} from './scrapeConfig.js';

export default function App() {
  const [sites, setSites] = useState([]);
  const [cities, setCities] = useState([]);
  const [config, setConfig] = useState(() => loadStoredConfig());
  const restoredRef = useRef(hasStoredConfig());
  const [hydrated, setHydrated] = useState(false);

  const [progress, setProgress] = useState(null);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);

  const [query, setQuery] = useState({ page: 1, size: 50, search: '', source: 'all', city: 'all', entity_type: 'all', keyword_only: 'false' });
  const [data, setData] = useState(null);
  const [rawStats, setRawStats] = useState(null);
  const [loading, setLoading] = useState(false);

  const running = progress?.state === 'running' || progress?.state === 'stopping';
  const unsubRef = useRef(null);

  // Read in a ref so loadResults can check it without being rebuilt each tick.
  const runningRef = useRef(false);
  useEffect(() => { runningRef.current = running; }, [running]);

  // Wait until the source list has loaded so a first visit does not persist an
  // empty site selection and then skip the working-source default on reload.
  useEffect(() => { if (hydrated) saveStoredConfig(config); }, [config, hydrated]);

  // Drop a stale start-scrape validation banner once the user edits settings.
  useEffect(() => { setError(null); }, [config]);

  /* --------------------------- initial load --------------------------- */
  useEffect(() => {
    (async () => {
      try {
        const [s, c] = await Promise.all([api.sites(), api.cities()]);
        setSites(s.sites);
        setCities(c.cities);
        const known = new Set(s.sites.map((x) => x.id));
        setConfig((cfg) => {
          const kept = (cfg.sites || []).filter((id) => known.has(id));
          // First visit: start with the sources that actually return data.
          // A saved selection (including a deliberate Clear) is left alone.
          if (restoredRef.current) return { ...cfg, sites: kept };
          return { ...cfg, sites: s.sites.filter((x) => x.status === 'working').map((x) => x.id) };
        });
        setHydrated(true);
        setOffline(false);
      } catch (e) {
        setOffline(true);
        setError(`Cannot reach the backend — start it with "npm start" in the backend folder. (${e.message})`);
      }
    })();
  }, []);

  /* ------------------------- results refresh ------------------------- */
  const loadResults = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.companies(query);
      setData(res);
      // /api/raw-stats rescans and re-filters the whole raw log, which takes a
      // couple of seconds and blocks the server's event loop. While a scrape is
      // running that would stall the browser work, and the tiles are reading
      // live numbers off the progress stream anyway - so skip it until the run
      // is over.
      if (!runningRef.current) {
        setRawStats(await api.rawStats().catch(() => null));
      }
    } catch (e) {
      if (!offline) setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [query, offline]);

  // Debounced so typing in the search box doesn't hammer the API.
  useEffect(() => {
    if (offline) return;
    const t = setTimeout(loadResults, query.search ? 250 : 0);
    return () => clearTimeout(t);
  }, [loadResults, offline, query.search]);

  /* ---------------------------- live stream ---------------------------- */
  const attachStream = useCallback(() => {
    unsubRef.current?.();
    unsubRef.current = subscribe(
      (e) => {
        if (e.type === 'snapshot') {
          setProgress(e.progress);
          setLogs(e.logs || []);
          return;
        }
        if (e.progress) setProgress(e.progress);
        if (e.type === 'log') setLogs((l) => [...l.slice(-400), e]);
        if (e.type === 'error') setError(e.message);
        if (e.type === 'done') {
          loadResults();
          unsubRef.current?.();
          unsubRef.current = null;
        }
      },
      () => { unsubRef.current = null; }
    );
  }, [loadResults]);

  // Reattach to a run already in flight (e.g. after a page refresh).
  useEffect(() => {
    if (offline) return;
    api.runs().then((r) => { if (r.activeId) attachStream(); }).catch(() => {});
    return () => unsubRef.current?.();
  }, [offline, attachStream]);

  /* ----------------------------- actions ----------------------------- */
  const start = async (overrides = {}) => {
    setError(null);
    const problems = validateConfig(config);
    if (problems.length) {
      setError(problems[0]);
      return;
    }
    setBusy(true);
    setLogs([]);
    try {
      const payload = buildScrapePayload(config, overrides);
      const res = await api.scrape(payload);
      setProgress(res.progress);
      attachStream();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    try { await api.stop(); } catch (e) { setError(e.message); }
  };

  const doRebuild = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await api.rebuild({ include: config.include, strict: config.strict });
      setLogs((l) => [...l, {
        level: 'info', at: Date.now(),
        message: `Re-filtered ${res.rawCount.toLocaleString('en-IN')} saved raw names into ${res.count.toLocaleString('en-IN')} companies.`
      }]);
      await loadResults();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  /* ------------------------------- view ------------------------------- */
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <h1>Real Estate Company Scraper</h1>
          <span className="sub">India · property portals &amp; business directories</span>
        </div>
        <span className="spacer" />
        {running && <span className="status working"><span className="dot" aria-hidden="true" />Scraping…</span>}
      </header>

      <div className="layout">
        <aside>
          {sites.length > 0 && (
            <ScrapeForm
              sites={sites}
              cities={cities}
              config={config}
              setConfig={setConfig}
              onStart={start}
              onStop={stop}
              onRebuild={doRebuild}
              running={running}
              busy={busy}
            />
          )}
        </aside>

        <main className="stack">
          {offline && (
            <div className="banner error">
              <span className="icon" aria-hidden="true">×</span>
              <span>
                Backend not reachable. In the <code>backend</code> folder run <code>npm install</code> then{' '}
                <code>npm start</code>, and reload this page.
              </span>
            </div>
          )}

          <StatTiles
            total={data?.total || 0}
            matched={data?.matched || 0}
            facets={data?.facets}
            rawStats={rawStats}
            progress={progress}
          />

          <RunPanel progress={progress} logs={logs} error={error} sites={sites} />

          {data?.facets?.bySource?.length > 0 && <SourceBar data={data.facets.bySource} />}

          <ResultsTable data={data} query={query} setQuery={setQuery} loading={loading} />
        </main>
      </div>
    </div>
  );
}
