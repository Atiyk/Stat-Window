# Gameplay and retention sprint

Baseline `0605e0a66744d2ca32208c7be5ec180ae5947ed7` on `main`. Vercel reports the same commit READY in production as `dpl_5Dze97HZUc2umSuiGY4mjpjJTEU3`. Main already includes PR #25's source-free play, legal credits, question context, and direct bonus facts. The unrelated open analytics PR #8 is outside this sprint.

| Milestone | Starting point and scope | Ownership | Dependencies and acceptance | Status |
| --- | --- | --- | --- | --- |
| A Gameplay | Existing ruler, points and answer motion. Refine their sequence and the final score. | Round and Ruler worker, Results integration | Preserve 24-second deadline, scoring and input paths. Verify touch, keyboard, zero hits, misses and perfect hits. | Implemented, integration checks pending |
| B Results and retention | Existing comparison, sharing, local records and archive. Add compact performance feedback, share formats and streak milestones. | Results, share-card, summary and integration | Verify native and fallback sharing, accessible archive disclosure, and official history. | Implemented, integration checks pending |
| C Install and practice | Existing historical and challenge routes. Add home-screen support and an untimed practice option. | Manifest and install worker, practice and timing worker | Preserve deep links, Eastern rollover, all competitive isolation, and fresh daily content. | Implemented, integration checks pending |
| D Editorial | PR #25 copy baseline and existing NBA publishing locks. Formalize review and measurable slate checks. | Question factory worker | Run factory, rights, publication and trivia checks. Preserve locked questions. | Implemented, integration checks pending |
| E Integration and release | Coordinated branch from production baseline. | Integration manager and independent reviewers | Exact-SHA suite, critic sign-off, GitHub CI, one production release and verification. | Pending |

| Improvement | Status | Files and regression verification |
| --- | --- | --- |
| 1. Final score | Implemented, integration checks pending | Results and reduced-motion browser checks |
| 2. Bracket feedback | Implemented, integration checks pending | Ruler, Readout and input regression |
| 3. Points feedback | Implemented, integration checks pending | Round, gameplay and score assertions |
| 4. Answer reveal | Implemented, integration checks pending | Round and reduced-motion browser checks |
| 5. Share confirmation | Implemented, integration checks pending | Results and native/clipboard/download checks |
| 6. Perfect score | Implemented, integration checks pending | Round and score regression |
| 7. Near misses | Implemented, integration checks pending | Ruler/Round and gap regression |
| 8. Personalized results | Implemented, integration checks pending | Results and summary regression |
| 9. Portrait share | Implemented, integration checks pending | Canvas and browser PNG checks |
| 10. Home-screen install | Implemented, integration checks pending | Manifest, icons, install UX and browser checks |
| 11. Streak milestones | Implemented, integration checks pending | Official history and one-time presentation regression |
| 12. Archive disclosure | Implemented, integration checks pending | Results and keyboard/browser checks |
| 13. Untimed practice | Implemented, integration checks pending | App, timing, storage and isolation checks |
| 14. Question quality | Implemented, integration checks pending | Factory, editorial documentation and automated checks |

## Interaction references

No component or font files from the reference libraries are included. Existing React, CSS, browser APIs, and Canvas cover the interaction and export paths.

