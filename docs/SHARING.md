# One-tap sharing (V5.3)

> **Superseded in part by [RESULTS-V2.md](RESULTS-V2.md):** the results screen order, the primary action (now **Copy result**, with **Share** beside it), the copied text (format E, which since version e2 ends on the personalized `/c` link) and the share card's signature row are described there. The renderer, link previews, recipient gate and platform limits below are unchanged.

Finishing a game should end on a result worth posting: a personalized scorecard, one Share button, and a link whose preview shows that exact score. This document records what was built, why, and what the platforms do and do not allow.

## What the player sees

The results open on the scorecard, in this order:

1. The performance headline (`src/share/copy.ts`).
2. The score, `272/500`.
3. The range ledger: one row per question (`src/ui/RangeLedger.tsx`).
4. `3/5 correct · 1:04`, plus a personal-best or streak line when there is one.
5. **Share my score**, the primary action.
6. Three equal shortcuts: **Post on X**, **Story** (or **Save Story** / **Save image**), **Copy link**.

The detailed answers, stats, archive and reminders keep their folds below. `e2e/share.spec.ts` checks that Share, the headline, the score and all five rows are fully on the first screen at 320×568, 375×667, 390×844, 768×1024, 1440×900 and 844×390. On screens 1100 px wide or more, the actual share image is shown beside the results.

The old "Score card image" fold, with its style and format selectors, is gone. There is one card.

## The range ledger

Each row draws the player's window at its true share of the scale. It is the inverse of the scoring curve (`widthShare`), so a 100 is a one-tick needle and a 61 is a wide block.

- **Hit:** navy window with the copper ball inside.
- **Inside but too wide to score:** an outlined window with the ball inside.
- **Miss:** an open, dashed window.
- **Just outside** (within 5% of the scale): a dashed window with a hollow ball off its right edge.
- **Shot clock:** the scale struck through.

A far miss draws no ball on purpose: the link doesn't know where the answer was, and drawing one would invent a position.

**Spoiler safety.** Windows are always centred, so their position says nothing. The near-miss ring is always on the right, so it gives no direction. No row ever carries the answer, the bounds, the scale or the question. The link's `g` grades coarsen miss tightness to tens, so the link carries no more than the image shows.

## One renderer, three formats

`src/share/render.ts` paints with the 2D canvas API only:

| Format | Size | Where |
| --- | --- | --- |
| Portrait | 1080×1350 (4:5, Instagram feed) | browser, prepared when results open |
| Story | 1080×1920; content kept inside 250 px top / 340 px bottom safe zones | browser, prepared after the portrait |
| Open Graph | 1200×630 | Vercel Function (`api/share.js`, `@napi-rs/canvas`) |

The same `paintShareCard` and the same `ShareModel` feed every format, and the share text and X post come from that model too. DM Sans is the font in both places: the browser waits for the weights the card uses, and the function registers the same woff2.

## Performance copy

`shareCopy` picks the first of 16 rules that fits, then a line from that rule seeded by a hash of the day and the rounds. The pick is deterministic, so reopening results never changes the words. The rules cover:

- perfect, elite, elite and fast
- 5/5 correct but a low score
- shot-clock losses, rimmed-out zeros, zero
- strong and fast, confident misses, near misses, strong
- high risk, too safe, solid, some, low

Every rule reads only facts the link also carries (round scores, hit or near or miss, tightness, time), so the recipient's preview and the sender's screen always agree. There are no percentiles, no claims about the player and no invented behaviour. Streaks are not in the headline, because the link does not carry them.

## Sharing behaviour

| Action | Coarse pointer with file sharing (iOS Safari, Android Chrome) | Coarse pointer, no file sharing | Desktop |
| --- | --- | --- | --- |
| Share my score | `navigator.share({ files: [portrait], text })`; text includes the link | `navigator.share({ text })` | copies the full text with the link (toast); selectable textbox if the clipboard is blocked |
| Post on X | `x.com/intent/tweet` with caption, score, challenge and `url`; X builds the card from the link | same | same (new tab) |
| Story | shares the 1080×1920 PNG | saves the Story PNG | "Save image" downloads the portrait |
| Copy link | copies the `/c` link | same | same |

