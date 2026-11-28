# T-MWRO4WZKCKM5: specification

What the selected design (MorseConsole.html, artboards 2a and 1b) implies for `orbit morse console` and the MORSE row.
The design is a browser mock of a terminal surface; everything below is drawn with Orbit's existing vocabulary
(ops/style.mjs roles and glyphs, the 0.5s tick, fixed columns, no colour-only signal). Where a value's source in the
journal is not certain, it is marked **confirm**.

## 1. Layout (top to bottom)

| Row | Content | Source |
|---|---|---|
| Header | `📨 MORSE · ● running · seen 2s ago` left; `grant r3` right (opens GRANT) | status label (lib/morse/process.mjs), heartbeat age (hostLive in lib/morse/host.mjs), grant revision (grantOf, ops/morse_home.mjs) |
| NOW strip | row 1: `NOW`, spinner or `○`, what Morse is doing, elapsed; right: turns bar `▌▌░░` `4/20`, spend `$0.71/$10`. Row 2: `earlier` and the last two finished actions; right: `w details` | current reasoning turn / tick / delivery (**confirm**: the state field consolePane's NOW block reads today), rolling turn count and day estimate against the grant's limits, activity (operatorView) |
| View bar | `console c · sessions s · messages v · activity a · grant p`, selected one highlighted; right: `? keys` | — |
| Body | the selected view (section 2) | |

Background band (SGR 48 in `#16161e`, erased to end of line) for the NOW strip and for question events. One blank row between
turns. Rules (`─`) only under section headings. Ghostty: `adjust-cell-height = 15%`, `window-padding-x = 20`,
`window-padding-y = 16`, `window-padding-balance = true` in ghostty/config.ghostty (**confirm** the key names against the
Ghostty reference before committing; the mock assumes 22px rows for 13px type).

## 2. Views

**console (c)**: the conversation, a right rail, the composer.
- *Your message*: right-aligned, filled bubble (selected `#292e42` background padded to the bubble width), `you · 14:03` under it.
- *Morse reply*: left-aligned, outlined bubble (box drawing in border `#3b4261`), `Morse · 14:03` above, inside the last row
  `read <what it read>` (opens the evidence: MESSAGES filtered to the session it names, else ACTIVITY) and `d draft guidance`.
- *Considering*: left, dashed outline, spinner, `considering your message`.
- *Question event*: full-width band: `✋ question · codex:5d12 · T-MW1Q · worker · unverified · 13:58`, the question, `↩ Morse suggests yaml`, status (`waiting for you` → `you answered yaml`).
- *Morse → session*: `→ Morse to codex:a3f0  notice · ○ pending · 14:04`, body under it.
- *Transfer*: `⇄ transfer t-19 moving 2/3 · claude:7c21 released the lock`.
- *Decision saved*: `✓ you answered T-MW1Q: yaml`, then the receipt trail `● asked ─ ● suggested ─ ● decided ─ ○ delivered ─ ○ applied`.
- *Talk naming a waiting question*: under your bubble, right-aligned: `⚠ T-MW1Q is still waiting: talk never answers a question` (namesQuestion, as today).
- *Since you were away*: pinned above the stream when the console opens after a gap, dismissable: answered under the grant, sent and delivered, transfers, idle sessions, failures, turns and spend for the gap (**confirm** the gap rule: last console close, or last operator action).
- *Scrolling*: the stream opens at the newest item. Scrolled up, new items do not move the view and `↓ latest · n new` shows bottom right; sending jumps to the bottom. In a terminal the edge fade is the top and bottom two visible rows drawn dim.
- *Rail*: NEEDS YOU (count; the first is selected; enter answers), SESSIONS (glyph, id, task, state; click or `@id` attaches the session to the next message), KEYS (`t`, `enter`, `g`, `esc`; `? all`).
- *Composer*: lane chips `› talk · ✋ answer · ≡ guidance`; talk input; up to three suggested questions (state-dependent: the waiting question, a session waiting on a transfer, "what changed since <away start>"); `advice only · records nothing`; while typing `enter send · @id attach · esc stop typing`.

**sessions (s)**: read only. Table: glyph, session, task, state, worktree. The selected session's details (task and title, worktree, state, what it receives) and its TIMELINE: its exchanges with Morse and its transfers, newest first, 5 rows. `t` asks Morse about it (attaches it, opens talk); `v` opens MESSAGES filtered to it.

**messages (v)**: read only, as shipped (messagesPane): time, from, to, kind, task, receipt; the selected body and receipt below. `v` again clears a filter.

**activity (a)**: read only, newest first (activityText).

**grant (p)**: read only. Revision, objective, saved when and by whom, expiry (`no expiry set` when none), stage. MAY DECIDE (✓/✗ per action class), ALWAYS YOURS (permissions, failures, mint proposals, operator-routed), TASKS (excluded, only), LIMITS as meters (reasoning turns per hour, spend per day, workers, attempts per question), HISTORY of revisions, CHANGE IT (the two terminal commands; nothing in the console edits the grant). Footer names `.orbit/morse/journal.jsonl`.

## 3. Lanes and writes

| Lane | Keys | Writes |
|---|---|---|
| talk | `t` starts typing; `enter` sends; `esc` stops typing | the discussion only (discuss), as today |
| answer | `enter` on the selected question → pick (↑↓, or click; "type your own answer" opens an input) → `enter` review → `enter` save; `esc` steps back one | the decision, through respond's review, as today |
| guidance | `g` new, `d` drafted from the last reply → `enter` review conflicts → `enter` save; `esc` back | guidance, through newGuidance's review, with derived_from for `d` |

Letters never start a message: only `t` (or a click in the input) does. This replaces today's "any non-command letter starts typing" in morse_console.mjs, where a message starting with s, a or v opens a view.

## 4. Other keys and overlays

`?` keys panel (grouped: views, talk, writes). `w` WHAT MORSE IS DOING: kind, about, what it reads, the bound (5 minutes, attempt n of 2, or the next tick), budget, heartbeat and pid. `n` new discussion (the stream keeps questions, transfers and decisions). `m` focuses HOME (focusPeer, as today). `esc` from any view returns to the console; in the console it closes it.

## 5. Attention

- NEEDS YOU heading and the asking session's id flash in reverse video (fail colour) on the 0.5s tick while a question waits; both stop once it is answered.
- Desktop notification (OSC 777, the existing ten-second collection and rate limit) also for a session waiting on a transfer for 10 minutes: `Morse · codex:a3f0 · BF-MWK1WN`, `Waiting on a transfer for 10 minutes.` (**confirm** the threshold).
- Heartbeat: `seen Ns ago` dim; fail colour once overdue (hostLive's rule: two intervals and a reasoning turn).
- Budget: turns bar ok colour, warn from 16 of 20.

## 6. The MORSE row and its preview (1b)

- Row: `📨 MORSE · ● running · 1 transfer · 7 live`; needs-you takes the DRAIN treatment (`MORSE · 2 need you · 1 only you`, fail bold); `○ stopped`; `✗ grant expired`.
- Preview: header, `grant r3 · 2 workers`, the same NOW strip, NEEDS YOU, IN HAND, SESSIONS, RECENT; footer `enter open console · v messages · ctrl-x stop host`.
- Enter opens the console in every state (patches/morse-enter.patch); `ctrl-s` starts in the background, `ctrl-x` stops, each with a one-line confirm. The six-action picker goes once the console has start, stop and grant.

## 7. Principles applied

- AAEG-16: intake (answer, guidance) only through a review; talk says it records nothing. Progress: the heartbeat age keeps a stale console from looking live. Output: `✓ nothing needs you`, `status unavailable` and an empty list are three different words, never the same blank.
- BAAA-03B: one dim `read …` row per reply; the detail lives in MESSAGES and ACTIVITY.
- UXAI-S010: results arrive in place with receipt trails; a new item never moves the selection or the scroll position.
- NO_COLOR: every state has a glyph and a word (●/○/⠿/✋/⚠/✗/✓); flashing also toggles reverse video, not colour alone.

## 8. Examples (given / when / then)

1. Given a waiting question, when the console opens, then NEEDS YOU shows it selected and flashing, and enter opens the answer picker with Morse's suggestion preselected.
2. Given the answer picker, when the operator picks json and presses enter, then the review shows `json · differs from Morse's suggestion (yaml)` and nothing is written until the second enter.
3. Given "type your own answer" selected and an empty input, when enter is pressed on the review, then nothing is saved and `Type your answer first.` shows.
4. Given talk, when the operator sends "why yaml for T-MW1Q?", then it goes to the discussion, `⚠ T-MW1Q is still waiting` shows under it, and the question stays open.
5. Given the console not typing, when the operator types "s", then SESSIONS opens; when typing, "s" is text.
6. Given Morse mid reasoning turn, then NOW shows a spinner, `busy · considering T-MW1Q`, and the elapsed time; when the turn ends, the strip reads `○ idle between ticks` and the finished action moves to `earlier`.
7. Given the heartbeat older than hostLive's limit, then the header reads `seen 2m ago` in the fail colour and the row reads `⚠ unresponsive`.
8. Given 16 of 20 turns used, then the bar and count are in warn colour; at 20, NOW says new turns wait for the hour to roll and questions wait in FOR YOU.
9. Given the operator scrolled up, when Morse replies, then the view does not move and `↓ latest · 1 new` shows; clicking it scrolls to the newest item and clears the count.
10. Given a reply that read codex:5d12, when its `read …` row is opened, then MESSAGES opens filtered to codex:5d12.
11. Given an expired grant, then GRANT shows `✗ expired 2026-11-20`, the header reads `grant r3 · expired` in the fail colour, and NEEDS YOU shows `renew or replace the grant`.
12. Given an unreadable journal, then the console reads `status unavailable: <why>` and never draws an empty NEEDS YOU.
13. Given an agent's shell (no terminal on stdin), then the console refuses to open, as runConsole does today.
