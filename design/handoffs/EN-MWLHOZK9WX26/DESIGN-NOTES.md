# HOME split deck with the Morse console: design notes

These notes go with the three artboards in this folder, which are the source of the selected design (a Claude Design
canvas, recorded in HANDOFF.md):

- `Main.dc.html`: the split deck, with Morse focused and the talk lane open
- `AnswerReview.dc.html`: the answer lane's review step
- `ConsoleStates.dc.html`: busy, blocked and stopped

They are HTML recreations of terminal output. Build the real thing with the shell and Node views and the shared
palette (`ops/style.mjs`), not with web styling. Read the artboards for layout, copy, glyphs and state. CSS sizes
are not cells.

## What it is

The operator's Agent Deck Ops tab becomes two Ghostty splits:

- **Left, about 60%: the Ops menu.** HOME stays its first row and preview, as today. Two things change:
  - NEEDS YOU includes Morse. `needsYouItems()` in `ops/morse_home.mjs` returns the items in `needsYou()`'s shape
    (`ops/for_you.mjs`). Today the list skips `kind: 'morse'`, so HOME can read "nothing needs you" while a worker
    waits.
  - A **MORSE** block sits between NEEDS YOU and BACKLOG. `homeBlock()` returns `{ full, compact }`, so it joins
    `renderHome`'s `blocks` and its collapse `steps`: compact just before AGENTS compacts, dropped just before
    BACKLOG is dropped.
- **Right, about 40%: the Morse console.** `consolePane()` is redrawn on the menu's 0.5-second tick from
  `morseModel()` over the journal.
  - Sections, in order: a status line and a grant line, NEEDS YOU (with Morse's suggestion and reason), NOW (the
    running turn, questions in hand, sessions and the budget meters), and RECENT (the receipt trail of the newest
    questions, then activity).
  - At the bottom is the side channel: the lane bar, the queue, the input and the key hints.
  - The unfocused split dims to 0.6. Ghostty does this already (`unfocused-split-opacity`).

The console command is new, for example `orbit morse console`. Like the panel, it reads records and submits
nothing until a lane's own reviewed step does. Closing it leaves the host running.

## The three lanes (the safety model)

| Lane | Key | Writes | Rule |
|---|---|---|---|
| talk | `t`, or just type | nothing but the discussion transcript | advice only; the caption says so permanently: "advice only · records nothing · changes no grant, rule or answer" |
| answer | `enter` on a question | a decision, after the review screen (AnswerReview) | the same `respond()` path as FOR YOU and the panel today; a delivered answer is a correction and says so |
| guidance | `g` | a standing guidance note, after the conflict review | the same `guidance()` path as the panel today, with scope, expiry and replaces shown |

Free text never becomes authority. Only answer and guidance write a record, and both always pass through their
review step. A permission question shows "only you decide · Morse never answers these" and has no suggestion.

## Keeping the lanes apart (operator decision, 2026-11-18)

Morse's decisions never read conversation: `promptFor` reads the grant, guidance, the question, its task, recorded
decisions and evidence. EN-MWLIADRAYWH6 pins that with a test, fences worker text in the conversation prompt, records
where a guidance note came from (`derived_from`) and asks for an expiry each time one is saved. The console makes the
same boundary visible:

- **Who wrote it.** Every block of text carries its author: `you`, `Morse · advice` (a conversation reply), `Morse ·
  suggestion` (a recommendation on a question), `worker · unverified` (a question or message a worker wrote). Main
  shows the labels on NEEDS YOU and in the talk lane.
- **What decisions read.** NOW has `decisions read: grant r1 · 2 guidance notes · 12 decisions · never discussions`.
- **Draft from this reply.** A talk reply offers `d draft guidance` / `a draft answer`, which pre-fill that lane,
  marked as drafted from the reply, and save only through the lane's review.
- **Talk is not an answer.** A talk message naming a pending question shows `this doesn't answer T-MW1Q · enter to
  switch to answer`. It is never converted.

## Talking while Morse is busy

EN-MWLH4B6G3RWH queues a message sent while a reasoning turn runs. Questions always go first, and 5 turns an hour
are kept back for them.

- Show the queue as `⏸ n queued · after the question turn · x cancel` above the input.
- Show the order under BUSY, as ConsoleStates does: worker questions first, then yours.
- When the reserve or the hourly limit stops talking, say why and when it resumes. Answering stays available.
- When Morse is stopped, talking still works, because conversation reads records and needs no host. Every question
  is listed as yours.

## Keys

- **In Ops:** `m` focuses the Morse split.
- **In the console:**
  - `m` focuses HOME
  - `t` talk, `enter` answer or send, `g` guidance, `s` sessions (read only), `a` all activity
  - `x` cancels the newest queued message
  - `esc` goes back out of a lane
- The footer drops whole pairs from the right to fit, and keeps `esc back` (`hints()` in `ops/morse_home.mjs`).

## States to implement and test

- Running with questions; nothing needs you (`✓ nothing needs you`)
- Busy, with a queue
- Blocked by the hourly limit or unknown cost; blocked by a revoked or expired grant
- Stopped, everything handed back; not started (`MORSE row to start`)
- Unreadable journal (`✗ status unavailable`, never an empty Morse)
- A short pane drops RECENT, then NOW, and keeps the header and the side channel
- Narrow widths: under 50 columns the console replaces the split and the HOME block shows its compact form; widths
  checked at 100, 60, 40 and 24
- NO_COLOR: every state still has its glyph

## Colours

Use the design system's roles; the artboards show them. Key hints use `#737aa2`, because `role-dim` `#565f89`
reads 2.8:1. `ops/style.mjs` already uses `#737aa2` for `dim`.

`ops/style.mjs` differs from the design system on warn and fail: it has warn `#e0af68` and fail `#ff9e64`, while
the system has warn `#ff9e64` and fail `#f7768e`. Leave `ops/style.mjs` as it is in this task: T-MVUDZLMXLPOP owns
the red and input palette. Draw with its role names, so a later palette change carries through.

## Out of scope

- Programs are retired. They are not on the design, and no row or block names them.
- DRAIN is left as it is: its row and its relationship with Morse are a later decision.
- The MESSAGES view of everything Morse sends and receives is not part of this task.

## References

- Claude Code agent view: an input at the bottom, peek and inline reply, waiting sessions first
  (https://code.claude.com/docs/en/agent-view)
- Claude Code `/btw`: a side question that does not interrupt the main task (the talk lane)
- Codex CLI: Tab queues and Enter steers (the queue)
- lazygit, k9s and btop: persistent panels and contextual footers
- Refero screens (ids in HANDOFF.md):
  - Factory's agent sessions, for a session view with todo and status sections
  - Linear's dark issue list, for dense status rows
  - Missive's three-pane inbox, for a triage list with a reading pane
  - Cycle's verify-AI-output dialog, for the explicit human verify step the answer review follows
