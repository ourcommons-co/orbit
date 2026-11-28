---
id: DO-MV5Y9CQNO7TY
title: "docs and tests name the run-ended reason launch-failed: supervisor gone, the code writes supervisor-exited"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/PROGRAM.md names the `run-ended` reason a gone supervisor produces exactly as chain/program-runtime.mjs writes it: `<ending>: supervisor-exited` (or `<ending>; supervisor-exited` when the ending already carries a detail), in the event table row for `run-ended` (:547), section 8.1 (:1089) and wherever else `supervisor gone` stands for the reason string; tests/ready.test.mjs:54 and tests/ops-chain-watch.test.mjs:196 log the reason the code writes. No `supervisor gone` remains as a quoted reason."
    check:
      command: "! grep -q 'launch-failed: supervisor gone' docs/PROGRAM.md tests/ready.test.mjs tests/ops-chain-watch.test.mjs && grep -q 'supervisor-exited' docs/PROGRAM.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-15-1-survive-0-1, unit: 1, model: gpt-6.1-sol, pr: 354, cycle_minutes: 26, ci_attempts: 1, first_pass: true }
---

Found while minting BF-MV5XYLMUIW82. `reconcileRuns` (chain/program-runtime.mjs:91-95) writes the `supervisor-stop`
and `run-ended` reason as `` `${ending}${ending.includes(': ') ? ';' : ':'} supervisor-exited` ``, for example
`launch-failed: supervisor-exited`. docs/PROGRAM.md:547 (the `run-ended` row of the event table) and :1089
(section 8.1) call it `launch-failed: supervisor gone`, and tests/ready.test.mjs:54 and
tests/ops-chain-watch.test.mjs:196 log that string into fixtures. The tests pass either way because they only
feed the event in, but an operator or a watcher reading the docs greps for a reason the code never writes. The
docs are what change: the code's string is what every logged program holds.

Agent decision (2026-10-13, yolo): align the docs and fixtures to the code's `supervisor-exited`, not the code to the docs. Why: logs already hold the code's string and chain/program-model.mjs:147 reads only the code before the first colon. Alternatives: change the code to write `supervisor gone` (rejected: existing program logs would then hold two spellings); leave both and note the synonym (rejected: a grep for the documented reason still finds nothing).
