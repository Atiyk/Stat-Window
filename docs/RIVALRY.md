# Rematches and head-to-head (V7, workstream B)

Contract: docs/V7-SPRINT.md 4.3 (rv token) and 4.1 (`race_end`, `rematch`). Code: `src/engine/rivalry.ts`, `src/ui/RivalryRecord.tsx`, `src/ui/rivalry.css`; tests in `src/engine/rivalry.test.ts` and `e2e/friend-race.spec.ts` (`rematch loop`).

## The loop

1. A finishes the daily and shares the normal result. A public share never carries a token.
2. B opens it, plays the same five, and sees the race result. The existing primary button reads **Send it back**. Tapping it mints a random 8-character `rv` for this pair, stores it in B's browser and shares a reply such as `Your 89 beat my 53. See the race:`, `I beat your 50 by 39. See the race:` or `Tied at 89. See the race:`, followed by B's same-day link with `rv=` attached.
3. A opens the reply. A's own finished daily and B's claimed score are now both known in A's browser, so the day counts in a **Head-to-head** slot on Results and Home: `You 1 · Them 0`, `This week: you 1, them 0.` and the note `Their scores are as sent, not checked.`
4. On a later day, whoever finishes first taps `Send today’s score to <name>` (secondary). The link carries the same token, so the other browser adds the day to the same record when it finishes and sends it back.

## Options compared

| | Reciprocal links only (no token) | **Per-pair rv token + local head-to-head (chosen)** | Weekly snapshot link | Other no-backend options (per-browser id in every share; export/import code) |
|---|---|---|---|---|
| Friction | Lowest, but nothing accumulates | One tap on a button the player already sees | Extra share step once a week | Id: none; export/import: high, manual |
| Privacy | Nothing stored | Random token minted only on an intentional reply; local only; never in analytics | Snapshot carries history to whoever gets the link | Id: a stable identifier in every public share, which breaks the no-identifier rule |
| Integrity | Claims per link | Claims labelled as sent; a token that brings two different scores for one day stops tallying | Whole week of claims in one editable URL | Same claims, more surface |
| Cost | $0 | $0, localStorage only | $0 | $0 |
| Complexity | None | One module, one component, two slots | Encoding, a week view, expiry rules | Id: low; import: high |
| Cross-device | n/a | Per browser; a second device starts its own record | Snapshot can be opened anywhere | Import moves it, manually |
| Reliability | High | Blocked storage: no token, links still work as plain challenges | Long URLs, stale snapshots | Import errors |
| Retention value | Low: each race is one-off | Ongoing record with a named friend, a reason to send tomorrow's score | Medium, but weekly, not daily | Id: high, but not acceptable on privacy |

Why the token: it is the simplest option that gives a lasting record without an identifier. A pair key exists only when someone chooses to reply, so a public post in a group chat never ties anyone together, and each replier in that chat gets a separate record. Reciprocal links alone are already shipped (Ghost Race); the token adds only the memory. The weekly snapshot reveals history to anyone holding the link, which the brief rules out without an intentional share, so it is left as a follow-up if players ask to show a week off.

## Rules the code keeps

- A day counts only when this browser has its own finished official run of that puzzle day (never practice) and a claimed score for the same puzzle day that arrived by link. A missed day is not a loss and is not shown.
- Nothing implies live knowledge: the record shows only days already counted and the last one.
- Friend scores are always "as sent, not checked". Verified percentile scores, practice, historical challenges and the player's own official game keep their existing labels and places.
- Time tie-break and the Results V2 hierarchy are unchanged: one primary button.
- Malformed, repeated or upper-case `rv` values are ignored; a token without a claimed score files nothing. `/c` card canonicalisation drops `rv`.
- Bounded storage under `stat-window:rivals:v1` (12 rivals, 60 days each); an optional rival name up to 24 characters stays on the device.
- Forget: each record on the results screen has a Forget control with an inline second step ("Forget record" / "Keep", no native dialog). It removes the rival and every reply key that points to it from this browser (`forgetRival`); nothing is sent anywhere. Clearing the site's data removes all records.
- Send actions follow what each side already has: the results record hides "Send today's score" once this browser has sent its score for the day and holds the friend's score for it (for example after opening their reply). A race shows its verdict as the results hero's payoff line; the round-by-round table labels the friend's row "claimed".
- A `/q` recipient who played a claim shares their result back ("I beat your 47 by 15.") with only their own score in the link; no token, no record.
