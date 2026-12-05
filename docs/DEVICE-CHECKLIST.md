# Device checklist (manual, real hardware)

What automation can't check: real phones, real share sheets, and the in-app browsers inside Instagram, TikTok, X and Facebook. Run it before a release that touches sharing, links, loading or the shot clock. It takes about 40 minutes with two phones.

Covered in CI or locally, so not repeated here: Chromium desktop and Pixel 7 emulation, the WebKit iPhone 13 project (CI only), in-app user agents and blocked or full storage in emulated Chrome, Slow 3G loads (`docs/QA.md`, "Growth V2 reliability").

**Devices:** one iPhone (current iOS, Safari), one Android phone (Chrome). Install Instagram, TikTok, X, Facebook, WhatsApp and Discord on at least one of them, and use iMessage on the iPhone.

**Links to use** (production, or the preview URL with the same paths):

- Question link: `https://www.statwindow.app/q/biggest-blowout`
- Home warm-up question link: `https://www.statwindow.app/q/warriors-2016-wins`
- Unknown question link: `https://www.statwindow.app/q/not-a-real-question`
- Copied-result link: the one at the end of your own **Copy result** text (step A1)

Mark each box. For anything other than Pass, write the device, app version and what you saw.

## A. Copied result and its /c link

| # | Step | Expected | Result |
| --- | --- | --- | --- |
| A1 | iPhone Safari: finish today's game, tap **Copy result**, paste into Notes | Toast "Result copied. Paste it anywhere." The text ends with one `https://www.statwindow.app/c?day=…&vs=…&m=copy` link, no answers in the text | ☐ Pass ☐ Fail |
| A2 | Same on Android Chrome, paste into Keep or Messages | Same as A1 | ☐ Pass ☐ Fail |
| A3 | Paste the A1 text into an iMessage to yourself | Preview card shows your score, not the answers. Tapping it opens that day's game with your score to beat | ☐ Pass ☐ Fail |
| A4 | Paste the A1 text into WhatsApp and Discord | Same preview card as A3. Tapping opens that day's game | ☐ Pass ☐ Fail |
| A5 | Post the A1 text on X (draft or private account is fine) | Large card with your score. Opening it from the X app lands in the game, not on the card page | ☐ Pass ☐ Fail |
| A6 | Open the /c link in a phone that has never visited | One short hop, then that day's Start gate with the score to beat. No blank page, no "isn't available" note | ☐ Pass ☐ Fail |
| A7 | Tap **Share** on the results and close the sheet without choosing an app | Nothing happens and no error toast | ☐ Pass ☐ Fail |
| A8 | Tap **Share**, pick Messages | The same text as A1, the link appears once | ☐ Pass ☐ Fail |

## B. /q/ previews

| # | Step | Expected | Result |
| --- | --- | --- | --- |
| B1 | Paste the question link into iMessage | Card names the question (no answer in the title, description or image) | ☐ Pass ☐ Fail |
| B2 | Paste it into WhatsApp | Same as B1 | ☐ Pass ☐ Fail |
| B3 | Paste it into Discord | Same as B1 | ☐ Pass ☐ Fail |
| B4 | Paste it into an X post draft (or check it in a posted reply) | Large card, same rules as B1 | ☐ Pass ☐ Fail |
| B5 | Tap the preview from B1 and B4 | Lands on the one untimed question, title focused, no timer | ☐ Pass ☐ Fail |

## C. Links opened inside in-app browsers

Post or DM the question link and your /c link to yourself in each app, then tap them inside the app (not "Open in browser").

| # | App | Step | Expected | Result |
| --- | --- | --- | --- | --- |
| C1 | Instagram (DM or bio link) | Tap the question link | One quick hop, then the untimed question. No "open in browser" wall, no blank screen | ☐ Pass ☐ Fail |
| C2 | Instagram | Drag both brackets, lock, then **Play today's game** | Dragging moves the bracket and never scrolls the page. Reveal shows, then the 24 s clock starts | ☐ Pass ☐ Fail |
| C3 | Instagram | Tap the /c link | That day's Start gate with the score to beat | ☐ Pass ☐ Fail |
| C4 | Instagram | Finish a game, tap **Copy result**, paste in a DM | Toast says copied and the paste works. If copy is blocked, the text is shown selected below | ☐ Pass ☐ Fail |
| C5 | Instagram | Tap **Save image** / **Save Story** | Either the image saves to Photos or a share sheet appears. **Record exactly what happens**: in-app browsers often ignore downloads while the app still shows "saved" | ☐ Pass ☐ Fail |
| C6 | TikTok (profile link or DM) | Repeat C1 to C5 | Same as Instagram | ☐ Pass ☐ Fail |
| C7 | X app | Repeat C1 to C5 | Same as Instagram | ☐ Pass ☐ Fail |
| C8 | Facebook or Messenger | Repeat C1 to C3 | Same as Instagram | ☐ Pass ☐ Fail |
| C9 | Any in-app browser | Play two rounds, close the in-app browser, tap the same link again | Today's game resumes where you left it, or a note says this browser isn't saving progress. Never a free restart of a locked round | ☐ Pass ☐ Fail |

## D. Phone browsers: game behaviour

| # | Step | Expected | Result |
| --- | --- | --- | --- |
| D1 | iPhone Safari and Android Chrome: drag each bracket and the window | Smooth, no page scroll while dragging, page still scrolls when you swipe outside the ruler | ☐ Pass ☐ Fail |
| D2 | Start a question, lock the phone for 10 s, unlock | Clock shows about 10 s less, not 24 s again | ☐ Pass ☐ Fail |
| D3 | Start a question, switch to another app for 30 s, come back | Question has timed out ("Time's up") | ☐ Pass ☐ Fail |
| D4 | Mid-question, pull to refresh | Same question, clock still counting down from where it was | ☐ Pass ☐ Fail |
| D5 | Open the game in a second tab mid-question | The second tab shows the same remaining time, never a fresh 24 s | ☐ Pass ☐ Fail |
| D6 | Safari Private Browsing: play a round, refresh | The game still plays. If progress can't be saved, the note "This browser isn't saving progress" shows | ☐ Pass ☐ Fail |
| D7 | Leave the results open past midnight Eastern, then come back to the tab | Results stay until you leave them. Home then shows the new day's game | ☐ Pass ☐ Fail |
| D8 | Keep a tab open across a deploy, then go to the next question or open results | It loads, or reloads once onto the new version without losing the run | ☐ Pass ☐ Fail |
| D9 | On a throttled connection (iPhone Settings › Developer › Network Link Conditioner, or Chrome remote DevTools), open the home cold | Play appears in under ~10 s (Slow 3G) or ~4 s (Fast 3G) with no layout jump when the font arrives | ☐ Pass ☐ Fail |

Tester: ______  Date: ______  Build/commit: ______
