# V8 scoring decision and rollout

## Simulation

Run `node --experimental-strip-types scripts/scoring-sim.ts`. The script enumerates discrete interior answers and centered windows, with inclusive bounds and deterministic integer rounding. It uses a uniform answer distribution for an uninformed estimate and truncated, centered Gaussian distributions for casual, strong and expert estimates, with standard deviations of 14%, 7% and 2.5% of the full scale. The conservative scenario uses a fixed 75%-width window with uniform knowledge. Each other player chooses a width that maximizes synthetic expected points. Five independent rounds produce the daily score distribution. Historical per-round inputs were unavailable. These values do not estimate production lift.

| Curve | Correct half-width reward | Correct 75%-width reward | Uninformed mean | Conservative mean | Casual mean | Strong mean | Expert mean | Mixed mean |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Quadratic | 26 | 6 | 79 | 23 | 186 | 285 | 404 | 219 |
| Linear | 51 | 25 | 131 | 96 | 265 | 357 | 443 | 271 |
| Logarithmic, k=1 | 59 | 32 | 153 | 123 | 293 | 383 | 457 | 285 |
| Logarithmic, k=2 | 64 | 37 | 167 | 142 | 311 | 394 | 462 | 294 |
| Logarithmic, k=3 | 67 | 41 | 176 | 157 | 322 | 403 | 466 | 300 |
| Logarithmic, k=5 | 70 | 46 | 191 | 177 | 336 | 414 | 471 | 304 |
| Square root | 71 | 50 | 200 | 192 | 337 | 411 | 467 | 304 |

These results use a 100-step scale. The selected `k = 2` makes half-width hits worth 64 points, 38 more than before. The optimized uninformed window covers 56% of the scale, with a 58% hit chance and 167/500 expected points. The casual model uses 42% and the strong model 28%. The stronger concave curves further reward guessing without basketball knowledge while adding at most nine points to the modeled expert mean. The mixed scenario uses different priors and fixed widths across the five questions; it estimates 294/500 under logarithmic scoring, with both hits and misses possible.

At 100 steps the optimized expert model reaches 450+ in 91.4% of the modeled games, because an 11-step catch earns 94 and usually hits in that prior. The strongest game title starts at 475, which typically needs five tighter catches. On much coarser scales, inclusive edges make narrow windows easier to hit regardless of rule. On a five-step scale, a single-step window can catch half the possible interior answers under a uniform prior. At 25 steps, `k = 2` yields 184 for the optimized uniform guesser and 327 for the casual model. Prefer enough meaningful scale steps to differentiate a strong estimate when the statistic supports it. Keep sensible basketball units and precision.

## Performance language and comparisons

New per-question thresholds are 74, 91 and 97 points for Good Look, Sniper and On Fire. These correspond approximately to the legacy width categories. The old marks and game titles remain date-based. New game titles begin at 0, 150, 250, 325, 400 and 475. A zero-point miss or timeout remains a Brick. Displayed potential points, court progress, share cards, window diagrams and final-question targets use the rule for the slate.

Verified personal-best goals, score averages and scoring trends compare games played under the same rule. Participation and streaks span the boundary. The raw points already earned remain in the game log and each historical weekly scorecard. The cutover is a Monday so an official contest week uses one rule from its first day to its last. Each daily percentile uses only that day's server-verified distribution. The storage schema and existing personalized links need no migration.

## Activation and rollback

1. Verify the independent review, the exact candidate's automated checks and the owner’s approval. Before **December 14, 2026 at 12:00 AM Eastern (05:00 UTC)**, deploy a candidate that publishes `scoringDay: "2026-12-14"` in `/launch.json` and includes its generated API bundles. The existing scheduling check requires a future Monday with a scheduled slate. Production builds after the boundary require an already deployed matching cutover. If the planned deploy misses the boundary without having activated, choose a new future Monday in `src/engine/scoring-config.ts` and rerun the checks.
2. Before the boundary, confirm an already published daily and its personalized link retain the old score with identical windows. Rehearse the new day and yesterday's grace-period scoring on the candidate using the tests below. After activation, use a fresh browser and an open pre-rollout tab to check that today's score agrees with its share card and score verification. The future slate chunks have a new build identity to trigger the pre-rollout loader's reload fallback. Completely offline pre-rollout tabs can still use an old cached build; the server checks windows and rejects totals that differ from the canonical amount.
3. Before activation, a rollback to V7 is safe if production confirms the old version before the Eastern boundary. After activation, keep the committed cutoff, the rule for each date, the compatible share models and the server bundles. Revert independent homepage, editorial or competition changes in a forward fix if needed. Promoting an older pre-V8 deployment after activation would resume quadratic scoring for days already played under the new rule. A return to a different curve needs its own future boundary and support for dates already played.

Primary rehearsal commands

```sh
node --experimental-strip-types scripts/scoring-sim.ts
node --experimental-strip-types scripts/season-check.ts --base origin/main
npx vitest run src/engine/scoring.test.ts src/engine/scoring-cutover.test.ts
npx vitest run server/api.test.ts --maxWorkers=1
npm run api:build && npm run api:check
```
