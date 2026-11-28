---
id: T-MVMHTTHM2JNQ
title: Program status reports a live boundary session dead when its process starts over 2 s after the lease
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-ops-features-0-1, unit: 7 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a recorded boundary lease whose `since` precedes its live process's start by more than 2 s (the observed 2.4 s, and up to the launch's real start latency, about 60 s in the panel's case), `orbit chain program status --json` reports `boundary_alive: true` and the PROGRAMS panel does not show `stalled: boundary gone`; a recycled pid whose process started long after the lease (or before it) is still reported dead. A named test in tests/program.test.mjs, 'boundary_alive tolerates the launch latency between lease and process start', injects `isAlive` probes with those start times and fails on the code before the fix."
    check:
      command: "grep -q 'boundary_alive tolerates the launch latency between lease and process start' tests/program.test.mjs && node --test tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Agent and supervisor liveness keep their recycled-pid protection: 'pidAlive: a live process is alive, a dead pid is not, and a recycled pid is not the agent' in tests/run.test.mjs passes unchanged, and the boundary's tolerance is a named bound passed by its caller (chain/program.mjs's `boundary_alive`), not a wider default for every `pidAlive` call."
    check:
      command: node --test tests/run.test.mjs tests/program.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-chain-fixes-0-1, unit: 4, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 812, cost_usd: 7.98, cycle_minutes: 49, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

`boundary_alive` in `orbit chain program status` (chain/program.mjs:481-482) is
`options.isAlive(boundary.pid, boundary.since)`, and `pidAlive(pid, launchedAt)` (chain/run.mjs:711-729) treats a process
as the recorded one only if `startedAt <= Date.parse(launchedAt) + 2000`. The boundary lease's `since` is written before
the headless session's process starts. When that gap is over 2 s, a live boundary is read as gone, and the PROGRAMS panel
shows it `stalled: boundary gone`.

Reproduced (2026-10-25, program 2026-10-23-1, lease 24): `since` 2026-10-24T14:26:41.636Z, `ps -o lstart= -p 71067`
14:26:44Z (2.4 s later). `program status --json` printed `boundary_alive: false` while that session was running and
logging events. ops-features unit 7 (T-MVIS4RQR05C7, #684) recorded the panel symptom with a gap of about 60 s, and
listed it unminted in its found work.

Root cause: one fixed 2 s recycled-pid bound serves both agents, whose pid and timestamp are written together, and the
boundary lease, whose timestamp precedes the process. Fix in the caller: pass the boundary a bound that covers launch
latency (record the process start, or allow a named window), keeping 2 s elsewhere. `goneFacts` (chain/program.mjs:445)
reads `boundary_alive` too, so a gone program is not mis-reported either.

Tests that prove it: the AC1 named test beside 'program status names what is gone and its logged cause when nothing will
move the program' in tests/program.test.mjs, with an injected `isAlive` (the status already takes `options.isAlive`).
Run it on the parent commit first.

Agent decision (2026-10-25, yolo): mint at the ops-features stage end from unit 7's deferred found item, with the live reproduction. Why: it misreports every boundary whose launch takes over 2 s, and it can make `gone` fire on a live program. Alternatives: fold it into T-MVIS4RQR05C7 (rejected: that task is closed); widen pidAlive's default (rejected: it would weaken recycled-pid detection for agents).
Agent decision (2026-10-28, yolo): a named window, `BOUNDARY_START` in chain/program-model.mjs (a start from 2 s before the lease's time to ten minutes after), passed through `pidAlive`'s new optional `start` bound, rather than recording the process's start in the lease. Why: leases written by the installed engine until the next `orbit update` carry only `since`, and a window reads them without new metadata. Alternatives: record the process start in the lease (rejected: existing leases lack it, and it needs a state and event field); widen pidAlive's default (rejected: AC2, and it weakens recycled-pid detection for agents).
Agent decision (2026-10-28, yolo): pass the bound in every reader of a boundary lease or its `boundary-launched` line (the status, the boundary call's lease, launch-reservation and resume checks, the budget's boundary reservation), not the status alone. Why: they read the same record, and with the status alone fixed, status would show a boundary working while the boundary call reads its lease as gone and launches past it (reproduced by this task's second test). Alternatives: the status alone (rejected: the two would disagree on a live lease); record the others as found work (rejected: the plan's mint is none, and each is the same one-line change).
Agent decision (2026-10-28, yolo): ten minutes as the window's far end, and the agent's 2 s as its near slack. Why: ten times the longest launch latency seen (about 60 s), whose gap holds lock waits, GitHub readings and worktree creation, while a recycled pid must still start within ten minutes of the lease to pass; 2 s covers ps dropping the fraction of a second. Alternatives: two minutes (rejected: too close to the 60 s seen); no far end (rejected: AC1 requires a pid started long after the lease to read dead).
Agent decision (2026-10-28, yolo): tests/program-state.test.mjs's report test stands a child started after its lease in for the boundary session, instead of the test process. Why: a session cannot start before its lease, and AC1 reads such a pid as dead; its assertions are unchanged. Alternatives: date the lease at the test process's start (rejected: its `boundary-launched` line would need back-dating too); drop the near bound (rejected: AC1).
