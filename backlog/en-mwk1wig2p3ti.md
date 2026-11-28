---
id: EN-MWK1WIG2P3TI
title: "Morse: the host settles uncertain actions and launches the schedule itself at the coordinate stage"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - BF-MWK1WI5BV220
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Each tick reconciles unsettled actions: an uncertain launch whose run folder exists becomes applied, one with none after the launch window becomes failed, a Codex reply follows its question's state, and anything else is escalated to the operator after a fixed number of ticks. The test 'the host reconciles an uncertain launch' in tests/morse-host.test.mjs covers the four cases."
    check:
      command: "grep -q 'the host reconciles an uncertain launch' tests/morse-host.test.mjs && node --test tests/morse-host.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "At the coordinate stage with a grant that allows launches, a tick launches at most one eligible task through `launchOne`, in `orbit morse schedule --check`'s order, and never over the admission ceiling; at observe or answer, or without the grant, it launches nothing. The test 'the host launches one task per tick at coordinate only' in tests/morse-admission.test.mjs covers it."
    check:
      command: "grep -q 'the host launches one task per tick at coordinate only' tests/morse-admission.test.mjs && node --test tests/morse-admission.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/MORSE.md, 'Launches', says the running host launches the schedule at the coordinate stage and how uncertain actions are settled."
    check:
      command: "grep -q 'reconcile' docs/MORSE.md && grep -q 'one launch per tick' docs/MORSE.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: lib/morse/host.mjs }
    - { kind: path, ref: lib/morse/schedule.mjs }
    - { kind: path, ref: lib/morse/admission.mjs }
  outputs:
    - { kind: path, ref: "lib/morse/reconcile.mjs", ac: [AC1] }
    - { kind: interface, ref: "orbit morse run", ac: [AC2] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC3] }
  effects:
    writes: ["ops/morse.mjs", "lib/morse/host.mjs", "lib/morse/schedule.mjs", "lib/morse/reconcile.mjs", "docs/MORSE.md", "tests/morse-host.test.mjs", "tests/morse-admission.test.mjs"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.873493, session: cab13c85-e76b-4e3e-b167-7e556b35eb7f, usage: { input: 120, cache_creation: 165266, cache_read: 7993524, output: 47609 }, context_pct: 18 }
---

`tick` is given no `reconcile` (ops/morse.mjs:161), so an uncertain action stays listed for good, and the host never calls `scheduleCommand` (lib/morse/schedule.mjs:73): the coordinate stage only launches when the operator types `orbit morse schedule` in a terminal. Reuse `launchOne` (lib/morse/schedule.mjs:62) and the shared admission (lib/morse/admission.mjs); do not add a second launch path.

## Agent decisions

- Agent decision (2026-11-17, yolo): an action no rule settles is counted by a new journal record (`action.checked`) and, after 10 ticks, takes a new action state `escalated`, shown with failed and uncertain actions in `orbit morse status` and FOR YOU. Why: the count survives a host restart and an escalated action is never rechecked or re-escalated. Alternatives: complete it as failed (rejected: claims a failure Morse does not know happened); count ticks in the host's memory (rejected: a restart resets the count and escalates the same action again).
- Agent decision (2026-11-17, yolo): the schedule holds a task Morse launched in the last 15 minutes, whatever the outcome, in `plan` itself. Why: a dispatch that keeps refusing a task would otherwise be retried every tick, and holding it in the plan keeps the host's order identical to `orbit morse schedule --check`. Alternatives: retry every tick (rejected: a standing refusal launches every 30 seconds); hold only in the host (rejected: the host's order would differ from --check's).
- Agent decision (2026-11-17, yolo): a launch with no run folder is failed 15 minutes after its intent, and a settled launch is also recorded as a launch. Why: `orbit dispatch` writes the run folder before it returns, and without the launch record the next attempt reused the settled key and was refused for good. Alternatives: leave settled launches out of the lineage (rejected: the task could never be launched again); a shorter window (rejected: a slow worktree cut would be failed while it still runs).
