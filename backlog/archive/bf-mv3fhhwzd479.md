---
id: BF-MV3FHHWZD479
title: Take wt mint's description whole, not through one input line
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`wt mint` (ops/agents.zsh, the description step around lines 386-391) passes a pasted multi-line description of at least 4 KB to the minting session whole, byte for byte: it is read from $EDITOR on a temp file (or, with no editor, from a multi-line input), not from a single fzf input line. A zsh test drives the step with a fixture editor that writes a 4 KB, multi-line description and asserts the minting brief receives all of it; on the code before the fix the same test gets a truncated or single-line description."
    check:
      command: "node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The mint brief (ops/backlog_mint_brief.mjs) tells the session to stop and ask, or in yolo record an agent decision, when the description it was given ends mid-word or mid-sentence, instead of building criteria from the fragment. tests/backlog-cli.test.mjs pins the sentence."
    check:
      command: "node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes, and every shell file touched is clean: `shellcheck -S warning` for a sh or bash file, `zsh -n` for a zsh file (ShellCheck does not read zsh; tests/static-safety.test.mjs checks each that way)."
    check:
      command: "npm test"
      expected_exit: 0
---

`wt mint` takes the optional description through a single fzf input line (ops/agents.zsh:386-391, `ops_fzf --mode
input`). On 2026-10-11 a pasted block of about 1 KB was cut mid-word ("tell th"), and the minting session built
BF-MV3B56KUB30J's AC6 from the fragment, read backwards; the operator caught it and PR #154 corrected it. Nothing
warned anyone that the text was cut.

Fix both halves: take the description whole, and have the mint brief flag a description that looks cut.

Watch for: BF-MV3B56KUB30J (in flight on 2026-10-11) also edits ops/agents.zsh, near line 504; merge main before
starting if it has landed.

Source: found work 9 of the 2026-10-10 triage brainstorm. Verified still true on main at 3a997f8.

Agent decision (2026-10-11, yolo): $EDITOR on a temp file first, a multi-line fallback without one. Why: an editor
takes any length and is how git and gh take long text, so the operator already knows it. Alternatives: a
description file path argument (one more step for the operator), a multi-line fzf only (fzf's input mode is one
line by design).

Agent decision (2026-10-11, yolo): AC3's shell check reads as the repository's harness does: `shellcheck -S warning`
for sh and bash files, `zsh -n` for zsh files, and AGENTS.md step 2 says so. Why: the task was routed (premise)
because `shellcheck -S warning ops/agents.zsh` fails on existing zsh syntax the fix does not touch, and
tests/static-safety.test.mjs already excludes .zsh from ShellCheck for that reason; this was the route's
recommended option. Alternatives: keep AC3 literal, which means rewriting unrelated zsh code for a linter that
does not support zsh.

Agent decision (2026-10-11, yolo): the editor's temp file carries git's scissors line, and the description is
everything above it; the help text sits below it. Why: no comment stripping, so a description's own `#` lines
(markdown headings) arrive byte for byte, and git users know the line. Alternatives: `#` comment lines stripped
as in git's default cleanup (would eat headings).
