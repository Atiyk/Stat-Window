# QA evidence

## Growth V2 reliability (2026-12-04)

Base: integration head `321192c`. Manual hardware checks: `docs/DEVICE-CHECKLIST.md`.

**Flake fixed: `e2e/practice.spec.ts` "timed archive practice cannot resume or change an unfinished official daily"** (failed 3/10 on main). The test advanced the fixed clock a full day while the official daily's question 2 was still live, then reloaded. If the 100 ms shot-clock tick ran in between, it saw the deadline had passed and saved a timeout into the official run, and the later `toEqual(original)` failed. That is correct product behaviour (the deadline is `Date.now` based, so a tab whose clock passes it must time out), so the test was wrong, not the game. Adding a 300 ms pause at that point failed 3/3 every time. The test now leaves the page (`about:blank`) before moving the clock, and passes 3/3 even with the pause, and 30/30 without it (`--repeat-each=15`, desktop and mobile). Nothing else in `e2e/` jumps the clock on a page with a live timed question (the Survival spec does it on a finished results screen).

Full Chromium suite on the branch (`E2E_PORT=4286 npx playwright test -c playwright.local.config.ts --workers=2`, desktop + mobile), run twice in a row, the second across real midnight UTC: 584 passed, 216 skipped by design, 0 failed both times. No other flake showed up.

**Bundle.** `npm run build`: main chunk `index-*.js` 476.13 kB, gzip 147.68 kB (was 444.9 kB before this sprint). Most of the growth is `src/content/promo.ts` (34 question links), which App and Home import eagerly. A lazy split was built and measured, then reverted:

| Cold load, 390×844, 4× CPU, no cache | Baseline (eager) | Lazy split |
| --- | --- | --- |
| Eager JS (raw / gzip) | 476.1 / 147.7 kB | 445.6 / 139.8 kB (+ 31.6 / 8.3 kB chunk on `?q=` only) |
| Slow 3G, home: Play visible | 10.2 s | 10.1 s |
| Slow 3G, `/?q=biggest-blowout`: question visible | **8.0 s** | **10.1 s** |
| Fast 3G, home: Play visible | 3.6 s | 3.2 s |
| Fast 3G, `/?q=…`: question visible | **2.6 s** | **3.2 s** |
| CLS (all runs) | ≤ 0.0005 | ≤ 0.0005 |

The inventory chunk is only found after the main chunk runs, which adds a round trip to every question link, the path new visitors from social posts take. The CSP (`script-src 'self'`) rules out an inline conditional preload, and the home gains under 0.5 s. It also needed a change in `src/ui/Home.tsx`. So the split is not worth it now. A cheaper future win for both paths: today's day chunk is requested only after the main chunk runs (about 2.5 s of the Slow 3G home load).

**Loading sequence.** `index.html` requests the main JS and CSS in parallel. DM Sans (`font-display: swap`, 37 kB Latin woff2) arrives last and causes a 0.0005 layout shift, so there is nothing to fix there. A font preload would compete with the main chunk for bandwidth on slow links. The `vite:preloadError` reload (`src/main.tsx`) is unchanged. A stale-deploy simulation (the first request for the lazy Results chunk returns 404) still reached the results with no page error.

**In-app browsers and restricted storage (emulated Chrome, Pixel 7).** Four in-app user agents (Instagram iOS, TikTok Android, Facebook iOS, X Android) were each run three ways: storage working, `localStorage`/`sessionStorage` getters that throw `SecurityError`, and `setItem` throwing `QuotaExceededError`. Every run also had Web Share and the clipboard API removed. All 12 completed the same flow with no page errors: `/?q=` warm-up, lock, Play, five rounds, results, **Copy result** (the `execCommand` fallback copied), `/c?day=…` (normalised to `?day=…&via=card`), and a reload. `server/share.ts` classifies Instagram, TikTok, Facebook, Messenger, X, Snapchat, LinkedIn and Reddit in-app user agents, plus iOS Safari and Android Chrome, as people, so they all get the refresh into the game.

**Risk, not verifiable here:** where an in-app browser has no Web Share with files (typical of Instagram, TikTok and Facebook WebViews), **Save image** / **Save Story** use an `<a download>` on a blob URL, and the toast reports the image as saved without knowing whether it was. Many WebViews ignore such downloads. Device checklist C5 checks this.

