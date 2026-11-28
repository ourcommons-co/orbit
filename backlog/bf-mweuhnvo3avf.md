---
id: BF-MWEUHNVO3AVF
title: "run-update-freeze test reads the freeze record before the holder is written, then hangs the shard"
type: BF
status: TODO
owner: operator
stream: needs_operator
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "'an old record for a reused group ID cannot release the new live group' in tests/run-update-freeze.test.mjs waits for the freeze record that carries holder.pgid, not only for the child's receipt file, so it passes when the record is published after the receipt (a fixture delays the record's write). It fails on the code before the fix with that delay."
    check:
      command: "node --test tests/run-update-freeze.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: regression-test
    text: "When a test in tests/run-update-freeze.test.mjs fails before its freeze record exists, the child it started is still ended and the file exits: the fixture tracks the started child's group from the spawn, not only from the records read at teardown. A case that throws right after f.start leaves no live child (asserted with the helpers' ownedProcesses)."
    check:
      command: "node --test tests/run-update-freeze.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/run-update-freeze.test.mjs }
    - { kind: fixture, ref: tests/helpers/run-update-freeze-fixture.mjs }
  outputs:
    - { kind: path, ref: tests/run-update-freeze.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [tests/run-update-freeze.test.mjs, tests/helpers/run-update-freeze-fixture.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
route: { class: product, detail: "premise: both criteria were met by BF-MWHWB8UY03O6 (#1290) and T-MWN0DTZNNNI8 (#1503); both checks pass today; close as superseded" }
---

## Review note (2026-11-27): close candidate, both criteria were met by other tasks

Routed to the operator by the backlog review (DO-MWXCHUS4B5SB). Its status is unchanged.

- AC1 was met by BF-MWHWB8UY03O6 (#1290, merged 2026-11-16): the reused-group test now waits for the freeze
  record that carries the holder, through `groupRecord` in tests/helpers/run-update-freeze-fixture.mjs
  (tests/run-update-freeze.test.mjs, about line 161), and ends its group in its teardown.
- AC2 was met by T-MWN0DTZNNNI8 (#1503, merged 2026-11-23): the fixture tracks every child from its spawn, finds
  descendants at teardown and destroys the pipes, with regression tests in the same file. That task's own text
  says it covers this one.

Both checks pass today (exit 0, 17 tests). Nothing is left for a worker. It can be closed as superseded by those
two tasks.

Found on pull request 1279 (BF-MWEN50MPNDHM), CI run 43404872412, job `test (ubuntu-latest, 2)`. The change under
test did not touch this area.

`not ok 2456 - an old record for a reused group ID cannot release the new live group` failed after 181 ms with
`TypeError: Cannot read properties of undefined (reading 'holder')` at tests/run-update-freeze.test.mjs:187. The test
waits for the child's `ready` file, then reads the freeze records and takes the one with `holder.pgid`
(line 186). On that run no record had a holder yet, so `current` was undefined: the receipt is not proof the
record is published.

The file then never ended. The shard printed nothing more from 10:16:55 until GitHub cancelled the job at 10:38:42
(45 minutes), and the runner's clean-up terminated orphaned `node` processes. The likely reason, to confirm: the
child runs `setInterval(()=>{},1000)` forever, and the fixture's teardown tracks groups from the records it can read,
so a test that fails before the record exists leaves the child alive and its pipes open.

## What to change

- Wait for the record with `holder.pgid` (the `until` helper already in the file) before using it.
- Make the fixture end what it started whether or not a record was published.

## Tests that prove it

The two cases above, in tests/run-update-freeze.test.mjs. Run each against the parent commit once before the fix.
The failure mode is the second: a test that throws early must still leave no child behind.
