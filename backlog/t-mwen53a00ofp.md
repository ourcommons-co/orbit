---
id: T-MWEN53A00OFP
title: "Correct the ops-view kind template's claim that CI has no zsh"
type: T
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "templates/kinds/ops-view.md no longer says CI's Linux runner has no zsh: it says CI's Ubuntu shards install zsh, that the zsh run stays behind `{ skip: NO_ZSH }` for machines without it, and that the source-level pin is kept beside it because the pull request pre-screen may not run that file. The workflow still installs zsh, which the check confirms."
    check:
      command: "! grep -q 'has no zsh' templates/kinds/ops-view.md && ! grep -q 'runner has no zsh' docs/OPS-MENU.md && grep -qi 'installs\\? zsh' templates/kinds/ops-view.md && grep -q 'NO_ZSH' templates/kinds/ops-view.md && grep -qE 'apt-get install .*zsh' .github/workflows/test.yml"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and the template tests included."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: templates/kinds/ops-view.md }
    - { kind: path, ref: .github/workflows/test.yml }
    - { kind: doc, ref: AGENTS.md }
  outputs:
    - { kind: path, ref: templates/kinds/ops-view.md, ac: [AC1] }
  effects:
    writes: [templates/kinds/ops-view.md, docs/OPS-MENU.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22d45-0daf-74e0-9cb1-0268a2c425a2, usage: { input: 42150, cache_read: 259072, output: 783 }, context_pct: 11.1 }
---

## Review note (2026-11-27, checked at the head after #1583)

Still wanted; not done. A spec block was added and AC1's check tightened and widened by one file.

The template still says CI's Linux runner has no zsh. CI installs zsh on the pre-screen job and on the three
Ubuntu shards (.github/workflows/test.yml), so the claim is wrong, and a worker who believes it writes
source-level assertions where a real zsh test would run.

Agent decision (2026-11-27, yolo): the same sentence in docs/OPS-MENU.md ("The CI runner has no zsh") is corrected by this task too. Why: it is the same false claim in the operator's reference, one line, and leaving it would have the template and the reference disagree. Alternatives: mint it as its own task (rejected: a one-line fix costs more to dispatch than to do here); leave it (rejected: the next reader meets the stale claim again).

The same claim also sits in comments at the top of several test files and in one skip message. Those are code
comments, outside a docs task; fix them when the file is next edited.

AC1 would have passed by deleting the phrase alone. It now also requires the template to say that CI installs
zsh, and the docs/OPS-MENU.md sentence to be gone. It fails today. The workflow file is read, not written.

templates/kinds/ops-view.md, under "Tests that prove it", says the zsh wiring is "pinned twice, as CI's Linux
runner has no zsh". CI installs zsh on its Ubuntu shards (.github/workflows/test.yml; AGENTS.md: "the three Ubuntu
shards with zsh and ShellCheck installed"). An agent writing an ops-view task from the template is told its zsh
test will not run in CI, which is no longer so.

This task is about a template, so it may edit one. Keep the advice to pin at source level as well: it is still
useful where zsh is absent, and for the pre-screen.

Operator decision (2026-11-13): all four pieces are in scope: record a lane's failure on its task when it happens; let clean-up remove provably landed worktrees (clean detached HEAD on the base, dirty changes that match the base); run clean-up automatically; and the small defects found on the way (final.json read once, the hold scan's `-C` pattern, month-old empty run folders reading as live). "Not just drain, could be individually dispatched tasks too": failure recording and automatic clean-up cover Ops and headless dispatches as well as drains. Options considered: leaving automatic clean-up out, since it reverses the documented manual-only rule.

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

## Implementation

Agent decision (2026-11-30, yolo): pair the corrected template and operator guide with a workflow-backed regression check in tests/operator-docs.test.mjs. Why: the docs kind requires checking the claim against the code it describes. Alternatives: rely only on AC1's grep (rejected: it does not pin the pre-screen explanation); change the workflow (rejected: CI already installs zsh).

Local AC1 is verified before closure; AC2 remains pending final-head ci-ok evidence in the pull request. Closure is conditional on green CI and merge.