| Reference | Pattern used |
| --- | --- |
| [21st Number Ticker](https://21st.dev/@danielpetho/components/basic-number-ticker) | The reference animates a number over time. The result renders the true score immediately with a 380 ms CSS entrance and staggered score tiles. |
| [21st Slider 06](https://21st.dev/@shadcnspace/components/slider-06) and [Marks Slider](https://21st.dev/@ai2/components/slider-marks) | Both inform the active value and scale cues. The existing bracket grips, whole-window drag, exact entry, snap math, and native slider semantics remain. |
| [21st Score Keeper](https://21st.dev/@f0rextasy/components/score-keeper) | The reference pulses a score change. The result, running total, and question tile update together from the same scored round. |
| [Kawai Text Animations](https://kawai-text-animation.pages.dev/) | A short fade and rise brings in the fact after the moving marker lands. The question and score are always immediately readable. |
| [21st Copy With Confirmation](https://21st.dev/@ibrandify/components/copy-with-confirmation) and [Loading Button](https://21st.dev/@ddoemonn/components/loading-button) | Stable action labels, a busy state, and confirmation only after the clipboard or download action succeeds. A failed clipboard write selects the manual fallback. |
| [21st Confetti Button](https://21st.dev/@ruixen.ui/components/confetti-button) | The celebration is tied to a discrete action. A live perfect 100 gets a local pulse at the points instead of a fullscreen effect. |
| [21st Streak Badge](https://21st.dev/@trophyso/components/streak-badge) | A compact badge recognizes an exact 3-, 7-, or 30-day milestone once when the official result opens. |
| [Playlin 40](https://playlin.io/charts/) | Krillion’s quick scoring loop, Size It Up’s estimable ranges, and Layers’ varied prompts inform the pacing and editorial rubric. |

## Verification context

The public baseline passed desktop and mobile playthroughs from the Warriors tutorial through all five rounds, share text, score-card export, archive and return. Survival was verified with its pre-existing test flags. CI for the baseline editorial PR head passed all four jobs.

Independent candidate review is required across gameplay, engineering and accessibility, editorial, and release. Physical installation, iOS VoiceOver, and Android TalkBack require device testing. The iPhone WebKit profile tests installation guidance, standalone suppression, and the browser-side install event path. The browser’s OS install sheet and sharing targets are outside headless automation.

The production leaderboard stays deferred. The project’s Vercel build regenerates API bundles from the checked-in server source and then runs `api:check`. That order matches the baseline and CI. The production baseline deployment is an eligible rollback target. Untimed practice uses its own browser storage key, so rolling back the frontend preserves those records for a future update.

## 2026-12-04: first-week progress, personal competition, friend competitions (Growth V2, workstream C)

### What a new player saw (before)

Walked as a player starting on Thursday 2026-12-03 (after the season launch), with real slates and saved runs, after games 1, 2, 3 and 7, on the results screen and on the next day's home, at 390×844 and 1440×900. Screenshots: `growth-v2/screens/c-before-*.png` and `c-after-*.png` in the project files.

- **Already there:** yesterday's score and the streak on the returning home, "Tomorrow's game opens in …" with one goal and a reminder link on results, a personal-best or 3/7/30-day line under the score (fresh completions only), the calendar-week glance on the home and in the results stats fold, the Weekly Scoreboard, and the Scouting Report.
- **The gap:** a new player could see *today's* reason to come back (beat yesterday, extend the streak), but not what the days add up to. The home's week glance is the calendar week, so:
  - a Thursday starter's first home showed Monday to Wednesday as "–", the same mark as a missed day, before they had ever played;
  - a player who played seven days in a row from Thursday saw "3 of 7 games" on day 8, because the week reset on Monday;
  - on results, the week sat inside a closed "Your stats" fold.
- **Answer to "does a player understand what returning tomorrow contributes to?":** to the streak, yes; to anything longer, not really during the first week.

### What changed (one improvement)

`src/ui/FirstWeek.tsx`, `src/ui/first-week.css`, and `firstWeekStart` and `firstWeekView` in `src/engine/weekly.ts`.

For a player's first seven puzzle days, counted from their first official daily this season, the home and the results screen show **Your first week · Day N of 7**. It is the existing `WeekStrip`, drawn with `buildWeek` from that first day instead of a Monday. Under it is one line: "3 games · best 353 · average 297". With a missed day it reads "4 of 5 days · best … · average …", and after one game "1 game · 328 points".

- **Home:** it replaces the calendar-week glance for those seven days.
- **Results:** it sits under the "Tomorrow's game opens" line, on today's official daily only.
- **Day 7:** adds "Tomorrow your record switches to calendar weeks, Monday to Sunday."
- **Day 8:** it is gone, and the normal "This week" glance and Weekly Scoreboard carry on. Nothing new is stored.

Rules it keeps:

- **What counts:** only verified official dailies count. Practice is a separate store, and runs that can't be verified show "?". Days are Eastern puzzle days.
- **Accessibility:** every slot has a text equivalent ("Saturday Dec 5: not played"), and the section is a named region. There is no motion. It fits 320 px at 200% text without sideways scroll.

It adds no reward, badge or new metric. Best and average are the same numbers the Weekly Scoreboard already computes.

### Competition at today's scale (C2)

Percentiles stay hidden under 100 games (`PERCENTILE_MIN_SAMPLE`, unchanged). Results already compare against the player's own history in three places: a new personal best (by how many points), the streak milestone, and "Beat {total} tomorrow". The first-week line adds a best and average a new player can measure today against, and the strip shows yesterday's bar beside today's. No other copy changed. A "vs your average" line under the score was considered and left out: it would compete with the personal-best line in the header and repeat the strip.

### Friend competitions (C3): assessment, not built

**Idea:** a weekly challenge link. `/c?week=2026-11-30&s=312.0.401.-.288.350.-` would carry one player's seven daily scores, so a friend could compare weeks or run best-of-7 using the existing per-day friend race.

- **Feasibility:** high, and it needs no server or storage.
  - The `/c` parser already validates a day and up to five round scores (`parseChallenge`, `parseRounds`), and the weekly share text already lists the seven scores.
  - A parser for a week plus seven `0–500` or `-` values, and a compare view reusing `WeekStrip` side by side, is about a day's work with tests.
- **Repeat use:** weak at the current scale.
  - A week link is a snapshot. A friend opening it on Wednesday sees two or three days, and the link never updates unless re-sent.
  - Per-day `/c` races already give the head-to-head each day, which is when people actually play.
- **Abuse:** the scores in the URL are self-reported and unverified, the same as `vs` today. A forged week link is easy, so it could only ever show "their link says", never a winner badge. That is acceptable but adds no trust over the daily links.
- **Storage and privacy:**
  - Nothing is stored.
  - The link reveals a week of a player's own scores and which days they skipped. That is more than a daily link reveals, so the sender must choose to share it.
  - No identifiers are involved.
- **Complexity:** a new route parameter, a new compare surface, share-text changes and analytics paths. That is more surface to explain than it is worth while the daily race is the core loop.

**Recommendation:** don't build it now. The weekly share text already does the social part ("Mon 312 🌟 … Total 1,651 · 5 of 7 games played"). Revisit when daily challenge opens show repeat pairs (the same link recipient playing on three or more days in a week). Then a stateless best-of-7 that sums the existing daily race results would be the lightweight version.

### Tests

- **Unit:** `src/engine/weekly.test.ts` covers the first-week start, the eighth-day handover, a missed day across a Monday, and the summary wording.
- **Browser:** `e2e/first-week.spec.ts` covers the home on day 2, results after game 3, a missed day, the day-7 note, day 8, practice only, just after Eastern midnight, and 320 px at 200% text, on the desktop and mobile projects.
- **Expectations in specs this workstream does not own:** `e2e/home-stats.spec.ts` (returning player, first seen Monday) and `e2e/home-launch.spec.ts` (Day 2, midnight Eastern) asserted the calendar glance on a player's first-week home. They need to assert "Your first week · Day N of 7" instead.
