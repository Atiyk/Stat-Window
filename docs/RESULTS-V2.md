# Results and sharing V2 ("Stat Window hybrid", copied format E)

Finishing a game now ends on one screen with a single focal point (the score), a single
primary action (Copy result) and one visual language shared by the reveal, the results, the
Window Log, the copied text, the share card and the weekly text. Builds on the one-tap sharing
work in [SHARING.md](SHARING.md) (the card renderer and link previews are unchanged; since e2 the copied text ends on the `/c` link).

Code: `src/share/performance.ts` (tiers, archetypes, Top X%), `src/share/result-text.ts`
(copied text), `src/engine/distribution.ts` (chart geometry), `src/ui/WindowLog.tsx`,
`src/ui/Performance.tsx` (signature, legend), `src/ui/Comparison.tsx` (`DistributionChart`),
`src/ui/clipboard.ts`, `src/ui/Results.tsx`, `src/ui/results-v2.css`.

## What the player sees, top to bottom

1. **Header:** "Final · Game 11 · Nov 25" (the brand is already in the app bar).
2. **Score:** `264 /500`, the largest thing on the screen.
3. **Identity line:** `⭐ Starter · 4/5 correct · 0:55` (archetype, then the existing stat line). Personal-best and streak news keep their line under it.
4. **Signature:** `🎯🏀🔥🧱👌`, one mark per question, in order. With motion allowed the marks land left to right over about 0.4 s (CSS only; Copy result works immediately). Reduced motion: no animation.
5. **Copy result** (primary) and **Share** (beside it, only where `navigator.share` exists). Under them, smaller: **Share card** (phones that can share files) or **Save image**, **Story** (phones), **Post on X**, **Copy link** (the personalized challenge link).
6. **Daily distribution:** "Top 19% today · 81st percentile of 1,214 eligible games, as of 4:15 AM. Refresh" (bottom half: "32nd percentile today · among 1,214 eligible games…"), then the chart when the day's buckets are available.
7. **Window Log**, then a closed **What the marks mean** legend.
8. The existing race result, toughest-question line, consent choice and folds (Your answers, now holding the court run; Your stats; Practice a past game; Next puzzle and reminders), then Weekly Scoreboard / Scouting Report / Survival links.

`e2e/share.spec.ts` checks that the score, archetype, signature and Copy result are fully on the first screen at 320×568, 375×667, 390×844, 430×932, 768×1024, 1440×900 and 844×390, with 44 px targets and no sideways scroll.

## Copied result (format E, version e2)

```
Stat Window #5 🏀

312 PTS · Top 18%
🎯🏀🔥🧱🎯

Beat my score:
https://www.statwindow.app/c?day=2026-12-02&vs=312&time=58213&v=2&r=84.20.96.0.80&g=HHHH3&m=copy
```

- One pure function, `resultText` (via `resultTextOf(model, method)`), feeds Copy result, the Share sheet and both of their fallbacks.
- The last line is the personalized `/c` challenge link (`shareLink`), the same link Copy link and Post on X send. A paste carries the day, the score to beat, the link preview card and attribution. Before e2 it ended on the bare `statwindow.app`, which sent friends to today's home page, without the score, even for an earlier game.
- Always `https://www.statwindow.app`: the scheme makes Discord, Instagram DMs and other apps that ignore bare domains turn it into a link, and the canonical host skips a redirect hop.
- `&m=` says which button produced the link (`copy`, `share`, `x`, `link`; `SHARE_LINK_METHODS` in `src/engine/challenge.ts`). It never changes what the link opens and is not part of the preview image's cache key.
- The Share sheet gets `{ text }` only. The link is already in the text, so passing `url` as well would paste it twice in many apps.
- `#5` is the official public number from `season.ts` (`No. 5` label). A beta game shown after the formal launch reads `Stat Window Beta #12 🏀`, as its label already does.
- `Top X%` appears only when today's percentile is published (100+ eligible games); otherwise the line is just `312 PTS`. `X = max(1, 100 − p)`, where `p` is the same rounded midrank percentile the screen shows ("82nd percentile" → Top 18%). Never "Top 0%".
- At most about 160 characters, link included.

**Practice replays.** A practice game, including a challenge run on a day that isn't the player's own daily, copies the same layout with `312 PTS · Practice` where a percentile would sit, so a friend can't mistake a replay for a ranked score. Its link opens that same earlier day with the score to beat. Untimed practice copies `312 PTS · Untimed practice` and ends `Your turn:` plus a link with the day only (`/c?day=2026-11-30&m=copy`), because an untimed score is not a fair target.

