---
id: T-MVOUATGG0HE9
title: Stabilize the isolated 200-task backlog map performance check
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Diagnose the isolated 200-task backlog map slowdown and add a regression for the confirmed cause that fails on the parent and passes with the fix. Exercise the real map --json command on scratch repositories with temporary HOME and no inherited ORBIT_* state; preserve blocker data and exit status, including a failed-command case that must not count as a fast success.
    check:
      command: test -f tests/backlog-map-performance.test.mjs && node --test tests/backlog-map-performance.test.mjs tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: Keep the isolated 200-task map command under the existing strict 1000 ms budget, including process startup, on Linux and macOS CI. Preserve isolation and the 200-task fixture; do not solve this by raising the threshold, dropping work, removing the check or silently retrying until a sample passes. Record the diagnosed cause and timing evidence in the task and PR.
    check:
      command: ORBIT_PERF_CHECK=1 node --test --test-name-pattern='map runs in well under a second' tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The final PR head passes the required ci-ok check; record the run ID, head SHA and result in the PR body.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17720-1193-7e21-a2e7-ebfa8938fbfe, usage: { input: 189158, cache_read: 8348160, output: 38771 } }
---

Found while landing EN-MVOFH4QCJVDX in PR #758. CI run 40274741375 on head
7e41991257123b588b60e6ea647a6487891c1534 passed all functional tests and macOS,
but Ubuntu shard 1 failed its final isolated backlog map performance step:
`map took 1615 ms, process start included` at tests/backlog-cli.test.mjs:1123.
The same isolated command passed locally at 886 ms. The palette changes do not
change the map JSON implementation. This is evidence of an intermittent timing
failure, not proof of its root cause.

Related: BF-MUZ4F546U445 already moved the timing assertion outside concurrent
suite processes. Keep that isolation. No open duplicate was found. No dependency
on the contrast task: the timing path and its fixture can be investigated independently.

Scope: checkMapPerformance in tests/backlog-cli.test.mjs, the isolated steps in
.github/workflows/test.yml, and the measured command path through ops/backlog_cli.mjs,
ops/backlog_map.mjs and their actual imports. Profile startup, YAML loading and map
work separately before selecting a fix. State and test a root-cause hypothesis;
do not assume the runner or the graph algorithm is responsible from one timing sample.

Tests to write: create tests/backlog-map-performance.test.mjs with a named regression
for the diagnosed cause, real 200-task inputs shaped like project()/create(), and
an unsuccessful command case proving that errors cannot pass the timing harness.
Stubs may control a process boundary, never replace the module being measured.
Retain the existing deterministic 999/1000 ms enforcement cases. Record parent-red
and fixed-green results, then validate the original isolated command and final-head CI.

Mint check note: AC1 deliberately fails until the new regression exists. AC2 can
already pass on a local machine (886 ms in the discovery run); that does not resolve
the recorded Ubuntu failure or establish a root cause. Suite-green stays unset.

## Investigation (2026-10-26)

Parent: `1693be93a04a8444c2a2ac3c5b7bf0d3a178cd6b`. The unchanged AC2 command
failed locally at 1085 ms (exit 1). A boundary-traced reproduction failed at
1004 ms; its map child spent about 495 ms inside Node (95 ms before the preload,
400 ms after it), versus 1004 ms around the fixture's shell-shim invocation.
The historical CI log also contains a 302 ms functional sample and a 1615 ms
isolated sample on Ubuntu, and a 161 ms isolated macOS sample. These are separate
observations, not retries that discharge the criterion.

Root-cause hypothesis under investigation: redundant process startup on the map
command path, including the freshly generated project CLI shim and repeated Git
root discovery, makes the wall-clock check startup-sensitive; the graph itself
is not the dominant work in the reproduced local case. Confirm by profiling
startup, YAML/ledger loading and graph work separately on the real 200-task
fixture, and by changing only the identified process boundary in a controlled
regression. Refute if the excess instead occurs inside YAML or graph work, or if
removing the boundary does not reduce it. The historical Ubuntu run has no phase
trace, so the local mechanism alone cannot establish its exact attribution.

Initial phase profiles (fresh child processes, temporary HOME, no inherited
ORBIT_* state) measured imports 45–47 ms, config/Git 51 ms, YAML/ledger 50–53 ms,
graph 1.5–1.6 ms and unused text rendering 7–8 ms on macOS. With the original
deep temporary paths and variable load, imports were 93–113 ms, config/Git
124–163 ms, YAML/ledger 131–172 ms, graph 1.6–4.4 ms and rendering 21–28 ms.
A Linux/Node 22 container measured imports 73–114 ms, config/Git 6–7 ms,
YAML/ledger 82–87 ms, graph 2.3–2.5 ms and rendering 13–14 ms; full commands
were 193–210 ms. A CPU profile of a slower macOS command attributed 156 ms of
489 ms to three synchronous Git starts. Filesystem tracing counted about 4000
component-resolution checks, but their measured cost was much smaller than the
slow startup boundary. No import-time subprocesses were observed.

On fresh equivalent fixtures, shim/direct invocations measured 413/243 ms and
882/541 ms. Reversing their order measured direct/shim 244/445 ms. Every command
returned exit 0 and 150 blockers. This identifies avoidable shim startup in the
local measurements; it is not proof of the recorded Ubuntu failure's cause.

