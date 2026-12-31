import { useCallback, useEffect, useRef, useState } from 'react';
import { api, subscribe } from './api.js';
import ScrapeForm from './components/ScrapeForm.jsx';
import RunPanel from './components/RunPanel.jsx';
import StatusPanel from './components/StatusPanel.jsx';
import StatTiles from './components/StatTiles.jsx';
import SourceBar from './components/SourceBar.jsx';
import ResultsTable from './components/ResultsTable.jsx';
import {
  applyBackendDefaults,
  buildScrapePayload,
  hasStoredConfig,
  loadStoredConfig,
  saveStoredConfig,
  validateConfig
} from './scrapeConfig.js';

function facetList(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return Object.keys(value);
  return [];
}

function normalizeDbCompanies(res) {
  const rows = (res.rows || []).map((c, i) => ({
    sr: ((Number(res.page) || 1) - 1) * (Number(res.size) || 50) + i + 1,
    company_name: c.company_name || c.company || c.name || '',
    entity_type: c.entity_type || 'company',
    sources: Array.isArray(c.sources) ? c.sources.join(' | ') : (c.sources || c.source || ''),
    cities: Array.isArray(c.cities) ? c.cities.join(' | ') : (c.cities || c.city || ''),
    category: c.category || '',
    times_seen: c.hits || c.times_seen || 1,
    phone: c.phone || '',
    website: c.website || '',
    proof_url: c.proof_url || '',
    source_url: c.source_url || '',
    lead_status: c.lead_status || 'Active',
    keyword_match: c.keyword_match
  })).filter((r) => !r.lead_status || r.lead_status === 'Active');

  const facets = res.facets || {};
  const sources = facetList(facets.sources);
  const bySource = Array.isArray(facets.bySource)
    ? facets.bySource
    : sources.map((source) => ({ source, count: facets.sources?.[source] || 0 }));

  return {
    total: res.total || rows.length,
    matched: res.total || rows.length,
    page: res.page,
    size: res.size,
    rows,
    facets: {
      sources,
      cities: facetList(facets.cities),
      byType: facets.byType || facets.entity_types || {},
      bySource,
      keywordMatched: facets.keywordMatched
    }
  };
}