**Percentile wording.** "Top X%" is said only in the top half (`X ≤ 50`, `TOP_SHOWN_UP_TO`). Below the middle the phrase stops carrying information ("Top 100%" for the lowest score is true but reads as mockery), so the screen shows the plain percentile ("32nd percentile today") and the copied text and card drop the percentile, exactly as when none is published. The spec allows the line without a percentile; nothing is invented or rounded up. This is a product default for the owner to confirm; the alternative is "Bottom X%".
- One mark per completed question, in play order. A game with another number of questions keeps its real count (never padded or truncated). A round whose outcome is unknown would show `▫️` rather than a guessed tier; the player's own saved games always have full data, so this only matters for decoded links.
- Never in the text: question text, answers, windows, units, the archetype, the headline or a preview host. The link carries only what `/c` always carried: the day, the total, the time, the five round scores and their coarse grades.
- Tests: `src/share/result-text.test.ts`, `src/share/share.test.ts`, `e2e/share.spec.ts`, `e2e/challenge.spec.ts`.

## Question tiers

| Mark | Name | Rule |
| --- | --- | --- |
| 🧱 | Brick | The window missed the answer (including a near miss), or the shot clock ran out |
| 🏀 | Bucket | Caught it, precision 0–39 |
| 👌 | Good Look | Caught it, precision 40–74 |
| 🎯 | Sniper | Caught it, precision 75–89 |
| 🔥 | On Fire | Caught it, precision 90–100 |

**Precision** is the points the window was worth, `round(100 × f²)` with `f = (R − W)/(R − 1)` (docs/SCORING.md). For a catch that is exactly the round's points. Why this metric:

