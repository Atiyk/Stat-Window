# Measurement

Use [the V5.3 launch measurement guide](V5.3-MEASUREMENT.md) for the 30-day readout and capacity model. Keep beta counts and official season counts in separate date ranges and path prefixes.

## What is wired

`src/lib/track.ts` sends a fixed set of events to **Vercel Web Analytics**, which the project's Hobby plan includes at no cost.

- **Why page views:** on Hobby, Vercel's custom events are not available ("Custom Events are available on Enterprise and Pro plans", [Vercel docs](https://vercel.com/docs/analytics/custom-events)). So each event is sent as a *virtual page view* on a path under `/e/…`, using the package's `pageview()` call. The counts appear in the dashboard's **Pages** list, one row per path.
- **Cost:** Hobby includes 50,000 events a month across all projects on the team. Both kinds of page view count. Vercel pauses analytics collection at the limit, with no Hobby overage charge. A finished daily sends 9 views unsampled and 16 at the default sample rate of 1, before attribution and shares; a share sends two (the tap and its outcome). Exact table under "Diagnostics sampling". [Vercel limits and pricing](https://vercel.com/docs/analytics/limits-and-pricing).
- **Production hosts only.** Events are sent from the configured public hostnames on the Vercel Production target. A local build can set `VITE_ANALYTICS=vercel` for the isolated analytics test with a stubbed script. Vercel Preview and Development targets send nothing. `VITE_ANALYTICS=off` switches collection off after a deployment.
- **Production hostnames (`VITE_ANALYTICS_HOSTS`).** Unset or empty uses `www.statwindow.app,statwindow.app,stat-window.vercel.app`. An optional build-time comma-separated list replaces these defaults. Matching is exact and case-insensitive. Entries with a scheme, port, path or wildcard are ignored. Keep the legacy host in the list while it serves the game. See `analyticsHosts()` in `src/lib/track.ts`.
- **Auto-tracking is off; the real page view is sent by hand.** The Vercel script remembers the last `path` passed to `pageview()` and reuses it for later automatic page views (read from `va.vercel-scripts.com/v1/script.debug.js`, v0.1.3, on 2026-11-16), so with auto-tracking on, a real visit could be filed under a stale `/e/…` path. `startAnalytics()` injects with `disableAutoTrack: true` and sends `pageview({ route: '/', path: '/' })` once per page load.
- **Counted once.** Starts and completions use local deduplication per browser, mode and puzzle day. First touch is also deduplicated for a sampled run. The browser prunes old entries after 14 days as it records new entries. A tab adopting saved rounds skips their lock events. Blocked storage limits deduplication to the current page load.
- **Round diagnostics.** Every new daily start with writable localStorage (from the December 2026 growth release; 10% before it) gets a sampled-start event, an optional sampled first touch and up to five sampled locks. The rate is `VITE_DIAGNOSTIC_SAMPLE` (0 to 1, default 1); see "Diagnostics sampling" below. An entry in the existing deduplication ledger keeps the assignment on reload. Use sampled counts for both sides of a diagnostic ratio, and never compare sampled counts across a rate change without dividing by the rate. Core visit, start, completion, streak, referral and share events are counted at full volume when play counts are enabled.
- **What has been proven, and what hasn't.** `npm run test:e2e:analytics` builds with `VITE_ANALYTICS=vercel`, stubs Vercel's script and checks the exact queue of page views the app hands it (funnel order, no duplicates after reloads, challenge vs daily, query string stripped, nothing at all under GPC/DNT). It does **not** prove Vercel receives them: that needs the production check in "Turning it on", step 4 (see "Production status").
- **Privacy:** no cookies or identifiers from us, no answers, no typed text, no scores beyond a 100-point band. Every path segment comes from the fixed list below. Real page-view URLs are stripped of their query string, so challenge links (`?day=…&vs=…`) are not collected. Full notice: `docs/PRIVACY.md`, served as `/privacy.html`.
- **Choices (from Phase 1, 2026-11-18).** "Privacy and your data" (results footer, and the help dialog) has an on/off switch for usage counts, stored in `stat-window:privacy:v1`. Browsers that send Global Privacy Control or Do Not Track start with it **off**; only an explicit tap in that dialog turns it on for that browser. The sink re-checks the choice before every event, so switching off stops the next event, not the next page load. Switching it on takes effect immediately (`resumeAnalytics()`): the script loads and one real page view is sent if the host allows analytics. When storage fails, the choice remains in memory for the session.
- **Cohorts.** Paths are prefixed so test and launch traffic never mix with the beta: `/e/qa/…` for any browser opened once with `?qa=1` (kept in `stat-window:qa`; use it for every manual production check), `/e/s1/…` once the formal launch is active (`docs/LAUNCH.md`). Unprefixed `/e/…` is the public beta.

### Production status (checked 2026-11-27)

| Check | Result |
|---|---|
| Web Analytics script | The branded and legacy production hosts both serve `/_vercel/insights/script.js`. |
| Dashboard configuration | `VITE_ANALYTICS_HOSTS` was absent. `VITE_ANALYTICS` was scoped to Production and contained `vercelvercel`. An unrecognized flag uses the hostname allow-list. |
| V5.3 production build (`1f80a4a`) | A clean `?qa=1` browser on www sent no analytics requests. Vercel returned HTTP 200 for the legacy host's QA start, completion and streak views. |
| V5.4 candidate | A QA browser loaded the candidate assets locally at the www origin and sent QA start, completion, streak and comparison-failure requests to Vercel's live www endpoint. Each returned HTTP 200. Verify receipt on the deployed build and in the dashboard after release. |

Treat branded traffic before the receipt check as missing measurement.

### Turning it on (owner, about two minutes)

1. Vercel dashboard → the `stat-window` project → **Analytics** → **Enable** Web Analytics (Hobby, free).
2. The production hostnames turn collection on. To switch it off, set `VITE_ANALYTICS=off` for Production before the next deploy.
3. Deploy the reviewed release through `main`.
4. Check receipt (about five minutes, from a normal browser window with no ad blocker and Do Not Track / GPC off):
   1. Open https://www.statwindow.app/?qa=1 in a dedicated test browser with DevTools → Network open, filter `view`.
   2. You should see a successful `POST …/view` for the page and each queued event. A normal daily sends start and completion, and some daily runs also send sampled round diagnostics.
   3. If you instead see a console line `[Vercel Web Analytics] Failed to load script`, step 1 or 3 is not done.
   4. Analytics → **Pages** should list `/e/qa/start/daily` and `/e/qa/complete/daily/{band}` within a few minutes. A QA visit still uses the team's allowance. The first real page view `/` has no season prefix and includes QA page loads.

Note on the Content-Security-Policy in `vercel.json` (`script-src 'self'`, `connect-src 'self'`): on Vercel the script and the endpoint are served from the site's own origin (`/_vercel/insights/…`), so the policy allows them. If step 4 shows a CSP error in the console instead, that assumption is wrong and the policy needs the endpoint added; report it rather than loosening the policy blind.

### Reading it (no dashboard to build)

Copy the Pages list for a date range (path and count per line, CSV or tab separated) into a file and run:

```bash
node --experimental-strip-types scripts/analytics-readout.ts pages.csv            # cohort auto-detected
npm run growth:report -- pages.csv --days 7                                      # the daily growth report
```

The readout picks the cohort with the most events (s1 in production) and says which one it read; `--cohort beta|s1|qa` overrides it, and an empty cohort names the one that has rows. `--json` prints the same data as JSON, `--compare <prior export>` (or `--daily <folder>` with 14 consecutive days) adds a period comparison. `docs/GROWTH-REPORTING.md` has the inputs and the full report. It prints the funnel below with the equation used for each line, and says "not enough data" for any rate whose denominator is under 30. With today's traffic, expect that for every line. It also prints the Survival rows and, once each arm has 200 exposures, the experiment's difference with a 95% interval.

Example beta export with synthetic counts (auto-detected as beta, since it has no season prefix).

```text
$ cat pages.csv
/e/start/daily,40
/e/first-touch/daily,38
/e/lock/daily/r1/hit,20
/e/lock/daily/r1/miss,16
/e/complete/daily/200-299,25
$ node --experimental-strip-types scripts/analytics-readout.ts pages.csv
| daily: first touch per start | 38 | 40 | 95.0% | first-touch/daily ÷ start/daily |
| daily: finished all five per round 1 lock | 25 | 36 | 69.4% | complete/daily/* ÷ lock/daily/r1/* |
…
```

Report small numbers as counts with an interval, not as rates: 7 of 10 is "somewhere between about 40% and 90%", not "70%".

## Event dictionary

`mode` is `daily` (today's official puzzle, or the player's own unfinished daily from yesterday), `practice` (an earlier day from the archive) or `challenge` (any run opened from a friend's same-puzzle link, including today's puzzle opened that way).

| Path | Fired when | Answers |
| --- | --- | --- |
| `/e/visit/new` | first time this browser opens the game (needs working localStorage) | new browsers |
| `/e/visit/return/gap-{1,2-6,7plus}[/day1,/day7]` | first open on a new Eastern puzzle day by a browser seen before. `gap` = days since its last visit. `/day1` or `/day7` is added when the browser's first visit was exactly 1 or 7 days earlier | next-day and day-7 returns |
| `/e/start/{mode}` | a fresh run opens (no rounds saved yet) | game starts |
| `/e/sample/start/daily` | start of a daily included in the diagnostic sample (`VITE_DIAGNOSTIC_SAMPLE`, default 1; 10% before December 2026) | denominator for sampled first touch and Q1 lock |
| `/e/sample/first-touch/daily` | first bracket move of the sampled daily's first round | first-screen understanding |
| `/e/sample/lock/daily/r{1-5}/{hit,miss}` | a round locks in the same sampled daily | drop-off and hit rate by question position |
| `/e/complete/{mode}/{0-99,…,400-500}` | round 5 locked | completion, score bands |
| `/e/streak/daily/{1,2-6,7plus}` | once per completed daily (round 5 locked on a run saved to the daily record, including today's puzzle opened from a friend's link; never practice). The number is the daily streak that completion leaves, counted from this browser's saved days and bucketed like `gap` | are players coming back day after day? |
| `/e/share/{mode}/{native,clipboard,failed,cancelled}` | share button result | share attempts |
| `/e/tap-share/{mode}/{file,text,copy}` | "Share my score" was tapped (one per tap, before any outcome). `file` = native sheet with the scorecard image, `text` = native sheet with text only, `copy` = desktop clipboard path | top of the share funnel. Completion = `share/{native,native-image,clipboard}` ÷ `tap-share/*`; cancel rate = `share/cancelled` ÷ `tap-share/{file,text}`. Leave the secondary methods (`x`, `native-story`, `story-saved`, `story-cancelled`, `link-copied`) out of the numerator: their buttons send no tap event |
| `/e/share/{mode}/{x,native-story,story-saved,story-cancelled,link-copied}` | "Post on X" opened the X composer in a new tab / the 1080×1920 Story image went to the native sheet / the Story (or desktop portrait) image was saved / the Story share sheet was dismissed / "Copy link" copied only the challenge link | which secondary shortcut is used. `x` is a composer opened, never a verified post |
| `/e/challenge-open/{today,past,future,invalid}[/with-score[/with-rounds]][/card][/m-{copy,share,x,link}]` | page opened with a `?day=` link; `/with-rounds` when it carried five valid round scores (friend race, link v2); `/card` when it arrived through a personalized `/c` link (the server adds `via=card`); `/m-*` names the share action that made the link (Copy result, share sheet, X, Copy link; from December 2026, `m` on `/c` links, fixed set, anything else omitted) | challenge links that worked, and how many came from the graphical card |
| `/e/share/{mode}/{native-image,image-saved}` | native PNG sharing resolved after a target was picked / "Save score card" started a download | did the share or download action begin? |
| `/e/failure/{game,comparison}` | a game load or render fails, or a score comparison returns unavailable | coarse availability signals |
| `/e/privacy/{scores-on,scores-off,deleted}` | a comparison choice or a deletion in the app | consent and deletion rates |
| `/e/remind/{ics,google}` | a calendar reminder link is tapped on any results screen (each tap) | how many players try to add a daily reminder |
| `/e/remind/open` | the page is opened from the reminder event's link (`?from=calendar`), once per browser and puzzle day (midnight-to-midnight New York time), before `/e/start/*`. The parameter is then removed from the address | opens the reminder caused |
| `/e/scouting/open/{home,results}` | the Scouting Report was opened from the home screen or a results screen (each open; a user action) | is the report worth keeping, and where is it found |
| `/e/weekly/open/{home,results,scouting}` | the Weekly Scoreboard was opened from that entry point | weekly engagement |
| `/e/weekly/share/{native,clipboard,failed,cancelled}` | the weekly scorecard share button result | does the weekly card get used? |
| `/e/weekly/share/{native-image,image-saved}` | native PNG sharing resolved after a target was picked / "Save image" started a download | did the share or download action begin? |
| `/e/practice/{expand,start}/home` | the home "Practice" disclosure was opened / a past game was started from it | practice discovery |
| `/e/tutorial/{start,skip,complete}` | the first-play tutorial was shown (per page load) / skipped before its lock / played through to its Play button (V5.2) | tutorial start and completion |
| `/e/home/view/{new,return}` | the pregame home for today's unstarted official daily was rendered, once per browser and puzzle day. `new` = this browser has not finished an official daily this season | **eligible home exposure**: the activation denominator. Unlike the raw `/` page view it excludes results revisits, practice, challenge links and question links, and QA browsers land under `/e/qa/` |
| `/e/home/play/{new,return}` | the home's "Play today's game" was pressed, once per browser and day | Play intent per exposure |
| `/e/warmup/{home,link}/{start,complete,play}` | first range change, answer revealed and “Play today’s game” pressed in the untimed question. Each count is once per browser, surface, question and day. | intro engagement and official-play intent |
| `/e/warmup/home/{open,skip}` | the homepage showed the playable intro or the player pressed “Skip to today’s game.” Skip also counts the established `home/play` path. | exposure and bypass for the V8 intro |
| `/e/warmup/link/{open,invalid,skip}` | a question link opened a published question / an unknown, malformed or retired slug (sent to today's game) / "Skip to today's game" pressed before answering (it opens today's home, so the home funnel follows) | question-link arrivals and broken links |
| `/e/results/{mode}` | a results screen was rendered for a finished run, once per run | results reached. Not the same moment as `complete/*`: a completion can be followed by a closed tab, and a finished day can be reopened |
| `/e/return-start/daily/{first,gap-1,gap-2-6,gap-7plus}` | an official daily for today started (once per browser and day), by days since this browser last finished an official daily | first official start vs next-day start vs return after missing days |
| `/e/campaign/{id,other}/{landing,start,complete}` | `landing`: a page load whose `utm_campaign` is on the allow-list in `src/lib/campaigns.ts` (anything else, including malformed tags, is `other`; a missing or blank tag sends nothing). `start`/`complete`: daily and challenge starts and finishes in the same tab and Eastern puzzle day, never practice (Growth V2) | which campaign brought arrivals that played. See "Campaigns and question links" |
| `/e/q/{slug}/{open,complete,start}` | a `/q/<slug>` question link (slug from the allow-list in `src/content/promo.ts`): opened / answer revealed (both deduplicated like `warmup/link/*`) / the first fresh official daily start in that page load, via Play or Skip then the home's Play (Growth V2) | per-question link engagement and question → daily start |
(V5.1 entries carry no scores, days, answers or counts: only the fixed words in braces.)

Survival and its experiment add the paths in `docs/SURVIVAL.md` ("Measurement"); they are only sent from a build with `VITE_SURVIVAL=on`, which production does not have.

### Diagnostics sampling

`VITE_DIAGNOSTIC_SAMPLE` (Production build variable, 0 to 1, default 1) is the share of new daily starts that send the sampled diagnostics. At launch traffic (under 10 starts a day) anything below 1 produced too little to read.

Capacity model (Vercel Hobby: 50,000 events a month per team, shared by every project on the team; collection pauses at the limit and Hobby is never billed). Counted from the code and pinned by `e2e/analytics.spec.ts` and `eventsPerGame()` in `scripts/analytics-readout.ts`:

| One finished official daily | Unsampled | Sampled (rate 1) |
|---|---|---|
| Browser that already saw the intro, Play on the home: `/`, `visit/new` (or `visit/return` on the day's first open), `home/view`, `home/play`, `start`, `return-start`, `complete`, `streak`, `results` | 9 | 16 (+ `sample/start`, `first-touch`, five `lock`) |
| First-time browser bypasses the home warm-up (`warmup/home/{open,skip}` in addition to the direct Play path) | 11 | 18 |
| First-time browser plays through the home warm-up (`warmup/home/{open,start,complete,play}` replaces `home/play`) | 12 | 19 |
| New browser through a `/q/<slug>` link (`warmup/link/{open,start,complete,play}` + `q/<slug>/{open,complete,start}`, no home view). The `/q` hop always sets `utm_source`, so add the referral +3 below (17 / 24) | 14 | 21 |
| Add for a tagged referral (`referral/<channel>/{landing,start,complete}`) | +3 | +3 |
| Add for a tagged campaign (`campaign/<id>/{landing,start,complete}`) | +3 | +3 |
| Add per share (`tap-share` + outcome) | +2 | +2 |
| Worst case: tagged question link with referral and campaign, one share | 22 | 29 |

Other loads: a first-time browser that leaves without touching the warm-up sends 4 (`/`, `visit/new`, `home/view`, `warmup/home/open`). A later load of the same screen that day sends 1 (`/`).

Monthly headroom at 50,000, with nothing else on the team: about 5,500 finished games unsampled (185 a day), 3,100 at rate 1 through the home (105 a day), 4,650 at rate 0.25 (155 a day), and 1,700 in the worst case above (57 a day). A launch post that brings 1,000 visitors in a day, a third of whom finish one tagged game, uses roughly 333 × 27 + 667 × 6 ≈ 13,000 events: a quarter of the month in one day.

**Spike response.** Run the readout with `--days N` (and `--sample-rate R` if the export was collected at a rate other than 1) after each week, and on any day a post takes off. It projects the month from the whole export, splits out the sampled diagnostics, and names the change:

- Under 60%: nothing to do.
- 60% or more (warning): the owner sets `VITE_DIAGNOSTIC_SAMPLE=0.25` for Production in the Vercel project settings and redeploys through `main` (an environment variable change needs a new build). Each sampled game then sends about 5 fewer views.
- 85% or more (urgent): set `VITE_DIAGNOSTIC_SAMPLE=0` and redeploy. Core funnel, retention, referral, campaign and question-link counts keep full volume; only round diagnostics stop.
- Still over: collection pauses at the limit for every project on the team until the month resets. `VITE_ANALYTICS=off` is the last resort, if another project on the team needs the allowance more.

Divide sampled counts by the rate when comparing periods, and note the date of any change. The default (1) is not changed by this plan.

### Metrics, and how to read them

| Metric | From | Early hypothesis to test |
| --- | --- | --- |
| Activation (new browsers) | (`home/play/new` + `warmup/home/play`) ÷ `home/view/new`, and `return-start/daily/first` ÷ `home/view/new`. The warm-up shows only to new browsers, and its Play starts the daily without a `home/play` | move toward 40–45% |
| Warm-up value | `warmup/home/start` ÷ `warmup/home/open`, `warmup/home/complete` ÷ `warmup/home/start`, and `warmup/home/play` ÷ `warmup/home/complete` | how many browsers try it, see the answer and press Play. Use a post-V8 export window for exposure ratios because V7 sent starts before the homepage exposure event existed. |
| Question-link conversion | `warmup/link/play` ÷ `warmup/link/open`; skips (`warmup/link/skip`) then show up as home views and Plays | any start is a signal at today's volume |
| Next-day official start | `return-start/daily/gap-1` per day, next to the previous day's completions | rising |
| First-screen understanding | `sample/first-touch/daily` ÷ `sample/start/daily` | > 90% |
| Daily completion | `complete/daily/*` ÷ `start/daily` | ≥ 75% |
| Round drop-off | `sample/lock/daily/r{n}` compared with the preceding sampled lock | no single round loses > 10% |
| Recorded share attempts | `share/daily/*` ÷ `complete/daily/*` | ≥ 10% |
| Challenge pull | `start/challenge` and `complete/challenge/*` ÷ shares | any is a signal |
| Next-day return | `visit/return/…/day1` on day N+1 ÷ `visit/new` on day N, from one export per Eastern day (`--daily`); see "Retention cohorts" | 25–35% |
| Streak mix | `streak/daily/2-6` + `streak/daily/7plus` ÷ `streak/daily/*` | rises week over week |
| Day-7 return | `visit/return/…/day7` on day N+7 ÷ `visit/new` on day N (`--daily`) | 10–20% |
| Reminder uptake | `remind/{ics,google}` ÷ `complete/*/*` | > 3% |
| Reminder pull | `remind/open` per day, next to `visit/return/gap-1` for the same day. A lower bound: blocked script, and players who see the alarm but open a bookmark, are missed | any is a signal |

The reminder events don't change the per-game budget above: taps are rare and the open replaces nothing a game sends. Next-day return before and after the reminder shipped is directional only, because the players who add one are already keen; a causal number needs an A/B arm (`/e/x/remind/{offer,control}/…`), which is not built.

## Growth scorecard (Growth V2)

`scripts/analytics-readout.ts` ends with a "Growth scorecard" table. Targets are provisional, set before there was traffic to calibrate them, and should be revisited after the first 300 new-browser home views.

| Metric | Measured as | Fallback (labelled estimated) | Provisional target |
|---|---|---|---|
| New-player activation | (`home/play/new` + `warmup/home/play`) ÷ `home/view/new` | none | 40–50% |
| First interaction among starters | `sample/first-touch/daily` ÷ `sample/start/daily` | ÷ `start/daily` when the sample-start row is missing (assumes rate 1) | 90%+ |
| Daily completion | `complete/daily/*` ÷ `start/daily` | none | 80%+ |
| Share actions per completion | `share/daily/{native,native-image,native-story,clipboard,link-copied,x,image-saved,story-saved}` ÷ `complete/daily/*` | none | 0.25+ per completion (a ratio of actions, not a share of players: one player can copy and also post, so no interval and values above 1 are valid) |
| D1 return | mature cohorts from `--daily` exports | `visit/return/*/day1` ÷ `visit/new` in one range | 25–35% |
| D7 return | mature cohorts from `--daily` exports | `visit/return/*/day7` ÷ `visit/new` in one range | 10–20% |
| Question link to daily start | `q/*/start` ÷ `q/*/open` | `warmup/link/play` ÷ `warmup/link/open` (a Play press, not a start) | 30%+ |

Rules: a denominator under 10 is suppressed (counts only); under `--min` (30) the rate shows a 95% Wilson interval but is not graded; at 30 or more the *interval* is compared with the target ("meets" only when the whole interval clears it, "below" only when the whole interval is under it, otherwise "inconclusive"). A downstream count above its denominator is a data quality warning. A missing row is not a zero: a denominator with no rows reads "not supplied", and a numerator with no rows is not graded. Share actions are local actions (a sheet closed with a target, a copy, a composer opened), never deliveries or referrals; the row is a plain ratio graded on its point estimate.

The rest of the readout covers the full funnel in order: new-browser home views, Play presses, daily starts, sampled first touch, sampled round 1 lock and each later round, completion, results views, share taps against share outcomes, challenge arrivals (every distinct `challenge-open` path is listed, so a future bounded marker on `/c` links appears without a readout change), challenge starts and finishes, question links per slug, and campaigns per id.

## Retention cohorts

Existing signals: `visit/return/gap-{1,2-6,7plus}` (first open on a new day, by days since the last visit), `/day1` and `/day7` suffixes (first visit exactly 1 or 7 Eastern days earlier), and `return-start/daily/{first,gap-*}` (official starts by days since the browser last finished one).

Defensible cohort readout: export the Pages list once per Eastern puzzle day, name each file `YYYY-MM-DD….csv`, put them in one folder and run `--daily <folder>`. For cohort day N:

- **D1** = `visit/return/*/day1` in the N+1 export ÷ `visit/new` in the N export. **D7** likewise with N+7.
- A cohort is **mature** only when the N+1 (or N+7) export is present; immature cohorts are listed but left out of the pooled rate.
- **Next-day restart** = `return-start/daily/gap-1` on N+1 ÷ `streak/daily/*` on N (browsers that finished an official daily on N and started the next one). This is play retention among finishers, not a new-player rate.
- Pooled rates get the same suppression and intervals as the scorecard.

Caveats, all of which bias D1/D7 down unless noted: clearing site data or private windows turn a returning browser into a new one; one person on two devices is two browsers (and can look like a non-return on the first); a second tab the same day sends no second `visit/return`; play counts switched off (or GPC/DNT) hide both the arrival and the return, and switching them on later can count a return without its arrival (bias up); days are Eastern puzzle days, so the dashboard export must be set to the same boundaries (see `docs/GROWTH-REPORTING.md`); events lost to ad blockers, closed tabs or a paused allowance are missing on either side. A one-range export cannot do this pairing: the scorecard's single-export D1/D7 is labelled estimated because new browsers on the last day of the range cannot yet have returned (bias down) while returns on the first day belong to arrivals before the range (bias up).

## What these numbers are not

- **Browsers, not people.** One person on a phone and a laptop is two browsers. Clearing site data makes a returning player look new. Private windows always look new.
- **A share is an attempt, not a delivery.** `native` means the share sheet was opened and the player picked a target; whether they sent it is not observable. `clipboard` means it was copied, not pasted. Pasted links that are never opened are invisible.
- **Challenge opens are link opens, not verified new players.** `/e/challenge-open/*` counts any visit with a `?day=` link, including the sender re-opening their own.
- **Round loss is approximate.** Count sampled locks over a window that allows players to resume. A lock can follow its start on a different analytics date. A closed tab can lose queued views.
- **Counts can be blocked or faked.** Ad blockers block Vercel's script; anyone can call the endpoint. Treat everything as directional. Nothing here is a leaderboard or a verified competition.
- With little traffic, report raw counts and ranges. Don't call a difference a win until both arms have enough completed games for the gap to be bigger than the noise.

## Experiments (once real events are flowing; not built yet)

Every player gets the same five questions on a given day, whatever their arm. Only presentation changes.

1. **First-round wording or reveal presentation.** Primary: Q1 → all-five completion. Guardrail: no new accessibility failures, no slower first paint.
2. **Share copy and challenge framing.** Primary: challenge starts per share attempt. Guardrail: the share text never contains an answer (unit-tested).
3. **Next-day teaser** from existing, non-secret metadata (for example the sports on tomorrow's slate, never questions or answers). Primary: next-day return. Guardrail: no countdown pressure, no future answers.

To run one: assign an arm per browser at random, store it in localStorage, add the arm as a path segment (`/e/x/{test}/{arm}/…`), and compare counts. Not built in this sprint because there is no traffic to measure it with yet.

## Monetization hypotheses (do not build until retention is proven)

The daily game stays free, with no ads in the play area and nothing that buys points.
1. **Archive pass:** past puzzles beyond the last 7 days, plus themed packs. Validate with `/e/start/practice` among returning browsers first.
2. **Private leagues:** a code that groups friends' daily scores. Needs a backend and anti-cheat (server-side slates).
3. **Sponsored themed weeks**, editorially separate from scoring.

Before any paid feature on Vercel, check whether the plan's terms allow commercial use; it may require a paid plan, which conflicts with the $0 constraint today.

## NBA calendar checks (from 2026-11-18)
Use sampled hit rates to evaluate the overall difficulty curve first. Review individual days only when each question position has enough sampled locks. Treat consistently inverted round difficulty as a prompt to inspect future and reserve facts in `data/nba` and preserve published slates.

## Referral attribution (distribution update)

Recognized UTM sources or exact allowlisted referrer hosts become a fixed coarse channel using `src/lib/referral.ts`. A recognized tag takes priority and an unknown explicit tag or unknown external arrival clears prior attribution. With play counts on, the fixed channel and its Eastern puzzle date live in the browser tab's session storage under a fixed cohort key. Reloads, browser history restores and untagged internal navigation can restore same-day attribution without repeating the landing. A fresh visit can replace the channel. An untagged direct visit in the same tab can inherit that day's channel. The next puzzle day and a different season or QA cohort do not inherit it. Opt-out clears the channel and queued views are checked again at send time. Blocked storage permits fresh page-load attribution and loses continuity when the page closes or reloads.

Recognized arrivals send `/e/referral/{channel}/landing`. Daily and challenge starts and finishes send `/e/referral/{channel}/start` and `/e/referral/{channel}/complete` under existing consent and once-per-run checks. Practice is excluded. The channel is the tab's last recognized arrival on that Eastern day. A new arrival before resuming a game can change its credited channel. These counts describe aggregate events without individual joins. No raw campaign text, raw URL or identifier is added to referral events. The page's HTTP referrer policy sends only the app origin. When there is an external referrer, we drop the provider's first generic page view attempt and send it once without the referrer.

December 2026 additions: `facebook`, `bluesky`, `foundplay`, `reminder` (the calendar event's own `?from=calendar` link, or `utm_source=calendar`) and `question` (a `/q/<slug>` link with no other source). Exact link-shim hosts are recognised (`l.instagram.com`, `m.facebook.com`, `l.facebook.com`, `lm.facebook.com`, `m.youtube.com`, `m.tiktok.com`, `bsky.app`, `foundplay.io`). Instagram, TikTok and Facebook in-app browsers often send no referrer; when there is neither a tag nor a referrer, a few unambiguous user-agent tokens map to the same fixed channel (`video` or `facebook`). The user agent itself is never stored or sent. Question links carry attribution across the server's refresh: explicit `utm_*` tags are forwarded, otherwise the inbound referrer's fixed channel becomes `utm_source`.

Use `https://www.statwindow.app/?utm_source=reddit&utm_medium=social&utm_campaign=organic` (or a specific campaign id, below), replacing reddit with x, threads, playlin, alldle, directory, email, creator, groupchat, embed, google, bing, tiktok, youtube, instagram, producthunt or hackernews as appropriate. Compare landing, start and complete counts by channel and season; do not infer causal attribution or a unique-player conversion rate. Test with `?qa=1&utm_source=reddit` in an isolated browser and check `/e/qa/referral/reddit/landing`, start and complete receipt. Test opt-out and GPC/DNT, unknown tags, and direct visits. Production Web Analytics has recorded a beta email referral landing and separate QA gameplay events. Provider receipt of the V5.7 candidate referral journey still requires a post-deploy check.

## Campaigns and question links (Growth V2)

**Campaigns.** `utm_campaign` is read against the allow-list `CAMPAIGNS` in `src/lib/campaigns.ts` (seeded with generic ids: `organic`, `x-launch`, `x-1`, `reddit-nba`, `reddit-1`, `threads-1`, `bluesky-1`, `tiktok-1`, `instagram-1`, `youtube-1`, `creator-1`, `creator-2`, `discord-1`, `groupchat-1`, `directory-1`, `newsletter-1`), plus, since V6, fixed platform-by-placement ids seeded once so a post never needs a code edit (`ig-bio`, `ig-story`, `tt-bio`, `yt-short`, `x-post`, `x-reply`, `threads-post`, `bsky-post`, `reddit-post`, `reddit-comment`, `dm`; the Social Studio's `--placement <id>` sets the matching `utm_source` and `utm_campaign`) and one id per static SEO page (`seo-nba-trivia`, `seo-finals`, `seo-history`, `seo-stats`, `seo-how-to-play`). Per-post identity is the question slug (`/e/q/<slug>/…`), never a per-post campaign id; keep any post-to-slug log outside the repo. An id on the list is sent as is; any other value, malformed or not, is sent as `other`, so a typed or hostile tag can never create a path. A missing or blank tag sends nothing. The list is capped at 32 ids (unit-tested; all 32 are used), so campaign paths are at most 33 × 3 = 99 per cohort prefix. Raising the cap again needs a reason and a path-budget check. The cap is full (V6 F-11): to add an id, retire an unused one first (check its `campaign/<id>/landing` count over the last 30 days is zero), in the same commit. Never put a person's handle or other personal data in an id; to use a new id, add it to the list and redeploy before posting the link, or its arrivals count as `other`.

The tab keeps the campaign for the rest of the Eastern puzzle day in session storage (`stat-window:campaign:<cohort>`), with the referral rules: reloads, history restores, untagged internal navigation and the `/q` hop (which forwards `utm_*`) keep it; a new tagged arrival replaces it; a new `utm_source` without a campaign, an external arrival, a new day, another cohort, or play counts switched off clear it. Example link: `https://www.statwindow.app/q/biggest-blowout?utm_source=x&utm_campaign=x-launch`. Read it as `campaign/<id>/start` ÷ `campaign/<id>/landing` per id; it counts events, not people.

**Question links.** `/e/q/<slug>/{open,complete,start}` adds a per-question breakdown next to the aggregate `warmup/link/*` series (which is unchanged). The slug comes only from `promoBySlug`, so only allow-listed slugs (about 25–40 after the Growth V2 inventory) can appear: at most 40 × 3 = 120 paths per cohort. `start` is the conversion: the first fresh official daily start in the same page load after the link opened, whether through the warm-up's Play or Skip then the home's Play; it is sent once and then forgotten. A completed or already-started daily sends no `start`. `play` is deliberately not split per slug: it is almost always followed by `start`, so it would add volume without information. Per-slug volume: up to 3 extra events per question-link journey.

### SEO page views

The five static guide pages (the four quiz pages and how-to-play) load `public/seo-count.js`, a same-origin module allowed by the CSP (`script-src 'self'`, `connect-src 'self'`). It follows the app's gating: exact production hosts only (`PRODUCTION_HOSTS`), off under GPC/DNT unless the in-app switch is on, off when the stored choice (`stat-window:privacy:v1`) is off, `/e/qa/` for QA browsers. It loads `/_vercel/insights/script.js` with automatic page views off, strips the query in `beforeSend`, drops the first referrer-bearing attempt as the app does, and sends one virtual page view:

| Path | Fired when |
| --- | --- |
| `/e/s1/seo/{nba-trivia,finals,history,stats,how-to-play}/view` | a guide page is opened (each load, reloads included) |

Pages come from a fixed allow-list, so this adds 5 paths per cohort prefix. Capacity: one event per guide-page view, against the 50,000-a-month Hobby pool; at about 10 guide views a day that is about 300 a month. Read the funnel per page as `seo/<page>/view` → `campaign/seo-<page>/landing` (clicks into the app, tagged `utm_campaign=seo-nba-trivia`, `seo-finals`, `seo-history`, `seo-stats`, `seo-how-to-play`) → `campaign/seo-<page>/start`. The cohort is the constant `SEO_COHORT` in the script; `src/lib/seo-count.test.ts` fails when the app's season changes and it needs updating. Production receipt of these views is not yet verified.

**Kill switch divergence (V6 F-09).** `seo-count.js` is a static file, so the build-time `VITE_ANALYTICS=off` switch does **not** reach it: setting it stops the app's events but guide-page views keep counting. Only the exact production hosts send (localhost, previews and other hosts never do), so this matters only when collection must stop on production. To stop it, set `SEO_HOSTS = []` in `public/seo-count.js` in the same deploy that sets `VITE_ANALYTICS=off`, and restore both together.

## V7 events (contract: docs/V7-SPRINT.md 4.1)

New paths only; every V6 series continues unchanged. **Series breaks:** none renamed. `share` gains the `question` mode, so `/e/share/<mode>/<method>` totals from the V7 deploy date include question shares; compare daily-share series by mode, not in total. The rematch and race series start at zero on the deploy date: do not read them as growth.

| Path | Trigger | Dedup | Denominator | Kind |
| --- | --- | --- | --- | --- |
| `/e/q/<slug>/share` | a share action on a question result | once per browser, slug, day | `/e/q/<slug>/complete` | intent |
| `/e/share/question/<method>` | the share UI's outcome for that action | per action | `/e/q/<slug>/share` | outcome of the UI, never proof of a post |
| `/e/q/<slug>/vs-open` | `/q/<slug>` opened with a valid `s=` | once per browser, slug, day | `/e/q/<slug>/open` | arrival |
| `/e/q/<slug>/vs-complete` | that recipient revealed the answer | once per browser, slug, day | `vs-open` | outcome |
| `/e/q/<slug>/vs-start` | that recipient started today's daily from the page | once per page | `vs-open` | outcome |
| `/e/race/<won\|lost\|tie>` | friend challenge finished against a claimed score | once per browser and run | challenge completions | outcome vs an unverified claim |
| `/e/rematch/send` | rematch or reply share attempted | once per browser, step, day | race_end total | intent |
| `/e/rematch/open`, `/complete` | rematch link arrived / that game finished | once per browser, step, day | `send` (open), `open` (complete) | arrival, outcome |
| `/e/final/<friend\|best\|tier>/<made\|missed>`, `/e/final/none` | Q5 resolved in an official or challenge run | once per run | completed runs | outcome |
| `/e/archive/<open\|start\|complete>/<home\|results\|link>` | archive opened, past game started, finished | once per browser, step, day | `open` (start), `start` (complete) | funnel |
| `/e/failure/share-image` | the share image could not be produced when needed | once per page | results views | reliability |

**Capacity.** At most 35 slugs × 4 question steps = 140 paths, plus 3 + 3 + 7 + 9 + 1 = 23 fixed paths, per cohort prefix. Events per completed daily rise by at most about 3 (final, race or rematch, one share), so at 300 completions a day V7 adds roughly 900 events a day against the 50,000-a-month Hobby pool: check the usage page a week after release, and drop `/e/final/*` first if the pool runs short.

**Privacy.** No identifiers, scores, answers, tokens or free text in any path. The `rv` token and the `s` claim are never sent (checked by `e2e/inapp-v7.spec.ts`).

### Post-release plan (V7)

Read nothing before the minimum sample; until then report counts only, never rates. Thresholds are decision rules set before the data, not targets.

| Question | Minimum before reading | Keep if | Revisit if |
| --- | --- | --- | --- |
| Do question-challenge links pull recipients in? | 50 `/q` arrivals with a claim (`vs-open`) | `vs-complete / vs-open` ≥ 50% and `vs-start / vs-open` ≥ 10% | `vs-complete` < 30%: the claim framing is not motivating |
| Does home convert eligible visitors? | 100 eligible home visitors (`/e/home/view/{new,return}`) | `home/play / home/view` within 3 points of the V6 rate or better | more than 5 points below V6 |
| Do rematches create return play? | 100 completed dailies with a friend challenge | `rematch/open / rematch/send` ≥ 25% | below 10% after 100 sends |
| Do V7 players come back? | a mature cohort: first game at least 8 days before reading, 100+ players | D1 and D7 not below the V6 cohort's by more than the CI overlap | both lower with non-overlapping 95% CIs |
| Does share-image failure stay rare? | 100 results views | `/e/failure/share-image` < 1% of results views | ≥ 2%: file a device bug with the in-app UA mix |

Report every rate with its count and a 95% CI (`npm run -s growth:report`), whole percents under n=100.
