import { useEffect, useRef } from 'react';

const time = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour12: false });

const STATE_TEXT = {
  idle: 'Idle',
  running: 'Running',
  stopping: 'Stopping…',
  stopped: 'Stopped early',
  done: 'Finished',
  error: 'Failed'
};

export default function RunPanel({ progress, logs, error }) {
  const logRef = useRef(null);

  // Follow the tail unless the user has scrolled up to read something.
  useEffect(() => {
    const el = logRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    if (atBottom) el.scrollTop = el.scrollHeight;
  }, [logs]);

  const total = progress?.total || 0;
  const done = progress?.done || 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const state = progress?.state || 'idle';
  const secs = Math.round((progress?.elapsedMs || 0) / 1000);

  return (
    <section className="card">
      <header>
        <h2>Run</h2>
        <span className={`status ${state === 'running' || state === 'done' ? 'working' : state === 'error' ? 'blocked' : 'unknown'}`}>
          <span className="dot" aria-hidden="true" />
          {STATE_TEXT[state] || state}
        </span>
        <span className="spacer" />
        {total > 0 && (
          <span className="count" style={{ fontSize: 13, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
            {done.toLocaleString('en-IN')} / {total.toLocaleString('en-IN')} pages · {secs}s
          </span>
        )}
      </header>

      <div className="body stack" style={{ gap: 12 }}>
        {error && (
          <div className="banner error">
            <span className="icon" aria-hidden="true">×</span>
            <span>{error}</span>
          </div>
        )}

        {total > 0 && (
          <div>
            <div className="progress-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
                 aria-label="Scrape progress">
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
            <div className="hint" style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              <span><strong>{(progress.unique || 0).toLocaleString('en-IN')}</strong> unique so far</span>
              <span>{progress.stats?.raw?.toLocaleString('en-IN') || 0} raw names</span>
              <span>{progress.stats?.ok || 0} pages with data</span>
              {progress.stats?.blocked > 0 && <span style={{ color: '#a62728' }}>{progress.stats.blocked} blocked</span>}
              {progress.stats?.failed > 0 && <span style={{ color: '#8a5a00' }}>{progress.stats.failed} failed</span>}
            </div>
          </div>
        )}

        <div className="log" ref={logRef} aria-live="polite" aria-label="Run log">
          {logs.length === 0
            ? <span className="log-empty">No activity yet. Start a scrape or probe the sources.</span>
            : logs.map((l, i) => (
                <div className={`line ${l.level}`} key={i}>
                  <span className="ts">{time(l.at)}</span>{'  '}{l.message}
                </div>
              ))}
        </div>
      </div>
    </section>
  );
}
