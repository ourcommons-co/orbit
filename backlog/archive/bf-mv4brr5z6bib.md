---
id: BF-MV4BRR5Z6BIB
title: Read a stage's task statuses from the landed base, not the main checkout's working tree
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-tooling-0-4, unit: 10 }
kind: bugfix
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "`program next` and `program status` judge a task's status and route (row 16, tasks-left, and every other
      rule that reads `ctx.records`) from the backlog as landed on the remote-tracking base (`origin/<base>`, which
      every worktree shares; no fetch), not from the main checkout's working tree. A test in
      tests/program.test.mjs builds a fixture where a stage's last unit is accepted, its task is DONE on
      origin/<base> but still TODO in the main checkout's working tree (behind its base), and asserts `next`
      returns `stage-end`, not `replan` with `reason: tasks-left`. The test fails on the code before the fix."
    check:
      command: "node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "A task routed or closed on origin/<base> by a boundary pull request counts as routed or DONE in `next`
      without the main checkout being fast-forwarded, and a project with an adapter (docs/ADAPTER.md) keeps
      working: when the adapter cannot read a ref, `next` falls back to the main checkout as now, and a test pins
      the fallback."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-11-3's boundary after run 2026-10-11-3-tooling-0-4 ended; minted under mint slot 9.

Unit 10's agent stopped with PR #191 open after two red CI rounds and routed NF-MV3FHHK85F9K ops on its branch. A
third CI run passed, so the boundary merged #191 (682b329) and closed the task in #193 (dd0a0ec). `orbit chain
program next` still answered `replan`, `reason: tasks-left`, `tasks: [NF-MV3FHHK85F9K]`.

Cause: chain/program.mjs `observations()` reads `programRecords(mainCheckout(root))`, the main checkout's working
tree. That tree moves only when `orbit chain start` (`syncMain`), chain/launch-agent.sh or an Ops dispatch fast-forwards
it, all of which need a start. After a stage's last unit nothing starts, so every task a boundary closes or routes
after the run ended stays open to `next`, and the stage cannot end. The boundary may not write to the main checkout,
so the program waits for the operator.

Reading the landed base (`git show origin/<base>:<backlog dir>/...`, as `landedText` already does for plan files)
keeps `next` on the same facts the boundary lands, with no write to the main checkout.

Agent decision (2026-10-11, yolo): route cleared after the operator fast-forwarded the main checkout and released
the tooling lane's hold (20a31f9f); the access step is done, so the code fix goes to agents. Why: it was routed only
for that step. Alternatives: leave it with the operator.