Not run: real devices, real in-app browsers, WebKit (not available in the build container).

## Sprint 2026-12-02: One-tap sharing overhaul

Base: `main`. Design and behaviour: `docs/SHARING.md`. Evidence images: the project's `stat-window/share/{before,after,cards}` folder (not committed).

| Check | Result on the branch |
| --- | --- |
| `npm run build` (content check, api build + check incl. `api/share.js`, tsc, vite) | passes |
| `npx vitest run` | 774 passed, 31 skipped (new: `server/share.test.ts`, `src/share/share.test.ts`, `isPrimaryShare`) |
| `npx playwright test --project=desktop --project=mobile --trace off` | 545 passed, 201 skipped by design, 0 failed |
| `ANALYTICS_E2E=1` analytics spec (desktop) | 23 passed. The two referral privacy tests had failed on `main` too since launch day: they run on the real clock, and events now carry the `/e/s1/` season prefix. They now accept either cohort, with the privacy checks unchanged |
| `LAUNCH_E2E=1` launch spec | 30 passed |
| WebKit project | **not run**: the WebKit download is blocked from the build container |
| Server card | `api/share.js` run locally under Node with `@napi-rs/canvas`: crawler UAs get OG/Twitter tags, people get the refresh, invalid queries 302 to `/og.png`, non-canonical ones 301 |

Viewports covered by `e2e/share.spec.ts`: 320×568, 375×667, 390×844, 768×1024, 1440×900, 844×390. Share is on the first screen at all of them, with no sideways scroll and no axe violations.

Not covered:
- real iPhone or Android share sheets (Web Share with a file, cancel, Instagram Story)
- in-app browsers
- screen readers
- a Vercel preview deploy (rewrites, `Vary: User-Agent` cache split, native canvas loading)

Do one manual iPhone Safari pass before shipping.

### Independent critics

Three separate reviewer passes, none by the implementer:

| Pass | Score | Verdict |
| --- | --- | --- |
| 1 | 8.1 | conditional |
| 2 | 8.8 | conditional |
| 3 | 9.0 | conditional |

The gate is 9.3, so **the gate is not yet met**. Every code finding was fixed:

- true-width windows
- outlined 0-point hits
- lighter card chrome
- Story inside its safe zones
- `/500` everywhere
- 320 gate layout
- Survival experiment counts image shares
- funnel formulas
- `cv` card version
- fast-copy threshold
- no third-party brand in copy
- crawler regex no longer catches in-app browsers
- `story-cancelled`
- order-insensitive canonical check

What blocks 9.3, in the reviewer's words: the unverified iOS share sheet and the unverified Vercel deploy.

---

## Sprint 2026-11-16: Daily Five polish (PR #5)

