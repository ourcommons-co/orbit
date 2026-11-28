---
id: BF-MWXLJTB63BL1
title: Keep Aristotle listening titles when backlog show exceeds 64 KiB
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "In tests/aristotle-speech.test.mjs, a named fixture case measures a valid show --json answer larger than 65,536 bytes and verifies the listening copy speaks its short title. Run the test on the parent and record the unresolved title."
    check:
      command: "grep -q 'BF-MWXLJTB63BL1: large task title lookup' tests/aristotle-speech.test.mjs && node --test --test-name-pattern='BF-MWXLJTB63BL1: large task title lookup' tests/aristotle-speech.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "A missing CLI still produces the explicit unresolved-task fallback, as tested alongside the large answer. This criterion guards behaviour that exists today, so its check passes before the fix by design."
    check:
      command: node --test --test-name-pattern='task names resolve from configured backlog and unavailable lookup is explicit' tests/aristotle-speech.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/aristotle_listening.mjs }
    - { kind: path, ref: tests/aristotle-speech.test.mjs }
  outputs:
    - { kind: path, ref: ops/aristotle_listening.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/aristotle-speech.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [ops/aristotle_listening.mjs, tests/aristotle-speech.test.mjs, changelog.d/bf-mwxljtb63bl1.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still present. ops/aristotle_listening.mjs line 14 runs the backlog CLI with `maxBuffer: 65536`; a larger answer
fails the status check at line 16, the lookup returns nothing, and line 71 then speaks "unresolved task
identifier". One task's `show --json` answer is 145,158 bytes today (T-MVVZKNIS2F01).

It can be proven with no terminal window and no audio: the lookup is a spawn against a stand-in CLI plus a pure
function. Fixture: the test file's backlog project, with a stand-in CLI that prints an answer the test wrote, a
valid `show --json` body whose summary pads it past 65,536 bytes. Assert the answer's size, that the title
resolves, and that the listening copy speaks the title.

AC1 fails today (its named test does not exist). AC2 passes early by design: it runs the existing test for the
missing-CLI fallback, which the fix must not break. Files this task creates: changelog.d/bf-mwxljtb63bl1.md.

Aristotle speaks “unresolved task identifier” for an existing task with a short title and a large body.
On `2f86f7a7`, `ops/backlog_cli.mjs show T-MVVZKNIS2F01 --json | wc -c` measured 145,158 bytes.
Calling `taskTitles` with that ID and the same CLI returned `{}`. In ops/aristotle_listening.mjs the
64 KiB synchronous stdout buffer applies to the entire answer before the title is extracted.

Read large answers from the adopted backlog CLI while preserving the lookup deadline, limit on IDs,
title validation and fallback for genuine lookup failures. Use the backlogProject fixture in
tests/aristotle-speech.test.mjs and pad a valid answer, keeping the title short. Scope this change to listening.
