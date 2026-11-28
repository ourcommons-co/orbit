---
id: BF-MV3PAEWTUNU6
title: Find and fix the intermittent live tab status (Codex rollout) failure in tests/ops-ui.test.mjs
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: agent, program: 2026-10-11-2, run: 2026-10-11-2-tooling-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Identify why the "live tab status" tests in tests/ops-ui.test.mjs (the
      Codex rollout case, or a neighbouring live tab status test sharing its
      state, timers or child processes) can fail under the full suite yet pass
      alone. Add a deterministic test or fixture that reproduces that cause and
      fails on the code before the fix; fix the cause without raising time
      budgets, retrying or skipping assertions. If the cause cannot be
      reproduced, record the environment, the repetitions tried and the
      evidence in this task instead of changing the test.
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes, and tests/ops-ui.test.mjs passes repeatedly
      under the full suite's concurrency. Record the repetitions.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
actuals: { run: 2026-10-11-3-tooling-0-2, unit: 1, model: gpt-6.1-sol, pr: 175, cycle_minutes: 42, ci_attempts: 1, first_pass: true }
---

Found by program 2026-10-11-2, run 2026-10-11-2-tooling-0-1, unit 2 (PR #166): the live tab status (Codex rollout)
test in tests/ops-ui.test.mjs failed once under the full `npm test`, then passed alone and on rerun. The unit's
`unit-end` lists it under `found`; the program's boundary minted it under mint slot 1.

The test named there (`live tab status: a Codex rollout maps turn start, question and completion`) calls the pure
`codexStatus` function, so the failure may belong to a neighbouring live tab status test (for example the one that
finds the agent among the shell's descendants) or to shared state in the file. Start from the failing run's output
if it can be found; a closed earlier flake in the same file is BF-MV01GUS3CILT.

Agent decision (2026-10-11, yolo): mint this as a bugfix with the kind template's criteria, written by the boundary
session, and stamp its origin as the run and unit that found it. Why: the program brief mints found work at
boundaries with the kind templates, and origin should name where the discovery came from. Alternatives: hold the
discovery as found-held (no cap reached, so no reason to); stamp `{ by: operator }` (wrong: no operator minted it).

Closed by run `2026-10-11-3-tooling-0-2`, unit 1 (`find-and-fix-the`). PR #166's body identifies the actual failing
case as `live tab status: a Codex tab follows its rollout and pins the terminal it started in`, with zero titles.
The parent wrote the fixture rollout immediately after spawning the watcher, but the child captured `since` only
at CLI initialization. A child startup lag over two seconds made the file older than `since - 2000`, so discovery
rejected it on every poll.

Agent decision (2026-10-12, yolo): wait for the fake focused-terminal lookup, which happens after `since` is
captured, before writing the fixture rollout; stub ps/lsof as empty for the sleeping fixture agent. Why: this
synchronizes the fixture at the earliest external watcher boundary and removes real-machine daemon discovery
without changing production selection or the title assertions and their time limits. Alternatives: increase the
waits, retry the rollout write, or relax the production age filter.

Deterministic fixture: `OPS_UI_TEST_WATCHER_START_DELAY_MS=2200 node --test
--test-name-pattern='live tab status: a Codex tab follows' tests/ops-ui.test.mjs`. Before synchronization it failed
with zero titles (exit 1); after the final fix it passed, including alongside the full suite (exit 0).
An initial lsof-based readiness signal passed six repetitions, then timed out at readiness on repetition seven;
the final signal uses the earlier focused-terminal lookup. The final tree passed ten consecutive complete
`node --test tests/ops-ui.test.mjs` runs, each 71/71 (710/710), with the first seven overlapping the full suite.

Verification: two full `npm test` runs with inherited `CHAIN_*` cleared from the test process passed 1,386/1,386;
the second used the final focused-terminal signal. An initial inherited-environment run passed 1,383/1,386:
two context-pct CLI tests inherited `CHAIN_PROVIDER=codex` while using synthetic Claude fixtures, and the scan
read absolute paths from an unignored diagnostic log. The context file passed 7/7 with CHAIN_PROVIDER removed;
diagnostics were moved under ignored `.orbit/`, and the scan passed 2/2. No scanner rules changed.
Local environment: macOS 26.3, Node v26.3.0. `node --check tests/ops-ui.test.mjs` and `git diff --check` passed;
independent read-only review of the final synchronization found no actionable issues.

Sibling search found the same unsynchronized CLI-spawn/write pattern in `tests/ops-codex.test.mjs`; it is recorded
as found work outside this unit, along with the context-pct fixture's inherited-provider failures.
