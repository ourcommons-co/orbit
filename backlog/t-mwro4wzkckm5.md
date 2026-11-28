---
id: T-MWRO4WZKCKM5
title: Morse console, conversation first, and the MORSE row
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 8
tags: [ui]
depends_on: []
blocked_reason: null
created: 2026-11-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "Enter on the MORSE row opens the console from the main checkout, in every host state (design/handoffs/T-MWRO4WZKCKM5/patches/morse-enter.patch). Today `ops()` captures `_ops_morse_menu` in `$(…)`, whose tty guard tests stdout, so it prints all six actions instead of opening fzf and no case arm matches. The six-action picker goes (SPEC.md §6, AC7 adds start and stop to the row); the row's `p` keeps pretyping `orbit morse status`, as every row's `p` does. The test 'enter on the MORSE row opens the console from the main checkout' in tests/ops-morse.test.mjs pins the case arm and the `(cd \"$ORBIT_MAIN\" && …)` subshell at source level, and runs the real function behind `{ skip: NO_ZSH }`."
    check:
      command: "grep -q 'enter on the MORSE row opens the console from the main checkout' tests/ops-morse.test.mjs && node --test tests/ops-morse.test.mjs && zsh -n ops/ops_menu.zsh"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: view-test
    text: "Letters never start a message: only `t` (or a click in the input) starts typing, and while typing every letter is text (SPEC.md §3, example 5). A view bar `console c · sessions s · messages v · activity a · grant p` with `? keys` on the right highlights the selected view, and `p` opens a read-only GRANT view: revision, objective, saved when and by whom, expiry (`no expiry set` when none), stage, MAY DECIDE, ALWAYS YOURS, TASKS, LIMITS as meters, HISTORY and CHANGE IT, never editing the grant (SPEC.md §2, example 11). `esc` from any view returns to the console; in the console it closes it. The test 'the console key model: only t types, letters switch views' in tests/morse-console.test.mjs drives the keys over a fixture journal."
    check:
      command: "grep -q 'the console key model: only t types, letters switch views' tests/morse-console.test.mjs && node --test tests/morse-console.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: view-test
    text: "The console header reads `📨 MORSE · ● running · seen Ns ago` with `grant r<n>` on the right, the heartbeat age dim and in the fail colour once hostLive's limit passes (example 7). A two-row NOW strip on a background band shows what Morse is doing with a spinner or `○` and the elapsed time, the turns bar and count (warn from 16 of 20; at the limit it says new turns wait for the hour) and the day's spend against the grant, then `earlier` with the last two finished actions and `w details` (examples 6 and 8). The MORSE row's preview draws the strip's one-row form (1b: `NOW … host seen Ns`, turns and spend on IN HAND's heading). Pure functions in ops/morse_home.mjs build it; the test 'the NOW strip shows the turn, the heartbeat and the budget' in tests/morse-home.test.mjs covers busy, idle, overdue heartbeat, 16/20 and 20/20 over fixture journals. Before building, confirm which journal fields carry the current turn and record the choice in the PR."
    check:
      command: "grep -q 'the NOW strip shows the turn, the heartbeat and the budget' tests/morse-home.test.mjs && node --test tests/morse-home.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: view-test
    text: "The console's stream renders as SPEC.md §2 describes: your message as a right-aligned filled bubble with `you · HH:MM`; a Morse reply as a left outlined bubble with `Morse · HH:MM` and a last row of `read <what it read>` and `d draft guidance`; considering with a dashed outline and a spinner; question, Morse → session, transfer and decision-saved bands with the receipt trail; the `⚠ <task> is still waiting: talk never answers a question` line under talk naming a waiting question (example 4). It opens at the newest item; scrolled up, a new item moves neither the view nor the selection and `↓ latest · n new` shows, cleared by jumping to the bottom (example 9). `read …` opens MESSAGES filtered to the session it names, else ACTIVITY (example 10). The test 'the console stream: bubbles, bands, receipts and scroll' in tests/morse-console.test.mjs covers each item kind, the scroll counter and the evidence link, ANSI stripped."
    check:
      command: "grep -q 'the console stream: bubbles, bands, receipts and scroll' tests/morse-console.test.mjs && node --test tests/morse-console.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    done: true
    covers: view-test
    text: "The right rail shows NEEDS YOU (count, first selected, enter answers), SESSIONS (glyph, id, task, state; click or `@id` attaches the session to the next message) and KEYS. While a question waits, the NEEDS YOU heading and the asking session's id toggle reverse video in the fail colour on the 0.5s tick, and stop once it is answered (example 1). `✓ nothing needs you`, `status unavailable: <why>` and an empty list are three different words; an unreadable journal never draws an empty NEEDS YOU (example 12). A session waiting on a transfer for 10 minutes also raises the OSC 777 notification: lib/morse/attention.mjs `transferWaits` finds the waits, and ops/for_you.mjs `notifyPlan` sends them through the existing ten-second collection and hourly cap, questions first. The test 'the rail flashes a waiting question and the transfer wait notifies once' in tests/morse-attention.test.mjs covers the flash phases, the answered stop, the unreadable journal and the waits; tests/for-you.test.mjs covers the notification and the cap."
    check:
      command: "grep -q 'the rail flashes a waiting question and the transfer wait notifies once' tests/morse-attention.test.mjs && node --test tests/morse-attention.test.mjs tests/morse-console.test.mjs tests/for-you.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC6
    done: true
    covers: view-test
    text: "The answer and guidance lanes go through a review before they write, reusing respond and newGuidance. In the answer picker Morse's suggestion is preselected; picking another shows `json · differs from Morse's suggestion (yaml)` and nothing is written until the second enter (example 2); `type your own answer` with an empty input shows `Type your answer first.` and saves nothing (example 3); `esc` steps back one. `d` drafts guidance from the last reply with derived_from. Also: `?` keys panel grouped by views, talk and writes; `w` WHAT MORSE IS DOING; `n` new discussion keeping questions, transfers and decisions; a dismissable since-you-were-away summary after a gap (choose the gap rule, last console close or last operator action, and record it); up to three state-dependent suggested questions; and the SESSIONS view's 5-row TIMELINE with `t` and `v`. Opening and closing the console still writes nothing and an agent's shell still refuses it (example 13). The test 'the console reviews every write and the overlays write nothing' in tests/morse-console.test.mjs digests the journal across the talk-only, esc, overlay and close paths."
    check:
      command: "grep -q 'the console reviews every write and the overlays write nothing' tests/morse-console.test.mjs && node --test tests/morse-console.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC7
    done: true
    covers: view-test
    text: "The MORSE row reads `📨 MORSE · ● running · <n> transfer · <n> live`; with questions waiting it takes the DRAIN treatment (`MORSE · 2 need you · 1 only you`, fail bold); otherwise `○ stopped`, `✗ grant expired` or `⚠ unresponsive`. Its preview shows the header, `grant r<n> · <n> workers`, the NOW strip, NEEDS YOU, IN HAND, SESSIONS and RECENT, with the footer `enter open console · v messages · ctrl-x stop host`; `ctrl-s` starts the host in the background and `ctrl-x` stops it, each behind a one-line confirm (SPEC.md §6). The test 'the MORSE row and its preview in each host state' in tests/ops-morse.test.mjs covers running, needs-you, stopped, expired and unresponsive over fixture journals."
    check:
      command: "grep -q 'the MORSE row and its preview in each host state' tests/ops-morse.test.mjs && node --test tests/ops-morse.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC8
    done: true
    covers: view-test
    text: "ghostty/config.ghostty sets `adjust-cell-height = 15%`, `window-padding-x = 20` and `window-padding-y = 16`, keeping `window-padding-balance = true` (SPEC.md §1; the key names already exist in the file)."
    check:
      command: "grep -qx 'adjust-cell-height = 15%' ghostty/config.ghostty && grep -qx 'window-padding-x = 20' ghostty/config.ghostty && grep -qx 'window-padding-y = 16' ghostty/config.ghostty"
      expected_exit: 0
  - id: AC9
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's Morse section describes the console's views, the key model (`t` types), the NOW strip, the rail, the overlays and the MORSE row's enter, `ctrl-s` and `ctrl-x` (no picker); its 'Behaviour the tests pin' list names the new tests. HANDOFF.md's evidence block is filled (states, comparison at 100 and 160 columns against MorseConsole.html 2a and 1b, functional, accessibility: keyboard only, NO_COLOR, narrow width), the PR body carries it, and the handoff check still reads selected. An adopter-visible change adds changelog.d/t-mwro4wzkckm5.md."
    check:
      command: "grep -q 'the console key model: only t types, letters switch views' docs/OPS-MENU.md && ! grep -q 'pending (implementation)' design/handoffs/T-MWRO4WZKCKM5/HANDOFF.md && node ops/ui_design.mjs handoff check --task T-MWRO4WZKCKM5"
      expected_exit: 0
      timeout_s: 300
  - id: AC10
    covers: suite-green
    text: "The whole suite passes, with zsh -n on the changed zsh files; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: design/handoffs/T-MWRO4WZKCKM5/HANDOFF.md }
    - { kind: path, ref: design/handoffs/T-MWRO4WZKCKM5/SPEC.md }
    - { kind: path, ref: design/handoffs/T-MWRO4WZKCKM5/IMPLEMENT.md }
    - { kind: path, ref: design/handoffs/T-MWRO4WZKCKM5/MorseConsole.html }
    - { kind: path, ref: design/handoffs/T-MWRO4WZKCKM5/patches/morse-enter.patch }
    - { kind: path, ref: ops/morse_console.mjs }
    - { kind: path, ref: ops/morse_home.mjs }
    - { kind: path, ref: ops/morse_row.mjs }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: lib/morse/attention.mjs }
  outputs:
    - { kind: interface, ref: "MORSE row enter opens the console", ac: [AC1] }
    - { kind: interface, ref: "console key model, view bar and GRANT view", ac: [AC2] }
    - { kind: interface, ref: "NOW strip, heartbeat and budget", ac: [AC3] }
    - { kind: interface, ref: "console stream and scroll", ac: [AC4] }
    - { kind: interface, ref: "rail, attention flash and transfer-wait notification", ac: [AC5] }
    - { kind: interface, ref: "reviewed writes and overlays", ac: [AC6] }
    - { kind: interface, ref: "MORSE row and preview states", ac: [AC7] }
    - { kind: path, ref: "ghostty/config.ghostty", ac: [AC8] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC9] }
  effects:
    writes: ["ops/morse_console.mjs", "ops/morse_home.mjs", "ops/morse_row.mjs", "ops/morse_panel.mjs", "ops/menu_state.mjs", "ops/for_you.mjs", "ops/style.mjs", "ops/ops_menu.zsh", "lib/morse/attention.mjs", "lib/morse/discussion.mjs", "ghostty/config.ghostty", "docs/OPS-MENU.md", "docs/MORSE.md", "design/handoffs/T-MWRO4WZKCKM5/HANDOFF.md", "changelog.d/t-mwro4wzkckm5.md", "tests/ops-morse.test.mjs", "tests/ops-ui.test.mjs", "tests/morse-console.test.mjs", "tests/morse-home.test.mjs", "tests/morse-attention.test.mjs", "tests/for-you.test.mjs"]
    changes: [ops-view, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 28.722188, session: 810f059f-bfe8-45e0-87eb-f5ff8b561b4f, usage: { input: 408, cache_creation: 1128903, cache_read: 67322814, output: 263006 }, context_pct: 55.3 }
