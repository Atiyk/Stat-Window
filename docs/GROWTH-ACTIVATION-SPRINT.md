# Growth, activation and retention sprint (December 2026)

Release report for branch `claude/growth-activation`. Status: **draft PR, not merged, not deployed.** Nothing here has been shown to improve real-world conversion. That needs post-release data (see "Measurement plan").

## 1. Executive summary

This release targets the step where most visitors drop: going from the home page to the first question (about 25% of measured visitors, 22 of 89).

- **Home page.** A new visitor now gets:
  - a plain offer: "Five NBA questions. 500 points on the line.";
  - one primary button, "Play today's game";
  - the rules in one sentence;
  - an optional, untimed warm-up below the button, on a real, verified question.

  The warm-up's own Play starts today's daily straight away, because that press is the deliberate start. Returning players get a shorter home: yesterday's score and their real streak goal.
- **Standalone question links.** `/q/<slug>` opens one published question for social posts and creators. Crawlers get a preview card without the answer, and attribution survives the redirect. After the reveal there is one way on, today's game, plus a quiet "Skip to today's game". Nothing is saved.
- **Activation analytics.** New events: home exposure (new vs returning), Play, warm-up, question links, results viewed, and starts after a gap.
  - The diagnostics sample is now configurable. It defaults to 100% while volume is tiny.
  - The readout warns when projected volume reaches 60% of the Vercel Hobby allowance.
- **First game and postgame.**
  - A first-ever official game shows a one-line coach on Q1 ("Tighter scores more. A miss scores zero.").
  - Results add one evidence-based tip and a "Tomorrow's game opens in …" line with a real return goal and a "Get a reminder" link.
- **Performance.** Results and Scouting are now lazy-loaded. The main chunk dropped from 502.5 kB to 444.9 kB (157.4 to 139.3 kB gzip), and Vite's over-500 kB warning is gone.

## 2. Baseline and PR #44 / #45 compatibility

- Started from `c2f079f`, the head of PR #46 (Results V2 onto `main`). PR #45's code had not reached `main` at the time.
- Rebased onto `main` at `3985628` once PR #46 merged. That includes `e2eaba9`, the owner-delegated Results V2 calls (archetype emoji 👟/🌟, archetype on cards).
- The rebase had no conflicts. `api/share.js` was rebuilt and `npm run api:check` passes.
- These are unchanged:
  - format E copied text;
  - the tiers, archetypes and their emoji;
  - Copy result as the primary action;
  - the share renderer and cards;
  - `/c` links and `/c/card.png`;
  - the 100-game percentile gate;
  - "Top X%" only in the top half;
  - practice copies reading "PTS · Practice";
  - spoiler safety.

  The only results-screen additions are one tip line and one "tomorrow" line under the Window Log.
- Also unchanged: published questions and answers, scoring, the 24-second timer, game numbering, launch date and save format. No new dependencies and no new services.

## 3. Initial funnel and UX findings

| Journey | Main friction found (in the baseline build, local, 390×844 and 1440×900) |
|---|---|
| New visitor | The headline "How well do you know ball?" says nothing about the game. The wide/tight demo explains scoring, but in the abstract. The visitor learns the game by reading, not by trying it. "Play Game 6" assumes they know what a "Game 6" is. |
| Returning player | The home was the same as for a new visitor. Yesterday's score was there, but there was no goal for today. |
| Shared challenge | Already strong after PR #44 (gate names the friend's score and the day). No change made. |
| Social post arrival | Every post led to the generic home. The question that got someone's attention was gone on arrival. |
| Low score | Results gave the score, tier and Window Log, but no hint at why. 10 of 17 games scored under 200. |
| Already played today | Results were fine, but there was no visible reason or moment to return tomorrow. |

Analytics gaps: no eligible-exposure denominator (raw `/` includes QA and reloads), no Play-pressed event, only a 10% diagnostics sample (about one sampled game a day), and no "came back after N days" measure.

