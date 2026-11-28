---
id: BF-MV3RNM77OAPH
title: Scale the program dry run's timeout with the program's size
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "`dryRunTimeoutMs` (chain/program.mjs) returns 120 000 ms for a program of a few units and 30 000 ms a stage plus 3 000 ms a unit when that is more; for a snapshot with five stages of 10, 10, 10, 10 and 7 units it returns 291 000 ms, above the 135 s such a program's dry run takes; `superviseProgramDryRun` uses it when no `timeoutMs` is given and keeps an explicit one as is."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Seen 2026-10-11 starting program 2026-10-11-3 (47 units, five stages): `orbit chain program ready` and
`orbit chain program init` both blocked with `dry-run-failed: dry-timeout`, while
`orbit chain program supervise <file> --dry-run --timeout-seconds 600` finished `program-complete` in 2 min 15 s.
`superviseProgramDryRun` defaulted `timeoutMs` to a fixed 120 000 ms, and neither `ready` nor `init` passes a
larger one or takes a flag, so any program whose stub runs need more than two minutes could never start: the
dry run's cost grows with every unit it simulates, and the budget did not.

Fix: once the dry run has parsed the program, set its deadline from the size: 120 s, or 30 s a stage plus 3 s a
unit when that is more. An explicit `--timeout-seconds` still wins. docs/PROGRAM.md section 12 says so.