---

Rebuild `orbit morse console` conversation first and fix the MORSE row, from the operator's selected design: artboards
2a (the console) and 1b (the MORSE row and its preview) of design/handoffs/T-MWRO4WZKCKM5/MorseConsole.html, recorded
and selected in HANDOFF.md. SPEC.md says what each part shows, where its data comes from, and the given/when/then
examples the criteria cite; IMPLEMENT.md gives the build order. The artboards are a browser mock of a terminal surface:
take layout, copy, glyphs and states from them, drawn with ops/style.mjs roles and glyphs, the 0.5s tick and no
colour-only signal, not CSS sizes.

Why: enter on the MORSE row does nothing today (the `$(…)` capture makes `_ops_morse_menu` print all six actions, see
patches/morse-enter.patch), and in the console any non-command letter starts typing, so a message starting with s, a
or v opens a view instead. The redesign puts the conversation in the centre with a rail for what needs the operator,
shows what Morse is doing now and what it costs, and keeps every write behind a review.

Apply the enter fix first (AC1), then build in IMPLEMENT.md's order. Extend the existing pure renderers in
ops/morse_home.mjs (morseModel, consolePane, messagesPane, receiptLine, laneBar, namesQuestion) rather than writing new
ones; the earlier console work is EN-MWLHOZK9WX26 and the EN-MWLIA1RY0EYM programme. The answer and guidance lanes keep
respond and newGuidance and their reviews; talk records nothing, as today.

