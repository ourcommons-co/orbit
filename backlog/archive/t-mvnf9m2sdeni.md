---
id: T-MVNF9M2SDENI
title: "Own and reap every process a test starts before its folder is removed (R3)"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-project-map-0-1, unit: 5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/helpers/owned-processes.mjs tracks every process group a test spawns and reaps it before the test's folder is removed, lifting tests/ops-ui.test.mjs's fx.track pattern; a static rule in tests/static-safety.test.mjs (or its own guard file) fails a spawning test file that removes its folder without the helper. A named case, 'a spawning test reaps its groups before rmSync', fails on the parent commit."
    check:
      command: "grep -rq 'a spawning test reaps its groups before rmSync' tests && node --test tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "tests/helpers/owned-processes.mjs exists and tests/ops-ui.test.mjs uses it in place of its local fx.track, with its suite passing."
    check:
      command: "test -f tests/helpers/owned-processes.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Rule R3 and recommendation F3 of docs/research/test-reliability.md (RS-MV6CIQ15LUIL, #689): shared state and detached writers account for 15 recorded failures, and an unreaped child writing into a removed folder is the recurring form. The report orders it third (11).

Found at the project-map stage end of program 2026-10-23-1, from a deferred unit-end item, and minted under program slot 23.

Agent decision (2026-10-25, yolo): mint this as an agent-owned bugfix at the project-map stage end. Why: the unit could not mint (plan mint: none), and the item names a concrete failing rule or defect with its evidence. Alternatives: hold it as found-held for a brainstorm (rejected: the report already specifies it and the slots allow it); fold several rules into one task (rejected: each guard converts its own files and closes its own open rows).

## Cause

Reproduced first: the R3 case in tests/static-safety.test.mjs ('a spawning test reaps its groups before rmSync'),
run on the parent commit (61671e3) with `node --test --test-name-pattern='R3: a spawning' tests/static-safety.test.mjs`,
failed listing nine test files that start a process group (`detached: true` or setsid) and remove a folder with no
owner for the group.

Hypothesis (confirmed): those teardowns remove the folder before the group is gone, in two ways. (1) node:test runs
`t.after` hooks in the order they were registered (checked with a two-hook probe on Node v26.3.0: first registered,
first run), so a fixture's own `rmSync` hook runs before a kill hook the test adds later
(tests/program-dry-launch.test.mjs: `fixture` registers the removal, the signal tests the group kill). (2) A hook
signals the group and removes the folder at once, never waiting for reaping (tests/install.test.mjs
`cancelInstallStep`: SIGTERM then `rmSync`; tests/ops-latency.test.mjs `remoteFixture`; tests/ops-codex.test.mjs
awaited only the leader's close). Only tests/ops-ui.test.mjs's fixtures had the full order (kill each group, bounded
wait through EPERM, then remove). The evidence the fix addresses it: tests/owned-processes.test.mjs leaves a writer
in the folder after its leader exits; with the helper's teardown swapped to remove-then-kill it fails with the recorded
ENOTEMPTY, and with the helper's order it passes.

Fix: tests/helpers/owned-processes.mjs lifts ops-ui's `endGroups` and `groupTeardown` as `endGroups` and
`ownedProcesses(t, folder, { remove })`, which a fixture calls in place of its own removal hook; it returns `track`.
The seven other files that start groups use it (acceptance-evidence's driver spawns and ops-worktrees' detached git
HEADs carry an `owned-allow:` reason), and the static rule keeps a new one from starting groups without it.

Agent decision (2026-10-29, yolo): the static rule covers test files that start a process group from Node (`detached: true`, setsid), with an `owned-allow:` reason for a non-process `detached` or a group another reaper owns. Why: a group is what can outlive its leader and keep writing, and it is the form the 11 R3 records share. Alternatives: every file that spawns anything (rejected: nearly every test file spawns, and an ordinary child needs a wait for its close, not a group kill: minted as T-MVSR1A1AWNLU); embedded Python's start_new_session (rejected: those sessions are reaped by the Python script's own finally and tests/helpers/open_view_processes.py).
Agent decision (2026-10-29, yolo): `endGroups` waits asynchronously (timers/promises) instead of Atomics.wait, and the hook is async. Why: a leader the test started with spawn() is this process's child, and a blocked event loop cannot reap it, so its zombie kept the group answering kill(-pgid, 0) for the whole 2 s deadline (measured on macOS: EPERM until the deadline, 2014 ms). Alternatives: keep the blocking wait (rejected: every spawn()-led teardown would wait out the deadline and remove with the zombie present); make each caller await the leader's close first (rejected: puts the ordering back at every call site, which is what the helper removes).
Agent decision (2026-10-29, yolo): the default removal stays ops-ui's `rmSync(..., maxRetries: 3)`, with a `remove` option for a fixture's own wait (ops-backlog's removeAfterScans). Why: the project map's decision PH882303D25C89E8C82A50-S1-END_WRITER_GROUP_NOT_RETRY_RM ends the writer rather than lengthening removal retries. Alternatives: tests/helpers/remove-tree.mjs's ten-second retry (rejected: it outwaits a writer instead of ending it); no option (rejected: ops-backlog would lose its wait for detached scans that are not its groups).