export default function App() {
  const [sites, setSites] = useState([]);
  const [cities, setCities] = useState([]);
  const [config, setConfig] = useState(() => loadStoredConfig());
  const restoredRef = useRef(hasStoredConfig());
  const [hydrated, setHydrated] = useState(false);
  const [sourceSettings, setSourceSettings] = useState([]);

  const [progress, setProgress] = useState(null);
  const [runStatus, setRunStatus] = useState(null);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);

  const [query, setQuery] = useState({
    page: 1, size: 50, search: '', source: 'all', city: 'all',
    entity_type: 'all', keyword_only: 'false', status: 'Active'
  });
  const [data, setData] = useState(null);
  const [rawStats, setRawStats] = useState(null);
  const [loading, setLoading] = useState(false);

  const running = progress?.state === 'running' || progress?.state === 'stopping';
  const statusLive = running || (runStatus?.sources || []).some((s) => s.status === 'Running');
  const unsubRef = useRef(null);

  const runningRef = useRef(false);
  useEffect(() => { runningRef.current = running; }, [running]);

  useEffect(() => { if (hydrated) saveStoredConfig(config); }, [config, hydrated]);
  useEffect(() => { setError(null); }, [config]);

  const loadStatus = useCallback(async () => {
    try {
      setRunStatus(await api.status());
    } catch {
      /* status is optional on older backends */
    }
  }, []);

  /* --------------------------- initial load --------------------------- */
  useEffect(() => {
    (async () => {
      try {
        const [s, c, d] = await Promise.all([
          api.sites(),
          api.cities(),
          api.defaults().catch(() => null)
        ]);
        setSites(s.sites);
        setCities(c.cities);
        const known = new Set(s.sites.map((x) => x.id));
        const cityNames = c.cities.map((x) => x.name);
        const backendDefaults = applyBackendDefaults(d?.defaults || s.defaults || {});
        setConfig((cfg) => {
          const kept = (cfg.sites || []).filter((id) => known.has(id));
          const next = { ...cfg, ...(!restoredRef.current ? backendDefaults : {}) };
          if (cfg.citiesSelectAll || !cfg.cities?.length) {
            next.cities = cityNames;
            next.citiesSelectAll = true;
          } else {
            next.cities = cfg.cities.filter((name) => cityNames.includes(name));
          }
          if (restoredRef.current) return { ...next, sites: kept.length ? kept : next.sites };
          return { ...next, sites: s.sites.filter((x) => x.status === 'working').map((x) => x.id) };
        });
        setHydrated(true);
        setOffline(false);
        api.sourceSettings().then((res) => setSourceSettings(res.sources || [])).catch(() => setSourceSettings([]));
        loadStatus();
      } catch (e) {
        setOffline(true);
        setError(`Cannot reach the backend — start it with "npm start" in the backend folder. (${e.message})`);
      }
    })();
  }, [loadStatus]);

  /* ------------------------- results refresh ------------------------- */
  const loadResults = useCallback(async () => {
    setLoading(true);
    try {
      const status = query.status || 'Active';
      if (status === 'Needs review' || status === 'Rejected') {
        const res = status === 'Needs review' ? await api.review() : await api.rejected();
        const rows = (res.rows || []).map((r, i) => ({
          sr: i + 1,
          company_name: r.name || r.company_name || r.company || '',
          entity_type: r.entity_type || 'company',
          sources: r.source || '',
          cities: r.city || '',
          category: r.category || '',
          times_seen: 1,
          phone: r.phone || '',
          website: r.website || '',
          proof_url: r.proof_url || r.source_url || '',
          lead_status: status,
          reason: r.reason || ''
        }));
        const search = (query.search || '').trim().toLowerCase();
        const filtered = rows.filter((r) => !search || r.company_name.toLowerCase().includes(search));
        const page = Number(query.page) || 1;
        const size = Number(query.size) || 50;
        const start = (page - 1) * size;
        setData((prev) => ({
          total: rows.length,
          matched: filtered.length,
          page,
          size,
          rows: filtered.slice(start, start + size),
          facets: prev?.facets,
          reviewRows: filtered
        }));
      } else {
        const companyQuery = { ...query };
        delete companyQuery.status;
        // /api/companies treats "all" as no filter; /api/db/companies does not.
        const dbQuery = { ...companyQuery };
        for (const key of ['source', 'city', 'entity_type']) {
          if (!dbQuery[key] || dbQuery[key] === 'all') delete dbQuery[key];
        }
        let res;
        try {
          // /api/db/companies returns proof_url and lead_status; /api/companies rows do not.
          res = normalizeDbCompanies(await api.dbCompanies(dbQuery));
        } catch {
          res = await api.companies(companyQuery);
        }
        setData(res);
      }
      if (!runningRef.current) {
        setRawStats(await api.rawStats().catch(() => null));
      }
    } catch (e) {
      if (!offline) setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [query, offline]);

  useEffect(() => {
    if (offline) return;
    const t = setTimeout(loadResults, query.search ? 250 : 0);
    return () => clearTimeout(t);
  }, [loadResults, offline, query.search]);

  /* ---------------------------- live status ---------------------------- */
  useEffect(() => {
    if (offline) return;
    loadStatus();
    const ms = statusLive ? 2000 : 8000;
    const t = setInterval(loadStatus, ms);
    return () => clearInterval(t);
  }, [offline, statusLive, loadStatus]);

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
          loadStatus();
          unsubRef.current?.();
          unsubRef.current = null;
        }
      },
      () => { unsubRef.current = null; }
    );
  }, [loadResults, loadStatus]);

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
      loadStatus();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const resume = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await api.resume();
      setProgress(res.progress);
      attachStream();
      loadStatus();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    try {
      const res = await api.stop();
      if (res?.progress) setProgress(res.progress);
      loadStatus();
    } catch (e) { setError(e.message); }
  };

  const saveSourceSetting = async (sourceId, patch) => {
    setSourceSettings((rows) => rows.map((r) => r.sourceId === sourceId ? { ...r, ...patch } : r));
    try {
      const res = await api.saveSourceSettings({ sourceId, ...patch });
      if (res?.sources) setSourceSettings(res.sources);
    } catch (e) {
      setError(e.message);
    }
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
              sourceSettings={sourceSettings}
              runStatus={runStatus}
              onSaveSourceSetting={saveSourceSetting}
              onStart={start}
              onResume={resume}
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
            total={runStatus?.totalUniqueCompanies ?? data?.total ?? 0}
            matched={data?.matched || 0}
            facets={data?.facets}
            rawStats={rawStats}
            progress={progress}
            runStatus={runStatus}
          />

          <StatusPanel status={runStatus} running={running} />

          <RunPanel progress={progress} logs={logs} error={error} sites={sites} />

          {data?.facets?.bySource?.length > 0 && <SourceBar data={data.facets.bySource} />}

          <ResultsTable data={data} query={query} setQuery={setQuery} loading={loading} />
        </main>
      </div>
    </div>
  );
}
