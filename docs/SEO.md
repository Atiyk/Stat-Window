# Search and discoverability

How Stat Window shows up in search and answer engines, what the evergreen quiz pages are, and how to change them without leaking an answer. Production (`https://www.statwindow.app`) was not reachable from the build container when this was written (December 4, 2026), so everything below was checked from the repository and a local `vite preview` build. The production checks at the end still need a person.

## Pages search should find

| URL | Intent it serves | Questions |
| --- | --- | ---: |
| `/` | The daily game itself ("daily NBA trivia game") | 5 a day, rendered by the app |
| `/how-to-play.html` | Rules, scoring and the shot clock | none |
| `/nba-trivia.html` | Hub for "NBA trivia questions": teams and players, links to the three quizzes | 7 |
| `/nba-finals-trivia.html` | "NBA Finals trivia" and "NBA playoff quiz", since 2000 | 11 |
| `/nba-history-quiz.html` | "NBA history quiz": 1960 to 1995, by decade | 7 |
| `/basketball-stats-quiz.html` | "Basketball stats quiz": a stat-line warm-up, then record numbers | 6 + 3 warm-ups |

Each promo question appears on exactly one page, so the pages don't compete with each other. There is no separate playoff page: only three of the 33 promo questions come from rounds before the Finals, which is too thin for a page of its own, so the Finals page covers both and says so in its title. Add `/nba-playoff-trivia.html` only once there are at least ten verified, already-played playoff questions.

`/q/<slug>` pages are `noindex` on purpose. They are a share preview plus a redirect into the app, and the evergreen pages are the indexable layer that links to them.

### What the top results look like (December 2026)

Searches for NBA trivia questions, NBA history quiz, NBA Finals trivia, basketball stats quiz, NBA playoff quiz and NBA player trivia return two kinds of page. One is the long listicle: 50 to 140 questions with answers printed underneath, organized into rounds, written for party or bar trivia. The other is the interactive quiz (Sporcle, JetPunk, FunTrivia, Britannica, HowStuffWorks): multiple choice or "name the players", one question at a time, usually behind script and ads. Finals queries also surface fact lists and record tables. Few results cite sources, and almost none ask for a number.

Our pages sit between the two. The questions are readable without JavaScript, every answer cites its Wikipedia article, and each one also plays as an untimed range question. They are shorter than the listicles, so they lean on depth (context line, explanation, source) rather than volume. No competitor wording was used.

## Rules for the quiz pages

- **Only promo questions.** Every question comes from `PROMO_QUESTIONS` in `src/content/promo.ts`. Those were played as public dailies on or before `PROMO_PLAYED_BY` (2026-12-03), and their own test keeps it that way. Never write a question from `content/days` after that date, from the Survival reserve, or from memory.
- **Copy the prompt and context verbatim.** The test matches the prompt to the promo entry and the answer (`data-answer`) to its `answer`. The sentence after the answer restates the promo `note` and adds nothing that isn't in it.
- **Answers stay closed.** Each answer is inside a native `<details>`, never `open`, after the "Play it as a range" link. Crawlers can read it; people see it only when they ask.
- **Source on every answer.** The article link, "Wikipedia contributors" and the CC BY-SA 4.0 link (docs/NBA_DATA_RIGHTS.md, credits.html).
- **Links into the app are tagged `utm_source=guide&utm_medium=site`.** A visitor from search lands on a static page with no analytics, and the click into the app arrives with our own origin as referrer, so without a tag the arrival would count as direct. `guide` is the channel how-to-play already uses (src/lib/referral.ts). The /q hop forwards the tag. Each page also carries its own `utm_campaign` (`seo-nba-trivia`, `seo-finals`, `seo-history`, `seo-stats`, `seo-how-to-play`; how-to-play keeps `utm_source=how-to-play`), on the nav Play link, the intro and footer daily links and every /q link, so clicks and starts split per page. Views are counted by `public/seo-count.js` (docs/MEASUREMENT.md, "SEO page views").
- **Structured data: BreadcrumbList only.** No FAQPage (Google limits its rich results to government and health sites) and no Quiz markup (Google uses it for education practice problems only). These pages make no rich-result promise.
- **Answer-first copy.** The lede says in one or two plain sentences what the page holds. Each answer starts with the number and unit, then one sentence of context. Pages carry an "Updated" date; change it when the questions change.

