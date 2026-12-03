# Growth, activation and retention sprint (December 2026)

Working record and release report. Status: **in progress**.

## Baseline

- `main` at `656650f` (PR #44 merged). PR #45 merged into PR #44's branch seconds after #44 reached `main`, so its code did not reach `main`.
- PR #46 (`claude/results-v2-main`, head `c2f079f`) carries Results V2 onto `main`. This branch starts from `c2f079f` so Results V2 is the baseline, as the owner asked.

## Plan (owner granted full autonomy; judgement calls are recorded below)

1. Homepage: question-led hero with an inline, untimed warm-up on a real teaching question. One primary action: "Play today's game".
2. Standalone question links `/q/<slug>` that reuse TeachingPlay, the teaching inventory and the `/c` share function for crawler metadata.
3. Funnel instrumentation: eligible home exposure, Play pressed, warm-up, results viewed, start-after-gap; diagnostics sampling made configurable (100% at launch) with a capacity check in the readout.
4. First-question coaching line for a first-ever daily; visible return objective on results.
5. Referral coverage for Instagram, Facebook, TikTok in-app browsers and Foundplay.
6. Bundle: lazy-load the postgame and secondary screens.

## Judgement calls

(filled in as the work proceeds)
