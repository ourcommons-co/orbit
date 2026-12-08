---
id: T-MXE8MJ59X4HQ
title: Drain passes live workers' acceptance criteria so a pending-only bugbash fix holds back new launches
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-08
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A drain-level test with two eligible tasks, one live whose effects.writes is only its pending reproducer test (criterion `node --test <t> && ! grep -q bugbash-pending <t>`) and one with disjoint writes, shows the second is not launched while the first is live, and is launched once it ends; it fails on the code before the fix (ops/drain.mjs builds activeWrites as { task, writes } only)."
    check:
      command: node --test tests/drain-pending-serial.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: lib/task-readiness.mjs }
  outputs:
    - { kind: path, ref: ops/drain.mjs, ac: [AC1] }
    - { kind: path, ref: tests/drain-pending-serial.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/drain.mjs, tests/drain-pending-serial.test.mjs]
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: small
---

Found work from BF-MXE7TZ5LXVC3 (2026-12-08). That task made `checkWellScoped` (lib/task-readiness.mjs) serialize a
bugbash fix whose `spec.effects.writes` is only its pending reproducer test: such a candidate gets `write_overlap`
while any worker is live. It also holds back any candidate while a live entry in `liveWrites` is itself
pending-test-only, but only when that entry carries its task's `acceptance_criteria` (the pending test is read from
the criterion, under any `bugbash.pendingTest.dir`).

ops/drain.mjs builds those entries as `{ task, writes }` (the `activeWrites` map before `checkWellScoped(row, ...)`,
around line 2150), so the reverse direction never fires: when the pending-only fix launches first, disjoint tasks
still launch beside it, though its real targets are unknown. The fix is to add
`acceptance_criteria: facts.ledger.all.find((r) => r.id === a.task)?.acceptance_criteria ?? []` to each entry
(ledger rows already carry the criteria; `row.acceptance_criteria` is read elsewhere in drain.mjs). It was left out
of BF-MXE7TZ5LXVC3 because ops/drain.mjs is outside that task's declared write set.
