# Stat Window Growth & Distribution V2: release report

Branch `claude/growth-distribution-v2`. PR [#48](https://github.com/Atiyk/Stat-Window/pull/48) was merged by the owner on 2026-12-05 at `0242ff9`, before the critic fixes landed. Those fixes are in follow-up PR [#49](https://github.com/Atiyk/Stat-Window/pull/49) (critic PASS), which needs merging before Dec 8, 00:00 ET. Claude did not merge or deploy anything. This sprint does not show that conversion improved. That needs post-release data (section 5).

## 1. Executive summary

The sprint went after the loop that matters most at today's volume: someone sees a post or a friend's result, plays, and comes back.

- **Every copied result is now a working challenge.** Copy result and Share used to end with the bare text `statwindow.app`, which dropped the day, the score to beat and any attribution. The recipient landed on a generic home. They now end with the personalized `/c` link the product already had (it renders a score card in link previews and opens the friend's ledger). It carries a fixed share-method tag, so arrivals can be split by copy, share sheet, X or Copy link. This is the highest-leverage change: it costs nothing to run, and every finished game's main share action now feeds the referral loop.
- **Social posts can point at a playable question with its own preview.** There are 33 spoiler-safe `/q/<slug>` questions (was 7), each from a daily already played. Each has a 1200×630 preview card that shows the question and an empty range, never the answer. A small CLI (`npm run social`) gives the Content Studio the links, campaign URLs, preview metadata, hooks, tags, sources and a "related" question to use when a video gives the answer away.
- **Measurement you can act on.** Allow-listed campaign ids, per-question link counts, share-method arrivals, a growth scorecard with provisional targets and small-sample suppression, D1/D7 cohort reporting from daily exports, and an exact capacity model with a documented spike response. Sampling defaults are unchanged.
- **First-week legibility.** A "Your first week · Day N of 7" strip from real local history replaces a calendar week that showed new players' pre-start days as misses.
- **Search.** Four static, crawlable quiz pages built only from verified, already-played questions, each linked to its playable version. These supersede draft PR #43.
- **Reliability.** The long-standing `practice.spec.ts` flake was root-caused (the test moved the clock while a question was live). There is a 31-item owner device checklist, and social in-app browsers get an honest message when an image save may not have worked.

Why this approach: each change reuses existing infrastructure (the `/c` renderer, TeachingPlay, the referral session, the readout script, static pages). There are no new services, no new dependencies, no storage and $0 incremental cost. Every change can be reverted on its own.

## 2. Baseline assessment

| Journey | Baseline finding (code at `07eb72b`) |
|---|---|
| Friend shares a result | Copy result / Share text ended `statwindow.app` (`src/share/result-text.ts`). Recipients got today's generic home. A past-day share pointed at the wrong day. The personalized link was only behind secondary actions (Copy link, X). |
| Social post → `/q/<slug>` | The preview used the generic `og.png`. There were 7 questions. `utm_campaign` was forwarded but never counted. |
| New player, days 1 to 7 | The home showed a Monday-to-Sunday week, so a Thursday starter saw Mon to Wed as missed. After 7 straight days, day 8 read "3 of 7 games". |
| Search visitor | 7 utility pages in the sitemap and no topical content. PR #43 had been open since 11-28 with rules and arithmetic quizzes that never went through fact checks. |
| Measurement | Fixed channels only. No campaign grain, no scorecard, D1/D7 only as range approximations. |
| Reliability | Baseline Chromium e2e 572 passed, 0 failed. `practice.spec.ts` "cannot resume" was intermittent on main (3/10 in the prior sprint). |

Observed production counts for December 3–4 (owner-reported, very small sample): 14 new-browser home views and 7 new Play presses (50%, 95% CI 27–73%); 11 daily starts; 9 completions (82%, CI 52–95%); 9 results views; 2 clipboard shares; 4 X landings / 4 starts / 2 completions; 2 next-day starts. None of these rates is decision-grade. The reconstructed scorecard is in `growth-v2/scorecard-dec3-4.md` (project folder).

## 3. Implementation report

### A. Personalized sharing loop
- **Before:** `…\n\nBeat my score:\nstatwindow.app`
- **After** (format e2):
  ```
  Stat Window #18 🏀

  245 PTS · Top 18%
  🎯👌🧱🔥🧱

  Beat my score:
  https://www.statwindow.app/c?day=2026-12-02&vs=245&time=58213&v=2&r=84.61.0.100.0&g=HHhH3&m=copy
  ```
- Practice replays read "PTS · Practice" and link their own day. Untimed practice ends "Your turn:" with a day-only link.
- The native share sheet sends `{text}` only, so the link isn't pasted twice. If sharing falls back to a copy, it copies the `m=copy` text.
- `m` is one of `copy|share|x|link`. It is ignored by the challenge parser and left out of the card-image cache key. On arrival it is counted as `/e/challenge-open/…/m-*`.
- The full `https://` canonical host was kept because Discord and Instagram DMs only autolink URLs that start with a scheme, and it avoids a redirect hop. A shortener was rejected: new infrastructure for about 40 characters.
- A `/c` link with an unopenable day now goes to `/?day=…&via=card`, where the app explains, instead of silently to `/`.
- **Files:** `src/share/result-text.ts`, `src/share/model.ts`, `src/engine/challenge.ts`, `src/ui/Results.tsx`, `server/share.ts`, `src/lib/track.ts`, `src/App.tsx`, `docs/SHARING.md`, `docs/RESULTS-V2.md`.
- **Metric:** `challenge-open/*/card/m-copy` ÷ `share/daily/clipboard`, then `start/challenge` and `complete/challenge`.
- **Expected impact:** the largest lever on referral starts. Before, a copied result could only bring someone to a generic home.
- **Verified by:** unit tests and e2e for the exact copied text, the share payload, cancel, blocked clipboard, no Web Share, and past-day/untimed practice through to a clean recipient's gate.

### B. Social acquisition (`/q`)
- **Question cards:** `/q/<slug>/card.png?v=1`. Only allow-listed slugs are rendered, from a model that holds no answer. Non-canonical URLs get a 301. Unknown slugs, an exhausted render budget or a render failure get `/og.png`. Successful renders are cached immutable for a year. Files: `src/share/question-card.ts`, `server/question-card-render.ts`, `server/share.ts`, `vercel.json`.
- **Inventory:** 33 questions (`src/content/promo.ts`), each with hook, topics, players, teams and related, all copied verbatim from dailies played by 2026-12-03. Facts that would hint at a scheduled or Survival answer were left out (Wilt's 100, Kawhi 2019, Splash Brothers 678, Kobe's 81 charts, and others).
- **Studio:** `npm run social -- list | show | links | export --json | cards` (`scripts/social/`, `docs/SOCIAL-STUDIO.md`).
- **Landing fix:** on short phones (320×568) the sticky Lock bar covered the bracket grips before the first drag. It now stays in the page flow there.
- **Metric:** `/e/q/<slug>/{open,complete,start}`. Promo to daily start has a provisional target of 30%+.

### C. First-week progress
- `src/ui/FirstWeek.tsx`, `src/engine/weekly.ts`, `Home.tsx`, `Results.tsx`. Seven slots from the first official game, with best and average, built from verified local history only. There are no rewards and nothing new is stored.
- Day 7 says the record switches to calendar weeks. Day 8 hands over to the existing week glance and Weekly Scoreboard.
- Friend competitions were assessed and not built (`docs/GAMEPLAY-RETENTION-SPRINT.md`). Daily race links already cover head-to-head, and a weekly URL snapshot is self-reported and reveals skipped days.
- **Metric:** `return-start/daily/gap-1` and D1/D7 cohorts.

### D. Search
- `/nba-trivia.html` (hub), `/nba-finals-trivia.html`, `/nba-history-quiz.html`, `/basketball-stats-quiz.html`.
- Each page has an answer-first lede, questions with context, the answer inside a closed `<details>`, a Wikipedia CC BY-SA credit, a "Play it as a range" link to `/q`, a link to today's game, BreadcrumbList JSON-LD only, its own canonical/OG tags, and an entry in the sitemap and site nav.
- There is no thin playoff-only page: too few verified questions to support one.
- `e2e/seo-pages.spec.ts` checks canonicals, unique titles, parsable JSON-LD, live non-held slugs, and that no answer after the cutoff appears in public HTML.
- PR #43 is superseded. Its URLs, the `<details>` pattern and three warm-up items were reused, with credit in the commit.

### E. Analytics
- Campaigns: `src/lib/campaigns.ts`. 16 generic ids (for example `x-1`, `tiktok-1`, `creator-1`), capped at 24. Unknown or malformed ids count as `other`. Same puzzle-day session rules as referrals.
- Scorecard, `--daily` cohorts, `--sample-rate` and the capacity table: `scripts/analytics-readout.ts`, `docs/MEASUREMENT.md`.
- Privacy notice updated: campaign ids, question-link counts, share-method arrivals, and the diagnostics wording.

### F. Reliability
- `practice.spec.ts` root cause: the test moved the clock while a question was live, so the game correctly saved a timeout. Fixed by moving the clock with the tab parked at `about:blank`. 30/30 passes after the fix.
- Lazy-loading the promo inventory was built, measured and reverted. It made `/?q=` arrivals 0.6–2.1 s slower on throttled networks because the chunk is discovered late, and the home page gained nothing measurable.
- Main chunk: 444.9 kB → 477.1 kB (gzip 139.3 → 146.3 kB). Most of the increase is the 33-question inventory. Accepted for now (see backlog).

## 4. Visual evidence (project folder `growth-v2/`)
- **Question cards:** `previews/*.png`, plus `previews/phone-400px-sheet.png` at phone width.
- **`/q` landing:** `screens/q-{320x568,390x844,1440x900}-{first,revealed,full}.png`.
- **First week, before and after:** `screens/c-before-*` and `screens/c-after-*` (home and results after games 1, 2, 3 and 7 at 390 and 1440).
- **Search pages:** `screens/seo-*` (mobile and desktop, closed and with an answer open).
- **Critic's independent captures:** `critic/*` (home, `/q`, results with the link text and first-week strip, challenge landing, week-one home, search pages, cards, 200% text at 320 px).
- **Earlier baseline captures:** `growth-sprint/screens/` from the previous sprint.

## 5. Measurement plan

| Question | Metric | Read after | Act when |
|---|---|---|---|
| Do copied results bring players? | `challenge-open/*/m-copy` ÷ `share/daily/clipboard`; `complete/challenge` | 14 days, or 30 completions | Under 0.3 opens per copy: test a shorter text above the link. Over 1: put Copy result even further forward. |
| Do social questions convert? | `q/<slug>/start` ÷ `q/<slug>/open`, per slug and campaign | 50 opens for a slug | Under 20%: rework the post-reveal step. Retire slugs that underperform. |
| Activation | (home/play/new + warmup/home/play) ÷ home/view/new | 100 new views | Below 40% with the interval clear of it: revisit the home hero. |
| Completion | complete/daily ÷ start/daily | 100 starts | Below 80%: check per-question drop-off (sampled locks). |
| Retention | D1 and D7 from `--daily` exports | Mature cohorts with at least 50 new browsers each | D1 under 20%: invest in reminders and returning-home goals before acquisition. |
| Capacity | readout capacity section | Weekly | At 60% of the allowance set `VITE_DIAGNOSTIC_SAMPLE=0.25`, at 85% set 0, and redeploy through `main` (owner action). |

Limits: events are aggregate counts, not linked users. Browsers that have play counts off or send GPC/DNT are missing. D1/D7 are counted per browser (deleted storage, more than one device). Share actions are local actions, not deliveries. Series breaks this release: format e2, `m-*`, `campaign/*`, `q/*`, and the share row is now a ratio.

## 6. Independent review
- **Round 1 (critic, SHA `0242ff9`): CONDITIONAL**, no P0. Findings and fixes:
  - **P1, H-01:** the Dirk question prints Wilt's 28 free throws, which is the 2026-12-08 Q2 answer.
  - **P1, H-02:** the LeBron/Kyrie reveal prints 41, which is the 2026-12-28 Q1 answer.
  - **Fix for both:** `PROMO_HELD` keeps them off cards, crawler titles, Studio exports and search pages until after those days. A new test compares every promo's printed numbers with every upcoming answer on the same subjects. The 19 clashes it flagged as same number but different fact were each reviewed by hand. Both answers were already public on `main` (in-app guide, earlier dailies), so this PR shows less than `main` does.
  - **P2, H-03:** the share row is now a plain ratio of actions, not a proportion with an interval.
  - **P2, H-04:** the results stats fold no longer repeats the week during week one.
  - **P3, H-07:** the Willis Reed "27 minutes" question was dropped because two Wikipedia pages disagree.
  - **P3, H-10:** the share-sheet fallback now copies the copy-tagged link, and the privacy notice names share-method arrivals.
- **Re-check (critic, SHA `3181dcc`): PASS.** No P0, P1 or P2 open. Its two follow-ups were done in `1e9dc07`: the hub page count, and a regression test that the week glance returns after week one.
- **Ratings, round 1:** share loop 8, recipient landing 7, `/q` landing 7, question card 7, first week 7, SEO pages 6, analytics 6, reliability 8. The re-check raised the scores where fixes landed but kept them below 9, mainly because nothing has been tested on real devices or in real in-app browsers. On the brief's 9/10 bar, that gap is the honest blocker.
- **Open P3s:**
  - H-05: bundle size.
  - H-06: the chart-question card keeps a chart context line.
  - H-08: at 200% text on 320 px, the strip wraps and the Post on X / Copy link labels overlap (probably pre-existing).
  - H-09: the recipient's screen-reader text says "your window" for the friend's rounds (pre-existing).
  - N-02: the clash test waives per question and day.
- **Security:** no findings. The critic read the code itself because the security-review skill's sub-agents could not start.

## 7. Owner decisions
- **Made autonomously:**
  - Full `https` `/c` link instead of a shortener.
  - Hold, rather than replace, the two promo questions that clash with upcoming answers. Replacing a future question is an editorial change for the Question Factory.
  - Supersede PR #43 rather than merge it.
  - No playoff-only page.
  - Revert the lazy promo split.
  - No weekly friend-competition build.
  - Dropped the disputed Reed question.
- **Assumptions:** the owner-reported counts are the `s1` cohort; `www` stays canonical.
- **Deviations:** 4 search pages, not 5. 33 promo questions, not 40.
- **Deferred:** embeddable single questions, creator branding, referral-aware copy, lazy inventory with preload.
- **Needs you, time-sensitive:**
  - Replace or edit **2026-12-08 Q2** (Wilt's free-throw share; answer already public) before 00:00 ET on Dec 8.
  - Replace **2026-12-28 Q1** (LeBron/Kyrie 41) before Dec 27.
  - Also flagged by the editorial audit: the 2027-01-21 and 01-24 openers repeat answers players have already seen, and 01-04 is strongly hinted (`docs/EDITORIAL-SEQUENCING.md`).
  - The 2026-11-25 daily's Reed answer (27) conflicts with the 1970 Finals Wikipedia page. It stays published as-is: published answers are never rewritten.

## 8. Release readiness
- **Branch:** `claude/growth-distribution-v2`. #48 was merged at `0242ff9`. #49 carries `3181dcc` (critic PASS), `1e9dc07` (a copy fix and one test), this report and a merge of `main`.
- **Local tests on the integrated branch:**
  - Gates pass: `content:check`, `factory:check`, `content:publish:check`, `content:trivia:check`, `typecheck`, `api:check`, `brand:check`.
  - `vitest`: 1,025 passed, 31 skipped.
  - Playwright Chromium desktop + mobile: 616 passed, 0 failed.
  - Analytics e2e: 30 passed. Survival e2e: 31 passed. Launch e2e: 37 passed.
- **CI:** GitHub CI at `0242ff9` was all green, including **WebKit**. Results for the head are listed on the PR.
- **Known failure:** `e2e/launch.spec.ts:264` (midnight reload when the bundle disagrees with `launch.json`) fails intermittently under load. It failed 2 of 16 runs on unmodified `main` and 1 of 16 on this branch, so it is pre-existing. It is in the backlog.
- **Not tested:** physical iPhone or Android devices, real Instagram, TikTok or X in-app browsers, real link unfurls (iMessage, WhatsApp, Discord, X), and production analytics receipt. Run `docs/DEVICE-CHECKLIST.md` (31 checks) before a promoted distribution push, especially:
  - Copy result autolinking in iMessage and WhatsApp;
  - `/q` previews unfurling;
  - `/q` and `/c` links opened inside Instagram, TikTok and X.
- **Deploy:** merge PR #49 to `main`. The existing Vercel Git integration builds and deploys it. Then:
  - Check `/q/biggest-blowout/card.png?v=1` returns a PNG.
  - Run one `?qa=1` game to confirm analytics receipt.
  - Submit the sitemap in Search Console.
  - No env var changes are needed.
- **Rollback:** promote the previous production deployment in Vercel, or revert the merge commit. Nothing to migrate: saves are unchanged, and old `/c` links keep working both ways.

## 9. Backlog (ranked)

**Now**
1. Replace the 12-08 and 12-28 clashing questions (owner, Question Factory).
2. Run the device checklist.
3. Root-cause the `launch.spec.ts:264` flake.
4. Make the clash test waive per question and number (N-02), and include chart values.

**After about 2 weeks of data**
5. Tune the copied text if opens per copy are low.
6. Retire weak promo slugs and add the best ones as home warm-ups.
7. Load today's day chunk earlier (about 2.5 s on Slow 3G).
8. Fix the 200%-text strip and the share-shortcut overlap (H-08) and the recipient screen-reader wording (H-09).

**Wait for more players**
9. Creator-branded challenges.
10. Embeddable questions.
11. Weekly friend links.
12. A/B tests, only once arms can reach about 200 exposures.

## 10. Post-release recommendation
Hold a feature freeze of about two weeks after the deploy. During it, collect:
- copy-to-open and open-to-complete for challenge links;
- question-link open → start, per slug and campaign;
- new-player activation and completion, each with at least 100 in the denominator;
- the first mature D1 cohorts.

Spend the freeze on content (the time-sensitive replacements) and distribution, not features. The next product sprint should be chosen from whichever of those numbers is weakest.
