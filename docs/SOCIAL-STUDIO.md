# Social Content Studio

A small command line for posting question links (`/q/<slug>`). It gives you the links, the preview each one unfurls to and the metadata for each question in `src/content/promo.ts`, so nobody has to build a URL by hand.

```sh
npm run -s social -- list
npm run -s social -- check "Kobe 81"
npm run -s social -- show biggest-blowout
npm run -s social -- links biggest-blowout --placement x-post
npm run -s social -- links biggest-blowout --channel x --campaign finals-week
npm run -s social -- export --json --out social.json --cards build/social-cards
npm run -s social -- cards --out build/social-cards
```

Always pass `-s` (`--silent`). Without it npm prints a `> stat-window@1.0.0 social` banner on stdout, and `export --json` or `check --json` output no longer parses. `--out <file>` avoids the question altogether. `scripts/social/cli.test.ts` runs the command through node and parses its stdout.

## For content agents: the posting recipe

1. **Check the subject.** `npm run -s social -- check "Kobe 81"`. Exit 0 means clear. Exit 2 means upcoming dailies touch it: say only the hook's own figure, and follow the printed rule until its date.
2. **Pick a question link.** Take a slug from the `check` suggestions, or from `npm run -s social -- export --json --out social.json` (filter `questions[]` by `players`, `teams`, `subjects` or `topics`). Never use a slug listed under `held`.
3. **Get the link for where it goes.** `npm run -s social -- links <slug> --placement <id>` with one of `ig-bio`, `ig-story`, `tt-bio`, `yt-short`, `x-post`, `x-reply`, `threads-post`, `bsky-post`, `reddit-post`, `reddit-comment` or `dm`. The export already carries these as `placements` per question.
4. **Post.** Use the link as printed. Keep your own log of post → slug and placement outside the repo; analytics reads the post through `/e/q/<slug>/…` and `/e/campaign/<placement>/…`.

## Commands

- `list` prints every live question with its slug, format, verification status and hook (or the prompt when it has no hook). If a question names a `related` slug, it shows `-> <slug>`.
- `show <slug>` prints one question in full: canonical URL, prompt, context, hook, topics, players, teams, related link, verification record and sources, preview title, description, image URL and alt text, plus a tagged link for each social channel. Add `--json` for the same data as JSON, or `--campaign <id>` to tag the links.
- `links <slug>` prints the tagged link for every social channel. With `--channel <c>` it prints just that one, which is easy to copy.
- `export --json` writes everything as one JSON document (format below) to stdout (run it with `npm run -s`), or to a file with `--out <file>`. `--cards <dir>` also renders the preview PNGs and records each file's path.
- `cards --out <dir>` renders each question's 1200×630 preview card. This is the same image crawlers get from `/q/<slug>/card.png`. Add `--slug <slug>` to render one.

## Run a group competition

```sh
npm run -s social -- community daily --channel groupchat --campaign discord-1
npm run -s social -- community weekly --channel email --campaign newsletter-1
npm run -s social -- community question warriors-2016-wins --campaign creator-1
npm run -s social -- themes --json
```

- **Daily.** Copy the invitation from the official results screen or generate it with Studio. The link names the game, pins its Eastern date and carries a campaign tag. Ask participants to play that day and paste their results in the chat.
- **Weekly.** Copy the recurring invite from the current Weekly Scoreboard. Reuse the link each week. Players use their existing `Share this week` action after Sunday's game to post dates, totals and participation. Compare scores for matching dates. The record sums finished official games and rolls over Monday at midnight Eastern. A late practice replay lets someone try a missed puzzle for fun. An official game started on time may still finish after midnight.
- **Creator.** Generate an attributed daily or standalone question link. The question command honors promo holds. Use the existing question or daily result to share a real score and prompt a rematch.
- **Themes.** The JSON export lists confirmed dates, public game numbers, editorial titles, date-pinned links and posting copy. Future links are playable from their Eastern release date. Keep questions and answers out of advance posts.

The commands print ready-to-copy text with tagged URLs. Add `--json` for structured output. `community` accepts existing allow-listed campaign IDs and uses the existing referral and campaign counts through arrival, start and finish. Shared results and rematches continue to use their own events. Circulation and posted scores are coordinated by the group.

A synchronized private leaderboard would require identity, membership and invitation authorization, a score verification model for the client-side shot clock, abuse limits, data deletion and capacity review. The group workflow uses local game history and the existing share formats, with scores self-reported in the chat.

## Links and attribution

- The canonical link is `https://www.statwindow.app/q/<slug>`.
- A channel link adds `utm_source=<channel>`. The channel has to be a fixed referral channel from `src/lib/referral.ts`. The social set is `x`, `threads`, `bluesky`, `reddit`, `facebook`, `video` (TikTok, Reels, Shorts), `groupchat`, `email` and `creator`. Aliases such as `twitter` are refused, so every link uses one spelling.
- `--campaign <id>` adds `utm_campaign`. The id must match `CAMPAIGN_ID`: lowercase letters, digits and single hyphens, at most 40 characters. If the id isn't in `CAMPAIGNS` (`src/lib/campaigns.ts`), the tool warns you, because analytics will count it as `other`. Add the id there before the post goes out.
- `--placement <id>` (on `links` and `show`) picks a fixed placement id from `src/lib/campaigns.ts` and sets both tags from it: `ig-bio`, `ig-story`, `tt-bio`, `yt-short` (`utm_source=video`), `x-post`, `x-reply` (`x`), `threads-post` (`threads`), `bsky-post` (`bluesky`), `reddit-post`, `reddit-comment` (`reddit`) and `dm` (`groupchat`). Unknown ids are refused, and so is a `--channel` or `--campaign` that disagrees. The post itself is identified by the question slug, so one placement id serves every post; no code edit is needed per post.
- The `/q` hop keeps `utm_source`, `utm_medium`, `utm_campaign` and `utm_content` when it sends people on to `/?q=<slug>` (tested in `server/share.test.ts`).