Competitors were reviewed from my working knowledge of their public designs; no live comparison sessions were run. They were Wordle, Connections, Immaculate Grid, Poeltl, HoopGrids, Framed and Playlin. The ones that convert cold traffic lead with the game itself (Wordle's grid, Immaculate Grid's board) and make starting a single tap. The ones with an unfamiliar mechanic teach it by letting you play, not with a picture of it.

## 4. Homepage concepts and the choice

| Concept | Verdict |
|---|---|
| A. Competitive proposition ("Think you know ball? 500 points up for grabs") | Strong hook, but it still explains the range mechanic in words. Kept its clarity in the H1, without the "know ball" line. |
| B. Question-led hero, static | Shows a real question, but a static question you can't answer is a tease that adds reading. |
| C. Inline, untimed warm-up on a real question | **Chosen**, combined with A's offer above it. People learn the mechanic by doing it once (drag, lock, reveal). It reuses TeachingPlay, the Ruler and the real scoring, so it costs little and stays consistent. |

All three were sketched against the real build. I did not build three shippable variants, and there is no A/B test, as the brief asked.

The warm-up sits **below** Play on phones and **beside** it on wide screens. Play is the first action on every viewport, and returning players never see the warm-up.

## 5. Before and after screenshots

All from local production builds in Chrome (the production site and Playwright browser downloads are blocked from this container). Files are in the project folder under `growth-sprint/screens/`:

- Before: `before-{320x568,375x667,390x844,390x844-full,430x932,768x1024,1440x900,844x390}.png` and `before-390-q1.png`.
- After, new visitor: `after-home-new-*` at the same sizes.
- After, other screens:
  - question link: `after-q-{320x568,390x844,1440x900}`
  - first-game Q1 coach: `after-q1-coach-390x844`
  - results: `after-results-390x844-full`
  - 200% text at 320 px: `after-ov200`

Play is fully on screen at every required size, including 320×568 and both short landscapes (844×390, 932×430). Checked by script: the bottom of Play sits at 300 to 620 px depending on size, and no size scrolls sideways, at 100% or at 200% text.

## 6. Journeys as built

- **New visitor:** home → "Play today's game" → Q1 with the clock running, and the coach line until the first move. Or: home → warm-up (drag, "Lock it in", reveal, one line on how it went, "Today's game: five new NBA questions, 24 seconds each.") → "Play today's game" → Q1. The warm-up never saves, never starts a clock and never counts.
- **Returning player:** home shows "Today's five is ready.", "Yesterday: X / 500. Beat it today." and "N days in a row. Play today to make it N+1." (only when real). Then Play. There is no warm-up.
- **Already played today:** the results screen, as before. A warm-up's or link's Play reads "See today's result".
- **Question link:** `/q/biggest-blowout` → the question as the page H1 ("Stat Window · One NBA question · No timer") → answer and reveal → "Play today's game" starts the daily. "Skip to today's game" opens today's **home**: the brief says the clock must never start unexpectedly, and a "Skip" press is not a start.

## 7. Standalone question acquisition flow

- **Content.** Questions live in `src/content/promo.ts`, which maps a slug to a teaching example. The live slugs are:
  - `warriors-2016-wins` (also the home warm-up)
  - `kobe-record-threes`
  - `biggest-blowout`
  - `lebron-kyrie-game-5`
  - `magic-rookie-finals`
  - `dirk-perfect-free-throws`
  - `celtics-2024-wins`
- **Verification.** Every figure comes from a verified fact already played as a public beta daily on or before `TEACHING_PLAYED_BY`. `scripts/nba/teaching.test.ts` enforces this, plus unique slugs and no answer in the slug or prompt. So a promo question can never be an unpublished official question or spoil today's slate.
- **Adding a question.** Add an entry. If it isn't already a teaching example, copy the verified fact's numbers and note verbatim into `PROMO_ONLY_EXAMPLES`. Run `npm test`. No CMS.
- **Routing.**
  - `vercel.json` rewrites `/q/:slug` and `/q/:slug/` to `api/share?_k=q`.
  - Crawlers get the OG/X title (the question), a generic description and `og.png`.
  - People are sent on with a meta refresh to `/?q=<slug>`, with `utm_*` forwarded. With no tag, the referrer's fixed channel is added, or the in-app browser's, or `question`.
  - Responses are `private, no-store`.
