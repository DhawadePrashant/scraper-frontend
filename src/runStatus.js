/**
 * Pull per-source run state out of whatever the backend currently reports.
 * Older backends only send siteStatus counts; newer ones may add throttle /
 * backoff fields. Missing keys are ignored so the panel stays quiet.
 */

const THROTTLE_KEYS = ['throttled', 'throttle', 'rateLimited', 'rate_limited', 'backingOff', 'backoff'];
const STATUS_WORDS = /throttl|backoff|back-off|rate.?limit|blocked|captcha|cooldown|cooling/i;

function asEntries(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .map((row) => {
        if (!row || typeof row !== 'object') return null;
        const id = row.id || row.siteId || row.source || row.site;
        return id ? [String(id), row] : null;
      })
      .filter(Boolean);
  }
  if (typeof value === 'object') return Object.entries(value);
  return [];
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function truthyFlag(row, keys) {
  return keys.some((k) => row[k] === true || row[k] === 1 || row[k] === 'true');
}

function sourceState(row) {
  if (!row || typeof row !== 'object') return null;
  const raw = row.state || row.status || row.phase || row.mode;
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (truthyFlag(row, ['blocked']) || (num(row.blocked) || 0) > 0) return 'blocked';
  if (truthyFlag(row, THROTTLE_KEYS)) return 'throttled';
  if (num(row.backoffMs) > 0 || num(row.retryAfterMs) > 0 || num(row.cooldownMs) > 0) return 'backoff';
  return null;
}

function backoffMs(row) {
  return num(row.backoffMs) ?? num(row.retryAfterMs) ?? num(row.cooldownMs) ?? num(row.waitMs) ?? num(row.delayMs);
}

/**
 * @returns {{ id: string, label: string, state: string|null, names: number|null,
 *   ok: number|null, empty: number|null, blocked: number|null, failed: number|null,
 *   backoffMs: number|null, retries: number|null, inFlight: number|null, detail: string|null }[]}
 */
export function collectSourceActivity(progress, sites = []) {
  if (!progress || typeof progress !== 'object') return [];

  const bags = [
    progress.siteStatus,
    progress.sources,
    progress.bySite,
    progress.perSource,
    progress.throttle,
    progress.throttling,
    progress.backoff
  ];

  const merged = new Map();
  for (const bag of bags) {
    for (const [id, row] of asEntries(bag)) {
      const prev = merged.get(id) || {};
      merged.set(id, typeof row === 'object' && row ? { ...prev, ...row } : { ...prev, status: row });
    }
  }

  const labels = Object.fromEntries((sites || []).map((s) => [s.id, s.label]));

  return [...merged.entries()].map(([id, row]) => {
    const state = sourceState(row);
    const wait = backoffMs(row);
    const detailBits = [];
    if (typeof row.detail === 'string' && row.detail) detailBits.push(row.detail);
    if (typeof row.message === 'string' && row.message) detailBits.push(row.message);
    if (typeof row.reason === 'string' && row.reason) detailBits.push(row.reason);
    if (wait != null && wait > 0) detailBits.push(`waiting ${Math.round(wait)} ms`);
    if (num(row.retries) != null) detailBits.push(`${row.retries} retr${row.retries === 1 ? 'y' : 'ies'}`);
    if (num(row.inFlight) != null) detailBits.push(`${row.inFlight} in flight`);

    return {
      id,
      label: labels[id] || row.label || id,
      state,
      names: num(row.names),
      ok: num(row.ok),
      empty: num(row.empty),
      blocked: num(row.blocked),
      failed: num(row.failed),
      backoffMs: wait,
      retries: num(row.retries),
      inFlight: num(row.inFlight),
      detail: detailBits.length ? detailBits.join(' · ') : null
    };
  }).sort((a, b) => a.label.localeCompare(b.label));
}

export function sourceTone(row) {
  const state = (row.state || '').toLowerCase();
  if ((row.blocked || 0) > 0 || /block|captcha/.test(state)) return 'blocked';
  if (STATUS_WORDS.test(state) || (row.backoffMs || 0) > 0) return 'throttled';
  if ((row.failed || 0) > 0) return 'throttled';
  if ((row.names || 0) > 0 || (row.ok || 0) > 0) return 'working';
  return 'unknown';
}

export function sourceStateLabel(row) {
  if (row.state) return row.state;
  if ((row.blocked || 0) > 0) return 'blocked';
  if ((row.backoffMs || 0) > 0) return 'backing off';
  if ((row.failed || 0) > 0) return 'errors';
  if ((row.names || 0) > 0) return 'collecting';
  if ((row.ok || 0) + (row.empty || 0) > 0) return 'running';
  return 'waiting';
}