Open items to settle while building and record in the PR: the journal fields behind NOW (AC3), the since-you-were-away
gap rule (AC6) and the transfer-wait threshold (10 minutes proposed, AC5). Ghostty's key names are confirmed: all four
already appear in ghostty/config.ghostty. Out of scope: live Ghostty qualification of the split, which
T-MWM592452M7Z and T-MWMGMZT4GYLI cover.

## Agent decisions

- Agent decision (2026-11-22, yolo): where the mock and SPEC.md differ, behaviour follows SPEC and copy follows the mock; the turns meter keeps ▌/░. Why: SPEC is the behavioural contract and ▌/░ still reads under NO_COLOR. Alternatives: draw the mock's ▌ in the border colour (rejected: filled and empty cells look the same without colour); follow the mock everywhere (rejected: its handlers are a browser stand-in, e.g. the away block has no key).
- Agent decision (2026-11-22, yolo): the MORSE row's preview uses the one-row NOW band of 1b, and AC3 says so. Why: the preview is about 80 columns and 1b draws it that way. Alternatives: the two-row console strip (rejected: it crowds out IN HAND and SESSIONS); no NOW in the preview (rejected: the heartbeat age is what keeps a stale preview from looking live).
- Agent decision (2026-11-22, yolo): the header's heartbeat turns fail on hostLive's rule (staleAfterMs, about 6 minutes at the default interval), not the mock's 60 seconds. Why: one liveness rule for the row, the header and the host. Alternatives: 60 seconds (rejected: it calls a healthy host mid-turn overdue); hostHealth's 2×interval (rejected: the row and the console would disagree).
- Agent decision (2026-11-22, yolo): NOW reads `state.turns` (a running turn before its deadline), `host.beat` and `host.interval`, and the last finished items in `state.activity`. Why: host ticks and deliveries are not journaled, so NOW claims only what the journal records. Alternatives: journal each tick (rejected: a write per tick for a display); infer ticks from the heartbeat (rejected: it would claim work that was not done).
- Agent decision (2026-11-22, yolo): the since-you-were-away gap starts at the last console close, kept in `morse-console-seen.<main path>.json` beside the notify record, never in the journal. Why: closing the console must write nothing to the journal. Alternatives: the last operator action in the journal (rejected: watching without acting would show the block on every open); no gap rule (rejected: SPEC asks for one).
- Agent decision (2026-11-22, yolo): a transfer wait notifies after 10 minutes, measured from the ticket's latest `transfer.recorded`; the notification goes through ops/for_you.mjs notifyPlan, with questions taking the hourly cap first, and AC5's check gains tests/for-you.test.mjs. Why: lib/morse/attention.mjs has no notification code; for_you.mjs owns the OSC 777 collection. Alternatives: a new notifier in attention.mjs (rejected: a second rate limit and a second record); a shared cap without priority (rejected: transfer waits could hold back questions).
- Agent decision (2026-11-22, yolo): the answer and guidance lanes run inline for a single-item question and a guidance note with no applicable notes, through helpers extracted from respond and newGuidance. A mint proposal, several items, multiSelect, a correction, or guidance with notes to replace open respond or newGuidance suspended, as today. Why: one write path, and the cases the inline review cannot show stay in the full flow. Alternatives: suspend for every write (rejected: the design's inline review is the selected surface); reimplement decide and addNote calls in the console (rejected: a second write path).
- Agent decision (2026-11-22, yolo): the six-action picker is removed; `,` in the console opens the panel; ctrl-s and ctrl-x on the row start and stop the host; GRANT's CHANGE IT shows the grant commands; `p` keeps pretyping `orbit morse status`. AC1 and AC9 are amended. Why: SPEC §6 retires the picker once start, stop and grant exist, and `p` is every row's pretype key. Alternatives: move the picker to `p` (rejected: it breaks the global pretype key); keep the picker beside enter (rejected: two ways to the same console).
- Agent decision (2026-11-22, yolo): the budget warns from 80% (16 of 20), not 70%. Why: SPEC example 8. Alternatives: keep 70% (rejected: contradicts example 8); a separate console-only threshold (rejected: HOME and the console would disagree).
- Agent decision (2026-11-22, yolo): a reply's `read …` row comes from `configuration.reads`, which startConversation records from the snapshot the turn used; it links to an attached session's MESSAGES, else ACTIVITY. Why: a session the reply mentions is not evidence it was read. Alternatives: parse session ids from the reply (rejected: provenance from model text); count from current state (rejected: drifts from what the turn saw).
- Agent decision (2026-11-22, yolo): Morse's replies stay labelled `Morse · advice`, not the mock's bare `Morse`. Why: the operator's 2026-11-18 lane-quarantine decision says every block carries its author's role. Alternatives: the mock's `Morse · 14:03` (rejected: drops the advice label that decision requires); label only the first reply (rejected: a scrolled view loses it).
- Agent decision (2026-11-22, yolo): the MORSE row says `n enrolled`, not the mock's `n live`. Why: the row is drawn from the journal by the publisher, which does not check processes, and the console says `live at last check` only after its session check. Alternatives: `n live` (rejected: claims a check the row never made); no count (rejected: 1b shows one).
- Agent decision (2026-11-22, yolo): transfers stay out of NEEDS YOU in the rail and the preview; they show in the stream, IN HAND and SESSIONS. Why: 1b puts a moving transfer under IN HAND with NEEDS YOU empty, and a transfer is Morse's to carry. Alternatives: keep them in NEEDS YOU (rejected: the operator is told a transfer needs them when it does not); a separate TRANSFERS block (rejected: not in the design).
- Agent decision (2026-11-22, yolo): the mock's click affordances are keys: `o` opens what a reply read, `x` dismisses SINCE YOU WERE AWAY, `1`–`3` send a suggested question, `G` is the `↓ latest` pill, `@id` attaches a session. Why: the console has no mouse reporting, and every action stays reachable from the keyboard. Alternatives: add mouse reporting to the console (rejected: a second input model beside the picker's, more to switch off on every exit); drop those actions (rejected: they are in the selected design).
- Agent decision (2026-11-22, yolo): attaching a session records its id on `conversation.queued` (`sessions`, at most four) and the turn is given that session's task, worktree and last five exchanges as untrusted data. Why: `read …` must come from what the turn was given, and a queued message must carry its attachments until it runs. Alternatives: attach in the console only (rejected: a queued message would lose it); pass the session as a file attachment (rejected: attachments are hashed files, not journal records).
- Agent decision (2026-11-22, yolo): an unresponsive host (heartbeat past hostLive's limit while its process is there) is its own row state, `⚠ unresponsive`, apart from `✗ dead` (process gone), and NOW says `no heartbeat for Nm · the host may be stuck`. Why: SPEC example 7. Alternatives: keep calling both dead (rejected: contradicts example 7 and hides a live but stuck host); infer from hostHealth's shorter limit (rejected: two liveness rules).