- It is already normalised to each question's own scale (R steps, 5–400), so a "points" question and a "career yards" question are graded the same way.
- It never falls as a window narrows (the scorer's monotonicity tests), so tiers are monotonic too.
- The scorer has **no** speed bonus, streak multiplier or other modifier; time only breaks ties in friend races. So points cannot overstate a catch's accuracy.
- Every daily question type (recall, reference, missing-point, and the retired formats in history) is a numeric scale with a window. There is no non-window daily question, so no special case was needed.

**Thresholds.** Boundaries are inclusive lower bounds and line up with the scale share a centred window covers: 40 ≈ 37% of the scale, 75 ≈ 13%, 90 ≈ 5%. 40 and 75 are the boundaries the original share marks used (🟩 75+, 🟨 40–74), so the language players already saw is preserved. 90 marks a window within about a twentieth of the scale (on a 100-step scale, 5 steps). A zero-point catch (wider than about 93% of the scale) is still a catch, so it is a Bucket, never equal to a precise answer. No real per-question distribution was available to calibrate against (production volume is under the 100-game gate); revisit the 90 line once `scores-export` shows a few busy days of question tallies.

## Archetypes

| Mark | Title | Total |
| --- | --- | --- |
| 🪑 | Benchwarmer | 0–99 |
| 👟 | Role Player | 100–199 |
| ⭐ | Starter | 200–274 |
| 🌟 | All-Star | 275–349 |
| 🏆 | MVP | 350–424 |
| 🐐 | Hall of Famer | 425–500 |

- From the total alone, so the same game always earns the same title, whenever it was played or reloaded. Never from a live percentile.
- Read per question, the bounds match the tiers: Starter averages a Good Look (40+), MVP a Sniper (70+), Hall of Famer about 85 a question.
- A game with another number of questions is scaled to the five-question bounds.
- No existing rank system conflicts: Scouting Report risk bands describe window width over history, not a game title.
- The archetype is on the results screen and in the legend only: never in the copied text, and not on the share card, which keeps PR 44's headline (the link preview and X post share that line).
- The 🏀 and 🔥 marks appear in both tables because the spec asked for them; the archetype is never shown next to the signature, so they are not confused in practice.


**One meaning per emoji (judgement call, owner delegated).** The proposed list reused 🏀 (Bucket tier) for Role Player and 🔥 (On Fire tier) for All-Star, so "🔥 All-Star" above a row of 🔥 marks read as a tier. Role Player is 👟 and All-Star is 🌟 (a brighter step up from ⭐ Starter). The 🏀 in the copied title stays, as the spec fixes it; it sits alone on the title line, apart from the marks. A unit test keeps archetype and tier emoji disjoint.

**On the card.** The browser portrait and Story cards draw the archetype ("⭐ Starter") right-aligned on the signature line, so the screen's identity travels with the image. The editorial headline stays as the card's title; the copied text still carries no archetype, as the spec requires.

## Daily distribution

**Source.** The existing score API (`/api/scores`, docs/PERCENTILES.md). Past the 100-game gate it already published the day's 501 score buckets on the edge-cached GET. The only backend change: the POST answer now carries the same `counts` past the gate (`server/api.ts`, `percentileBody`), so a first completion gets the chart and the percentile from one read. Below the gate it still returns `n` only. No new endpoint, no extra Redis command, no new data stored.

**Drawing** (`src/engine/distribution.ts`). Plain bars, no smoothing and no assumed curve: 10 bars of 50 points under 300 games, 20 bars of 25 points from 300 (the last bar includes 500). The player's bar is navy, a marker sits at the exact score (`score / 500` of the width) with a "You" tag that stays inside the chart at either end. Axis labels 0–500. The percentile in the text line is computed from the same buckets the bars show, so they always agree.

**When there is no chart:**

| State | What shows |
| --- | --- |
| under 50 games | nothing visible (screen readers hear the score was counted), as before |
| 50–99 games | "Percentiles unlock at 100 games today: N so far" |
| ready, buckets missing (older deployment) | the Top X% line without a chart |
| ready, buckets don't contain the player's score (a stale edge-cached read) or malformed | the line without a chart |
| server down, budget spent | "Percentile isn't available right now", as before |
| consent needed / declined / GPC | the existing consent flow, unchanged |
| practice, archive, past-day challenge | nothing |

Ties use midrank (half credit): the same convention as the existing percentile line, so "Top X%" and the percentile never disagree. With heavy ties at one score it is slightly kinder than "share scoring at least as much" (30% tied with 50% below reads Top 35%, not Top 50%); across 501 buckets this is small. Shown placings are clamped to 1st–99th. Duplicates and replays are counted once by the server (first completion wins). The chart has a full text alternative (`role="img"` with the bar the player is in and the sample size). **Current reality:** production is below 100 games a day, so players will mostly see the fallbacks until volume grows.

## Window Log

Each question on its own scale (min to max), in play order: the window where the player put it, the answer as a copper pin, the tier mark and the points. Hit: solid navy window; zero-point catch: outlined; miss: dashed outline with the pin outside; shot clock: dashed axis with "Shot clock". Every row has a sentence for screen readers ("Question 2: Bucket. The answer was inside your window, which covered 55% of the scale. 27 points."). It is only on the player's own results screen, after every reveal; nothing from it (positions, bounds, answers) goes into the copied text or the images. The old bar in "Your answers" was removed because the Window Log draws the same thing.

## Sharing behaviour

| Action | Where shown | What it does |
| --- | --- | --- |
| Copy result | always | Clipboard API; if refused or missing, the legacy `execCommand('copy')`; if both fail, the text appears selected in a box under the buttons. "Copied" and the toast appear only after a copy succeeded. Repeat taps copy again. |
| Share | where `navigator.share` exists | `navigator.share({ text })` with the copied-result text only (its link tagged `m=share`). Cancelling (`AbortError`) is silent. Any other failure copies instead (and says so), then falls back to the selectable box. |
| Share card / Save image | always | Phones that can share files: the 1080×1350 card (files only, no text). Elsewhere: downloads it. |
| Story / Save Story | coarse pointers | As in PR 44. |
| Post on X, Copy link | always | As in PR 44 (personalized `/c` link). |

The card (browser portrait and Story) now draws the signature in place of the key line and adds "Top X% today" to the stat line when published. The Open Graph image (server) is unchanged: it has no colour-emoji font and no percentile, so `CARD_VERSION` did not need a bump.

## Analytics (existing Vercel virtual page views, no new provider)

| Funnel step | Path |
| --- | --- |
| Results viewed | `/e/complete/{mode}/{band}` (unchanged) |
| Copy result tapped | `/e/tap-share/{mode}/copy` |
| Copy succeeded | `/e/share/{mode}/clipboard`, once per results view (repeat copies count taps only) |
| Copy failed | `/e/share/{mode}/failed` |
| Share tapped / completed / cancelled | `/e/tap-share/{mode}/text`, `/e/share/{mode}/native`, `/e/share/{mode}/cancelled` |
| Share card tapped / shared / saved | `/e/tap-share/{mode}/file`, `/e/share/{mode}/native-image`, `/e/share/{mode}/image-saved` |
| Continued play | existing `weekly_open`, `scouting_open`, `survival_start` (`practice_discover` fires from Home, not from results) |

`native` means the share sheet closed with a target picked; none of these is a verified post. No clipboard content, answers or identifiers are sent. The format version (`RESULT_FORMAT_VERSION`, now `'e2'`) is not added to the paths, to keep the existing names stable. Arrivals from e2 links reach the app as `/?day=…&m=copy&via=card`, so `challenge-open/*/card` can be split by share method once the app counts `m`.

**Series break, read before comparing.** Before V2, `clipboard` was mostly the desktop fallback and `native-image` was the primary phone share. Now `clipboard` is the primary Copy result on every device and `native-image` comes from the secondary Share card button. `isPrimaryShare` (the Survival experiment's "daily share" step) still counts `native`, `native-image` and `clipboard`, so the step is comparable in meaning ("shared the daily somehow") but not in mix; compare before and after this release as separate periods. `failed` covers copy, image and link failures alike (the tap path before it tells them apart). Saving an image without a share sheet records `image-saved` without a tap step.

## Weekly

`weeklyShareText` keeps its format and adds each played day's archetype mark (`Mon 312 🌟`).

## Compatibility

No scoring, storage, numbering or streak change. Saved runs (`stat-window:v1`) are read as before; tiers and archetypes are derived on display, so old games get them too, and a reload shows the same signature and title.