- **Prepared before the tap.** Images are drawn when the browser is idle, before any tap. Nothing is awaited before `navigator.share`, so the tap keeps its user activation.
- **Image not ready yet.** If Share is tapped before the image is ready, it shares the text at once rather than waiting.
- **Cancel.** `AbortError` is recorded as `cancelled` and nothing else happens.
- **Other failures.** Anything else (for example `NotAllowedError`) falls back to the clipboard, then to the selectable textbox.
- **Link placement.** The link is kept in `text`, not `url`. Some share targets drop `url` when a file is attached ([WebKit bug 231995](https://bugs.webkit.org/show_bug.cgi?id=231995) and its duplicates).

## Personalized challenge links

New links look like this:

`https://www.statwindow.app/c?day=2026-12-02&vs=245&time=58213&v=2&r=84.61.0.100.0&g=HHhH3`

The parameters are the existing challenge link plus `g`. Links made since copied format e2 also end with `&m=copy`, `share`, `x` or `link`: which button produced them (`SHARE_LINK_METHODS`, `src/engine/challenge.ts`). `parseChallenge` ignores `m`, the preview image's canonical query leaves it out (so image caching is unchanged), and the refresh passes it on to the app as `/?…&m=copy&via=card`. The day, `vs`, `time`, `v=2`, `r` and `g` are kept in every link: `r` and `g` draw the ledger on the preview card and the recipient gate, `time` breaks race ties, and links older than e2 keep working unchanged.

`vercel.json` rewrites `/c` and `/c/card.png` to `api/share.js`:

- **Crawlers** (X, iMessage, which sends a facebookexternalhit/Twitterbot user agent, WhatsApp, Discord, Slack, Telegram, LinkedIn, Facebook) get HTML with:
  - `og:title` "Beat my Stat Window score of 245/500"
  - `og:description` "Five NBA questions. Same challenge. Your turn."
  - an absolute 1200×630 `og:image`
  - `twitter:card=summary_large_image`
  
  No JavaScript is needed.
- **Cache split.** The page sends `Vary: User-Agent`. Vercel's CDN adds request headers named in `Vary` to the cache key ([CDN cache docs](https://vercel.com/docs/caching/cdn-cache#vary-header)), so a crawler's copy is never served to a person. The cost is a fragmented page cache. Pages are about 1 ms of CPU and render no image, so that is acceptable. Not yet confirmed on a Vercel preview deploy.
- **People** get the same page with a `meta refresh` to `/?day=…&via=card`, the existing in-app challenge link. The game's own parser, integrity rules and streak rules apply unchanged.
- **Validation.** Every value goes through `parseChallenge`. Future, unpublished, retired-beta and malformed days get the generic preview; people are still sent to `/?day=…&via=card`, where the app says the link can't be opened (or that the beta game is retired) and opens today's game. Without a single `day`, or past 300 characters, they go to `/`. Tampered scores keep the day and drop the score.
  - The function only checks that `content/days/{day}.json` exists. It never reads it, so no answer can reach a preview.
  - Queries over 300 characters are rejected. Grades that contradict the scores are dropped.
- **Image caching.** Image URLs are canonical (`day, vs, r, g, s, cv`, with seconds), so the CDN can keep each image for a year. `cv` is the card render version (`CARD_VERSION` in `server/share.ts`). Bump it when the card's look changes, so old cached images are replaced by a 301 to the new URL. Any other query is redirected with a 301 to its canonical form before rendering.
  - A per-instance budget of 120 renders a minute sends overflow to the static `/og.png`.
  - A render failure also falls back to `/og.png`.
- **Old links.** Pre-release links (`/?day=…`) still work exactly as before. Their previews stay generic, because a static `index.html` always wins over a rewrite of `/` on Vercel ([vercel/vercel#5723](https://github.com/vercel/vercel/discussions/5723)).
- **Durability.** A link opened after the daily reset still opens its own day, as practice, and the gate says so. Its image does not change with time: it has no "today" context line.

## Recipient gate

A challenge link goes straight to its gate:

- "Beat 245/500"
- the friend's five-row ledger with "3/5 correct · 0:59"
- whether the run counts as today's daily or is an earlier game that won't change streaks or stats
- **Start the challenge**

The race comparison after the run (`RaceResult`) is unchanged.

## Analytics (Vercel Web Analytics virtual page views, Hobby)

| Funnel step | Path |
| --- | --- |
| Result screen displayed | `/e/complete/{mode}/{band}` (unchanged; fires once when the results open for a finished run) |
| Share pressed, and the path it started | `/e/tap-share/{mode}/{file,text,copy}` (**new**) |
| Native sheet resolved, target picked (not a verified post) | `/e/share/{mode}/native-image`, `native`, `native-story` (**new**) |
| Cancelled or failed | `/e/share/{mode}/cancelled`, `failed` |
| X composer opened (not a verified post) | `/e/share/{mode}/x` (**new**) |
| Challenge link copied | `/e/share/{mode}/link-copied` (**new**); the full text copy stays `clipboard` |
| Image saved | `/e/share/{mode}/image-saved`, `story-saved` (**new**) |
| Shared challenge opened | `/e/challenge-open/{kind}[/with-score[/with-rounds]][/card]`; `/card` (**new**) marks arrival through a `/c` link |
| Referred game started / completed | `/e/start/challenge`, `/e/complete/challenge/{band}` (unchanged) |
| Recipient shares their own result | `/e/share/challenge/*` and `/e/tap-share/challenge/*` |

The primary business metric is `complete/challenge/*`, read against `challenge-open/*/card`. A share adds two views (the tap and its outcome) where it used to add one. At today's volume that stays well inside 50,000 a month.

## Compatibility matrix

**Tested** means automated in this repo at the stated engine. **Expected** comes from documentation and was not run on that platform.

| Platform | Status | Evidence |
| --- | --- | --- |
| Desktop Chromium (Playwright 1.63, Chrome 153) | **Tested** | Share copies the text, Copy link, X intent URL, Save image downloads 1080×1350, layout sweep, analytics queue |
| Android Chrome (Playwright Pixel 7 emulation) | **Tested** with a stubbed `navigator.share` and `canShare` | the file goes to `share` during the tap; Story shares 1080×1920; cancel; Save Story fallback |
| iOS Safari / WebKit | **Not run here.** The WebKit browser download is blocked in this build container; the `webkit-mobile` CI project runs the same specs | expected to share files and text since iOS 15 |
| Real phones, Instagram and X in-app browsers | **Not tested** | in-app browsers often lack `navigator.share` with files; they get the text share or the clipboard path |
| Crawler HTML and image (`api/share.js` bundle under Node 22) | **Tested locally** through the bundled handler (curl as Twitterbot; PNG render in about 60 ms) | not yet checked on a Vercel preview |
| X, iMessage, WhatsApp, Discord, Slack previews | **Expected** (standard OG / `summary_large_image`) | verify on the preview deployment with the X post composer and a direct message to yourself |

## Naming

The app shows "Game 5", and the card and text say "No. 5". That follows the existing share-label convention in `src/engine/season.ts` (`label`) and is kept on purpose. Change it there if the two should match.

## Platform limits

- X Web Intents cannot attach a local image. The post carries the link, and X draws the card from the link's metadata.
- Instagram has no web API to publish a Story or attach a link from the browser. Story shares the image through the system share sheet, where Instagram is one target, or saves it. The player adds a link sticker themselves.
- "One tap" opens the share sheet or composer. The player still picks the app and confirms the post.
- Some apps take only the image or only the text from a combined share. The text always carries the link, and the image always carries `statwindow.app`.

## Cost

$0. One more Hobby function:

- Page hits are about 1 ms of CPU.
- Each unique image is about 60 ms of CPU, rendered once and then served from the CDN.

The function bundle is about 38 KB, plus `@napi-rs/canvas` (about 35 MB native, server only; the client bundle doesn't grow). Hobby pauses instead of billing at its limits. The render budget and canonical redirects limit how much of the 4 CPU-hour allowance abuse can take.
