---
id: T-MW2BQAE134OL
title: Let a boundary settle while a unit waits on an open pull request only the operator can land
type: BF
status: TODO
owner: operator
stream: needs_operator
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: agent, program: 2026-11-04-1, run: 2026-11-04-1-ci-capacity-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "With a unit-end whose pull request is OPEN, its lane held, its surface check and boundary-considered logged, the test 'a lane held on an open pull request settles' in tests/program-runtime.test.mjs passes: settle exits 0, records boundary-ended, and installs no waiter while next_wake is null. A CLOSED unmerged pull request and an outside-surface reading still exit 3, since each needs the session. It fails on the code before the fix."
    check:
      command: "grep -q 'a lane held on an open pull request settles' tests/program-runtime.test.mjs && node --test tests/program-runtime.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: chain/program-runtime.mjs }
    - { kind: path, ref: tests/program-runtime.test.mjs }
  outputs:
    - { kind: path, ref: chain/program-runtime.mjs, ac: [AC1] }
    - { kind: path, ref: tests/program-runtime.test.mjs, ac: [AC1] }
  effects:
    writes: [chain/program-runtime.mjs, tests/program-runtime.test.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
route: { class: product, detail: "premise: it fixes a program boundary's settle; programs retired 2026-11-05, none is unfinished here, and CH-MW3VR7PCL575 removes the settle verb; close, or keep for adopters still running programs" }
---

## Review note (2026-11-27): close candidate, superseded by the programs' retirement

Routed to the operator by the backlog review (DO-MWXCHUS4B5SB). Its status is unchanged.

The boundary this task fixes is a program's, not a standalone BATCH run's: `settle` in chain/program-runtime.mjs,
reached by a BATCH run only as a program's member. The defect is still in the code (`needsSession`, line 288).
But programs retired on 2026-11-05 (docs/research/drain-vs-program.md), every program recorded in this
repository's state has ended, Morse never calls `settle`, and CH-MW3VR7PCL575 removes the `settle` verb with the
other program write commands. Fixing it would change code that is about to stop being reachable.

The check fails today (the named test does not exist), so the task is ready as written if the operator wants it
kept, for example for an adopting project that still runs programs until CH-MW3VR7PCL575 reaches it.

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written as a compatibility bugfix: program commands still run, so an existing held lane must be able to settle without spending a boundary budget polling an operator-only pull request.

`needsSession` in `chain/program-runtime.mjs` starts its reviews with `!!decision.pending?.length`, so any pending unit needs
a session, also one whose reading is `open`. docs/PROGRAM.md 8.1 says an OPEN pull request "stays pending" and only a
closed-unmerged or outside reading needs the session, and 8.2 says a program with a null `next_wake`, such as one with held
lanes, is held until the operator's wake. The brief says "Open PRs wait".

Met at program 2026-11-04-1's third boundary: PR #1100 is open and routed to the operator after GitHub never acquired a macOS
runner, the lane is held, and `settle` returned exit 3 with `action: wait`, `reading: open`, `next_wake: null`. A headless
boundary may not end its turn before exit 0, and nothing it can do moves that pull request, so it would poll until its budget
ran out.

An unheld lane is a separate case: a queued pull request whose supervisor is gone, say, has no hold and no wake. Decide what
wakes it, rather than letting the fix strand it silently; a `next_wake` to re-read the pull request is the likely answer.

Agent decision (2026-11-05, yolo): log a program `held` (`route`) to settle that boundary, on top of the lane hold the playbook asks for. Why: nothing in the program can move until the operator lands the pull request, the runtime already uses that hold for operator-only states, and `wake --release` undoes it. Alternatives: poll in the foreground (rejected: it spends up to the lease's USD 10 waiting on a person); end the turn unsettled (rejected: the brief forbids it, and it leaves the lease open); finish PR #1100 from the boundary (rejected: a boundary does no unit work, and the task is routed to the operator); change `needsSession` in this session (rejected: a runtime change is not a health recovery, and the installed copy would not run it anyway).
