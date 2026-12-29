# Frontend — control panel

React + Vite. Light theme only, no dark mode.

```bash
npm install
npm run dev          # http://localhost:5173, opens automatically
npm run build        # static bundle into dist/
```

The backend must be running on `http://localhost:5174`. Vite proxies everything
under `/api` to it, SSE included — point elsewhere with `API_URL`:

```bash
API_URL=http://192.168.1.20:5174 npm run dev
```

## What's on screen

- **Scrape settings** (left) — sources with their measured status, city chips,
  listing types, which entity types to keep, depth and pace. It estimates the
  page-load count and run time before you start, and warns if you have picked a
  source that refuses automated access.
- **Stat tiles** — companies found, how many are named as companies, raw names
  scraped, sources with data.
- **Run** — live progress bar and streaming log over SSE. Reattaches to a run
  already in flight if you reload the page.
- **Companies by source** — single-series bars, each with its value label.
- **Companies** — searchable, filterable, paginated table; CSV and names-only
  exports honour whatever filters are on screen.

**Re-filter saved data** re-applies the keep/strict settings to data already
scraped — instant, no network. **Probe sources** loads one page per source to
see which are reachable today.

## Files

```
src/
├── App.jsx                     state, data loading, SSE wiring
├── api.js                      API client + EventSource subscription
├── styles.css                  design tokens and components (light theme)
└── components/
    ├── ScrapeForm.jsx          all run settings
    ├── RunPanel.jsx            progress + live log
    ├── StatTiles.jsx           headline numbers
    ├── SourceBar.jsx           companies-per-source bars
    └── ResultsTable.jsx        search, filters, pagination, export
```