### Confirmed failure mechanism and selected fix

The shell-removal hypothesis was rejected for Ubuntu: four counterbalanced
Linux/Node 22 pairs measured shim/direct 283/350, 236/243, 230/234 and 210/226 ms.
Keep the original shell entry point in the measured path.

The discovery CI log identifies a different mechanism: after the functional
shard passed, acceptance evidence reran `tests/ops-contrast.test.mjs` and
`tests/ops-ui.test.mjs` three times, each killed at 120 seconds. The final
completed test names place these interruptions immediately before PTY tests
that start detached infinite workers. `execCheck` in
`ops/acceptance_evidence.mjs:223–231` kills only its original process group;
PTY sessions and detached groups escape it, and SIGKILL prevents test teardown.
Both isolated budgets then ran after those interrupted checks; the replay below
demonstrates how this can contaminate the worker. The unrelated token pane body
took 327 ms on Ubuntu versus 29 ms on macOS; the map took 1615/161 ms.

Root-cause hypothesis, stated before the workflow fix: a timed-out acceptance
check leaves detached UI workers alive, so the later map step is not isolated
from suite processes even though the parent suite command has exited. Confirm
by interrupting the exact PTY case with real `execCheck`, checking surviving
PGID/SID and CPU activity, measuring the unchanged map command before and after,
then killing only those survivors and measuring again. Refute if no workers
survive, or removing them does not restore performance.

Confirmed on the first bounded replay in a disposable Linux/Node 22 container
with two CPUs, source mounted read-only: the original isolated map command
passed at 308 ms; real `execCheck` timed out the active
`PTY teardown: ops-ui reports its deadline` test at 1250 ms; nine zsh workers
survived in a separate PGID/SID, its leader reparented to PID 1; the unchanged
map failed at 2116 ms; SIGKILL of only that group restored a 224 ms passing map.
The survivors accrued 187 CPU ticks during the failing map/fixture invocation,
excluding their forked `true` children. All three samples are evidence, not
retry-to-pass acceptance. The historical runner has no process census; the
replay establishes the mechanism matching its recorded timeout locations.

Agent decision (2026-10-26, yolo): run the isolated budgets before functional suites and acceptance audits on each OS, preserving the command, fixture, threshold and single-sample gate. Why: this removes the confirmed source of cross-step contention without changing map semantics. Alternatives: remove the fixture shell shim (rejected: Linux pairs refuted it as the cause); change all subprocess teardown paths in this fix (rejected: that is broader ownership work and does not belong in the map timing task).

Regression evidence: before changing the workflow, `node --test
tests/backlog-map-performance.test.mjs` ran the real 200-task command and the
failed-command case successfully, then failed the named T-MVOUATGG0HE9 ordering
regression because the budgets followed subprocess-producing steps (2 passed,
1 failed). With the step order fixed, all three passed. Existing deterministic
999/1000 ms enforcement cases are retained unchanged in backlog-cli.test.mjs.
The original fixture and checker now live in tests/helpers/backlog-fixture.mjs
so both test files exercise the same command and failure handling.

Sibling search: both isolated budgets followed process-producing tests; both
are moved together. BF-MVP10W78JIET tracks acceptance-check interruption
containment, distinct from T-MVNF9M2SDENI's normal test teardown ownership.
Repeated Git discovery and unused text rendering were measured but not changed:
neither explains the reproduced Linux contention. No graph or YAML changes.

Design map consultation used session 3c777290-409a-44af-a819-b3c7a30fadf3.
Queries, project first, then the three routed domains:
- Project: What broke when the backlog map performance check included command startup and subprocess isolation?
- testing-and-verification: Prefer deterministic process-boundary regressions plus isolated real-command timing when startup latency makes a performance check intermittent
- code-design-and-refactoring: Prefer removing measured redundant process boundaries over changing a graph algorithm when startup dominates command latency
- reliability-and-operations: Prefer preserving command exit status and an explicit performance budget when simplifying a command measurement path
Four fitting entries were read; no rephrased searches:
- PHE687726727D23558D1CB-S1-MAP_200_TASKS_UNDER_SECOND: applied: keep the original 200-task end-to-end command and startup-inclusive budget.
- PP-07A-PROVE_PATTERNS_DONT_ASSUME: applied: reject the shim hypothesis with Linux pairs, confirm timeout interference with survivors and controlled cleanup.
- AAPW-06B-AI_REFACTOR_REDUNDANT_LOGIC: not applicable: profiling did not justify changing computation; fix the CI measurement order.
- CLAG-02-ERRORS_TO_STDERR_NONZERO_EXIT: applied: real malformed-config regression checks nonzero exit, stderr and refusal by the timing harness.

Lesson: none. The isolation invariant is enforced by the regression and
explained in docs/BATCH.md; broader process cleanup has its own task.

Final local validation: AC1's exact command passed all 103 tests; the remaining
11 affected files passed all 334 tests (437 across the complete final affected
set). AC2's original isolated command passed at 565 ms, including process
startup. `git diff --check` and backlog lint passed. An earlier affected run
was 257/258 because the new agent-decision paragraph needed to be on one line;
that formatting was fixed and the final checks above passed. AC3/suite-green
remains unset locally; final-head ci-ok is recorded in the PR body. Closure is
proposed conditional on that CI evidence and merge.
