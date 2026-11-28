---
id: BF-MUYZQOFHBGWA
title: Stop a boundary session from launching for a start that only re-checks headroom
type: BF
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-08
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Reproduce the reported case in tests/program.test.mjs. The boundary's admission check reads memory pressure normal (level 1), and the launched session's own `program next` a few seconds later reads warn (level 2). The admission the boundary already made still stands: the lane starts, or the program waits without launching a paid session. A session is never launched only to find the program held and settle. The test fails on the code before the fix (needsSession is true for every non-wait decision, chain/program-runtime.mjs) and passes after it."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Admission has a grace window. An admit is valid for a documented time and carries into whatever acts on it (code or session). Within that window a fresh memory hold overrides it only at critical. Outside it, warn holds only when it persists across two readings taken a documented interval apart. A critical reading still holds at once. Named tests cover warn inside the window (admit stands), critical inside it (hold) and persistent warn outside it (hold)."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "A plain `start` whose only judgment is the brief's check that no plan task is dispatched or held elsewhere (chain/briefs/PROGRAM.md, Dispatch) is done in code: claims are checked through the backlog, open pull requests and live batch runs, and the lane starts with no model session. Model sessions stay for decisions that need judgment (re-plans, boundary-pending reviews, routing). If doing it in code proves unsafe, record why as an agent decision in this task and leave AC1–AC2 as the fix."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    text: "docs/PROGRAM.md describes the grace window, the warn persistence rule and which decisions launch a session."
    check:
      command: "grep -qi 'grace' docs/PROGRAM.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-08-1 in a project repository. At 13:49:28 the waiter fired and the memory check read
normal (pressure level 1), so `boundary-launched` started a coordinator session (`claude -p --model fable
--max-budget-usd 10`). Between 13:50:06 and 13:50:42 that session's own checks read warn (level 2). It decided to
wait and settled at `cost_usd: 1.63`. At 14:05 the same thing happened, memory stayed normal, and the run started.
Memory pressure on that machine flips between normal and warn, and starting a Claude session can push it over the
line by itself.

Cause: boundaryProgram throws away the admission it computed before launch. The session re-checks from scratch
through `program next`. There is no hysteresis and no grace window, so a reading caused partly by the new session
can veto the decision that paid for it. `start` also launches a model session at all only because needsSession
returns true for every non-wait decision, although the only judgment start involves is a mechanical claim query.
Each launch can spend up to the boundary budget ($10 here).


Agent decision (2026-10-08, yolo): Use a non-renewing 120-second admission grace window and a 60-second
memory-warn persistence interval, recorded per lane, plan and first open unit. Why: this covers the reported
38–74-second startup oscillation while keeping critical pressure immediate and avoiding indefinite grace from
repeated queries. Alternatives: retain immediate warn vetoes, or use a sliding window that warn could renew.

Agent decision (2026-10-08, yolo): Dispatch plain starts through the existing member launcher in code, with
backlog, dispatched-worktree, paginated open-PR and live-batch claim checks under the launch lock. Why: these
are mechanical facts; missing evidence or unavailable tasks can refuse and use the existing health/re-plan
path without paying a coordinator merely to recheck memory. Alternatives: keep start-only coordinator sessions,
or duplicate the member launch implementation in the boundary.

Regression evidence: the named BF-MUYZQOFHBGWA test failed before the implementation because
`needsSession` returned true for a plain start. The test now covers a persisted normal admission followed by
warn in `program next`; an integration case also drives boundary dispatch through member pre-flight and
verifies one member supervisor and zero paid boundary sessions. Claim query failures and malformed/missing
claim evidence are covered as refusals.


Validation: `node --test tests/program.test.mjs` passed all 207 tests. The full local `npm test`
completed with 1,245 passing tests and one unrelated timing assertion: the unchanged 200-task backlog-map
command took 1,008 ms against its 1,000 ms limit. An isolated retry and a reduced-concurrency run also exceeded
the limit while the machine's load average was about 70; the latter was stopped after that failure.
AC5 was verified by the complete Linux and macOS CI jobs on commit 32d94f7, including the full suite and its
unchanged performance checks (CI run 37736031098).
The new claim module is registered in the required review inventory. No test threshold was changed; both
platform checks must still pass on the final PR revision before merge.
