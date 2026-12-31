import { useEffect, useRef } from 'react';
import { collectSourceActivity, sourceStateLabel, sourceTone } from '../runStatus.js';

const time = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour12: false });

const STATE_TEXT = {
  idle: 'Idle',
  running: 'Running',
  stopping: 'Stopping…',
  stopped: 'Stopped early',
  done: 'Finished',
  error: 'Failed'
};

export default function RunPanel({ progress, logs, error, sites = [] }) {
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
  const sources = collectSourceActivity(progress, sites);
  const pace = progress?.pace || progress?.throttle || progress?.throttling;
  const paceNote = pace && typeof pace === 'object'
    ? [
        pace.concurrency != null ? `concurrency ${pace.concurrency}` : null,
        pace.minDelayMs != null || pace.maxDelayMs != null
          ? `delay ${pace.minDelayMs ?? '?'}–${pace.maxDelayMs ?? '?'} ms`
          : null,
        pace.backoffMs ? `backing off ${pace.backoffMs} ms` : null
      ].filter(Boolean).join(' · ')
    : (typeof pace === 'string' ? pace : null);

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
              {paceNote && <span>{paceNote}</span>}
            </div>
          </div>
        )}

        {sources.length > 0 && (
          <div className="source-run" aria-label="Per-source run status">
            {sources.map((row) => (
              <div className="source-run-row" key={row.id}>
                <span className="source-run-name">{row.label}</span>
                <span className={`status ${sourceTone(row)}`}>
                  <span className="dot" aria-hidden="true" />
                  {sourceStateLabel(row)}
                </span>
                <span className="source-run-meta">
                  {row.names != null && <span>{row.names.toLocaleString('en-IN')} names</span>}
                  {row.ok != null && <span>{row.ok} ok</span>}
                  {row.blocked > 0 && <span className="is-blocked">{row.blocked} blocked</span>}
                  {row.failed > 0 && <span className="is-warn">{row.failed} failed</span>}
                  {row.detail && <span>{row.detail}</span>}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="log" ref={logRef} aria-live="polite" aria-label="Run log">
          {logs.length === 0
            ? <span className="log-empty">No activity yet. Start a scrape, resume a saved run, or probe the sources.</span>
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
