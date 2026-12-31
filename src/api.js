/** Thin wrapper over the backend API. Vite proxies /api to the scraper server. */

async function req(path, options = {}) {
  const res = await fetch(path, {
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    ...options
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* non-JSON error page */ }
  if (!res.ok) throw new Error(data?.error || `${res.status} ${res.statusText}`);
  return data;
}

export const api = {
  health:   () => req('/api/health'),
  defaults: () => req('/api/defaults'),
  sites:    () => req('/api/sites'),
  cities:   () => req('/api/cities'),
  rawStats: () => req('/api/raw-stats'),
  runs:     () => req('/api/runs'),
  status:   () => req('/api/status'),
  sourceSettings: () => req('/api/source-settings'),
  saveSourceSettings: (body) => req('/api/source-settings', { method: 'PUT', body: JSON.stringify(body) }),
  review:   () => req('/api/review'),
  rejected: () => req('/api/rejected'),

  scrape:  (config) => req('/api/scrape',  { method: 'POST', body: JSON.stringify(config) }),
  resume:  ()       => req('/api/resume',  { method: 'POST' }),
  stop:    ()       => req('/api/stop',    { method: 'POST' }),
  rebuild: (config) => req('/api/rebuild', { method: 'POST', body: JSON.stringify(config) }),

  companies: (query) => req(`/api/companies?${new URLSearchParams(query)}`),
  dbCompanies: (query) => req(`/api/db/companies?${new URLSearchParams(query)}`),

  exportUrl: (query, kind = 'csv') => `/api/export.${kind}?${new URLSearchParams(query)}`
};

/**
 * Subscribe to a run's progress. Returns an unsubscribe function.
 * EventSource reconnects on its own, so a backend restart recovers silently.
 */
export function subscribe(onEvent, onError) {
  const es = new EventSource('/api/stream');
  es.onmessage = (m) => {
    try { onEvent(JSON.parse(m.data)); } catch { /* keep-alive comment */ }
  };
  es.onerror = () => { onError?.(); es.close(); };
  return () => es.close();
}
