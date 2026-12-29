/** Scrape-run settings: conservative defaults, range checks, and localStorage. */

export const STORAGE_KEY = 'scraper.scrapeConfig';

export const LIMITS = {
  pages: { min: 1, max: 50 },
  concurrency: { min: 1, max: 4 },
  delay: { min: 0, max: 20000 },
  minDelayMs: { min: 500, max: 30000 },
  maxDelayMs: { min: 500, max: 60000 },
  maxPagesPerSource: { min: 1, max: 500 },
  maxRetries: { min: 0, max: 5 },
  limit: { min: 1, max: 100000 }
};

/** Low concurrency and a few seconds of jitter — safer against captchas. */
export const DEFAULT_CONFIG = {
  sites: [],
  cities: [],
  categories: [],
  include: ['company', 'unknown'],
  strict: false,
  pages: 2,
  concurrency: 1,
  delay: 3000,
  minDelayMs: 3000,
  maxDelayMs: 6000,
  maxPagesPerSource: 20,
  maxRetries: 2,
  limit: '',
  resume: false
};

const clampInt = (value, { min, max }, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
};

const asStringList = (value) =>
  Array.isArray(value) ? value.filter((v) => typeof v === 'string' && v.trim()) : [];

/**
 * Coerce a partial config into a valid one. Empty `limit` stays empty (no cap).
 * If the delay window is inverted, the two ends are swapped so a run can start.
 */
export function normalizeConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  let minDelayMs = clampInt(src.minDelayMs, LIMITS.minDelayMs, DEFAULT_CONFIG.minDelayMs);
  let maxDelayMs = clampInt(src.maxDelayMs, LIMITS.maxDelayMs, DEFAULT_CONFIG.maxDelayMs);
  if (minDelayMs > maxDelayMs) [minDelayMs, maxDelayMs] = [maxDelayMs, minDelayMs];

  const pages = clampInt(src.pages, LIMITS.pages, DEFAULT_CONFIG.pages);
  const limitRaw = src.limit;
  const limit = limitRaw === '' || limitRaw == null
    ? ''
    : String(clampInt(limitRaw, LIMITS.limit, LIMITS.limit.min));

  return {
    sites: asStringList(src.sites),
    cities: asStringList(src.cities),
    categories: asStringList(src.categories),
    include: asStringList(src.include).length ? asStringList(src.include) : [...DEFAULT_CONFIG.include],
    strict: !!src.strict,
    pages,
    concurrency: clampInt(src.concurrency, LIMITS.concurrency, DEFAULT_CONFIG.concurrency),
    // Keep the legacy single delay in sync with the floor of the jitter window
    // so an older backend that only reads `delay` still waits a few seconds.
    delay: minDelayMs,
    minDelayMs,
    maxDelayMs,
    maxPagesPerSource: clampInt(src.maxPagesPerSource, LIMITS.maxPagesPerSource, DEFAULT_CONFIG.maxPagesPerSource),
    maxRetries: clampInt(src.maxRetries, LIMITS.maxRetries, DEFAULT_CONFIG.maxRetries),
    limit,
    resume: !!src.resume
  };
}

/** Human-readable problems that should block Start. Empty array means OK. */
export function validateConfig(config) {
  const errors = [];
  const c = config || {};

  if (!Array.isArray(c.sites) || c.sites.length === 0) {
    errors.push('Pick at least one source.');
  }
  if (!Array.isArray(c.include) || c.include.length === 0) {
    errors.push('Keep at least one result type.');
  }

  const check = (key, label) => {
    const n = Number(c[key]);
    const { min, max } = LIMITS[key];
    if (!Number.isFinite(n) || n < min || n > max) {
      errors.push(`${label} must be between ${min} and ${max}.`);
    }
  };

  check('pages', 'Pages per city');
  check('concurrency', 'Concurrency');
  check('minDelayMs', 'Minimum delay');
  check('maxDelayMs', 'Maximum delay');
  check('maxPagesPerSource', 'Max pages per source');
  check('maxRetries', 'Max retries');

  if (Number(c.minDelayMs) > Number(c.maxDelayMs)) {
    errors.push('Minimum delay cannot be longer than the maximum delay.');
  }
  if (c.limit !== '' && c.limit != null && Number(c.limit) !== 0) {
    const n = Number(c.limit);
    if (!Number.isFinite(n) || n < LIMITS.limit.min || n > LIMITS.limit.max) {
      errors.push(`Stop-after limit must be between ${LIMITS.limit.min} and ${LIMITS.limit.max}, or left blank.`);
    }
  }
  return errors;
}

export function loadStoredConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    return normalizeConfig({ ...DEFAULT_CONFIG, ...JSON.parse(raw) });
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveStoredConfig(config) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeConfig(config)));
  } catch {
    /* private mode / quota — settings just won't survive a reload */
  }
}

export function hasStoredConfig() {
  try { return localStorage.getItem(STORAGE_KEY) != null; } catch { return false; }
}

/**
 * Body for POST /api/scrape. Existing fields stay; the new throttle fields
 * are sent alongside so a backend that has not been updated yet still runs.
 */
export function buildScrapePayload(config, overrides = {}) {
  const c = normalizeConfig({ ...config, ...overrides });
  const payload = {
    sites: c.sites,
    cities: c.cities,
    categories: c.categories,
    include: c.include,
    strict: c.strict,
    pages: c.pages,
    concurrency: c.concurrency,
    delay: c.delay,
    minDelayMs: c.minDelayMs,
    maxDelayMs: c.maxDelayMs,
    maxPagesPerSource: c.maxPagesPerSource,
    maxRetries: c.maxRetries,
    limit: c.limit ? Number(c.limit) : undefined,
    resume: c.resume
  };
  if (overrides.probe) payload.probe = true;
  return payload;
}

/** Preset for collecting company names in bulk without hammering the sites. */
export function bulkNamesPatch(workingSiteIds) {
  return {
    sites: workingSiteIds,
    cities: [],
    categories: [],
    include: ['company', 'unknown'],
    strict: false,
    pages: 5,
    concurrency: 1,
    minDelayMs: 3000,
    maxDelayMs: 6000,
    delay: 3000,
    maxPagesPerSource: 40,
    maxRetries: 2,
    resume: true
  };
}
