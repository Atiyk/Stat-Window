# Growth report

One command turns an analytics export into the daily growth report, as Markdown and JSON. It needs Node.js and nothing else: no service, no token, no new account.

```sh
npm run -s growth:report -- pages.csv --days 1                       # Markdown to stdout
npm run -s growth:report -- pages.csv --days 1 --json                # the same report as JSON
npm run -s growth:report -- pages.csv --days 1 --out reports/2026-12-05   # writes .md and .json
npm run -s growth:report -- --daily exports/                         # the latest 7 daily files
```

It replaces `scripts/growth-report.mjs`, which missed the facebook, bluesky, foundplay, reminder and question channels and described question signals as "~10%" sampled (the default rate is 1). Code: `scripts/growth-report.ts`, built on `scripts/analytics-readout.ts` and tested in `scripts/growth-report.test.ts`.

## Options

| Option | What it does |
|---|---|
| `<export>` | One export file: CSV, text or JSON (formats below). Optional when `--daily` is given. |
| `--days N` | How many days the export covers. Needed for the capacity projection. |
| `--daily <folder>` | One export per Eastern day, named `YYYY-MM-DD.csv` (or `.txt`/`.json`). Adds the daily table, D1/D7 cohorts and, with 14 consecutive days, trailing 7 vs prior 7. Without `<export>`, the report covers the latest seven files. |
| `--compare <prior export>` | A prior period of the same length: counts, rates and change side by side. |
| `--cohort beta\|s1\|qa` | Overrides the cohort. By default the cohort with the most events is read (s1 in production) and the report says so. If the chosen cohort is empty, it names the one that has rows. |
| `--min 30` | Below this denominator a rate is labelled "small sample" and never graded. |
| `--sample-rate R` | The `VITE_DIAGNOSTIC_SAMPLE` the export was collected at (default 1). |
| `--json`, `--out <base>` | JSON to stdout, or write `<base>.md` and `<base>.json`. |

Run it with `npm run -s`. Without `-s`, npm prints a banner on stdout and the JSON no longer parses.

## What it reports

Acquisition (root page views, other page rows such as the SEO pages, new and returning browsers, referral channels found in the paths, the daily table and trailing 7 vs prior 7), activation (new-browser home view to Play), starts and completions per mode, returning (return-start gap mix, D1 and D7), sharing (taps, outcomes, share actions per completion as a ratio), challenge arrivals and finishes per playable arrival, question-link conversion per slug, campaign performance per id (grouped as placement, SEO or legacy, with the placement and SEO ids that have no rows yet), errors (`failure/*`), capacity, and three to five recommendations.

Rules: a rate is suppressed under 10, shown with a 95% Wilson interval otherwise, and marked "small sample" under `--min`. A missing row prints "no row", never 0. Period changes in a rate are suppressed under 10, "directional only" under 200 per period, and only then get a rough two-proportion interval; nothing is called significant. Recommendations come from fixed rules (failures, capacity, too few starts, a funnel step whose whole interval is under its target with n of at least 30, a channel with 10 or more landings and no starts, missing campaign or daily data). They never conclude on a small sample.

`node --experimental-strip-types scripts/analytics-readout.ts <export>` is still the detailed funnel and scorecard. It takes the same `--cohort`, `--daily`, `--compare`, `--days` and `--json` options.

## Getting the export

All three routes are read-only and free on Hobby. Keep exports private: they hold aggregate counts only, but they are not for publishing. Archive one file per Eastern day (`YYYY-MM-DD.csv`), because the Hobby reporting window is one month and D7 and week-over-week need older days.

1. **Dashboard CSV (verified route, column names unverified).** Analytics, Production, pick one complete Eastern day, Pages panel, three-dot menu, Export as CSV. The export holds up to 250 entries. The report reads a plain `path,count` file as is and, for a CSV with a header and three or more columns, takes the path column (`Page`, `Path` or `requestPath`) and the page-views column (`Page Views`, `Pageviews`, then `Views`, then `Count`). Confirm the export's timezone and that it counts page views, not visitors. `#` comment lines are ignored.
2. **`vercel metrics` CLI (documented, not verified here).** Vercel's docs say Web Analytics metrics are available through `vercel metrics` without Observability Plus. The owner runs, with their own login: `vercel metrics vercel.analytics.page_view.count --group-by requestPath --query 'requestPath:/e/s1/*' --since 2026-12-04T05:00:00Z --until 2026-12-05T04:59:59Z --limit 200 --environment production --json > 2026-12-04.json`, plus a second query for `requestPath:/`. Explicit ISO bounds give an Eastern day (05:00Z in winter, 04:00Z in summer). The report reads a JSON array of rows, or `{ data: [...] }`, keyed `requestPath`/`path` and `pageviews`/`count`/`value`; the CLI's exact JSON shape was not verified, so check the first run by hand. For team-wide usage, `--all --group-by projectId`.
3. **REST aggregate (documented, not verified on Hobby).** `GET /v1/query/web-analytics/visits/aggregate`, `by=requestPath`, filter `environment eq 'production' and (requestPath eq '/' or startswith(requestPath, '/e/s1/'))`. `limit` is at most 100 and the rest is grouped under `Others`: split the query by prefix (core, `q/`, `campaign|referral`) and merge the files. The report refuses an `Others` row rather than undercount. The connected aggregate query was verified in an earlier sprint; it was not re-verified for V6.

Vercel has no custom events on Hobby, so the app's `/e/…` virtual page views remain the event scheme. Sources: [Using Web Analytics](https://vercel.com/docs/analytics/using-web-analytics) · [Web Analytics API](https://vercel.com/docs/analytics/web-analytics-api) · [vercel metrics](https://vercel.com/docs/cli/metrics) · [Limits and pricing](https://vercel.com/docs/analytics/limits-and-pricing)

## Example (reconstructed December 3–4 counts, not live data)

`npm run -s growth:report -- pages-dec3-4-reconstructed.csv --days 2` reads 84 s1 events: 26 root page views, 14 new-browser home views, 7 Play presses (50.0%, 95% CI 26.8–73.2, small sample), 11 daily starts and 9 completions (81.8%, 95% CI 52.3–94.9, small sample), 4 X landings. Its first recommendation is "Too few daily starts to judge conversion (11 < 30)".

## Referral event ceiling sensitivity

Existing measurement guide models 6.3 events per starter. A fully attributed completed game adds at most three referral events on its landing/start/finish. The following is a conservative sensitivity that adds three to the baseline even though some referral cost may already be included; 30 days, all starters attributed and finish, no other projects.

| Daily starters | Baseline views | Maximum extra referral views | Conservative total |
|---:|---:|---:|---:|
|100|18,900|9,000|27,900|
|250|47,250|22,500|69,750|
|500|94,500|45,000|139,500|
|1,000|189,000|90,000|279,000|

Vercel currently lists 50,000 events per Hobby team-month. The report does not generate analytics events. Production API receipt of a beta email referral landing and separate QA gameplay events was verified. The V5.7 referral journey still requires a post-deploy receipt check. [Web Analytics pricing](https://vercel.com/docs/analytics/limits-and-pricing)
