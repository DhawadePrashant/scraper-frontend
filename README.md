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

- **Scrape settings** (left) — sources, city chips, listing types, depth and
  pace. Defaults come from `GET /api/defaults`: all cities, 5 pages per city,
  20 pages per source per round, concurrency 2 (allowed range 2–3). The backend
  drops a source to 1 only when that site rate-limits. **Working sources only**
  is on by default and sends `workingOnly: true`. Per-source daily limit,
  per-run limit, delay and enabled flag are saved with `PUT /api/source-settings`.
  Older browser settings are migrated once to the new defaults.
- **Status** — `GET /api/status`: total unique companies, current round, and
  per source the city, page, cities done, active / needs review / duplicates
  skipped / rejected counts, plus a plain status message. Polled while a run
  is active.
- **Run** — progress bar, **Resume** / **Stop**, and the live log.
- **Companies** — Active by default, with Needs review and Rejected views.
  Shows cleaned name, status, phone, website and proof link. Names-only and
  CSV exports follow the view on screen.

## Files

```
src/
├── App.jsx                     state, data loading, status polling, SSE
├── api.js                      API client + EventSource subscription
├── scrapeConfig.js             defaults, migration, validation, scrape payload
├── runStatus.js                per-source progress helpers
├── styles.css                  design tokens and components (light theme)
└── components/
    ├── ScrapeForm.jsx          run settings, source limits, resume/stop
    ├── StatusPanel.jsx         GET /api/status screen
    ├── RunPanel.jsx            progress + live log
    ├── StatTiles.jsx           headline numbers
    ├── SourceBar.jsx           companies-per-source bars
    └── ResultsTable.jsx        status filter, contact fields, export
```