Base: `main` at `c262b35` (PR #4 merged; its Vercel production status was green). Production could not be loaded from the build container (outbound access to vercel.app is blocked there), so the deployed site was checked through Vercel's GitHub status, not in a browser.

| Check | Result on the branch |
| --- | --- |
| `npm run content:check` | 13 slates, 65 questions; published days match the lock; 12 days of runway from 2026-11-16 |
| `npm run typecheck` | clean |
| `npm test` | 81 passed (scoring, dates, game, storage incl. old saves and visits, summaries, challenge links, content schema and lock, analytics event paths) |
| `npx playwright test --trace off` | 46 passed, 18 skipped by design (viewport sweep and axe run on desktop only; design study manual) |
| CI on the PR | green |

New browser coverage: challenge link opened in a second, clean browser after UTC midnight, with a refresh mid-run; a link for today; future, malformed and tampered links; a run in progress across midnight; share fallback with no share sheet and no clipboard; saved practice runs; layout at 320, 375, **390**, 768, **1024** and 1440 px including results and a challenge link; axe on challenge and results screens.

Not covered: physical phones and screen readers (VoiceOver/TalkBack) were not available; screen-reader behaviour is inferred from roles, labels and live regions checked by axe and the tests. One e2e test (midnight run, mobile project) timed out once under load; the cause was a missing wait for the first round, fixed, and it then passed in every later run.

### Independent critic

A separate reviewer with a veto checked the branch: verdict **ship after fixes**. All five findings were fixed:

| Finding | Fix |
| --- | --- |
| Major: existing players' saves had no visit record, so they would count as new browsers and inflate next-day returns | Visits are inferred from days already played (unit test) |
| Major: 2026-11-17 Serena note said "the most in the Open Era" (Djokovic has 24) | Now "the most by any woman in the Open Era"; answer and scale unchanged |
| Minor: racy midnight e2e test | Waits for the first round before playing |
| Minor: deleting a published day passed the lock; `content:lock --today` could unlock published days | Deleting fails the check; `content:lock` always uses the real date |
| Minor: event budget arithmetic in MEASUREMENT.md | Corrected |

---


What was checked before launch, how, and what is still known to be imperfect.

## Automated checks

| Check | Command | Result |
| --- | --- | --- |
| Content schema, sources and runway | `npm run content:check` | 13 days, 65 questions, every answer has a source URL and a quote or derivation; runway is above the 7-day warning |
| Types (strict) | `npm run typecheck` | clean |
| Unit tests | `npm test` | 60 passed in 7 files: scoring, daily UTC rules, game state machine, save store, summaries and share text, content schema, ruler labels |
| Browser tests | `npx playwright test` | 32 passed, 8 skipped by design (the viewport sweep and axe run once, on the desktop project) |
| CI | `.github/workflows/ci.yml` | runs all of the above on every push and pull request |

### What the browser tests cover

- **A full daily run** on desktop (1440×900) and a Pixel 7: five rounds scored exactly (expected total worked out by hand), saved, and a share text with no answers in it.
- **Refreshing mid-reveal** keeps the locked window and shows its result; a locked round can't be re-rolled.
- **UTC day rules**: everyone gets the same slate for the UTC date; a tab left open across midnight moves to the new puzzle (fake clock).
- **Practice** on an earlier day leaves the daily record alone.
- **Broken storage**: blocked localStorage still plays (with a note), and a corrupted save is set aside instead of crashing.
- **Input**: keyboard (arrows, Shift, Page keys, Home/End, Enter locks, brackets can't cross), typed numbers snap and clamp, mouse drag on brackets and the whole window, tap on the track, real touch events through CDP that never scroll the page, the full scale can't be locked, Skip, and reduced motion.
- **Layout at 320, 375, 768 and 1440 px** (phones at 720 px tall): no sideways scroll, sliders at least 44×44, the ruler fully on the first screen, the answer flag never on top of the verdict, **Next fully on screen after every reveal**, each new round opens at the top, clean console.
- **Accessibility**: axe (WCAG 2.0/2.1 A and AA) finds no serious or critical issues on the question, after the reveal, or in the help dialog. 200% text keeps the page usable with no sideways scroll.
- **Correction (2026-11-21 UI sweep, `docs/QA.md` claims above were wider than the tests).** The layout sweep ran phones at 720 px tall, so "the ruler fully on the first screen" was never checked at 320×568, where it failed (BUG-01). The 200% text check covered only the question at 375, and the results page did scroll sideways at 390 and 320 (BUG-08). Results opened about 200 px down at 320 (BUG-02). All three are now fixed and checked by `e2e/sweep.spec.ts`: 320×568 before and after the reveal, the results opening at the top with its heading focused, 200% text on the results at 390 and 320, and 720×450 (a 1440×900 laptop at 200% zoom, where the grips still sit under the docked button).

## Size

| Asset | Raw | Gzip |
| --- | --- | --- |
| App JS (React, game, zod/mini) | 279 kB | 87.6 kB |
| CSS | 21.4 kB | 5.6 kB |
| One day of questions (lazy) | about 2.6 kB | about 1.1 kB |
| Archivo variable font, Latin subset | 90 kB woff2 | n/a |

The day's questions load on their own, so adding days doesn't grow the first download.

## Independent critic

A separate agent with a veto reviewed the integrated build in a real browser at 320, 375, 768, 1024 and 1440 px, playing full runs and taking screenshots.

### Round 1: do not ship

3 critical and 4 major issues. All were fixed in `cb1bbd5`:

- Desktop layout after the reveal broke apart. It now runs question, full-width field, then the fact beside Next.
- The answer flag collided with the verdict. It now has its own lane above the ruler.
- At 320 px the ruler was below the fold on the first screen.
- The full, untouched ruler could be locked for a free hit. That's blocked now, and the button says "Pull the brackets in first".
- Help opened scrolled, with no diagram and a heavy shadow.
- The reveal started at the low end every time. It now starts from the far end and can be skipped.
- The copy for hits and for the day's verdict was flat.

### Round 2: ship after fixes

The critic confirmed every round 1 fix. It raised 1 new major and 7 minors, fixed in `de543dd` unless noted:

| Finding | Outcome |
| --- | --- |
| MAJOR: on phones, Next fell below the fold after every reveal | Fixed. The grip zone folds away once locked, the hint is removed, and on phones Next stays docked after the reveal. Browser tests now check it at every width. |
| Grip stems cut through tick labels | Fixed. Labels sit on a plate, so the stems pass behind them. |
| Some scales didn't label their low end (20–200 started at 50) | Fixed. The ends of a scale are labelled when no round value is near (unit tested). |
| "Worth 0" opens every round | Kept. The critic rated it acceptable, and starting from the full scale keeps the first move the player's own. |
| Skip looked disabled | Fixed with an outlined style. |
| At 320 the next round opened about 12 px scrolled | Fixed. Each new round scrolls to the top (tested). |
| Results stats looked like template boxes | Fixed. They're ruled ledger cells now. |
| Emoji share squares | Kept. Coloured squares are what players expect in a daily-game share; the critic didn't treat it as a blocker. |

The critic's sign-off condition was "ship after fixes"; every finding is now either fixed or deliberately kept for the reason given.

## Screenshots

`npx playwright test` writes them to `test-results/screens/`: question, reveal (full page and first screen) and results at 320, 375, 768 and 1440, plus 375 at 200% text. Representative ones are attached to the launch report.

## Known limitations

- **Stats live in one browser.** Streaks and history are saved in localStorage, with no accounts, so they don't follow a player to another device and clearing site data resets them. That's the price of no signup.
- **Content runway.** Daily slates are written and checked through 2027-01-27 (`content/days`). `npm run content:check` warns when fewer than 7 days remain; after the last day, players see that no new puzzle is published yet. `docs/CONTENT.md` describes publishing more.
- **Measurement runs only on production hostnames.** Events go to Vercel Web Analytics from the configured production hosts; previews, local runs and CI send nothing, and `VITE_ANALYTICS=off` turns it off (`docs/MEASUREMENT.md`).
- **A very wide window can be a hit worth 0.** That's the scoring rule working as designed (width counts against you), and Lock stays enabled for any window narrower than the full ruler. Since the 2026-11-21 UI sweep (BUG-03) the line above the ruler says "Worth 0 even if it's inside. Pull in further." before the lock, the reveal says "✓ Inside, but too wide to score. +0", and Help says in one line that nearly the whole ruler scores 0 too (`e2e/sweep.spec.ts`). Before that, the copy contradicted the enabled button and the reveal read "✓ Inside. +0".
- **EU/EEA/UK/CH completions log a 409 in the console.** The consent probe (`POST /api/scores` with no key or windows) is answered `409 consent-required` by the server, and browsers log every 4xx fetch as "Failed to load resource". It's harmless and can't be silenced from the client; the fix belongs in `server/api.ts` (answer `200 {"status":"consent-required"}`, which `src/lib/scores.ts` already handles). Left to the server owner (2026-11-21 UI sweep, BUG-06).
- **Brackets set before locking are not saved.** Reloading while adjusting brings the round back at the full scale (and the first-time hint, for a first-time player); only locked rounds are saved, which is what stops a refresh from re-rolling a result. Found in the 2026-11-21 UI sweep (BUG-12); not fixed.
- **Safari is covered by emulation only.** The `webkit-mobile` project (Playwright WebKit with iPhone 13 settings) runs in CI; it couldn't be run in the build container, and it is not a real iPhone.
- Gameplay uses visual feedback and vibration where the browser supports it.
- **One time zone for everyone.** The puzzle turns over at 12:00 AM Eastern (DST-aware), so everyone shares the same puzzle; the results screen shows that time in the player's local time.
