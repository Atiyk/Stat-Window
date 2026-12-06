# Stat Window V7: gameplay depth, social retention and reliability sprint

Persistent sprint state. Another agent must be able to resume from this file plus `git log`.
Working artifacts (audits, screenshots, agent reports) live outside the repo in the project folder
`growth-v7/`. This file is the durable record.

## 1. Baseline (established 2026-12-05 ~23:00Z)
- `main` = `1880f22` (merge of PR #51). PRs #49, #50, #51 merged. Open PRs: #43 (evergreen trivia, stale, superseded by #48's SEO pages) and #8 (analytics data quality, stale). Neither overlaps V7 files materially.
- Production: `https://www.statwindow.app/` serves Game 8; GitHub status "Vercel: Deployment has completed" for `1880f22`; `/launch.json` = `{"launchDay":"2026-11-28"}`; CSP header matches `vercel.json`; `/q/warriors-2016-wins` serves the crawler/human page (200, `private, no-store`); `/q/warriors-2016-wins/card.png?v=1` = 200 `image/png`. Checked from the owner's desktop browser in the QA cohort (`?qa=1`); production is not reachable from the build container (proxy 403).
- Local gates on `1880f22`: `typecheck` pass; `vitest` 1081 passed / 31 skipped (75 files); `build` pass, main chunk 478.63 kB / 148.22 kB gz.
- Known baseline issues (not regressions): `launch.spec.ts:264` intermittent (1 in 8, V6 GATES); WebKit runs only in CI (browser download blocked locally); `npm run build` rewrites bundler path comments in `api/share.js` (checkout before commit).

## 2. Objectives and non-goals
Objectives: the six workstreams below, delivered as one coherent release. Non-goals: accounts, backend identity, databases, paid services, real-time multiplayer, new scoring, new tiers or thresholds, a new results or home redesign, global leaderboards, framework migrations.

## 3. Workstreams and exclusive file ownership
Integration branch: `claude/v7-integration` (lead). Worktrees under `/home/user/wt/<id>` on `claude/v7-<id>`.

| id | Workstream | Owns (exclusive) | Shared, minimal hunks only |
|---|---|---|---|
| `qa-share` | A. Single-question results and recipient challenge | `src/ui/WarmUp.tsx`, `src/ui/TeachingPlay.tsx`, `src/ui/warm-up.css`, new `src/engine/question-challenge.ts`, new `src/share/question-result*.ts`, `src/share/question-card.ts`, `server/question-card-render.ts`, question handlers in `server/share.ts` (`handleQuestion*`, `questionPreview`), `scripts/social/**`, `e2e/question-link.spec.ts`, `docs/SOCIAL-STUDIO.md`, `docs/SHARING.md` (question section) | `src/App.tsx` (`?q` branch only), `src/lib/track.ts` sink (promo steps only) |
| `rivals` | B. Rematches and lightweight rivalry | `src/engine/friend-race.ts`, new `src/engine/rivalry.ts`, `src/ui/Comparison.tsx`, new `src/ui/Rivalry*.tsx`, `/c` parsing in `server/share.ts` (`parseShare`, `gameHref`), `src/engine/challenge.ts`, `e2e/friend-race.spec.ts`, `e2e/challenge.spec.ts`, `docs/PRIVACY.md` + `public/privacy.html` (rivalry sentence) | `src/App.tsx` (challenge branch, Session fields), `src/ui/Results.tsx` (one slot), `src/ui/Home.tsx` (one slot) |
| `gameplay` | C (UI) + D. Reveal hierarchy, story rendering, final-question objective and payoff | `src/ui/Round.tsx`, reveal components (`src/ui/Reveal*`, `src/ui/QuestionChart.tsx`, `src/ui/reactions.ts`, `src/ui/fun-facts.ts`), new `src/ui/Story*.tsx`, `src/engine/final-shot.ts`, gameplay CSS, `e2e/gameplay-feedback.spec.ts`, `e2e/reveal-fit.spec.ts` | `src/ui/Results.tsx` (payoff line), `src/ui/TeachingPlay.tsx` (story render call only, coordinate with `qa-share`) |
| `editorial` | C (content) + carried editorial items | `src/content/schema.ts` (story field per contract below), `data/nba/**`, `content/days/**` (generated), `content/published.lock.json`, `scripts/nba/**`, `src/content/promo.ts` (story fields only), `docs/EDITORIAL-SEQUENCING.md`, `docs/QUESTION-FACTORY.md` | none |
| `archive` | E. Editorial archive and postgame continuation | new `src/ui/Archive*.tsx`, new `src/engine/archive.ts`, `src/ui/Home.tsx` practice section, archive CSS, new `e2e/archive.spec.ts`, `e2e/practice.spec.ts`, SEO generator only if it adds a genuinely useful page | `src/App.tsx` (`?archive` view), `src/ui/Results.tsx` (one continuation slot) |
| `reliability` | F. Production/browser reliability, a11y, performance, follow-ups | `docs/DEVICE-CHECKLIST.md`, `docs/QA.md`, `docs/MEASUREMENT.md`, `public/seo-count.js`, `scripts/analytics-readout.ts`, `scripts/growth-report*`, `playwright.config.ts`, new e2e for in-app UAs/perf | none (reports needed product fixes to the lead) |
| lead | Contracts, routing, analytics schema, integration, final acceptance | `src/lib/track.ts` types/paths, `docs/V7-SPRINT.md`, merges | |

## 4. Shared contracts (fixed before implementation)

### 4.1 Analytics (committed on the integration branch, `src/lib/track.ts`)
New paths only; existing paths unchanged so every series continues.
| Event | Path | Trigger | Dedup | Meaning |
|---|---|---|---|---|
| `promo` step `share` | `/e/q/<slug>/share` | a share action on a question result | once per browser, slug, day | intent |
| `share` mode `question` | `/e/share/question/<method>` | outcome of that share (existing method set) | per action | outcome of the share UI, never a post |
| `promo` step `vs-open` | `/e/q/<slug>/vs-open` | `/q/<slug>` opened with a valid claimed score | once per browser, slug, day | arrival |
| `promo` step `vs-complete` | `/e/q/<slug>/vs-complete` | that recipient revealed the answer | once per browser, slug, day | outcome |
| `promo` step `vs-start` | `/e/q/<slug>/vs-start` | that recipient started today's official daily in the same page | once per page | outcome |
| `race_end` | `/e/race/<won\|lost\|tie>` | friend challenge finished with a claimed score | once per browser and run | outcome vs an unverified claim |
| `rematch` | `/e/rematch/<send\|open\|complete>` | rematch share attempted / rematch link arrived / that game finished | once per browser, step, day | send = intent |
| `final_q` | `/e/final/<friend\|best\|tier>/<made\|missed>`, `/e/final/none` | final answer resolved in an official or challenge run | once per run | outcome |
| `archive` | `/e/archive/<open\|start\|complete>/<home\|results\|link>` | archive opened, a past game started from it, finished | once per browser, step, day | |
| `failure` source `share-image` | `/e/failure/share-image` | share image could not be produced when needed | once per page | reliability |
Capacity: at most 35 slugs x 4 new steps on question pages, plus 3 + 3 + 7 + 9 + 1 fixed paths. No identifiers, scores or answers in any path. Existing `challenge_open`, `warmup`, `share`, `run_complete` keep their meaning.

### 4.2 Question challenge link (A)
`/q/<slug>?s=<0-100>&m=<copy|share|x|link>`. `s` is a whole number 0-100 with no leading zeros, one occurrence, else ignored (the question still opens, without a claim). The slug must be an allow-listed live promo. `s` is an unverified claim: never stored as the player's own, never touches daily records, streaks, percentiles, leaderboards. Server previews may personalise title/description/image from `s` only (bounded integer, tier derived server-side); no other parameter reaches metadata. The image never shows the answer, the window bounds, the window position or the miss direction.

### 4.3 Rematch token (B)
Optional `rv=<8 chars [a-z0-9]>` on same-puzzle links, minted locally at random only when a player intentionally sends a reply or rematch. Stored only in this browser's localStorage with the matches it was used for; never sent to analytics or the server, and ignored by `/c` card canonicalisation. A rivalry record counts a day only when both scores are genuinely known in this browser (own finished official run + a claimed score that arrived by link). No missed day is a loss. All friend scores are labelled as claimed.

### 4.4 Story field (C), `src/content/schema.ts`
`story?: { kind: 'significance'|'comparison'|'record'|'context'|'relationship'; text: string (20-180); compare?: { label: string (2-40); value: number; answer?: true }[] (2-3 items, same unit as the answer, all >= 0, exactly one with answer:true whose value equals the answer); source: { name; url (https); quote (10-160) } }`. Optional; questions without it keep today's reveal (note + one fun fact). Every story passes the printed-leak and promo spoiler gates. Published days are not edited.

### 4.5 Final-question objective (D), `src/engine/final-shot.ts`
`finalObjective(ctx) -> { target: 'friend'|'best'|'tier'; needed: 1..100; goal: number; label } | { target: 'friend'|'best'|'tier'; already: true } | null`. Priority: achievable friend total (challenge with a claimed score) > achievable verified personal best (existing `verifiedPreviousBest`, 2+ prior verified games, else wording says "last game") > next archetype threshold reachable with <= 100. Unreachable or meaningless targets return null. Uses existing thresholds and score formula only.

## 5. Integration order
1. Contracts (this file, track.ts) on `claude/v7-integration`.
2. Parallel: `editorial`, `qa-share`, `rivals`, `gameplay`, `archive`, `reliability`.
3. Merge order: editorial (schema) -> gameplay (renders story) -> qa-share -> rivals -> archive -> reliability. Targeted tests after each merge.
4. Integrated play-through, then independent critics, remediation, full gates, one PR.

## 6. Status log
- [x] Phase 0 baseline (section 1)
- [x] Contracts committed (ddcb200)
- [x] Wave 1: six workstreams in worktrees (two interruptions by the account usage limit; resumed from commits)
- [x] Integration 5a8253c: gates, 1290 unit tests; local Playwright found 23 failures (test drift + rematch layout)
- [x] Critics round 1 at 5a8253c: editorial FAIL (six story spoilers, leak-gate gap), product CONDITIONAL 8.8, engineering CONDITIONAL 8.3 (first-load JS +25%, failing in-app specs)
- [x] Remediation (fix-editorial, fix-social, fix-platform) merged at 34a9676
- [x] Critics round 2 at 34a9676: product PASS 9.3, engineering PASS 9.3, editorial CONDITIONAL (Survival-only R-01; Survival is off in production)
- [x] CI fixes at 8f0bf51 (analytics e2e expectations, WebKit reload while leaving, archive analytics spec)
- [ ] Owner approval to merge and deploy; real-device checklist

## 7. Decisions
- D1: One integration branch, one release PR (AGENTS.md, RELEASE-ORCHESTRATION.md).
- D2: Production checks run from the owner's desktop browser in the QA cohort only; no fake player activity.
- D3: Rivalry uses per-pair random tokens minted only on an intentional reply (no per-browser id), see 4.3 and docs/RIVALRY.md.
- D4: The Social Studio does not mint personalised `?s=` links: a brand post has no real score, so a claim would be invented social proof.
- D5: A reveal story replaces the bonus fun fact (the note stays): one insight per reveal.
- D6: The archive only starts practice, so it can never overwrite an official game; collections are single /q questions grouped by topic (>= 4), never themed games. No new SEO page (nothing both useful and spoiler-safe).
- D7: Survival reserve facts whose answers any public reveal prints are held out (20). Survival's first beta-eligible day moves Dec 4 -> Dec 5 with unchanged gates; Survival stays off in production.
- D8: The 12-15 Q4 splash-share derivation (678 / 1,077) is waived by named source: 678 was a played answer three weeks earlier; recalling it is the skill tested. Accepted by the editorial critic.

## 8. Open issues
- P2 (Survival only): "ten international players" (12-16 story, 12-20 note) spells out a reserve answer; the gate reads digits only. Must be resolved before Survival is switched on.
- P3: gate misses spelled-out numbers and cross-season wording; Rodman story's source sentence is "citation needed"; desktop reveal CLS 0.167 (pre-existing); 1440 /q left column narrow; "That link's puzzle" wording; "Send today's score" vs "Copy result" labels; rv token reaches edge logs as part of the URL (never stored or used server-side); rival records don't follow a player across devices.
- Owner: real-device and in-app browser checklist (docs/DEVICE-CHECKLIST.md, sections A-E) never run on hardware.

## 9. Test commands (candidate)
`npm run content:check`, `content:publish:check`, `content:lock`, `content:lock:base -- --base 1880f22`, `nba:report:check`, `survival:catalog:check`, `factory:check`, `content:trivia:check`, `brand:check`, `typecheck`, `api:check`, `npx vitest run`, `npm run build`, Playwright desktop + mobile (local system Chrome), `ANALYTICS_E2E=1` analytics spec, WebKit in CI. Perf: `scripts/perf/measure.ts` (docs/QA.md and growth-v7/impl/reliability.md).

## 10. Results
- 34a9676: all content gates pass; vitest 1301 passed / 31 skipped (baseline 1081); Playwright desktop + mobile 808 passed / 0 failed / 340 skipped (skips are flag-gated suites); critics as in section 6.
- First-load JS 155.0 kB gz vs 148.2 baseline; Slow-4G home usable 3214 vs 3178 ms, /q playable 2654 vs 2611 ms, Slow-3G home usable 10344 vs 10064 ms (same machine, 3 runs, engineering critic).
- Next action: owner review of PR #52, then the device checklist and production approval.
