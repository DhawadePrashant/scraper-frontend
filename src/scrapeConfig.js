/** Scrape-run settings: backend defaults, range checks, and localStorage migration. */

export const STORAGE_KEY = 'scraper.scrapeConfig';
export const SETTINGS_VERSION = 2;

export const LIMITS = {
  pages: { min: 1, max: 50 },
  concurrency: { min: 2, max: 3 },
  delay: { min: 0, max: 60000 },
  minDelayMs: { min: 0, max: 60000 },
  maxDelayMs: { min: 0, max: 60000 },
  maxPagesPerSource: { min: 1, max: 5000 },
  maxRetries: { min: 0, max: 8 },
  citiesPerRound: { min: 1, max: 10 },
  limit: { min: 1, max: 100000 }
};

/** Matches GET /api/defaults on the current backend. */
export const DEFAULT_CONFIG = {
  settingsVersion: SETTINGS_VERSION,
  sites: [],
  cities: [],
  citiesSelectAll: true,
  categories: [],
  include: ['company'],
  strict: false,
  pages: 5,
  pagesPerCity: 5,
  concurrency: 2,
  delay: 2500,
  minDelayMs: 2500,
  maxDelayMs: 5500,
  maxPagesPerSource: 20,
  maxRetries: 3,
  citiesPerRound: 4,
  limit: '',
  resume: false,
  workingOnly: true
};

const clampInt = (value, { min, max }, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
};

const asStringList = (value) =>
  Array.isArray(value) ? value.filter((v) => typeof v === 'string' && v.trim()) : [];

export function applyBackendDefaults(defaults = {}) {
  const pages = Number(defaults.pagesPerCity ?? defaults.pages);
  return {
    pages: Number.isFinite(pages) ? pages : DEFAULT_CONFIG.pages,
    pagesPerCity: Number.isFinite(pages) ? pages : DEFAULT_CONFIG.pagesPerCity,
    concurrency: Number(defaults.concurrency) || DEFAULT_CONFIG.concurrency,
    minDelayMs: Number(defaults.minDelayMs) || DEFAULT_CONFIG.minDelayMs,
    maxDelayMs: Number(defaults.maxDelayMs) || DEFAULT_CONFIG.maxDelayMs,
    maxPagesPerSource: Number(defaults.maxPagesPerSource) || DEFAULT_CONFIG.maxPagesPerSource,
    maxRetries: Number.isFinite(Number(defaults.maxRetries)) ? Number(defaults.maxRetries) : DEFAULT_CONFIG.maxRetries,
    citiesPerRound: Number(defaults.citiesPerRound) || DEFAULT_CONFIG.citiesPerRound,
    delay: Number(defaults.minDelayMs) || DEFAULT_CONFIG.delay
  };
}

/**
 * Old UI defaults were concurrency 1, pages 2, max pages 20/40, retries 2.
 * Existing browsers get the new backend defaults once.
 */
export function migrateStoredConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  if (Number(src.settingsVersion) >= SETTINGS_VERSION) return src;
  return {
    ...src,
    settingsVersion: SETTINGS_VERSION,
    pages: DEFAULT_CONFIG.pages,
    pagesPerCity: DEFAULT_CONFIG.pagesPerCity,
    concurrency: DEFAULT_CONFIG.concurrency,
    maxPagesPerSource: DEFAULT_CONFIG.maxPagesPerSource,
    maxRetries: DEFAULT_CONFIG.maxRetries,
    minDelayMs: src.minDelayMs ?? DEFAULT_CONFIG.minDelayMs,
    maxDelayMs: src.maxDelayMs ?? DEFAULT_CONFIG.maxDelayMs,
    citiesPerRound: DEFAULT_CONFIG.citiesPerRound,
    workingOnly: src.workingOnly !== false,
    citiesSelectAll: true,
    include: Array.isArray(src.include) && src.include.length ? src.include : [...DEFAULT_CONFIG.include]
  };
}