## Spoiler gate: `check`

Run this before you write a caption, reel or post about a game or player:

```sh
npm run -s social -- check "Kobe 81"          # exit 2: upcoming dailies touch this subject
npm run -s social -- check "Kobe 81" --json   # same, as JSON
```

It matches the words and numbers you give it (names of four or more letters and numbers of two or more digits; generic words such as "points" or "game" are ignored) against the subjects, prompts and context lines of every official day from today (Eastern) on, because today's game is still being played. It prints only how many upcoming days match, the last of them and a fixed rule: "Don't state other figures from this game or player until <date>", where the date is the day after the last match. It never prints a prompt, a context line or an answer. The exit code is 2 on a match and 0 when clear, so an agent can gate on it. It also suggests up to three live question links (`src/content/promo.ts`, never one held in `PROMO_HELD`) on the same player, team or topic. `--today YYYY-MM-DD` sets the clock for a dry run.

The gate is deliberately broad: "Kobe" matches every upcoming question that names him, including ones only compared with him. The hook's own figure (the number the post is about) is fine to say; any other figure about that game or player is not, until the date shown.

## Spoilers

Nothing the studio prints or exports contains the answer, the reveal note, the "why" line or the source quote. That last one is left out because the quote states the figure. Sources are listed by name and URL only. The preview card shows the prompt, the context line and the empty range scale with a "?".

If a video or post gives away a question's answer, set `related` on that entry in `promo.ts` to another live slug. Point viewers to the related link, not the one you just spoiled. `list`, `show` and `export` warn when `related` names a slug that isn't live, or points at itself.

## Export format (version 1)

```jsonc
{
  "version": 1,
  "origin": "https://www.statwindow.app",
  "campaign": "finals-week",            // or null
  "campaignWarnings": ["..."],
  "channels": ["x", "threads", ...],
  "questions": [{
    "slug": "biggest-blowout",
    "url": "https://www.statwindow.app/q/biggest-blowout",
    "prompt": "...", "context": "...", "format": "recall",
    "hook": null, "topics": [], "players": [], "teams": [], "subjects": ["Memphis Grizzlies", "..."],
    "related": null,                    // or { "slug", "url" }
    "preview": { "title", "description", "image", "imageAlt", "width": 1200, "height": 630 },
    "previewFile": null,                // absolute PNG path when --cards was given
    "links": { "x": "https://www.statwindow.app/q/biggest-blowout?utm_source=x&utm_campaign=finals-week", ... },
    "placements": { "ig-bio": "https://www.statwindow.app/q/biggest-blowout?utm_source=video&utm_campaign=ig-bio", ... }, // added in V6
    "verification": { "status": "verified", "on": "2026-12-03", "by": "...", "sources": [{ "name", "url" }] },
    "warnings": []
  }],
  "held": [{ "slug": "...", "until": "2026-12-29" }]  // left out of questions until that day
}
```

`placements` was added without a version bump: readers of version 1 can ignore it.

## Preview card

`src/share/question-card.ts` draws the card and `server/question-card-render.ts` renders it with `@napi-rs/canvas` in DM Sans. The share function serves it at `/q/<slug>/card.png?v=<QUESTION_CARD_VERSION>` and caches it for a year. If you change how the card looks, bump `QUESTION_CARD_VERSION` in `server/share.ts`: cached copies are keyed by version and slug, and old URLs redirect to the new one. Only allow-listed slugs are rendered. Unknown slugs, an exhausted render budget or a render error fall back to `/og.png`.

Code: `scripts/social/studio.ts` holds the pure functions, tested in `studio.test.ts`. `scripts/social/cli.ts` is the command line. `scripts/social/resolve-ts.mjs` lets Node run the app's extensionless TypeScript imports.

## Held questions

`PROMO_HELD` in `src/content/promo.ts` lists live links whose printed figures give away an upcoming official answer about the same subject. Until the date shown, `export` leaves them out (and lists them under `held`), `cards` refuses them, `show`/`list` warn, the `/q/<slug>` preview falls back to the generic card and title, and no static search page links them. The link itself keeps working, because its slug is permanent. `src/content/promo.test.ts` compares every promo's printed numbers with the answers of every not-yet-played day about the same subjects; a new clash fails the build until someone holds the promo or records it as a reviewed coincidence. Current holds (December 2026): `dirk-perfect-free-throws` until 2026-12-09 (prints Wilt's 28 free throws, the 2026-12-08 answer) and `lebron-kyrie-game-5` until 2026-12-29 (its reveal prints 41, the 2026-12-28 answer). The better fix is to replace those two future questions through the Question Factory and then drop the holds.