### Adding or moving a question

1. Pick a slug from `PROMO_QUESTIONS` that is not used on another page (`grep -l 'data-slug="<slug>"' public/*.html`).
2. Copy an existing `<li class="quiz-q">` block and replace the slug (in `id`, `data-slug`, `/q/` link and `h3` id), prompt, context, `data-answer`, answer text, note sentence and source URL. Keep the visually hidden question numbers in order.
3. Update the counts in the page lede, the hub's "Pick a quiz" list and the table above, then the "Updated" date and the sitemap `<lastmod>`.
4. Run `npx playwright test -c playwright.local.config.ts e2e/seo-pages.spec.ts e2e/discoverability.spec.ts` (locally with the untracked config, or the repo config in CI).

## Audit, December 4, 2026

Checked from code, config and a local build. Production and `statwindow.app` DNS were not reachable from the container.

| Area | Finding | Status |
| --- | --- | --- |
| robots.txt | `Allow: /` and the www sitemap URL | OK |
| sitemap.xml | 11 www URLs, no query strings, every one a file in the build with a matching canonical (tested) | OK |
| Canonical tags | All public pages and `/` point at `https://www.statwindow.app/...`; challenge and referral URLs canonicalize to `/`; `/q/<slug>` pages are canonical to themselves and `noindex` | OK |
| Titles and descriptions | Unique across the sitemap (tested). `credits.html` had no description; one was added | Fixed |
| Legacy host | `stat-window.vercel.app` 301s each static page, including the four new ones, to www. Its `/` keeps serving the app on purpose, for the save transfer, with a www canonical | OK |
| Apex host | `statwindow.app` → `www` is a Vercel domain setting, not in the repo. Not verified | Check in production |
| Verification files | `google557b38af0966bb0e.html` and `BingSiteAuth.xml` are served from the build with 200 | OK; owner still has to verify and submit the sitemap |
| Duplicate content | Query variants canonicalize to `/`; each quiz question appears on one page only (tested) | OK |
| Structured data | `WebSite` on `/`, `BreadcrumbList` on the quiz pages; every JSON-LD block parses (tested). Not run through Google's Rich Results Test | Check after deploy |
| Unknown paths | `vercel.json` has no catch-all rewrite, so production should return Vercel's 404 for `/random`. Locally `vite preview` falls back to `index.html` with 200, so this can't be confirmed here | Check in production |
| Unknown `/q` slugs | 404 with the generic preview (server/share.ts, tested in server/share.test.ts) | OK |
| Link previews | `og:*` and `twitter:card` on every public page; `/q/<slug>` has its own 1200×630 card without the answer | OK |
| Spoilers | No public HTML contains a prompt, note, fun fact or question id from a daily after 2026-12-03 (tested) | OK |
| Crawlable home | `/` is a client-rendered app. A static description (five questions daily, ranges, the 24-second clock, scoring, free, no account) and the guide links sit inside `#root`, hidden by a head style unless scripting is off (`<noscript><style>`), and React replaces them on mount: no flash or layout shift for JS users (CLS 0 at 390 and 1440, tested in e2e/seo-pages.spec.ts). | Done (V6) |

### After deploy

- `curl -sI https://statwindow.app/` should 301/308 to `https://www.statwindow.app/`.
- `curl -sI https://www.statwindow.app/no-such-page` should return 404, not 200.
- `curl -sI https://stat-window.vercel.app/nba-trivia.html` should 301 to www.
- Paste one quiz page into Google's Rich Results Test (BreadcrumbList only) and into a chat to check the preview.
- In Search Console, resubmit the sitemap and request indexing for `/nba-trivia.html`.


## Held questions (critic fixes, 2026-12-05)

`lebron-kyrie-game-5` and `dirk-perfect-free-throws` are off the Finals page while they are held (see docs/SOCIAL-STUDIO.md, "Held questions"); static pages can't expire a hold, so add them back by hand after their dates if the clashing future questions were not replaced. `willis-reed-game-7` was dropped from the promo inventory before launch: its 27 minutes (1969–70 Knicks season page) conflicts with the 1970 NBA Finals page ("left for good with 3:05 left in the first half").
