# NBA daily question selection and sequence — editorial gate

## Goal
Not five increasingly obscure facts. Five satisfying basketball judgments that make someone want to finish, compare and return tomorrow.

A 24-second per-question shot clock means every prompt must be scannable and **estimable**. Memorizing a 1983 micro-record is not the desired skill.

Krillion gives every player the same timed sequence. Size It Up gives players a known comparison point in each round. Layers builds toward a final challenge after varied rounds. For Stat Window, open with familiar basketball context, give players a basis for an estimate, and change the kind of judgment from one question to the next. End on a number people can remember or bring up with a friend. [Krillion](https://playlin.io/game/krillion/) · [Size It Up](https://playlin.io/game/size-it-up/) · [Layers](https://playlin.io/game/layers/)

## Before locking any future day
1. **Q1: easy, recognizable, quick win.** A current or widely known player, famous team or iconic game. A newcomer should understand it in <5 seconds and have a plausible range in <15.
2. **Q2: recognizable plus curiosity.** Introduce a familiar subject from an unexpected angle. Use a different stat family.
3. **Q3: surprise/reveal.** A striking number that fans will want to tell friends. This is the mid-game reward, not trivia homework.
4. **Q4: tougher judgment.** Require real basketball knowledge, but the range must allow informed estimation rather than one exact memorized number.
5. **Q5: satisfying finish.** Finish on a memorable star, rivalry, record or comeback. Give the player a foothold for the estimate and make the reveal worth waiting for.

### Automated checks and review

The NBA publisher checks the Q1 opening, Q3 surprise and Q5 finish against the editors' ratings for mixed slates. Its daily and rolling seven-day gates check subjects, franchise frequency, stat families and era coverage. The strict editorial audit inventories these slots, source evidence and decade counts for upcoming dates. Use `npm run content:publish:check` for the canonical publication and lock check.

Before approving a slate, read all five prompts and their reveals together. Check who or what each question asks about, the exact season and statistical scope, and how a fan could narrow the answer in time. Verify each explanation and bonus variant against its own evidence and look for a specific basketball detail that rewards the reveal. Watch for one reveal giving away a later answer. Record requested changes or the independent approval with the slate, and keep the reviewed sources and rights decisions with the research batch.

## Editorial rejection tests
- Can't name a recognizable person/team/event in Q1 or Q5? Rework the slate.
- Two adjacent questions feel like the same arithmetic or same player-stat pair? Replace one.
- Can a reasonable fan bound the answer before time expires? If not, rephrase or drop.
- Does an average fan need to know the exact record to have any chance? Reject.
- Is the answer already in the prompt, prior reveal or another day's bonus fact? Reject.
- Are historical windows biased around the same relative scale position? Keep the existing build gate.
- Is a theme title hiding spoilers or editorially unnecessary? Keep it spoiler-free and concise.

## First look at seven upcoming days (audit, NOT a publication change)
- **Nov 22, Russell/Wilt/Baylor:** Q1 eight Celtics titles is a decent hook; Q4 quarter rebounds and Q5 half rebounds feel too similar and too obscure under a shot clock. Replace one with an iconic Wilt/Russell moment through the canonical factory.
- **Nov 23, 72–10 Bulls:** Strong recognizable opener, but two Rodman rebound angles compete. Consider an MJ/Pippen moment near the finish.
- **Nov 24, 2006/2011 Finals:** Strong narrative and finale. Favor this structure.
- **Nov 25, Splash season:** Strong subject familiarity. Keep Curry's record overtime as the finale.
- **Nov 26, Rip City:** Five obscure historical splits is a poor casual-fan day. Highest-priority content rebuild. Keep the story but replace at least two prompts with estimable, resonant NBA questions.
- **Nov 27, Mamba:** Great household-name hook; a full run of Kobe facts risks narrow variety. Candidate for novice testing.
- **Nov 28, Rock bottom:** Themed losing streak narrative is interesting; make the last reveal vivid rather than another dry number.

## Workflow and release safeguards
- Generate replacement candidates via docs/QUESTION-FACTORY.md and its actual source checks.
- Independent source and editorial approval for all replacements.
- Do not re-order or change a published score fingerprint; never invalidate saved results or prior links.
- Future pre-release changes go through the NBA calendar publisher, content locks and full CI, not client-only runtime reshuffling.
- Test the candidate slate with five casual NBA fans and five enthusiast NBA fans; record which question caused stall, frustration, laughter or surprise. A 24-second timer is a content stress test.
- Measure first-round touch, each lock, five-question completion and next-day return. Retention effects are hypotheses until actual cohort data are collected.

## V3 mixed-slate publication — 2026-11-22

This change remixes **only the 66 not-yet-published NBA slates** (2026-11-23 onward) from already sourced, reviewed numeric facts. Every question retains its original ID, answer, scoring scale, source excerpt, reveal and difficulty; no new sourced claims are invented. Each day uses five different storylines/teams rather than five splits of a single club. The canonical `data/nba/calendar.json` and generated `content/days/*.json` plus future entries of `content/published.lock.json` must stay byte-consistent.

**Editorial caveat:** 66 opening slots but only 42 existing eligible easy questions currently meet the combined interest >=4, recognizability >=4, estimability >=3 bar. We front-load those 42 into the first 42 future days. The final 24 days retain the less compelling sourced easy candidates pending new independent fact research and verification. No weaker easy is reclassified merely to pass a numerical gate. All future slates are labelled as mixed; the previous single-team theme title and recap no longer represent the content.

**Remaining human gate:** an independent basketball editor must review each remixed five-question arc, especially Q5, and confirm that the daily variety feels fun rather than mechanically shuffled. The scripts and automated checks alone cannot establish enjoyment. Run full `content:publish:check`, `content:check`, `nba:report:check`, `survival:catalog:check`, `factory:check` and complete CI before merging. This worker cannot claim those checks ran locally.

## Editorial re-sequencing follow-up — 2026-11-22

This worker swapped **13** previously source-documented, already high-rated medium Q2 questions into weaker future Q1 slots, and moved each displaced weaker opener to the vacated Q2 slot. Original numerical answers, source URLs, source excerpts, fun facts and ratings were **not altered**. Only difficulty labels and editorial reasons were changed for the swapped facts. 22 future daily slates and their future-only scoring locks were regenerated deterministically from the canonical NBA data shape. No published day on or before 2026-11-22 was changed.

This is **partial remediation, not editorial PASS**: 11 future Q1 remain below the engagement threshold. The moved specialist Q2 questions and all Q5 finales still need independent basketball-fan review; source excerpts are inherited from the existing corpus and were not independently re-opened in this run. The existing Q1 validator still warns on post-January-3 dates. Run `node --experimental-strip-types scripts/nba/editorial-audit.ts --strict` to inspect remaining failures; it intentionally fails while there are blockers. Run the canonical publisher and full content/source/CI gates before integrating. No rating was inflated to meet the threshold.

Swap record (date, new opener, old opener moved to source date Q2):
- 2027-01-14: nba-hawks15-january-wins ⇄ 2026-11-27: nba-warriors75-season-wins
- 2027-01-23: nba-paul08-regular-apg ⇄ 2027-01-03: nba-booker17-70
- 2027-01-09: nba-nash05-regular-apg ⇄ 2027-01-04: nba-rockets18-wins
- 2027-01-16: nba-miller95-8-points ⇄ 2027-01-08: nba-celtics84-wins
- 2027-01-04: nba-kawhi19-playoffs-ppg ⇄ 2026-12-01: nba-miller92-57
- 2027-01-10: nba-giannis21-playoffs-ppg ⇄ 2026-12-11: nba-bucks71-wins
- 2027-01-12: nba-cavs09-home-wins ⇄ 2026-11-26: nba-shot-clock-24
- 2027-01-15: nba-iverson01-season-ppg ⇄ 2026-12-18: nba-pistons89-wins
- 2027-01-05: nba-jordan86-63 ⇄ 2027-01-10: nba-allstar10-attendance
- 2027-01-06: nba-spurs14-march-wins ⇄ 2027-01-12: nba-howard09-g4-blocks
- 2027-01-07: nba-rose11-season-ppg ⇄ 2026-12-10: nba-jordan93-g4-55
- 2027-01-13: nba-jokic23-finals-average ⇄ 2027-01-05: nba-lakers00-wins
- 2027-01-18: nba-lebron16-finals-ppg ⇄ 2026-12-16: nba-spurs14-streak


## Future-only source-verified opener replacement — 2026-11-22

Two independently checked Wikipedia article excerpts substantiate new numeric questions. On future 2027-01-08, the opening `nba-robinson94-71` is replaced by `nba-kobe06-second-half-55` (55 second-half points in Kobe Bryant's 81-point game, https://en.wikipedia.org/wiki/Kobe_Bryant%27s_81-point_game). On future 2027-01-24, `nba-gsw15-combined-wins` is replaced by `nba-curry16-season-threes-402` (402 made threes in Curry's 2015–16 season, https://en.wikipedia.org/wiki/2015%E2%80%9316_Golden_State_Warriors_season). Five-question difficulty and diversity checks were preserved; no previous answer/rating was inflated. The displaced January questions remain in reserve, with canonical `calendar.reserveNotBefore` holds until 2027-01-09 and 2027-01-25, respectively, so they **cannot appear early in Survival**. A regression test protects this embargo.

One-time GitHub Actions publisher run [45067168488](https://github.com/Atiyk/Stat-Window/actions/runs/45067168488) passed `content:publish`, `nba:db`, `nba:report:check`, `content:publish:check`, `survival:catalog:check`, content/trivia/factory checks, typecheck, 373 unit tests and build. It generated exactly two future day files, the scoring lock, reports and Survival catalog. No day on or before November 22 was altered. The temporary workflow was removed after success.

**Still blocked, not editorial PASS:** after these changes, 9 future Q1 and 66 future Q5 are flagged under the agreed rating thresholds. Automated ratings are triage, not evidence that a fan enjoys a question; each final needs independently checked editorial quality and provenance. Do not release as a complete V3 editorial slate before the remaining work and final exact-SHA CI, WebKit and independent editorial critic approval.

## Future-only verified replacements — November 22, 2026

Nine additional January 2027 weak openers were replaced with source-documented recognizable NBA star moments, bringing future weak Q1 to zero under the 4/4/3 numerical audit. The other two weak openers (Jan 8, Jan 24) had already been fixed in the same worker branch with Kobe and Curry. Two Nov 23–24 weak expert finales were replaced with sum-based memorable 2016 Cleveland and Splash Brothers events. The other 64 weak Q5 still require new sourced fact research; this is explicitly NOT release/editorial PASS.

Eleven displaced future-only questions were retired from the scheduled corpus. The earlier two displaced January questions (David Robinson's 71 and 2014–15 Warriors combined wins) remain in Survival reserve with original-date embargoes (January 9 and January 25, 2027 respectively), preserving the existing no-spoiler reserve regression test and avoiding cutover beta supply changes. No 2026-11-22-or-earlier daily record or score fingerprint was changed. All 11 new facts have cited Wikipedia excerpts and three sourced bonus facts; ratings are editorial judgments and were not increased on preexisting records.

Replacement evidence and why it is estimable:
- 2027-01-11 Q1, `nba-mitchell23-seventy-one`: A recent Cleveland comeback with a star scorer and a memorable 70-point outing; bounded high-end estimate. Source https://en.wikipedia.org/wiki/Donovan_Mitchell — “career-high, and Cavaliers-record 71 points, along with eight rebounds and 11 assists”.
- 2027-01-17 Q1, `nba-luka24-73-hawks`: Luka's widely shared scoring explosion is a recent star moment; an informed fan can bracket a high career-best total. Source https://en.wikipedia.org/wiki/Luka_Don%C4%8Di%C4%87 — “finishing with a career-high 73 points (shooting 25-of-33 overall, with eight three-pointers made)”.
- 2027-01-19 Q1, `nba-embiid24-70-spurs`: A recent MVP and career-high 70-point night provide a modern, relatable range-estimation anchor. Source https://en.wikipedia.org/wiki/Joel_Embiid — “On 22 January, Embiid scored 70 points along with 18 rebounds and five assists”.
- 2027-01-20 Q1, `nba-jokic23-playoff-triple-doubles`: Jokić's championship and triple-double reputation are broadly known; postseason length bounds the estimate. Source https://en.wikipedia.org/wiki/Nikola_Joki%C4%87 — “Most triple-doubles in the same postseason (10): Denver Nuggets, 2022–23”.
- 2027-01-21 Q1, `nba-klay15-quarter-37`: A widely circulated iconic quarter, not an arbitrary micro-split; bounds come from ordinary quarter scoring. Source https://en.wikipedia.org/wiki/Klay_Thompson — “In the third quarter of that game, he scored an NBA-record 37 points for a single quarter”.
- 2027-01-22 Q1, `nba-curry23-game7-fifty`: Recent star elimination game, familiar rivalry and a meaningful single-game scoring estimation band. Source https://en.wikipedia.org/wiki/Stephen_Curry — “In Game 7 of the Warriors' first round playoff series against the Sacramento Kings, Curry scored a playoff career-high 50 points”.
- 2027-01-25 Q1, `nba-lillard23-seventy-one`: Famous deep-range shooter in a recognizable modern scoring moment; estimable relative to other 70-point games. Source https://en.wikipedia.org/wiki/Damian_Lillard — “a career-high and Blazers franchise-high 71 points with a career-high and Blazers franchise-high 13 three-pointers made”.
- 2027-01-26 Q1, `nba-wemby24-five-five-points`: Wemby's famous all-around rookie game is recognizable; defining five-by-five makes the bound understandable. Source https://en.wikipedia.org/wiki/Victor_Wembanyama — “Wembanyama put up a five-by-five with 27 points, 10 rebounds, eight assists, five steals, and five blocks”.
- 2027-01-27 Q1, `nba-tatum23-game7-51`: A recent Celtics-Sixers playoff rivalry and a widely known star performance provide a fair, high-stakes estimate. Source https://en.wikipedia.org/wiki/Jayson_Tatum — “he scored a playoff career-high 51 points in a 112–88 victory over the Philadelphia 76ers”.
- 2026-11-23 Q5, `nba-lebron-kyrie16-g5-combined-82`: The iconic 3–1 comeback and two famous scorers create a difficult but approachable two-player total. Source https://en.wikipedia.org/wiki/2016_NBA_Finals — “James and Irving each scored 41 points to become the first teammates in Finals history to score 40 or more in the same game.” (derived: LeBron 41 + Kyrie 41 = 82 points combined, both figures in the cited sentence.).
- 2026-11-24 Q5, `nba-splash16-duo-threes-678`: Two iconic shooters from the 73-win Warriors year supply a meaningful expert combined-total estimate. Source https://en.wikipedia.org/wiki/Klay_Thompson — “a record they broke the following season with 525 and again in the 2015–16 season with 678”.

**Required after branch publication:** canonical publisher + `nba:report` + `survival:catalog` must regenerate future day files, scoring locks, derived reports and spoiler-safe Survival; run full `content:publish:check`, `nba:report:check`, `survival:catalog:check`, `content:trivia:check`, `content:check`, `factory:check`, TypeScript, unit and source rights checks. Run `scripts/nba/editorial-audit.ts --strict` (expected to fail on remaining Q5 until more improvements). Independent critic sign-off and fan testing have not occurred.


The 2026-11-22 canonical source/score gates exposed a regression test requiring the two displaced Q1 records in the spoiler-embargoed reserve. Those exact original sourced records were restored without changing their ratings or original source excerpts. The reserve release dates match the day after each prior January slot.

## Three further memorable Finals and playoff finales (November 22, 2026)

Nov 25–27 Q5 replaced by a playoff-arc scoring estimate from Kawhi Leonard's 2019 title, Jimmy Butler's record 2023 eighth-seed upset, and the full 2010 Lakers-Celtics Game 7 point total. Each answer was checked against the specific linked Wikipedia passage; all bonus variants include short citations. No historical days or original fact ratings changed; the displaced future-only expert records were retired instead of being silently reclassified. This brings future numerical Q5 failures to **61/66**, and Q1 remains at 0/66. Independent fan appeal review is outstanding.
- Nov 25 Q5 — `nba-kawhi19-playoff-points-732`: Kawhi's historic 2019 Raptors title is iconic; a postseason of around two dozen games at roughly 30 points yields a plausible expert estimate. Evidence https://en.wikipedia.org/wiki/Kawhi_Leonard, excerpt “Leonard scored 732 points during the 2019 playoffs; this was the third-best scoring total for a single NBA postseason in league history”.
- Nov 26 Q5 — `nba-butler23-56-bucks-upset`: Butler's signature 2023 eighth-seed playoff upset supplies a famous, compelling game and a bounded superstar scoring challenge. Evidence https://en.wikipedia.org/wiki/2023_NBA_playoffs, excerpt “Jimmy Butler scored a career-high 56 points, which included 21 in the fourth quarter”.
- Nov 27 Q5 — `nba-kobe10-celtics-g7-combined`: Kobe's memorable Lakers-Celtics title decider provides a real two-team score-estimation challenge rather than an obscure quarter statistic. Evidence https://en.wikipedia.org/wiki/2010_NBA_Finals, excerpt “Boston Celtics 79, Los Angeles Lakers 83” (2010 Finals Game 7: Boston 79 + Los Angeles 83 = 162 combined points.).

Official generated future locks/day files, NBA reports and Survival tags must be refreshed by the one-time GitHub worker workflow, with full content, factory, trivia, typecheck, unit and build gates. Reviewer must still evaluate the 61 other Q5 slots; no player testing or external release approval has been claimed.

## Eight source-checked NBA expert finales (2026-11-22; independent critic review pending)

Eight future Q5 questions on November 28–December 5 now cover well-known NBA moments with estimable numerical outcomes rather than obscure specialist splits. Eight displaced future-only questions were retired; original ratings were not raised or released prematurely via Survival. Each replacement includes an approved Wikipedia primary excerpt and three bonus-source excerpts, with explicit arithmetic where relevant. Dates on/before the dynamic New York release cutoff remain immutable.

**Source review and estimation rationale:**
- 2026-11-28 Q5 `nba-wade06-g5-ft-scoring-share`: A recognizable controversial Finals night with a percentage fans can estimate; the near-half foul-line scoring share is startling. https://en.wikipedia.org/wiki/2006_NBA_Finals, excerpt “Wade finished the game with 43 points while setting an NBA Finals record for most made free throws in a game with 21.”; derivation 21 / 43 × 100 = 48.837%, rounded to 49%..
- 2026-11-29 Q5 `nba-murray-mitchell20-game4-combined`: Two memorable young stars in an unprecedented bubble duel; their combined offensive outburst offers an informed scoring estimate. https://en.wikipedia.org/wiki/Jamal_Murray, excerpt “50 points, along with 11 rebounds and 7 assists, in a 129–127 loss to the Jazz. With Donovan Mitchell scoring 51”; derivation Jamal Murray 50 + Donovan Mitchell 51 = 101 combined points..
- 2026-11-30 Q5 `nba-lakers00-portland-g7-comeback`: The iconic Kobe-to-Shaq alley-oop makes a high-stakes double-digit deficit recognizable and estimable. https://en.wikipedia.org/wiki/2000_NBA_playoffs, excerpt “In Game 7, the Lakers overcame a 16-point deficit (71–55) and sealed the victory with Kobe Bryant delivering an alley-oop to Shaquille O'Neal.”.
- 2026-12-01 Q5 `nba-lillard19-okc-winner-distance`: A famously replayed buzzer-beater: compare its distance with the three-point arc and midcourt for a plausible estimate. https://en.wikipedia.org/wiki/2019_NBA_playoffs, excerpt “Damian Lillard scored 50 points in Game 5 and finished off the series by hitting a 37-foot three at the buzzer to break a 115–115 tie”.
- 2026-12-02 Q5 `nba-wolves24-denver-game7-comeback`: A high-profile Ant-versus-Jokić Game 7 upset, with a comeback deficit fans can bracket from basketball scoring swings. https://en.wikipedia.org/wiki/2024_NBA_playoffs, excerpt “The Timberwolves overcame a 20–point deficit to win game 7 against the Nuggets, the largest game 7 comeback in NBA playoffs history.”.
- 2026-12-03 Q5 `nba-celtics08-allen-kg-g6-combined`: Boston's legendary Big Three title and two famous stars make an estimable combined total, with a pleasing equal-scoring reveal. https://en.wikipedia.org/wiki/2008_NBA_Finals, excerpt “Pts: Allen, Garnett 26 each”; derivation Ray Allen 26 + Kevin Garnett 26 = 52 combined points..
- 2026-12-04 Q5 `nba-klay16-okc-game6-41`: The well-known 'Game 6 Klay' rescue is an iconic elimination-game performance whose scoring total can be estimated. https://en.wikipedia.org/wiki/2016_NBA_playoffs, excerpt “Klay Thompson, who scored a series-high 41 points and made an NBA playoff record 11 3s.”.
- 2026-12-05 Q5 `nba-cp3-2022-perfect-playoff-shots`: A spectacular perfect postseason shooting night with a boundable number of attempts and a satisfying record reveal. https://en.wikipedia.org/wiki/2022_NBA_playoffs, excerpt “Chris Paul scored 33 points on a perfect 14-for-14 from the field (including one three-pointer)”.

After this batch: Q1 failing thresholds 0; Q5 failing 4/4/3/4 53/66. All editorial ratings remain human judgments, not actual fan playtest results. A strict Q5 audit and independent critic approval remain mandatory before integration. Canonical regeneration through the one-time worker branch workflow and original publisher, trivia, Survival, source/factory, typecheck, unit and build gates is required.

NBA canonical franchises: `MIN` (Minnesota Timberwolves) added to `data/nba/franchises.json` to support the cited May 2024 Denver elimination finale; no player/client/server changes. Exact NBA franchise identifier, not a warning suppression.

**Survival regression preservation:** Elgin Baylor's originally sourced 1962 Finals scoring record remains a non-daily expert reserve, embargoed until December 3 (the day after its previously scheduled December 2 future slot). This preserves the validator's standing-record-with-as-of fixture without weakening tests and prevents early Survival spoilers. The new December 2 Timberwolves finale stays scheduled.

## Six additional NBA finales (2026-11-22; independent reviewer pending)

Future Q5s December 6–11 have been replaced by genuinely memorable estimable NBA moments: Luka's buzzer-beating bubble triple-double, Brunson's Knicks playoff record, Harden's scoring feat at Madison Square Garden, Lillard's playoff three-point barrage, Curry's early MSG breakout, and Jokić–Murray's landmark double triple-double. Old future-only expert facts were retired; their ratings were not raised, and released days remain byte-locked. Every new fact has Wikipedia short excerpts and three sourced bonus variants.

**Per-question fact and editorial notes:**
- 2026-12-06 Q5 `nba-luka20-clippers-buzzer-43`: Luka's celebrated bubble buzzer-beater against the Clippers is a recognizable, estimable superstar scoring night. Primary: https://en.wikipedia.org/wiki/2020_NBA_playoffs; excerpt “His winning shot capped an incredible triple-double performance with 43 points, 17 rebounds, and 13 assists.”.
- 2026-12-07 Q5 `nba-brunson24-philly-47`: A modern Knicks leader in a marquee Sixers series; estimate a record-breaking offensive night, not an obscure statistic. Primary: https://en.wikipedia.org/wiki/2024_NBA_playoffs; excerpt “Jalen Brunson scored 47 points, setting a Knicks franchise playoff record en route to securing a commanding 3–1 series lead back to New York.”.
- 2026-12-08 Q5 `nba-harden19-msg-61`: Harden's career-high MSG showcase is a recognizable scorer-at-a-famous-arena challenge with a fair point-total range. Primary: https://en.wikipedia.org/wiki/James_Harden; excerpt “On January 23, Harden scored a career-high 61 points to go with 15 rebounds in a 114–110 win over the New York Knicks”.
- 2026-12-09 Q5 `nba-dame21-playoffs-12-threes`: Dame's famous double-overtime shooting eruption invites a plausible estimate of an extraordinary three-point total. Primary: https://en.wikipedia.org/wiki/Damian_Lillard; excerpt “behind an NBA playoff record 12 made three-pointers, as well as 10 assists.”.
- 2026-12-10 Q5 `nba-curry13-knicks-54`: Curry's famous MSG arrival as a scoring superstar is a known moment with an estimable high game total. Primary: https://en.wikipedia.org/wiki/2012%E2%80%9313_NBA_season; excerpt “On February 27, 2013, Stephen Curry scored 54 points but his Warriors lost to the Knicks, 109–105.”.
- 2026-12-11 Q5 `nba-jokic-murray23-finals-g3-20-assists`: First-ever duo of 30-point triple-doubles in a Finals game supplies an iconic and estimable two-playmaker assist total. Primary: https://en.wikipedia.org/wiki/2023_NBA_Finals; excerpt “while their 20 assists matched Miami's total of 20.”.

**Numerical audit:** 0/66 future weak Q1 and 47/66 future weak Q5 under 4/4/3/4. This is a subjective editorial estimate, not player testing; source excerpts need independent review. The strict Q5 gate must remain red while any finale fails. Regenerate official future daily files, locks, NBA report and Survival using one-time free worker-only publisher with full build, source, trivia, factory and test checks. No PR, integration, main or deployment changes.

### Strict Q1 hard-gate regression (2026-11-22)

Removed the January 3, 2027 warning exemption from `scripts/nba/model.ts`: every mixed slate on or after November 23, 2026 now fails canonical NBA validation if Q1 interest <4, recognizability <4 or estimability <3. Three new negative tests lower one rating at a time on January 27 and require errors (never warnings). Existing published dates, numerical facts, scoring ranges and generated puzzle order were not changed. This strengthens the publisher's release gate; it does **not** excuse the 47 weak Q5 finalists, which continue to fail the strict editorial audit.

## Twelve additional source-reviewed future NBA Q5 finales — 2026-11-22 (not release-approved)

Replaced the twelve future-only expert finales on December 12–23 with sourced memorable and estimable NBA moments, without re-rating old questions or touching any 2026-11-22-or-earlier game. The replaced future-only expert facts were retired from the canon rather than made immediately available in Survival. Every new fact includes an approved Wikipedia source excerpt and three independently cited short bonus variants. The same five-question slot ordering, remaining Q1 hooks, published saves, deep links and historical scoring fingerprints stay intact.

**Why these finishes are worth playing and what supports them:**
- 2026-12-12 Q5 `nba-ant24-nuggets-g1-43`: A recognizable recent Ant-vs-Jokić series and record-setting scoring debut; fans can estimate a superstar playoff explosion. Primary evidence: https://en.wikipedia.org/wiki/2024_NBA_playoffs, “franchise playoff-record 43 points”.
- 2026-12-13 Q5 `nba-westbrook17-50-nuggets-winner`: An iconic MVP-season Westbrook performance and buzzer-beater; fans can estimate an extraordinary star scoring night. Primary evidence: https://en.wikipedia.org/wiki/Russell_Westbrook, “Westbrook scored 18 of his 50 points”.
- 2026-12-14 Q5 `nba-jordan92-finals-shrug-first-half-35`: Jordan's six-three first-half shrug is NBA lore; estimating a massive half-game scoring total is meaningful and surprising. Primary evidence: https://en.wikipedia.org/wiki/1992_NBA_Finals, “Jordan had 35, Baylor had 33”.
- 2026-12-15 Q5 `nba-lebron11-finals-g4-eight`: A famous LeBron-Dirk Finals turning point; fans can intuitively estimate how far below superstar scoring a nightmare game fell. Primary evidence: https://en.wikipedia.org/wiki/2011_NBA_Finals, “LeBron James scored just 8 total points in Game 4”.
- 2026-12-16 Q5 `nba-durant21-nets-bucks-g5-49`: KD's famous near-50-point triple-double against Milwaukee is a recognizable, estimable postseason masterpiece. Primary evidence: https://en.wikipedia.org/wiki/2021_NBA_playoffs, “Pts: Kevin Durant 49”.
- 2026-12-17 Q5 `nba-shaq00-finals-g2-24-boards`: The iconic Shaq-and-Kobe title run and a huge 40-point double-double make 24 rebounds an estimable exceptional total. Primary evidence: https://en.wikipedia.org/wiki/2000_NBA_Finals, “Shaq led both teams with 40 points and 24 rebounds”.
- 2026-12-18 Q5 `nba-jokic25-61-point-triple-double`: A recent Jokić scoring-and-passing masterpiece with a stunning 60-point triple-double; estimating a huge superstar output is fair. Primary evidence: https://en.wikipedia.org/wiki/Nikola_Joki%C4%87, “61 points, 10 rebounds and 10 assists”.
- 2026-12-19 Q5 `nba-vince01-sixers-first-half-eight-threes`: The Vince-versus-Iverson playoff shootout is familiar basketball history; an extreme but estimable first-half three-point burst. Primary evidence: https://en.wikipedia.org/wiki/Vince_Carter, “Most three-point field goals made in one half: 8”.
- 2026-12-20 Q5 `nba-kyrie16-finals-g7-shot-53-sec`: Kyrie's iconic title-winning three is a widely replayed clutch moment; a late-game time remaining is intuitive to estimate. Primary evidence: https://en.wikipedia.org/wiki/2016_NBA_Finals, “with 53 seconds remaining in the game”.
- 2026-12-21 Q5 `nba-wemby24-10-blocks-blazers`: Wemby's breathtaking two-way game against Portland is modern highlight material; a double-digit block total makes an exciting estimate. Primary evidence: https://en.wikipedia.org/wiki/Victor_Wembanyama, “tied his career-high 10 blocks”.
- 2026-12-22 Q5 `nba-shai25-finals-g7-12-assists`: The 2025 championship decider and MVP are recognizable; a guard's double-digit playmaking output is a fair expert estimate. Primary evidence: https://en.wikipedia.org/wiki/2025_NBA_Finals, “Asts: Shai Gilgeous-Alexander 12”.
- 2026-12-23 Q5 `nba-trae21-bucks-g1-48`: Trae's first Eastern finals game against Giannis was a memorable Atlanta upset; estimating his breakout scoring is approachable. Primary evidence: https://en.wikipedia.org/wiki/2021_NBA_playoffs, “48 points in his conference finals debut”.

**Remaining numerical future editorial inventory:** weak Q1 = 0 / 66; weak Q5 = 35 / 66 under Q5 interest≥4, recognizability≥4, estimability≥3 and surprise≥4. Ratings are editorial judgments and not actual audience testing; independent human source verification, basketball critic and eventual player research remain open. Do not claim a strict Q5 PASS while any are below threshold. Canonical publisher, future-only generated days/locks, NBA report, Survival catalogue, Question Factory, rights, original trivia, typecheck, full tests and production build must pass before any integration.

## Eight iconic late-December future NBA Q5 (2026-11-22; human approval pending)

December 24–31 future Q5 replacements use Kawhi's four-bounce 2019 Game 7, rookie Magic at center, Ja Morant's 2022 Warriors duel, Jordan's Flu Game, Luka's Gobert 2024 game-winner, Tatum's 2022 elimination game, Steph's 62, and Kevin Love's 30–30. Each source cited is a short Wikipedia passage and all three bonus variants cite approved article text; no legacy score/lock/order changes or arbitrary rating increases. Old future-only microstat questions retired rather than promoted into immediate Survival.

**Research evidence and estimating rationale:**
- 2026-12-24 Q5 `nba-kawhi19-philly-game7-41`: A universally replayed Raptors title-run moment; a fan can estimate Kawhi's high-stakes Game 7 scoring output. Source: https://en.wikipedia.org/wiki/Kawhi_Leonard, primary excerpt “He finished the game with 41 points on 16-of-39 shooting.”.
- 2026-12-25 Q5 `nba-magic80-finalsg6-center-42`: Magic's all-position 1980 rookie Finals clincher is a memorable NBA legend and estimable huge scoring game. Source: https://en.wikipedia.org/wiki/1980_NBA_Finals, primary excerpt “Magic Johnson scored 42 points, including all 14 of his free-throw attempts.”.
- 2026-12-26 Q5 `nba-ja22-warriors-game2-47`: Ja versus Curry is an engaging modern rivalry, with an estimable near-50-point star playoff night. Source: https://en.wikipedia.org/wiki/2022_NBA_playoffs, primary excerpt “Ja Morant scored 47 points to match his postseason high”.
- 2026-12-27 Q5 `nba-jordan97-flu-g5-38`: The unforgettable Jordan Flu Game is recognizable across generations; estimating his scoring while ill is a fair challenge. Source: https://en.wikipedia.org/wiki/1997_NBA_Finals, primary excerpt “Jordan played 44 minutes, finishing the game with 38 points, 7 rebounds, 5 assists, 3 steals and 1 block.”.
- 2026-12-28 Q5 `nba-luka24-wolves-g2-32`: Luka's clutch shot over Gobert was a recent widely shared highlight; his point total is an approachable postseason estimate. Source: https://en.wikipedia.org/wiki/2024_NBA_playoffs, primary excerpt “Pts: Luka Dončić 32”.
- 2026-12-29 Q5 `nba-tatum22-bucks-g6-46`: A recent Tatum-versus-Giannis elimination-game duel; guessing a star's rescue performance is understandable and exciting. Source: https://en.wikipedia.org/wiki/2022_NBA_playoffs, primary excerpt “Jayson Tatum led the way with 46 points, nine rebounds and four assists”.
- 2026-12-30 Q5 `nba-curry21-blazers-62`: Two famous rivals and Curry's historic personal scoring peak make a natural, estimable superstar night. Source: https://en.wikipedia.org/wiki/Stephen_Curry, primary excerpt “On January 3, 2021, Curry scored a career-high 62 points on 18-of-31 shooting”.
- 2026-12-31 Q5 `nba-love10-knicks-thirty-one-boards`: The celebrated Kevin Love 30–30 game offers a familiar all-around feat and an estimable extraordinary rebound total. Source: https://en.wikipedia.org/wiki/Kevin_Love, primary excerpt “when he recorded 31 points along with a career-high 31 rebounds.”.

**Remaining numerical future inventory:** 0/66 Q1 below 4/4/3; 27/66 Q5 below 4/4/3/4. Ratings are editor judgment and not audience research or independent critic PASS. Strict Q5 release gate remains red. Rebuild only future daily files/locks, NBA reports and Survival with the canonical one-off branch-only GitHub workflow; verify legacy published fingerprints, source rights, trivia spoiler, factory, TypeScript, tests and production build.

**Duplicate correction (late December):** the first source-check workflow rejected proposed Magic 1980 and Jordan 1997 Flu Game Q5 replacements because the very same scored events already existed in canonical NBA facts. December 25 now uses Carmelo's sourced 2014 MSG 62-point performance; December 27 now uses LeBron's sourced 2012 elimination Game 6 at Boston, 45 points. Neither original Magic nor Jordan record, rating, score nor placement was changed. Six other newly sourced finales remain intact.


## January 1–6 Q5 source-checked upgrade batch — 2026-11-22

Six future-only expert finales now use recognizable NBA moments instead of specialist trivia. All six displaced records are retained with unmodified provenance in the reserve, each with a day-after-original-slot `calendar.reserveNotBefore` embargo to prevent early Survival spoilers. No existing question ratings were raised or historical/active day slots changed. The first four slots are unchanged except a source-preserving hard-Q3 swap between January 1 and January 5 to avoid exceeding the existing two-questions-per-stat-family cap. All sources below are CC BY-SA Wikipedia article prose, with three short attributed bonus excerpts per new fact. This is **author-source review only**, not independent editorial certification or fan testing.

- **2027-01-01 Q5** `nba-rose18-emotional-fifty` (50): https://en.wikipedia.org/wiki/Derrick_Rose; quoted evidence “Rose scored a career-high 50 points in a 128–125 win over the Utah Jazz”. Replaces `nba-rockets08-streak` (Survival not before **2027-01-02**). Rose's tearful 2018 return is an emotional NBA moment with a fair superstar scoring guess.
- **2027-01-02 Q5** `nba-isiah88-finals-injured-quarter-25` (25): https://en.wikipedia.org/wiki/1988_NBA_Finals; quoted evidence “Thomas, with his bad ankle, scored 11 of the Pistons' last 15 points of the quarter to finish with 25”. Replaces `nba-powe08-g2` (Survival not before **2027-01-03**). Isiah's injured-ankle Finals legend makes an extraordinary quarter a meaningful NBA history estimate.
- **2027-01-03 Q5** `nba-lebron07-final-twentyfive` (25): https://en.wikipedia.org/wiki/2007_NBA_playoffs; quoted evidence “James scored the Cavaliers' final 25 points, including all 18 points in overtime”. Replaces `nba-lebron15-g1-fga` (Survival not before **2027-01-04**). A superstar's 25 unanswered team points in a double-OT playoff thriller offers an iconic estimable comeback.
- **2027-01-04 Q5** `nba-celtics08-finals-g4-comeback-24` (24): https://en.wikipedia.org/wiki/2008_NBA_Finals; quoted evidence “The Lakers held their ground for most of the third quarter, leading by as many as 24 points.”. Replaces `nba-gsw16-mavs-39-threes` (Survival not before **2027-01-05**). A dramatic Kobe-era championship comeback is more memorable and estimable than an obscure combined three-pointer total.
- **2027-01-05 Q5** `nba-mitchell20-bubble-fiftyseven` (57): https://en.wikipedia.org/wiki/Donovan_Mitchell; quoted evidence “On August 17, 2020, Mitchell scored 57 points in a 125–135 overtime loss to the Nuggets”. Replaces `nba-walton77-g5-dreb` (Survival not before **2027-01-06**). The televised bubble shootout and Donovan Mitchell's huge performance are memorable for contemporary NBA fans.
- **2027-01-06 Q5** `nba-bird85-hawks-sixty` (60): https://en.wikipedia.org/wiki/Larry_Bird; quoted evidence “Bird scored a career-high and franchise record 60 points in a game against the Atlanta Hawks.”. Replaces `nba-wilt62-week-average` (Survival not before **2027-01-07**). Bird's legendary 60-point answer is a distinctive 1980s story and a reasonable high-end scoring guess.

**After these six replacements, expected numeric triage:** 0/66 weak Q1; **21/66 weak Q5** under interest ≥4, recognizability ≥4, estimability ≥3, surprise ≥4, pending the full audit and publisher. New ratings are editorial hypotheses rather than audience measurements. Required next: canonical `content:publish`, `nba:db`, `nba:report`, `survival:catalog`, strict source/factory/trivia and spoiler checks, historical fingerprint immutability, typecheck, unit tests and build; independent critic still required on exact integrated SHA. No production change is authorized here.

**Canonical publisher root-cause correction (2026-11-22):** [GitHub Actions 45074959208](https://github.com/Atiyk/Stat-Window/actions/runs/45074959208) failed at `content:publish` because Jan 5 contained 3 `points-game` questions. The original Jan 1 Q3 `nba-hawks86-third-quarter` (hard, Atlanta team-period) and Jan 5 Q3 `nba-sprewell99-g5` (hard, New York individual points game) were exchanged. Their answers, ranges, difficulty, source URLs, existing ratings and fun-facts were not edited; both are future-unplayed puzzles. Preflight structural inspection over all 66 future days confirms no >2 per stat family, franchise, player, no adjacent equal family and >=3 stat families per day. The one-time workflow is retriggered for authoritative full QA; **do not claim success before its exact SHA passes**.

**Spoiler-audit root cause and copy correction (2026-11-22):** [One-time run 45075121604](https://github.com/Atiyk/Stat-Window/actions/runs/45075121604) passed canonical publisher, historical-lock protection, NBA reports, Survival generation and content checks, then failed the original-trivia spoiler check for three unrelated numeric collisions. (1) Jan 1 Billups bonus #1 said '50%' and could reveal that day's later Rose Q5=50; (2) Dec 14 Steve Kerr bonus #1 disclosed '39' that matched a future Survival-reserved Warriors three-point fact; (3) Jan 4 Celtics comeback bonus #2 said '21–3', matching a reserved 2008 Celtics fact's 21-point answer. All three **bonus display texts only** were rewritten to remove incidental numeric answer tokens; source URLs and evidence quotes stayed intact and still support the new descriptions. No scored answers, calendar slots, historical trivia, or validators were edited. A second branch-only canonical gate must pass before integration.


## Five source-verified January 7–11 expert NBA finales — 2026-11-22

Follow-on future-only Q5 source batch focused on instantly identifiable shots and an inferable team-series statistical puzzle. Existing question source/scoring/rating fields and all historical dates are unchanged. The five originals retain their full data in reserve with explicit day-after-original-slot Survival embargoes. New scoring/editing judgments are not empirical fan approval. Each new question has three distinct short Wikipedia-supported post-answer bonuses and a bounded numeric slider.

- **2027-01-07**: `nba-ad20-lakers-ten-straight-wcf-winner` (answer 10 points) replaces `nba-thunder24-cup-3pa`, reserved until 2027-01-08. Wikipedia https://en.wikipedia.org/wiki/Anthony_Davis; excerpt “scoring the last 10 points for the Lakers in a 105–103 win for 2–0 lead in the series.”. The Davis buzzer-beater is a recognizable 2020 bubble memory with a surprising but bounded run of straight points.
- **2027-01-08**: `nba-lillard14-rockets-series-winner-nine-tenths` (answer 0.9 seconds) replaces `nba-spurs99-playoff-streak`, reserved until 2027-01-09. Wikipedia https://en.wikipedia.org/wiki/2014_NBA_playoffs; excerpt “Chandler Parsons hit a reverse layup with 0.9 seconds remaining but the Rockets' hearts were broken when Damian Lillard”. The playoff-series buzzer-beater is memorable, and fans can reason about how little time an inbound-and-shot requires.
- **2027-01-09**: `nba-cavs-warriors16-game7-tied-six-games-610` (answer 610 points per team) replaces `nba-heat08-wins`, reserved until 2027-01-10. Wikipedia https://en.wikipedia.org/wiki/2016_NBA_Finals; excerpt “both teams entered Game 7 with the same total points scored through six games (610 points each)”. A curious hidden statistic in one of basketball's best-known Finals invites a genuine six-games-by-100-points estimate.
- **2027-01-10**: `nba-curry22-allstar-sixteen-threes` (answer 16 three-pointers) replaces `nba-spurs24-losing-streak`, reserved until 2027-01-11. Wikipedia https://en.wikipedia.org/wiki/2022_NBA_All-Star_Game; excerpt “set the record for most three-pointers made in an All-Star quarter (6), half (8), and game (16)”. Curry's nationally watched All-Star eruption is instantly guessable at a rough scale and a thrilling reveal.
- **2027-01-11**: `nba-durant17-finals-g3-shot-45seconds` (answer 45.3 seconds) replaces `nba-cavs16-parade`, reserved until 2027-01-12. Wikipedia https://en.wikipedia.org/wiki/2017_NBA_Finals; excerpt “Kevin Durant drilled the go-ahead three-pointer for Golden State with 45.3 seconds remaining”. One of Durant's most iconic clutch shots, in a title-defining game, makes an intuitive endgame-clock estimate.

**Expected automated quality inventory on the updated 66 future dates:** 0 weak Q1, 16 weak Q5 under numeric thresholds, pending the publisher and trivia audit. Dates Jan 7–11 explicitly reviewed for easy→medium→hard→hard→expert, three subjects/families minimum, max two per franchise/player/stat family, no adjacent same-family slots and no direct numeric answers in prompts. Further gates: `content:publish`, SQLite DB/report, Survival catalog and embargoes, published fingerprint checks, rights, trivia spoiler, factory, typecheck, all tests, production build and independent critic review.


## January 12–16: five further source-reviewed Q5 upgrades (2026-11-22)

This editorial batch uses five separate stat families (team scoring, Finals series margin, game shooting percentage, individual threes, and clutch-shot seconds) to avoid adjacent near-duplicate Q5 endings. Sources are short, article-prose Wikipedia excerpts (CC BY-SA); none use NBA.com or Basketball-Reference tables. Each finale has three distinct, source-backed bonus facts; numerical sliders are bounded and exact. Old Q5 facts remain unmodified in the Survival reserve until the day after their original scheduled puzzle. This is a source-review checkpoint, not proof of popularity or an independent critic pass.

- **2027-01-12** Q5 `nba-lakers11-mavs-game4-only-86` = **86 points**; https://en.wikipedia.org/wiki/2011_NBA_playoffs; evidence “In Game 4, the Mavericks blew out the Lakers, 122–86, sweeping the two-time defending NBA champions.”; displaced `nba-butler20-g3-ast` to reserve not before 2027-01-13. A stunning blowout of Kobe's defending champs is more fun to estimate than a forgotten Finals assist total.
- **2027-01-13** Q5 `nba-spurs14-finals-avg-margin-fourteen` = **14 points per game**; https://en.wikipedia.org/wiki/2014_NBA_Finals; evidence “outscored them by an average of 14.0 points per game in the series”; displaced `nba-spurs99-alamodome-attendance` to reserve not before 2027-01-14. The famous beautiful-game Spurs revenge series supplies a surprising, estimable domination statistic.
- **2027-01-14** Q5 `nba-pacers24-msg-game7-671-shooting` = **67.1 percent**; https://en.wikipedia.org/wiki/2024_NBA_playoffs; evidence “The Pacers set an NBA playoff record for shooting percentage, making 67.1% of their shots in game 7 against the Knicks.”; displaced `nba-hornets08-spurs-g7-points` to reserve not before 2027-01-15. A recent Knicks-Pacers Game 7 with impossibly hot shooting creates a thrilling and bounded estimation finale.
- **2027-01-15** Q5 `nba-murray20-utah-g6-nine-threes` = **9 three-pointers**; https://en.wikipedia.org/wiki/Jamal_Murray; evidence “Murray again scored 50 points, shooting 9–12 from three and helping the Nuggets extend the series to a Game 7”; displaced `nba-kareem89-retire-age` to reserve not before 2027-01-16. Bubble Murray's impossible shot-making is widely recognized and makes a fun, bounded deep-three guess.
- **2027-01-16** Q5 `nba-jordan98-last-shot-five-point-two` = **5.2 seconds**; https://en.wikipedia.org/wiki/Game_6_of_the_1998_NBA_Finals; evidence “Jordan then hit a 20-footer to give the Bulls an 87–86 lead with 5.2 seconds left.”; displaced `nba-rodman96-finals-oreb` to reserve not before 2027-01-17. The Last Shot is basketball iconography; its remaining-clock estimate is engaging without requiring specialist box-score trivia.

**Projected quantitative audit (must verify on exact SHA):** 0/66 future weak Q1 and 11/66 future weak Q5; remaining Jan17–27. This work does not touch existing dates <= Nov22; historical lock, generator, rights, spoiler, factory, source, typecheck, unit suite, build and separate editorial critique remain mandatory before integration. Never cherry-pick the entire diverged worker branch into PR23; compare deltas by paths and re-run all generators on integration candidate.

**Canonical Jan12–16 CI spoiler fix (2026-11-22):** [one-time run 45076223217](https://github.com/Atiyk/Stat-Window/actions/runs/45076223217) confirmed publisher, SQLite, NBA report, Survival catalog, historical-lock equality through Nov22, and current-content consistency, but the required trivia audit found Jan13 Q1 `nba-jokic23-finals-average` bonus variant #2 displayed `14.0 rebounds` before the Jan13 Q5 whose answer is 14.0 points. Changed **only the visible bonus copy** to “Jokić added better than seven assists and a block per game to his Finals scoring.” while preserving the true existing Wikipedia source excerpt and every answer/scale/family/order/rating and all published days. Run one-time canonical workflow again; this is not independent editorial review.

**Survival beta-supply regression alignment (2026-11-22):** GitHub Actions [45076353509](https://github.com/Atiyk/Stat-Window/actions/runs/45076353509) passed canonical publishing, SQLite/report, content, source/original trivia spoiler checks, Question Factory, and typecheck, but one unit test's manually pinned `2026-12-06` threshold date was no longer accurate for the recomputed **content-dependent** Survival pool: the untouched `supplyOf` min-total and per-tier constraints now first pass on **2026-12-05**. Rather than delete/relax the test or change production gate rules, the regression now explicitly asserts (1) Dec4 `beta === false`, (2) Dec5 `beta === true`, (3) the complete scanned first passing day is Dec5. No changes to supply requirements, eligibility, published puzzles, and spoiler checks. This allows earlier launch eligibility *subject to independent product approval*; a code-level gate pass is not authorization to enable Survival in production. Retest all exact-source changes via GitHub Actions and require publisher self-cleanup.


## Source-verified six January 17–22 NBA Q5 finales — 2026-11-22

Six future-only expert-slot changes improve memorable reveals: Kobe's 2010 Game7 shooting, Luka's 2022 Suns Game7 halftime blowout, rookie Herro in the bubble, Shaq/Kobe's 2001 postseason, Dirk's Finals comeback, and LeBron's famous chase-down block. Source passages are short Wikipedia editorial prose, not NBA/Basketball-Reference tables. Six displaced Q5 retain full original fields and day-after-original-puzzle Survival embargoes. No published dates or Q1–Q4 slots altered. Numerical quality ratings are provisional editorial judgments, not fan data or reviewer PASS.

- **2027-01-17** Q5 `nba-kobe10-finals-game7-twentyfive-percent`: **25 percent**. https://en.wikipedia.org/wiki/2010_NBA_Finals; excerpt “Bryant, despite shooting 6 for 24 (25%) from the field”. Original `nba-curry16-ot-points` moved to reserve until 2027-01-18. Kobe's iconic gritty Celtics Game 7 won despite a stunning 6-of-24 field-goal line creates a high-impact estimable final reveal.
- **2027-01-18** Q5 `nba-mavs22-suns-game7-halftime-thirty`: **30 points**. https://en.wikipedia.org/wiki/2022_NBA_playoffs; excerpt “going into halftime leading 57–27; the halftime deficit of 30 being the largest in game 7 history.”. Original `nba-raptors19-road-wins` moved to reserve until 2027-01-19. The infamous Luka-led Suns collapse is widely remembered; its staggering halftime lead is a fair numeric estimation.
- **2027-01-19** Q5 `nba-herro20-bubble-ecf-g4-thirtyseven`: **37 points**. https://en.wikipedia.org/wiki/Tyler_Herro; excerpt “In game 4 of the 2020 Eastern Conference Finals, he scored a career-high 37 points”. Original `nba-diaw14-heat-g4-assists` moved to reserve until 2027-01-20. Tyler Herro's explosive rookie bubble game is recognizable and surprising without obscure stat-combination arithmetic.
- **2027-01-20** Q5 `nba-lakers01-shaq-kobe-fifteen-playoff-wins`: **15 wins**. https://en.wikipedia.org/wiki/2001_NBA_playoffs; excerpt “the Lakers put together the most dominant postseason in NBA history, going 15–1.”. Original `nba-wilt72-total-reb` moved to reserve until 2027-01-21. The iconic three-peat Lakers' near-perfect run rewards reasoning through the old best-of-five first round.
- **2027-01-21** Q5 `nba-mavs11-heat-finals-g2-comeback-fifteen`: **15 points**. https://en.wikipedia.org/wiki/2011_NBA_Finals; excerpt “The Mavs' 15-point comeback was the biggest in an NBA Finals game”. Original `nba-rose11-hawks-g3-points` moved to reserve until 2027-01-22. A landmark Dirk comeback against the Heat's Big Three is familiar to fans and estimate-friendly without specialist tables.
- **2027-01-22** Q5 `nba-lebron16-finals-game7-block-110s`: **110 seconds**. https://en.wikipedia.org/wiki/2016_NBA_Finals; excerpt “with the score tied at 89 and 1:50 remaining in the game.”; derivation: Convert 1:50 to seconds: 1 × 60 + 50 = 110 seconds.. Original `nba-spurs99-memorial-day` moved to reserve until 2027-01-23. The most memorable defensive play in modern Finals history invites a rare and satisfying clutch-clock estimate.

**Projected numerical editor triage:** 0 future weak Q1, 5 future weak Q5 (Jan23–Jan27), pending full canonical reports on the exact worker SHA. Structural preflight of all 66 future slates: >=3 stat families, max2 per franchise/player/family, no equal adjacent families. Still require strict source/rights/factory/trivia/spoiler, publisher and NBA report/Survival regeneration, published lock immutability, typecheck, tests and build. Independent critic to verify factual sourcing and fan appeal before orchestrator integration. No PR or production release.

**Jan17–22 publisher failure and exact-source historical-wording fix (2026-11-22):** [Action 45076972668](https://github.com/Atiyk/Stat-Window/actions/runs/45076972668) failed on new `nba-kobe10-finals-game7-twentyfive-percent` due to the word 'still' in its reveal (validator treats this as present-tense standing-record language). The static 2010 Finals Game 7 event does not make a standing record claim. Replaced solely the historical reveal's 'still scored' with 'put up'; did **not** change the number, source, evidence, eligibility, date, rating, or validator. The complete canonical workflow was retriggered for all six source-reviewed future Q5 replacements.

**Jan17 numeric spoiler remediation (2026-11-22):** [CI 45077161490](https://github.com/Atiyk/Stat-Window/actions/runs/45077161490) passed canonical publisher, SQLite/report, Survival generation, locked <=Nov22 fingerprints, and canonical content checks but identified three trivia leaks: Jan17 Luka Q1 bonus #1's '25 of 33' pre-disclosed that day's later Kobe Q5 answer **25%**, and two Kobe Q5 bonus variants revealed answer **23** from old Survival reserve `nba-kobe-three-titles-age` (same player). All three source-backed bonus *display texts only* were reworded to remove 25 and 23; existing Wikipedia evidence URLs and quotes remain unchanged and still support the descriptions. No old/active day, scored fact, rating, date, family or validator changed. Full exact-SHA CI re-triggered; no release claim before passing.


## Final five January 23–27 opening/finale triage (2026-11-22)

This last future-only Q5 numerical-quality batch replaces obscure Finals viewing figures, tenure trivia and specialist combined totals with five recognisable, varied NBA memories: historic Clippers Warriors comeback, Sacramento's Light-the-Beam playoff return, Luka's 2024 Finals blowout, Blazers-Nuggets four-overtime marathon, and Shaq's birthday career high. Source prose and brief proof excerpts from Wikipedia (CC BY-SA) only. **Not independently approved as fun**: the source-audited numerical ratings express a reasoned editorial judgment, not user research. The five displaced future Q5 facts remain intact in the NBA reserve with a first-eligible Survival date after their former daily calendar date. No played dates/links/scores or any Q1–Q4 assignments were changed.

- **2027-01-23** Q5 `nba-clippers19-warriors-g2-31-comeback` 31 points; Wikipedia https://en.wikipedia.org/wiki/2019_NBA_playoffs; exact excerpt “overcoming a 31-point deficit, the largest comeback in NBA playoff history.”; direct figure in excerpt. Displaces `nba-finals10-g7-viewers` to reserve until 2027-01-24. A memorable historic playoff comeback against Curry-era Golden State gives fans a dramatic, bounded deficit to guess.
- **2027-01-24** Q5 `nba-kings23-light-beam-sixteen-drought` 16 seasons; Wikipedia https://en.wikipedia.org/wiki/Sacramento_Kings; exact excerpt “breaking a 16-year playoff drought, which at the time was the longest active playoff drought”; direct figure in excerpt. Displaces `nba-paul21-seasons` to reserve until 2027-01-25. The Light the Beam era's emotional payoff is a recognizable fandom moment with an intuitive decade-scale guess.
- **2027-01-25** Q5 `nba-mavs24-finals-g4-blowout-margin` 38 points; Wikipedia https://en.wikipedia.org/wiki/2024_NBA_Finals; exact excerpt “The Mavericks avoided a sweep by the Celtics with a 122–84 blowout victory”; Dallas scored 122 and Boston scored 84, so 122 − 84 = 38 points.. Displaces `nba-lakers04-g3-68` to reserve until 2027-01-26. Luka's Finals win against Boston was a spectacular recent blowout; the final margin is intuitive and surprising.
- **2027-01-26** Q5 `nba-blazers19-nuggets-game3-four-overtimes` 4 overtimes; Wikipedia https://en.wikipedia.org/wiki/2019_NBA_playoffs; exact excerpt “Game 3 of the Trail Blazers–Nuggets series was the first quadruple overtime game played in the playoffs since 1955”; Quadruple overtime means four distinct overtime periods: 4.. Displaces `nba-finals22-g1-threes` to reserve until 2027-01-27. A genuinely wild playoff marathon provides an unusual and estimable counting question, not another box-score total.
- **2027-01-27** Q5 `nba-shaq00-birthday-clippers-sixtyone` 61 points; Wikipedia https://en.wikipedia.org/wiki/Shaquille_O%27Neal; exact excerpt “On O'Neal's 28th birthday on March 6, 2000, he scored a career-high 61 points”; direct figure in excerpt. Displaces `nba-james09-magic-g1-points` to reserve until 2027-01-28. Shaq's birthday massacre of the Clippers is a vivid superstar milestone that can end the existing runway memorably.

**Projected remaining numerical Q1/Q5 triage:** 0/66 weak opening questions, **0/66 weak finale questions**, under audited interest≥4, recognizability≥4, estimability≥3, surprise≥4. This is a machine threshold, not a human fan test. The five families are comeback, seasons-count, margin, overtimes, points-game, with exact estimates/ranges and 15 novel short linked post-answer facts. Preflight for every future date: >=3 stat families, <=2 appearances per franchise/player/family, and no adjacent equal family. Confirm again by mandatory canonical publisher, source/rights/trivia spoiler validators, Survival reserve embargoes, full tests and independent critic before integration; no release authorization.

**Canonical registry completeness blocker (2026-11-22):** [Actions 45077673197](https://github.com/Atiyk/Stat-Window/actions/runs/45077673197) failed `content:publish` because `data/nba/franchises.json` had **29** entries and omitted the NBA's Los Angeles Clippers entirely. Since the new source-supported Clippers 2019 Q5 cannot honestly be attributed to an absent team, added **LAC**, current name `Los Angeles Clippers`, former names `Buffalo Braves`, `San Diego Clippers`; both historical identity transitions are explicitly documented at https://en.wikipedia.org/wiki/Los_Angeles_Clippers . This is a positive canonical NBA team-list completeness correction to 30 franchises, not a fabricated mapping or relaxing the validator. All existing IDs and historical source records untouched; publisher, source, trivia, downstream tests to rerun on the changed exact worker SHA.

**Exact beta boundary recalibration without rule change (2026-11-22):** [Action 45077780112](https://github.com/Atiyk/Stat-Window/actions/runs/45077780112) passed the canonical publisher, 30-team franchise registry validation, NBA SQLite/report, regenerated Survival, historic lock through November22, all source/rights/factory/trivia and typecheck, with editorial audit 0/66 weak Q1 and 0/66 weak Q5. It failed only the old content-dependent survival gate assertion because correctly retained new reserve embargoes reduce the December 5 eligible set from 100 to **98**: 16 easy, 25 medium, 42 hard, 15 expert; the minimum total is 100, unchanged. December 6 has **103**: 17 easy, 26 medium, 44 hard, 16 expert, meeting min-total 100 and per-tier 12/12/24/12 unchanged. Independently reconstructed `buildCatalog`/`eligiblePool` in a separate audit and verified that the previous source SHA first passed on Dec5 and the new complete source SHA first passes on Dec6. Updated test **with stronger two-sided boundary checks**: Dec5 explicitly fails beta, Dec6 passes beta, scanned earliest passing date exactly Dec6. This is a more conservative safe eligibility, NOT a loosening of supply rules or earlier exposure of future questions. Re-run the complete CI on the exact source SHA and demand full pass before handoff.

## Q1 casual-fan audit of unpublished slates — 2026-12-04

Scope: the opening question of every NBA slate from 2026-12-05 to 2027-01-27 (54 days), read the way a casual fan meets it with a 24-second clock. This is an editor's read, not player testing. Each Q1 is scored 1 (weak) to 3 (strong) on five things:

- **Fam**: would a casual fan know the player, team or moment?
- **Read**: can the prompt be read and understood in about five seconds?
- **Ctx**: does the prompt or context line give enough to start an estimate?
- **Est**: can a fan get a sensible window without knowing the exact number?
- **Input**: how easy is the answer to enter (3 = whole number on a plain scale; 2 = decimals or a percent; 1 = a derived figure such as a gain or share)?

All 54 already pass the automated Q1 gate (interest ≥4, recognizability ≥4, estimability ≥3). The table records what the gate cannot see.

| Date | Q1 fact | Fmt | Fam | Read | Ctx | Est | Input | Note |
|---|---|---|---|---|---|---|---|---|
| 12-05 | nba-hornets08-season-wins | chart | 2 | 2 | 3 | 3 | 3 | CP3 is known; the 2007–08 Hornets less so. The chart carries it. |
| 12-06 | nba-celtics86-wins | ref | 3 | 3 | 3 | 3 | 3 | Bird's Celtics with a 60-win anchor. Good opener. |
| 12-07 | nba-pacers98-season-wins | ref | 2 | 2 | 3 | 3 | 3 | Prints 67, yesterday's Q1 answer; fine after the day ends. Bird as coach is a lesser-known angle. |
| 12-08 | nba-detroit04-regular-wins | ref | 2 | 3 | 3 | 3 | 3 | Fine. |
| 12-09 | nba-gsw16-start | chart | 3 | 2 | 3 | 3 | 3 | Strong subject; the prompt opens on Houston and Seattle before the Warriors. |
| 12-10 | nba-sonics79-season-wins | recall | 1 | 3 | 2 | 2 | 3 | Weakest familiarity in the set: a 1979 title team with no star named. |
| 12-11 | nba-bulls96-combined-wins | recall | 3 | 3 | 3 | 3 | 3 | 72 plus 15 is a natural sum. Good opener. |
| 12-12 | nba-rodman-reb-titles | recall | 3 | 3 | 2 | 2 | 3 | Rodman is known; the streak length is a guess for younger fans. |
| 12-13 | nba-curry22-g4 | ref | 3 | 2 | 3 | 3 | 3 | Good. |
| 12-14 | nba-lebron13-g7 | chart | 3 | 3 | 3 | 3 | 3 | Good. |
| 12-15 | nba-hawks15-regular-wins | recall | 1 | 3 | 2 | 2 | 3 | The 60-win Hawks are a "remember them?" team. Context says "surprise top seed", which helps. |
| 12-16 | nba-heat20-regular-wins | chart | 3 | 1 | 2 | 2 | 3 | Long prompt with a 73-game caveat to process under the clock. |
| 12-17 | nba-jokic-draft-pick | recall | 3 | 3 | 3 | 2 | 3 | Good hook; a wide 15–80 scale keeps it fair. |
| 12-18 | nba-giannis21-g6 | chart | 3 | 3 | 3 | 3 | 3 | Strong. |
| 12-19 | nba-nuggets23-regular-wins | chart | 3 | 3 | 3 | 3 | 3 | Fine. |
| 12-20 | nba-spurs14-season-wins | chart | 2 | 3 | 3 | 3 | 3 | Fine. |
| 12-21 | nba-bucks21-regular-wins | chart | 3 | 2 | 2 | 2 | 3 | The 72-game season trips people who anchor on 82. The prompt says so, but it is one more thing to read. |
| 12-22 | nba-jackson10-titles | ref | 3 | 3 | 3 | 3 | 3 | Good. |
| 12-23 | nba-suns84-season-wins | chart | 1 | 2 | 2 | 3 | 3 | 1983–84 Suns with no star named; the chart saves it. |
| 12-24 | nba-sixers01-regular-wins | recall | 3 | 3 | 3 | 3 | 3 | Good. |
| 12-25 | nba-jordan98-g6 | chart | 3 | 3 | 3 | 3 | 3 | Ideal Christmas opener. |
| 12-26 | nba-sonics94-regular-wins | recall | 2 | 3 | 2 | 3 | 3 | Fine. The 12-03 reference reveal already called it a league-best season. |
| 12-27 | nba-sixers73-wins | recall | 1 | 3 | 1 | 1 | 3 | Nothing in the prompt or context says this is the worst team ever, so a casual fan centers near 41 and misses badly. |
| 12-28 | nba-cavs16-g5-41 | chart | 3 | 2 | 3 | 3 | 3 | **Answer already public.** The 2026-11-23 Q5 source quote said "each scored 41", and the live `lebron-kyrie-game-5` link shows that quote. |
| 12-29 | nba-lebron18-g1 | ref | 3 | 2 | 3 | 3 | 3 | Fine. |
| 12-30 | nba-suns05-season-win-gain | ref | 2 | 2 | 2 | 2 | 1 | Asks for a gain between two seasons: harder to enter and reason about than a total. |
| 12-31 | nba-cavs09-record-wins | chart | 3 | 3 | 3 | 3 | 3 | Strong. |
| 01-01 | nba-westbrook17-td | recall | 3 | 3 | 3 | 2 | 3 | Good. |
| 01-02 | nba-heat13-streak | chart | 3 | 3 | 3 | 3 | 3 | Good. |
| 01-03 | nba-lakers72-streak | ref | 2 | 2 | 3 | 3 | 3 | Old team, but the reference helps. |
| 01-04 | nba-kawhi19-playoffs-ppg | recall | 3 | 3 | 3 | 3 | 2 | **Hinted by a played reveal.** The 2026-11-25 Q5 reveal said Kawhi "averaged roughly 30 a game". |
| 01-05 | nba-jordan86-63 | ref | 3 | 2 | 3 | 3 | 3 | Strong. |
| 01-06 | nba-spurs14-march-wins | recall | 2 | 3 | 2 | 3 | 3 | Month splits are niche, but "unbeaten" bounds it. |
| 01-07 | nba-rose11-season-ppg | recall | 3 | 3 | 3 | 3 | 2 | Good. |
| 01-08 | nba-kobe06-second-half-55 | ref | 3 | 3 | 3 | 3 | 3 | Strong. |
| 01-09 | nba-nash05-regular-apg | ref | 3 | 3 | 3 | 3 | 2 | Good. |
| 01-10 | nba-giannis21-playoffs-ppg | recall | 3 | 3 | 3 | 3 | 2 | Good. |
| 01-11 | nba-mitchell23-seventy-one | ref | 2 | 2 | 3 | 3 | 3 | Fine. |
| 01-12 | nba-cavs09-home-wins | ref | 2 | 3 | 3 | 3 | 3 | Home wins are a niche split; a narrow 19–41 scale and the reference keep it fair. |
| 01-13 | nba-jokic23-finals-average | ref | 3 | 3 | 3 | 3 | 2 | Good. |
| 01-14 | nba-hawks15-january-wins | recall | 1 | 3 | 2 | 3 | 3 | Niche team and a month split. |
| 01-15 | nba-iverson01-season-ppg | recall | 3 | 3 | 3 | 3 | 2 | Good. |
| 01-16 | nba-miller95-8-points | recall | 3 | 3 | 3 | 3 | 3 | Famous; "8.9 seconds" in the prompt nudges toward 8, which is fine for an opener. |
| 01-17 | nba-luka24-73-hawks | ref | 3 | 2 | 3 | 3 | 3 | Strong. |
| 01-18 | nba-lebron16-finals-ppg | chart | 3 | 3 | 3 | 3 | 2 | Good. |
| 01-19 | nba-embiid24-70-spurs | ref | 3 | 2 | 3 | 3 | 3 | Good. |
| 01-20 | nba-jokic23-playoff-triple-doubles | recall | 3 | 3 | 3 | 2 | 3 | Good. |
| 01-21 | nba-klay15-quarter-37 | recall | 3 | 3 | 3 | 3 | 3 | **Repeat of a played question.** The 2026-11-16 launch day asked the same quarter (`nba-klay-quarter`, 37). |
| 01-22 | nba-curry23-game7-fifty | chart | 3 | 3 | 3 | 3 | 3 | Strong. |
| 01-23 | nba-paul08-regular-apg | recall | 2 | 3 | 2 | 2 | 2 | Assists per game for a 2008 season is a harder opener. |
| 01-24 | nba-curry16-season-threes-402 | recall | 3 | 3 | 3 | 3 | 3 | **Answer already public.** The 2026-11-24 Q5 reveal said "Curry supplied 402." |
| 01-25 | nba-lillard23-seventy-one | recall | 3 | 3 | 2 | 3 | 3 | Fine. |
| 01-26 | nba-wemby24-five-five-points | recall | 3 | 1 | 3 | 3 | 3 | The five-by-five definition makes the prompt long. |
| 01-27 | nba-tatum23-game7-51 | ref | 3 | 2 | 3 | 3 | 3 | Strong. |

### Findings

1. **Three openers repeat an answer players have already seen** (12-28, 01-21, 01-24), and a fourth is strongly hinted (01-04). The current gates do not flag them; each is a separate fact id with its own wording. They need replacement facts from the Question Factory with independent source review. Moving them to another day does not help, because the answer is already public.
2. **Five openers rely on a team a casual fan may not place**: 12-10 (1979 Sonics), 12-15 and 01-14 (2015 Hawks), 12-23 (1984 Suns), 01-06 (Spurs' March). They pass the rating gate, but each would be a better Q2 or Q3.
3. **12-27 (1972–73 76ers) needs context.** Without "worst record in NBA history" or something like it in the context line, the estimate starts at the wrong end of the scale. Changing context text on a future question is allowed; it is a factory edit with source review, not a resequencing.
4. **12-30 asks for a derived gain** with input complexity 1. A plain total would make a gentler opener.
5. Readability: 12-16, 12-21 and 01-26 carry long qualifiers. Shortening them is copy work for the question owner.

### Decision: recommend only, no resequencing in this pass

Every day from 2026-12-05 on is unpublished, so the lock rules would allow changes. I did not change any slate. The real problems (findings 1 and 3) need new or edited verified facts, not a new order. Swapping a weak Q1 with a stronger Q2 on the same day changes that day's format sequence, which then has to differ from both neighbours under the 2/2/1 rule, and the promoted question has to clear the Q1 rating gate. Each swap also regenerates day files, locks and the Survival catalog. That is worth doing together with the replacements in one reviewed factory batch, not as a piecemeal reorder. Gates at the time of this audit (no content changed): `npm run content:check`, `npm run factory:check` and `npm run content:publish:check` all pass.

Suggested order of work for the next content batch: replace 12-28, 01-21 and 01-24 first, then 01-04; give 12-27 a context line; then consider same-day Q1/Q2 swaps for 12-10, 12-15, 12-23 and 01-14, checking each swap with `validateNba`.

Related promo-link note: the `lebron-kyrie-game-5` link (live since before this sprint) keeps the 12-28 answer visible through its source quote. Replacing 12-28 resolves that too. The new links added on 2026-12-04 leave out Wilt's 100 (its 169–147 reveal works out the 12-26 answer) and Kawhi's 2019 playoff points (its reveal hints at 01-04).

## V6 printed-answer fixes — 2026-12-05 (independent editorial review pending)

An upcoming answer was already on screen somewhere before its day: in an earlier reveal, fun fact or chart, in the in-app guide or a promo, or as two printed numbers that give it away. Each slot below was re-decided with `scripts/nba/revise.ts` (`revisit`, `quarantine`; batches in `data/nba/editorial/v6/`). Replacements keep the slot's format and difficulty, so every day's 2/2/1 sequence is unchanged. No day on or before 2026-12-06 was touched. Every reserve fact is already listed in the Survival catalog, and `survival.ts` refuses to schedule a spent reserve, so all replacements are new facts researched on Wikipedia (no Basketball-Reference).

| Day | Old id → new id | Why the old one leaked | Source |
|---|---|---|---|
| 12-08 Q2 (rec, medium) | `nba-wilt62-100-ft-share-v5` → `nba-dirk-dallas-21-seasons` | 28% = Wilt's 28 free throws (guide reference example, `dirk-perfect-free-throws` promo, 11-17 Q3) out of the 100 in the prompt | [Dirk Nowitzki](https://en.wikipedia.org/wiki/Dirk_Nowitzki) |
| 12-19 Q3 (rec, hard) | `nba-floyd87-51` → `nba-rasheed01-technicals` | An 11-20 Q1 fun fact prints Floyd's 51 | [Rasheed Wallace](https://en.wikipedia.org/wiki/Rasheed_Wallace) |
| 12-26 Q4 (ref, hard) | `nba-wilt62-others-points-v5` → `nba-kenon76-steals-record` (reference: Bird's 8, played 12-21) | 11-17 Q1 reveal "169–147 win" gives 169 + 147 − 100; a fourth Wilt 100-point daily | [Larry Kenon](https://en.wikipedia.org/wiki/Larry_Kenon) |
| 12-28 Q1 (mis, easy) | `nba-cavs16-g5-41` → `nba-thunder25-regular-wins` (chart: Raptors '19, Bucks '21, Nuggets '23, Celtics '24) | `lebron-kyrie-game-5` promo prints 41 each; 11-23 Q5 answer was 82 combined | [2024–25 Thunder season](https://en.wikipedia.org/wiki/2024%E2%80%9325_Oklahoma_City_Thunder_season) |
| 01-15 Q4 (ref, hard) | `nba-curry13-msg-scoring-share-v5` → `nba-magic-career-apg` (reference: Stockton's 14.5) | 12-10 Q5 answer 54 over the prompt's 105 = 51% | [Magic Johnson](https://en.wikipedia.org/wiki/Magic_Johnson) |
| 01-24 Q1 (rec, easy) | `nba-curry16-season-threes-402` → `nba-jordan-career-ppg` | 11-24 Q5 reveal: "Curry supplied 402." | [Michael Jordan](https://en.wikipedia.org/wiki/Michael_Jordan) |

Quarantined (`quarantine.json`, with a `rejected.json` record): the Wilt share, Wilt others, LeBron/Kyrie 41 and Curry share facts. `nba-floyd87-51` and `nba-curry16-season-threes-402` went back to the reserve with the usual embargo instead: a chart (`nba-bird85-hawks-sixty`) and the in-app core intro's source quote still use them, and their answers are already public.

Reframed, answers unchanged: 12-09 Q2 fun fact (Westbrook's 42, the 01-01 Q1 answer) → Oscar's three college scoring titles; 12-11 Q4 fun facts (Klay's 37-point quarter and 60 in 29 minutes, the 01-21 Q1 and 01-11 Q2 answers) → three new Klay facts; 12-17 Q5 reveal (Shaq's 39 free-throw attempts, the 01-06 Q3 answer) reworded; 01-02 Q4 prompt no longer prints the 107–106 score, which with LeBron's 49 on the 12-06 chart gave the 46% answer.

**Gate.** `scripts/nba/printed-leak.test.ts` now fails when an upcoming answer is printed, in a clause naming one of its subjects, before its day (earlier day files, guide, promo, public quiz pages), or follows from a game score (sum or margin) or two printed figures (percent questions, including the question's own prompt). Arithmetic over three or more numbers (the Wilt 216 case) is not detected. Reviewed coincidences are in `printed-leak-waivers.json`.

**Open, with deadline:** 01-07 Q3 `nba-klay16-wcf-threes` (11): the 12-04 Q5 reveal prints "a playoff-record 11 threes" from the same game. It needs a new missing-point/hard fact whose chart bars were all played before 01-07; no clean candidate was ready in this pass. Its waiver is marked OPEN and the gate fails from **2027-01-06**, so it must be replaced before then. Also review: 01-21 Q3 (2022–23 Heat, 44) sits beside a "Heat '20 44" bar on 12-23, a different season with the same total.

The new facts and reframes need independent editorial review before release. 12-08 goes live 2026-12-08 05:00Z.

## V7 reveal stories: writing and gating — 2026-12-06

A story (`question.story`, docs/V7-SPRINT.md 4.4) is one sourced sentence shown after the answer. It adds what the note and fun facts do not: why the number matters, a record, a relationship, or what happened next.

**Writing.** One sentence, 20–180 characters, sentence case, no hype. Pick the strongest kind for the question (significance, comparison, record, context, relationship). Every claim comes from a Wikipedia page actually fetched; the `source.quote` (10–160 characters) is copied from that page and supports the whole sentence. Prefer phrasing without numerals: a story is read before the rest of the day and long before later days, so it must never print another question's unpublished answer or a figure that answer follows from (the same game, series or season is the usual trap: 1993 Finals Game 4's 55 cannot appear in a 1993 Finals story on an earlier day). Compare bars only when a zero-based, same-unit comparison adds something the question's chart or reference figure does not; none of the first 65 needed one.

**Flow.** Write a batch (`data/nba/editorial/v7/stories-*.json`: day, slot, fact id, story), then `node --experimental-strip-types scripts/nba/stories.ts --batch <file> --check`, apply without `--check`, and run `npm run content:publish`. Never hand-edit `content/days`. `stories.ts` refuses published days (their files are frozen), a fact that is no longer in that slot, and duplicates. Promo link-only questions take stories in `src/content/promo.ts` (story fields only).

**Gates.** `validateNba` (schema, approved host, no repeat of the reveal or a fun fact, no later same-day answer, no Survival-reserve answer for the same player or team-season), the printed-leak test (story text and bars against every later answer), the promo upcoming-answer test (story text, quote and bars), and `content:trivia:check`. A clash is rewritten, never waived. Published days get no stories: adding one changes a locked file.

**Relation matching (critic fix, 2026-12-06).** Naming was not enough: "They went 17–0 in January", "Miami won 27 straight" and "drafted him 27th overall" passed the gate. Every exposure and target now carries its facts.json relation. Text of a question about the same player, or the same franchise and season, is matched in every clause, any noun counts, and so does a record subtracted from a total record printed earlier for that relation or naming that team (72–10 minus "39–2 at home" = 33 road wins). Everywhere, ordinals count as numbers, a team is also named by its city, and "17 games" counts against a wins answer. Scoring runs ("a 27–8 run") are not records. When writing a story, a note or a fun fact, avoid any figure from the same player's or team-season's later questions, including a home/road or monthly split of a famous record. Survival also holds out any reserve fact whose answer a daily reveal prints (`printedReserves` in scripts/nba/survival.ts).

## February 2027 batch A: 2027-01-28 to 2027-02-10

Fourteen new days, 70 new facts, appended with `npm run nba:extend`. Every slot and its editorial note is in `data/nba/editorial/extension-audit.json`.

- **Sources.** Every source and fun-fact quote was matched character for character against the Wikipedia page text on 2026-12-23.
- **Replaced before review.** Six drafts were dropped because an earlier day already asked or printed the answer: Rodman's rebounding titles (asked 2026-12-12), Jordan's scoring titles, McHale's 56, Booker's age, Wilt's rookie average and LeBron's debut.
- **Independent review.** A separate reviewer read all 70. It found no wrong answer, one wrong chart bar (Sprewell's 25 was a half, not a game), one giveaway between days, several stale "record" phrases and repeated wording. The must-fix and should-fix points were changed, except that "The chart shows" still opens many chart questions.
- **Number coincidences.** Five printed-leak waivers and five promo-page entries were added; each is a different player, game or stat, with the reason beside it.
- **Survival.** New scheduled days hold back a few already-played questions that print a related upcoming answer. On 2026-12-23 the pool is 175 questions instead of 187, against a minimum of 100.
- **No stories.** The optional reveal stories were not written for these days; each question has three sourced fun facts.

## February 2027 batch B: 2027-02-11 to 2027-02-27

Seventeen new days, 85 new facts, appended with `npm run nba:extend`. Every slot and its editorial note is in `data/nba/editorial/extension-audit.json`.

- **Sources.** Every source and fun-fact quote was matched character for character against the Wikipedia page text on 2026-12-23.
- **Replaced before review.** Five drafts were dropped because an earlier day already printed the answer: Parish's career games, Korver's 127-game streak, LeBron's 48 at Detroit, Harden's 27-point quarter and the 370-point Pistons-Nuggets game.
- **Independent review.** A separate reviewer read all 85. It found no wrong answer, several unsupported or outdated statements in prompts, reveals and fun facts, two giveaways, two references too close to the answer and a dozen fun facts players had already seen. The must-fix points and nearly all should-fix points were applied. One of them also corrected the graduation fact on 2027-02-06.
- **Number coincidences.** Six printed-leak waivers and one promo-page entry were added; each is a different game, stat or team, with the reason beside it.
- **Survival.** On 2026-12-23 the pool is 165 questions instead of 175, against a minimum of 100.
- **No stories.** The optional reveal stories were not written for these days; each question has three sourced fun facts.
