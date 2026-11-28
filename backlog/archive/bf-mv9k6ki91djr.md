---
id: BF-MV9K6KI91DJR
title: MINT's description prompt names only alt-enter for a new line, which a terminal without Option-as-Alt cannot send
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "MINT's description prompt (`_wt_mint_desc`, ops/agents.zsh) names a way to start a new line that a terminal delivers without an Option-as-Alt setting, beside alt-enter: zle's quoted-insert (ctrl-v, then ctrl-j) if vared takes it, or a chord the function binds in the keymap vared uses. docs/OPS-MENU.md's MINT section names the same key. A test beside the existing `_wt_mint` cases (tests/ops-ui.test.mjs) asserts the prompt text and the docs name it, and a pseudo-terminal case sends the sequence into the prompt and reads a two-line description back; both fail on the code before the fix."
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-ops-0-1, unit: 2, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 602, cycle_minutes: 23, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while fixing BF-MV8ZQSFVSX1Y (2026-10-16), whose sibling search for Option-only keys turned up one other: the
vared description prompt in `_wt_mint_desc` (ops/agents.zsh:379) says "alt-enter starts a new line, enter mints".
Without Option sent as alt (the right Option key in Ghostty's `macos-option-as-alt = left`, or any terminal without
the setting) Option+Enter arrives as Enter, which mints with the description cut at that point. A paste keeps its
line breaks, so only a typed multi-line description is affected. Every other Ops key now has a ctrl chord beside its
alt chord (BF-MV8ZQSFVSX1Y, MEMORY); this prompt is the last Option-only one.

## How (a bugfix)

Reproduce in a pseudo-terminal first: send the description, then `\r` where alt-enter was meant, and show the mint
proceeds with one line. Then find the sequence vared accepts for a literal newline without alt (zle's quoted-insert,
`^V^J`, in the emacs keymap; or bind one with `bindkey -M` on a keymap passed to `vared -M`), name it in the prompt
line and in docs/OPS-MENU.md's MINT section beside alt-enter, and keep the editor path (`$VISUAL`/`$EDITOR`) as is.

## Tests that prove it

- The reported input: a typed two-line description where the line break comes from the non-Option sequence, read
  back whole from `_wt_mint_desc` in a pseudo-terminal (the `real fzf o leaves the BACKLOG view alive` case in
  tests/ops-ui.test.mjs drives zsh this way), as its own named case beside the existing `_wt_mint` tests.
- The failure mode: the same description with Option+Enter arriving as a bare Enter still mints one line (the
  behaviour this task cannot change) and the prompt text names the working sequence, so the operator is told.

## Investigation (2026-10-23)

Root-cause hypothesis: the fallback prompt omits an existing usable newline sequence, rather than vared lacking
one. `_wt_mint_desc` prints only alt-enter (ops/agents.zsh:404); `_ops_vared` uses zsh's existing keymap.
The confirming experiment is a real pseudo-terminal returning `line one\nline two` for `line one`, ctrl-v,
ctrl-j, `line two`, Enter, while bare Enter returns only `line one`.

Before changing runtime code, `node --test --test-name-pattern='MINT description:' tests/ops-ui.test.mjs`
failed all three new cases on the missing `ctrl-v, then ctrl-j` hint. Both PTY cases first passed their
assertion on the actual returned description: quoted-insert already preserved two lines, and Option+Enter
delivered as bare Enter submitted one. This confirms the hypothesis and localises the fix to the prompt and docs.

Agent decision (2026-10-23, yolo): advertise the existing ctrl-v, then ctrl-j sequence beside alt-enter. Why: the real vared accepts it without terminal configuration and it preserves the caller's editing preferences. Alternatives: add a new key binding (rejected: duplicates a working built-in sequence); force an emacs keymap (rejected: changes editing preferences unnecessarily).
