# ZAMO HQ

A standalone rebuild of the ZAMO HQ operations dashboard: the same 8 tabs (Today, Shopify, Khazenly, Meta Ads, Instagram, Content, Order sources, Ops · Karim) and the same 28 panels, as a small Vite app you can run, change and deploy yourself.

Export from the ZAMO HQ artifact, 18 Dec 2026:
- `public/data/datasets.json`: all 28 panel definitions (title, description, update schedule, staleness limit, source). The Shopify panels carry their GraphQL queries.
- `public/data/call_notes.json`: 175 call notes logged on the dashboard.
- `public/data/checks.json`: 14 daily-routine ticks.
- `public/data/meta.json`: dashboard title and language.

The original dashboard's own code (it was made from a dashboard template) and the CSV files behind the file-based panels could not be exported, so the app here is new code and those panels show where to drop the data.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

## Getting data into the panels

| Panel source | Where it reads from | How to fill it |
|---|---|---|
| File (Khazenly, payouts, call list, ads, content, …) | `public/data/csv/<name>.csv` | Save the CSV with the name shown on the panel (e.g. `ops_calls.csv`, `khazenly.csv`). First row = column names. |
| Live Shopify (orders, stock, sales, traffic, …) | `public/data/live/<id>.json` | `cp .env.example .env`, add a Shopify custom-app Admin token, then `export $(cat .env) && npm run fetch:shopify`. |
| Call notes / checklist | `public/data/call_notes.json`, `checks.json` | Notes you save on the Ops tab stay in your browser; "Download all notes" gives you a file to commit back. |

Some Shopify queries (sessions, traffic, weekly sales) used analytics fields that may need the `read_reports` scope or a ShopifyQL rewrite; the fetch script prints which ones fail.

## Push to GitHub

```bash
git init && git add . && git commit -m "ZAMO HQ dashboard"
gh repo create zamo-hq --private --source . --push
```

Keep the repo **private**: the call notes contain order numbers and customer remarks. `.gitignore` already keeps `.env`, live Shopify data and the CSVs out of git.

## Deploy

Any static host works (Vercel, Netlify, Cloudflare Pages): build command `npm run build`, output `dist`. Put it behind a login if it holds live data.