export function normalizeConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  let minDelayMs = clampInt(src.minDelayMs, LIMITS.minDelayMs, DEFAULT_CONFIG.minDelayMs);
  let maxDelayMs = clampInt(src.maxDelayMs, LIMITS.maxDelayMs, DEFAULT_CONFIG.maxDelayMs);
  if (minDelayMs > maxDelayMs) [minDelayMs, maxDelayMs] = [maxDelayMs, minDelayMs];

  const pages = clampInt(src.pagesPerCity ?? src.pages, LIMITS.pages, DEFAULT_CONFIG.pages);
  const limitRaw = src.limit;
  const limit = limitRaw === '' || limitRaw == null
    ? ''
    : String(clampInt(limitRaw, LIMITS.limit, LIMITS.limit.min));

  return {
    settingsVersion: SETTINGS_VERSION,
    sites: asStringList(src.sites),
    cities: asStringList(src.cities),
    citiesSelectAll: src.citiesSelectAll == null
      ? asStringList(src.cities).length === 0
      : !!src.citiesSelectAll,
    categories: asStringList(src.categories),
    include: asStringList(src.include).length ? asStringList(src.include) : [...DEFAULT_CONFIG.include],
    strict: !!src.strict,
    pages,
    pagesPerCity: pages,
    concurrency: clampInt(src.concurrency, LIMITS.concurrency, DEFAULT_CONFIG.concurrency),
    delay: minDelayMs,
    minDelayMs,
    maxDelayMs,
    maxPagesPerSource: clampInt(src.maxPagesPerSource, LIMITS.maxPagesPerSource, DEFAULT_CONFIG.maxPagesPerSource),
    maxRetries: clampInt(src.maxRetries, LIMITS.maxRetries, DEFAULT_CONFIG.maxRetries),
    citiesPerRound: clampInt(src.citiesPerRound, LIMITS.citiesPerRound, DEFAULT_CONFIG.citiesPerRound),
    limit,
    resume: !!src.resume,
    workingOnly: src.workingOnly !== false
  };
}

export function validateConfig(config) {
  const errors = [];
  const c = config || {};

  if (!c.workingOnly && (!Array.isArray(c.sites) || c.sites.length === 0)) {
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
  check('concurrency', 'Concurrency per source');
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
    return normalizeConfig(migrateStoredConfig(JSON.parse(raw)));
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

export function buildScrapePayload(config, overrides = {}) {
  const c = normalizeConfig({ ...config, ...overrides });
  const payload = {
    sites: c.sites,
    cities: c.cities,
    categories: c.categories,
    include: c.include,
    strict: c.strict,
    pages: c.pages,
    pagesPerCity: c.pagesPerCity,
    concurrency: c.concurrency,
    delay: c.delay,
    minDelayMs: c.minDelayMs,
    maxDelayMs: c.maxDelayMs,
    maxPagesPerSource: c.maxPagesPerSource,
    maxRetries: c.maxRetries,
    citiesPerRound: c.citiesPerRound,
    limit: c.limit ? Number(c.limit) : undefined,
    resume: c.resume,
    workingOnly: !!c.workingOnly
  };
  if (overrides.probe) payload.probe = true;
  return payload;
}

export function bulkNamesPatch(workingSiteIds, cityNames = []) {
  return {
    sites: workingSiteIds,
    cities: cityNames,
    citiesSelectAll: true,
    categories: [],
    include: ['company'],
    strict: false,
    pages: 5,
    pagesPerCity: 5,
    concurrency: 2,
    minDelayMs: 2500,
    maxDelayMs: 5500,
    delay: 2500,
    maxPagesPerSource: 20,
    maxRetries: 3,
    workingOnly: true,
    resume: true
  };
}

const STALE_HINT = /laptop probe|re-probe on the laptop/i;

/** Hide hardcoded laptop-probe copy. Prefer a live status or probe message. */
export function sourceHint(site, statusRow) {
  const live = statusRow?.message || statusRow?.probeMessage || '';
  if (live && !STALE_HINT.test(live)) return live;
  const detail = site?.detail || '';
  if (!detail || STALE_HINT.test(detail)) return '';
  return detail;
}

export function displayCompanyName(value) {
  let s = String(value || '');
  s = s.replace(/&quot;?/gi, '"');
  s = s.replace(/&amp;?/gi, '&');
  s = s.replace(/&#0*39;?/gi, "'");
  s = s.replace(/&apos;?/gi, "'");
  s = s.replace(/&nbsp;?/gi, ' ');
  s = s.replace(/&lt;?/gi, '<');
  s = s.replace(/&gt;?/gi, '>');
  s = s.replace(/^["'\s]+|["'\s]+$/g, '');
  return s.replace(/\s+/g, ' ').trim();
}