- **Unknown slugs.** An unknown but well-formed slug gets a 404 page that still forwards to the app. The app says "That question link isn't available, so here's today's game." and counts `warmup/link/invalid`. Malformed slugs go to `/`.
- **Analytics.** `warmup/link/{open,start,complete,play,skip,invalid}`.

## 8. Creator challenges and referral

- **Referral.** New tags and hosts:
  - `facebook`/`fb` (facebook.com, m., l., lm.)
  - `bluesky` (bsky.app)
  - `foundplay` (foundplay.io)
  - `calendar`/`reminder` (the calendar event's own `?from=calendar` link)
  - `question`
  - mobile shims `l.instagram.com`, `m.youtube.com`, `m.tiktok.com`

  When there is no referrer and no tag, a few unambiguous in-app user-agent tokens map to `video` (Instagram, TikTok) or `facebook`. Only the fixed channel is kept; the user agent is never stored or sent. Every channel name is also its own tag, so the `/q` hop's `utm_source=video` reads back correctly. The independent review caught that this was missing.
- **Creator challenges.** The existing `/c` flow already does what the brief asks: the friend's real score, today vs practice, and one Start. **Static creator branding was not built.** Without a verified partner list it risks implied endorsement, and Makeshift Hoops can use an ordinary `/c` link from their own game. Backlog item 3.
- **Referral-aware copy** was not built. The default home works for every channel, and per-channel copy adds conditional UI for little gain at today's volume.

## 9. Gameplay comprehension and retention

- **Q1 coach.** On a browser's first official daily, the empty verdict line reads "Tighter scores more. A miss scores zero." until the first bracket move; then the live points take over. It never shows again after one finished official game, and it fits one line at 320 px.
  - The brief says not to *lead* the home page with the penalty. This is in-game guidance at the moment of choosing a range, where the risk matters, so it is a judgement call.
- **Tip.** `gameTip` picks at most one line from the player's real rounds, in this order:
  - two or more time-outs;
  - near misses (named, or counted);
  - two or more zero-point catches;
  - all five caught but wide;
  - three or more misses ("When a stat is unfamiliar, start wider.").

  It shows nothing at 400 or more.
- **Return goal.** "Tomorrow's game opens in {countdown}." is followed by one of:
  - the real streak line;
  - "Beat {total} tomorrow.";
  - "Come back for five new questions." (first game);

  and then "Get a reminder", which opens the existing reminders fold.
- **Install offer.** Unchanged in timing. The listener is kept in the main chunk so lazy Results can't miss the browser's offer; the full browser suite caught this regression.
- **Not done:** an editorial sequencing audit of future slates, and reveal pacing changes. See "Outstanding".

## 10. Analytics

Every new event goes through the existing `track()`. So it respects GPC/DNT, the privacy switch, QA (`/e/qa/`) and season (`/e/s1/`) cohorts, and the production-host check. Definitions and denominators are in `docs/MEASUREMENT.md`.

| Event | Fires | Dedup |
|---|---|---|
| `/e/home/view/{new,return}` | The pregame home for today's own official daily was shown. `new` means the browser has never finished an official daily. | Once per browser per day |
| `/e/home/play/{new,return}` | The hero's Play was pressed. | Once per browser per day |
| `/e/warmup/home/{start,complete,play}` | Home warm-up: first bracket move / reveal / its Play. | Once per browser, question and day |
| `/e/warmup/link/{open,invalid,start,complete,play,skip}` | Question-link equivalents. | Once per browser, question and day |
| `/e/results/{mode}` | The results screen was shown (distinct from `complete`, which marks the final lock). | Once per run |
| `/e/return-start/daily/{first,gap-1,gap-2-6,gap-7plus}` | An official daily start, tagged with days since this browser last finished one. | Once per day |

**Diagnostics.**
- `VITE_DIAGNOSTIC_SAMPLE` sets the sample rate: 0 to 1, default 1, previously a fixed 10%.
- Capacity model: about 16 events per finished new-player game at rate 1, so roughly 3,000 finished games a month (about 100 a day) fit the 50,000-event Hobby allowance. That allowance is shared across the team's projects.
- Readout: `node --experimental-strip-types scripts/analytics-readout.ts pages.csv --cohort s1 --days 7` projects the month and warns at 60%.
- When it warns, set the variable to 0.25 and redeploy through `main`.
- The analytics e2e build pins 0.1 so its "sampled / not sampled" cases stay deterministic; the default of 1 is unit-tested.

**Series breaks.**
- `return-start`, `home/*`, `warmup/*` and `results/*` begin with this release.
- Sampled diagnostics change from 10% to 100% at this deploy, so divide by the rate when comparing.
- Sharing series are untouched by this release. PR #45's break still applies.
- **Survival:** not touched. Its CTA exposure is on Results, which still renders the same CTA; the lazy loading only changes when the code arrives.

**What still can't be measured.** Without identifiers, events are aggregate counts, not linked cohorts. "Next-day start" is `return-start/daily/gap-1` (a count of starts by browsers that finished yesterday). It is not a per-visitor D1 rate.

Example readout, from a **made-up** 100-visitor CSV (shape only, not real data):

```
| home (new browsers): Play pressed per home view, either button | 42 | 100 | 42.0% |
| home (new browsers): hero Play per home view                   | 30 | 100 | 30.0% |
| home warm-up: tried per new-browser home view                  | 35 | 100 | 35.0% |
| home warm-up: Play pressed per reveal                          | 12 |  31 | 38.7% |
| question links: Play pressed per reveal                        |  6 |  12 | 50.0% |
| official starts by a browser that finished one before          | 34 |  76 | 44.7% |
| daily: finishes per start                                      | 55 |  76 | 72.4% |
```

## 11. Performance

| Build | Main JS | gzip | Notes |
|---|---:|---:|---|
| Baseline (`c2f079f`) | 502.48 kB | 157.40 kB | Vite >500 kB warning |
| This branch | 444.91 kB | 139.32 kB | Results 52.6 kB and Scouting 19.0 kB load lazily |

- Results is prefetched as soon as Q1 starts, so there is no wait at the final lock. On a slow network the fallback reads "Loading your results…".
- A tab left open across a deploy reloads once on a missing chunk (`vite:preloadError`). The run is saved, so the reload shows the results.
- `api/share.js` grew from 45 kB to 97 kB because the promo examples bring zod. That is still small for a Vercel Function.

## 12. Tests and CI

Run locally on the rebased branch in Chrome (`/usr/bin/google-chrome`). Playwright's own browsers can't be downloaded here, and **WebKit was not run locally; CI runs it.**

| Check | Result |
|---|---|
| `npx tsc -b` | pass |
| `npm test` (Vitest) | 63 files passed, 3 skipped: 847 tests passed, 31 skipped (rebased branch) |
| `content:check`, `factory:check`, `api:check` | pass |
| Playwright desktop + mobile (Chromium) | Rebased branch: 571 passed, 1 failed, 210 skipped (projects or flags not in this run). The failure is `practice.spec.ts:127`, which is flaky on `main` too: unmodified `main` failed it 3 of 10 runs here, and this branch 5 of 10. It is not caused by this release; logged as backlog item 8. |
| Analytics e2e (`ANALYTICS_E2E=1`) | 27/27 |
| Survival e2e | 31/31 |
| Launch dry-run (`launch`, `home-launch`) | 38/38 |
| Leaderboard (desktop) | 11/11 |
| WebKit mobile | not run locally (CI) |

**New tests:**
- `e2e/question-link.spec.ts`: play-through saves nothing and starts at 24s; Skip lands on the home with no clock; unknown slug; 320×568 and 844×390 fit.
- New-visitor home fit, plus 200% text with no sideways scroll.
- Warm-up conversions and exact analytics sequences, including skip.
- Server `/q` tests: crawler card without the answer; refresh with tags; referrer, in-app and unknown-slug forwarding; malformed slugs.
- Referral channel round-trip.
- `gameTip` and `daysSinceLastFinish`.
- Promo content rules.
- Readout activation rows and the capacity warning.

**Bugs the suites caught and that are fixed:**
- A question link's Play landed on the home instead of starting: an auto-start race.
- The home overflowed at 200% text.
- The coach line pushed the chart's handles under the Lock bar at 320 px.
- The install offer was lost through lazy loading.

## 13. Independent review

Two independent subagents reviewed the work: engineering, and product/design. This is separate from my own self-review.

**Engineering: no P0s.** It judged the user-agent mapping acceptable, since only a fixed channel leaves the browser.

| Finding | Resolution |
|---|---|
| P1: the `/q` hop wrote channel names (`video`) that the client didn't accept as tags, so TikTok/IG arrivals went unattributed | Fixed: channel names are tags, with a round-trip test |
| P1: no recovery from a stale lazy chunk after a deploy | Fixed: reload once on `vite:preloadError` |
| P1: "Skip" started the 24s clock | Fixed: Skip opens today's home |
| P2: dedup keys had no day | Fixed |
| P2: unknown slug dropped tags and the app's notice | Fixed |
| P2: `decodeURIComponent` could throw | Fixed |
| P2: trailing slash | Fixed |
| P2: readout split Play presses | Fixed: the headline row adds both buttons |
| P2: misleading comment | Fixed |
| P2: default sample 1 risks the Hobby cap if a post goes viral | Kept. Judgement call below; the readout warns at 60% |

**Product/design:**

| Finding | Resolution |
|---|---|
| P0: warm-up Plays not counted as starts | Fixed in the readout |
| P0: no risk in the lede | Partly fixed. The brief says not to lead with "A miss scores zero", so the lede says "If the answer is inside, the tighter your range, the more you score." The penalty appears on Q1's coach line. |
| P0: the 24s clock was a surprise | Fixed: the terms row now reads "24 seconds a question" |
| P1: on wide screens the warm-up outweighed Play | Fixed: the warm-up column is narrower and the offer is centred beside it |
| P1: the line leading into today's game was buried on the link page | Fixed: it now sits directly above Play |
| P1: cold arrivals didn't know the site | Fixed: the link status says "Stat Window · One NBA question · No timer" |
| P1: Skip looked like the primary | Fixed: it is now a text link, still 44 px tall |
| P1: the coach line duplicated the disabled button | Fixed: the coach now carries scoring, the button the action |
| Not changed | "Try another window" (matches the existing walkthrough); the countdown format; the "Next puzzle and reminders" fold name; "5/5 correct" (Results V2) |
| P2: shorter OG titles per question | Backlog item 5 |

## 14. Outstanding physical-device and platform checks (owner)

- Real iPhone Safari: native file share, Story share, share cancel (PR #44 items, still open; only stubbed and Playwright WebKit coverage exists).
- Real Instagram, TikTok and X in-app browsers opening a `/q/<slug>` link:
  - the refresh hop;
  - attribution (`/e/referral/{video,x}/landing`);
  - the warm-up's drag on touch.
- Deployed `/c/card.png` bytes, and crawler vs human caching for `/c` and `/q`. Production is blocked from this container.
- A Vercel preview of this branch: open `/q/biggest-blowout` with `?qa=1`. Paste the link in X's and iMessage's preview to confirm the card shows the question and no answer.

## 15. Risks and owner decisions

- **Judgement calls (owner granted full autonomy):**
  - Concept C plus A's offer; there is no A/B test.
  - The warm-up's Play starts the timed daily without a second gate (the brief: "do not insert an additional start confirmation after Play").
  - Skip does **not** start the clock.
  - The diagnostics sample defaults to 100%, with a 60% capacity warning and a one-variable rollback.
  - Promo questions are limited to already-played, verified facts.
  - No referral-specific home copy.
  - No creator branding.
  - The Q1 coach mentions the zero.
  - The CTA changed from "Play Game N" to "Play today's game"; the game number stays in the eyebrow and header.
  - The terms row says "24 seconds a question" instead of "About 2 minutes".
- **Risk: the warm-up cannibalises starts** (people play the free question and leave). Watch `warmup/home/play ÷ warmup/home/complete` against hero Play.
- **Risk: Hobby event cap** if a post goes viral. Watch the readout's capacity line weekly.
- **Owner decision (optional):** set `VITE_DIAGNOSTIC_SAMPLE` in Vercel now, if you'd rather start at 0.25.

## 16. Ranked backlog (impact ÷ effort)

1. Ship a `/q` link with every social post. Effort is content only, and it is the main reason this release exists.
2. An editorial audit of future slates for a Q1 that casual fans can answer (first-question comprehension). This is content work through QUESTION-FACTORY; it touches no published days.
3. A verified creator-campaign tag (`/c?…&via=creator` plus a static, allow-listed label) once a partner agrees.
4. More promo questions, about five a week from already-played facts.
5. A short OG title and a question-specific OG image for `/q` (rendered by the existing share renderer).
6. An opt-in "next question" auto-advance during reveals, once the sampled lock timings show where people wait.
7. An embeddable single-question widget, reusing WarmUp in the existing embed.
8. Fix the flaky `e2e/practice.spec.ts:127` (pre-existing): after a day change, the unfinished official daily's open question can time out before the test opens practice, so a timed-out round is saved. Decide whether that is intended, then make the test deterministic.

## 17. Commits and pull request

- Branch `claude/growth-activation`, one commit on top of `main` `3985628`, plus review-fix commits as listed in the PR.
- Draft pull request: linked in the project thread. Not merged; deploy only through the existing release procedure.

## Measurement plan: the next 100 eligible new-browser home views

Eligible means `/e/s1/home/view/new`. That excludes QA browsers (`?qa=1`), returning players, challenge recipients and question-link arrivals (they have their own funnel). Read it with `scripts/analytics-readout.ts --cohort s1 --min 30`.

| Question | Metric | Read as |
|---|---|---|
| Did activation rise? | (`home/play/new` + `warmup/home/play`) ÷ `home/view/new` | Baseline is about 25% (start ÷ raw visitors, a looser denominator). 40% or more over 100 views is a directional win. Under 30% means the home still isn't working. With n=100, the 95% interval is about ±10 points, so only a large move is meaningful. |
| Is the warm-up helping? | `warmup/home/start` ÷ `home/view/new`; `warmup/home/play` ÷ `warmup/home/complete` | If many try it but fewer than a third of reveals press Play, it is cannibalising. Then consider moving it behind a "Try one untimed question" row. |
| Did completion hold? | `complete/daily/*` ÷ `start/daily` | Should stay at or above about 75%. A drop of more than 10 points means the warm-up let in less-committed players, or Q1 is too hard. |
| Do they understand Q1? | sampled `first-touch` ÷ `sample/start`, `lock/r1` ÷ `sample/start` | First touch should be at least 90%. A lot of `r1/miss` points to the coach line or Q1 difficulty. |
| Do they come back? | `return-start/daily/gap-1` count per day, and the `gap-*` share of all starts | Aggregate only. Compare week over week, not per person. |
| Do links convert? | `warmup/link/play` ÷ `warmup/link/open`, and per-channel `referral/*/complete` ÷ `referral/*/landing` | Any finished game from a link is signal at this volume. |

Decide after 100 eligible views or 14 days, whichever comes first. Report counts with the rates, and don't claim causation from a before/after on this sample.
