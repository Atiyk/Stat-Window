# Stat Window scoring

Implemented in `src/engine/scoring.ts`, tested in `src/engine/scoring.test.ts`.

## Inputs
Every question has a scale: `min`, `max`, `step`, and a true `answer` with `min < answer < max`.
The range is `R = (max − min) / step` steps (a whole number, 5–400, enforced by the content check).

A player's window is `[lo, hi]`, snapped to the step grid, clamped to the scale, and at least one step wide (`hi − lo ≥ step`).
The window starts as the whole scale.

## Hit or miss
A window is a **hit** when `lo ≤ answer ≤ hi`. **Both edges are inclusive.**
Comparisons are made on an integer grid (`value × 10^decimals`), so decimal answers such as 9.58 s compare exactly.

## Points
Let `W = (hi − lo) / step`, the width in steps.

```
fraction = (R − W) / (R − 1)        # 1 for a one-step window, 0 for the full scale
quadratic   = round(100 × fraction²)
logarithmic = round(100 × log(1 + 2 × fraction) / log(3))
```

- A correct one-step window earns **100**. Wider logarithmic windows are capped at 99 after rounding. A full-scale window, a miss and a timeout each earn **0**. On a synthetic one-step scale the full-scale rule takes precedence. Published scales have at least five steps.
- On a 100-step scale, a correct one-tenth window earns 83 under quadratic scoring and 94 under logarithmic scoring. A correct half-scale window earns 26 and 64 respectively.
- Both curves use width in integer steps, so the units do not change how precision is rewarded. Inclusive endpoints make the fewest-step scales disproportionately easy to catch by chance.
- `missBy` (shown on a miss) is the distance from the nearest edge of the window to the answer.

## Scoring checks
- Full-range windows always hit and always score 0.
- Points never increase as a window widens (monotonic).
- Inverted, zero-width, or out-of-scale windows are rejected by the engine; the UI can't produce them.
- A locked round is saved before the reveal; reloading never re-rolls it, and a second tab can't overwrite it (first lock wins).

## Daily total
Five rounds, 100 each, **500 maximum**. The copied result shows the total and one tier mark per round. The thresholds preserve roughly the same window widths under each rule. See `src/share/performance.ts` and `docs/V8-SCORING.md`.

## Day boundary
The official day is the **America/New_York calendar date**. Official Game 1 was November 28, 2026. A new puzzle opens at 12:00 AM Eastern for everyone (05:00 UTC in winter, 04:00 UTC in summer).
(`src/engine/daily.ts`.) A tab left open across midnight moves to the new puzzle; a run in progress keeps its own date key, so its saved rounds are never lost.

## Versioning
Saved data remains under the `stat-window:v1` key. `src/engine/scoring-config.ts` commits the first eligible Monday, December 14, 2026. Dailies, their replays and their personalized challenges use the rule implied by the original slate date. The new untimed homepage example uses logarithmic scoring. Standalone promotional question links and Survival keep quadratic scoring. The score API chooses its rule from the published date and verifies the supplied windows. See `docs/V8-SCORING.md` for the activation and rollback procedure.


## 24-second answer clock (daily and practice; not Survival)
A new 24-second clock starts for each timed answer. The homepage practice question is untimed. The official clock uses a browser-local wall-clock deadline and continues while the tab is hidden. Refreshing the same tab does not restart it (the start is kept in sessionStorage). If the clock expires while the tab is hidden, the page records a timeout on resume. A timeout stores a full-range window for server verification and `timedOut` on the browser record, then proceeds to the normal reveal for zero points.

The displayed 'answer time' is the sum of five active decision intervals in milliseconds. Reveals and time spent reading facts are not included. Score first, lower answer time only breaks **ties** in a friendly challenge. Time is local-only, not sent to the percentile API. Older saved runs have no timing fields and are honestly shown as 'Not timed'. Competitive scores and URL times are unverified, as before.
