# Stat Window V8 release record

## Baseline on December 6, 2026

GitHub `main` and Vercel production both pointed to `fd39febd8c6e251731bea9391593d3ea920483a9` (PR #52). The open PRs were #8 (older experiment reporting) and #43 (evergreen trivia). A new-player browser loaded the production homepage before any changes. The prior game showed an invitation to play followed by an untimed warm-up. The warm-up already supported the same ruler and exact input as official play.

Baseline `npm run build` passed. The main JS bundle was 460.85 kB uncompressed and 143.44 kB gzip. Baseline `npm test` passed 1,301 tests with 31 intentionally skipped under the default environment.

## Implementation checklist

- [x] Establish the GitHub, production, analytics and design baselines. Read the complete owner design playbook and the existing release playbook.
- [x] Compare scoring curves, pin the prospective date and verify compatibility across the browser, score API and sharing.
- [x] Put the untimed first question on the homepage and validate the handoff to a timed daily.
- [x] Review and confirm a future themed calendar. Surface the current theme and preview only the next confirmed title.
- [x] Reuse dated daily links, weekly results and campaign tags for group competitions.
- [ ] Run content publication, source, trivia, spoiler, brand, API, type, browser, analytics, Survival and privacy gates.
- [x] Capture before and after screens and review the integrated candidate independently.
- [ ] Open one pull request. Production changes require owner approval.

## Integration decisions

| Area | Contract |
|---|---|
| First play | Use the existing teaching question and range input. Completing the intro remains a warm-up event. Official scoring and the clock begin when the player chooses to start the five. |
| Scoring | Use the dated slate as the canonical input for scoring. Preserve old saves and apply the prospective formula consistently to new slates, potential rewards and score verification. |
| Themes | The validated calendar remains the authority. Confirmed daily titles are projected into a small generated index. The next-day preview reads the title from that index without loading the next slate. |
| Competition | Use a dated daily invite and a rolling weekly invite. Players post their own results in the group. Share links carry the existing campaign tag and exclude scores unless a player chooses to send a real result. |
| Measurement | Use existing activation, warm-up, starts, completion, sharing and campaign series. Keep score-version measurement out of analytics. |
| Release | One integration branch and one PR. Leave deployment and production settings under owner control. |

## Product and editorial assessment

The opening game question uses the same window controls as the Daily Five. A player can test a range, see the potential points, reveal the answer and decide whether to start the clock. The intro uses a verified example and switches to another when the same question appears in today's slate. Players with a saved official game resume it. Visitors who deliberately skip a promotional question arrive at the regular Play button.

[Scoring analysis](V8-SCORING.md) compares seven curves, including the current quadratic formula. The chosen curve uses `k = 2`. On the synthetic 100-step scale, a correct half-width window earns 64 points, up from 26. That model estimates an optimal uninformed five-round mean of 167, a casual mean of 311 and an expert mean of 462. These are simulated results. The official cutover is scheduled for December 14 at midnight Eastern, subject to release approval. The score API uses the canonical slate date.

[Editorial programming](V8-EDITORIAL.md) covers December 14–20. The seven themes use already-verified material. Future slates were re-sequenced through the publisher. The archive and same-puzzle invitations carry the confirmed title for that date. The next-game line reads only the next confirmed title and gives a general return prompt when the schedule runs out. The public title index contains dates and titles. The existing repository and static build still expose question files to someone who inspects them directly. The preview and Studio theme export avoid fetching or displaying tomorrow's questions or answers.

Open **Play with friends** in results to copy the day's invitation. Friends play the same dated game and post their own results in the chat. The Weekly Scoreboard has a rolling invite with a Monday–Sunday comparison. Compare scores for the same dates and account for missed games. The Studio CLI can create attributed group, weekly, newsletter and creator invitations. The group uses the product's existing share links and scorecards. The score comparisons remain self-reported. A live private board would need identity, membership, authorization and score verification. The sprint uses no new paid services or persistent group storage.

## Rendered design review

The browser comparison uses the V7 production code and the V8 local build. Both use the Garden Classic tokens and the same viewport. The visual evidence archive includes the first visit, intro reveal, official round, results, tomorrow, group invite, weekly view and returning homepage. It also documents the tested widths, relevant scroll points and browser settings.

| Playbook area | Observation and correction | Browser evidence |
|---|---|---|
| Product and visual hierarchy | The V7 hero put marketing copy and Play above the actual interaction. V8 leads with the question, a single navy playing field and the answer action. Returning players see a shorter Play screen. | The activity is immediately readable at 320, 375, 390, 430, 768 and 1440 pixels wide. |
| Typography and copy | The theme initially duplicated the NBA Finals category and pushed controls out of the short viewport. The existing question context line now carries one title. Results and weekly invitations use existing disclosures. | On the 320 × 568 official chart round, the ruler handles and Lock button are visible and separable. |
| Interaction and communication | The timed and untimed actions have distinct copy. The intro reveal places the answer and points first. Explicit promo Skip keeps one deliberate Play step and replay returns focus to the example. | Mouse, touch and keyboard journeys tested. The official clock starts at 24 seconds after Play. |
| Layout and accessibility | Narrow-screen spacing reduced the need to scroll. The intro, results and manual copy fallback reflow vertically at 200% text. | Automated axe WCAG A/AA checks found no violations on nine sampled 390 × 844 surfaces. The independent review also sampled desktop and the alternate views. |
| Motion | Reveal and movement reuse the existing transitions. Reduced-motion mode settles the answer and positions focus without waiting for animation. | Reduced-motion reveal, retry and keyboard handoff covered in browser checks. |
| Reliability | The V7 standalone question preview used a blob URL that the production image policy blocked. V8 uses an inline data URL for the browser preview and keeps the existing image export path. | Under the production policy, the daily card decoded at 1080 pixels wide and the single-question card at 1200. |
| Performance | The local comparison measured 464.33 kB main JS and 144.69 kB gzip versus 460.85 kB and 143.44 kB gzip on V7. A compact public title index leaves the future slate outside the startup download. | Three cold simulated loads per build at 390 × 844, 4× CPU slowdown and 1.6 Mbps down showed median LCP of 2.15 s for V7 and 2.48 s for V8. CLS was 0 and .001. These are lab observations. Field LCP, CLS and INP remain unmeasured. |

Physical iOS/Android, screen-reader hardware and real in-app browser checks remain open. Emulation and automated contrast/semantics checks cover only the tested combinations.

[Independent review](V8-INDEPENDENT-REVIEW.md) passed at **9.38/10** on the production build. The final main chunk was 464.52 kB uncompressed and 144.73 kB gzip. The reviewer confirmed the 320 × 568 reveal's complete Play button, the themed round’s unobstructed ruler, the promo skip, the share previews, and the end-to-end score math. Test and documentation follow-ups do not change the reviewed application code.

## Verification and release gates

| Check | Command and result |
|---|---|
| Build and API | `npm run build` and `npm run api:check` passed. The build checked the generated score API, TypeScript and production assets. |
| Content and spoiler gates | `npm run content:check`, `npm run content:trivia:check -- --require-original`, `npm run nba:db -- --out build/v8-release.sqlite`, `npm run nba:report:check`, `npm run content:publish:check`, `npm run survival:catalog:check`, `npm run brand:check` and `npm run factory:check` passed. The original slates cover 260 questions, and all 370 legacy and official questions have source-backed trivia variants. |
| Release dates and historical lock | `node --experimental-strip-types scripts/season-check.ts --base origin/main` and `npm run content:lock:base -- --base origin/main` passed. All 22 locked dates through December 6 matched the base. |
| Unit, privacy and score verification | `REDIS_URL=redis://127.0.0.1:6382 npm test -- --maxWorkers=2 --testTimeout=30000` passed 1,350 tests, with one opt-in share-sample export skipped. Redis 8 ran locally. Two existing 5-second load tests timed out under concurrent test load and passed with the expanded test timeout. |
| Scoring at the boundary | `npx vitest run src/engine/scoring.test.ts src/engine/scoring-cutover.test.ts server/api.test.ts --maxWorkers=1 --testTimeout=30000` passed 64 tests. Chromium and WebKit matched 26 points for the legacy day and 64 for the new day with an identical half-width catch. |
| Activation and analytics | `ANALYTICS_E2E=1 npx playwright test e2e/analytics.spec.ts --project=desktop` covered the full 30-case event sequence. The six events and navigation checks affected by the later promo Skip correction were replayed on the final path. No browser events were sent to production. |
| Survival | `SURVIVAL_E2E=1 npx playwright test e2e/survival.spec.ts --project=desktop --workers=2` passed 19 tests, with one flag-excluded case. |
| Browser and hosted CI | Run the full Chrome desktop, Chrome mobile and WebKit suite on the candidate. The PR checks track hosted CI. The pre-freeze suite included Chromium renderer crashes under concurrency and was followed by a clean build replay of the affected product journeys. |

Review the single PR from `codex/v8-activation` into `main`. Its normal Git integration creates a review preview. Production approval should precede PR merge. See [Scoring activation and rollback](V8-SCORING.md#activation-and-rollback) for the date check and rollback rules. Before December 14 Eastern, an earlier deploy can be restored if needed. Once scoring activates, retain the dated rule and server bundles in any forward rollback. A rescheduled release needs a new prospective scoring date and review of the unpublished themed block.

## Playtest protocol after release

Recruit 10–15 first-time players, split between casual NBA viewers and people who follow the league closely. Use at least five phones and five desktops. Ask each person to open the root URL and play as far as they want without a briefing. Record whether they recognize the main action, their time to move or type a bound, whether they can explain how points work, whether they discover Skip, and whether the start of the clock surprises them. Watch a first reveal, a miss and a correct broad range. Ask what they remember about the game and tomorrow’s topic. Have a few participants invite a friend and compare a dated result or weekly total. With permission, follow up the next day and after one week. Report counts and verbatim feedback without identifying participants. No playtests have been conducted for this release record.

Use the existing daily score bands and report game counts alongside percentiles or means. Compare introduction interaction and completion, deliberate daily starts, completed games, share actions, group campaign landings and weekly sharing. Keep referral and device cuts descriptive with their sample sizes. Existing data is aggregate browser activity. It cannot establish individual conversion or a causal effect from this release. Use the repo’s existing next-day and retention series where eligible. Report seven-day retention only if the available aggregate series supports that time window.
