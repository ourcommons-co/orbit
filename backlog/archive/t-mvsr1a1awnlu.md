---
id: T-MVSR1A1AWNLU
title: Wait for a killed child before removing its folder in teardowns outside process groups (R3 siblings)
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named case, 'a teardown waits for a killed child before it removes the folder', in tests/static-safety.test.mjs fails a test file whose after hook calls .kill( on a child and then rmSync in the same hook without awaiting its close (or ending it through tests/helpers/owned-processes.mjs); it fails on the parent commit, and the six sites below are converted so it passes."
    check:
      command: "grep -rq 'a teardown waits for a killed child before it removes the folder' tests && node --test tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The converted files pass: tests/dispatch-headless.test.mjs, tests/ops-chain-watch.test.mjs, tests/ops-codex.test.mjs, tests/ops-tooling-agent-holds.test.mjs, tests/ops-ui.test.mjs, tests/tab-speech.test.mjs."
    check:
      command: "node --test tests/dispatch-headless.test.mjs tests/ops-chain-watch.test.mjs tests/ops-codex.test.mjs tests/ops-tooling-agent-holds.test.mjs tests/ops-ui.test.mjs tests/tab-speech.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while doing T-MVNF9M2SDENI (R3 of docs/research/test-reliability.md). That task's rule covers test files that
start a process group (`detached: true` or setsid) and remove a folder: they now go through
tests/helpers/owned-processes.mjs, whose teardown ends each group and waits for its reaping before the removal.

The same race survives where a test spawns an ordinary child (in the runner's own group) and its after hook signals it
and removes the folder in the same synchronous hook, without waiting for the child to exit: `kill()` only sends the
signal, so a child still writing (or whose own children are) can race `rmSync` (the ENOTEMPTY class of
BF-MVHBIAXJUL0X). The sites at the time of writing:

- tests/dispatch-headless.test.mjs:240 `for (const k of kids) k.kill('SIGKILL'); rmSync(state, ...)`
- tests/ops-chain-watch.test.mjs:312 `agent.kill(); rmSync(base, ...)`
- tests/ops-codex.test.mjs:255 `agent.kill(); rmSync(root, ...)`
- tests/ops-tooling-agent-holds.test.mjs:381 `for (const s of sleeps) s.kill(); rmSync(base, ...)`
- tests/ops-ui.test.mjs:588 `agent.kill(); w.kill(); rmSync(base, ...)`
- tests/tab-speech.test.mjs:93 `for (const k of kids) k.kill('SIGKILL'); rmSync(base, ...)`

Most of these children are `sleep` stand-ins that write nothing, so the fix may be an await of their close in an async
hook (or spawning them detached and tracking them with the helper) rather than new machinery. Embedded Python that
starts sessions (`start_new_session=True` in tests/open-view-*.test.mjs) already reaps them in its own `finally` and
tests/helpers/open_view_processes.py; it is out of scope.

## Tests that prove it

- The static rule's named case above, with samples of a hook that kills and removes (reported), one that awaits the
  close first (not reported), and one through the helper (not reported).
- A failure mode: a sample whose kill and removal sit in one hook with an `await` only after the removal is still
  reported.

## Cause

Hypothesis (confirmed): each hook calls `ChildProcess.kill()`, which only sends the signal, then `rmSync` in the same
synchronous turn, so a child that writes as it exits, or a process the child started, is still writing while the folder
goes. Evidence: the new rule, run against the parent commit
(`node --test --test-name-pattern='a teardown waits' tests/static-safety.test.mjs`), failed with the six named sites
and a seventh its multi-line scan found (tests/ops-menu-pty-teardown.test.mjs:56). In a standalone experiment, every
one of 40 children was still unreaped right after `kill()` returned. A child that writes as it exits failed the removal
in 17 of 20 runs when killed and removed in one turn, and in 0 of 20 when its exit was awaited first. A grandchild writer
failed it in 14 of 20, still failed it in 11 of 20 when only the child's exit was awaited, and passed in 20 of 20 when
the group was ended through tests/helpers/owned-processes.mjs.

Fix: the ops-ui and tab-speech watchers start doubles that write into the folder (osascript, ps, speak, gh), so awaiting
the watcher alone would leave the grandchild race. The six named sites therefore spawn their children detached and track
them with `ownedProcesses`, whose teardown ends each group and waits for its reaping before the removal.
ops-chain-watch's separate holder kill hook went, because the holder shares the agent's group. The sentinel in
ops-menu-pty-teardown stands for an unrelated process in the runner's own group, so it stays there, and its hook awaits
its exit before the removal.

Agent decision (2026-10-29, yolo): convert the six named sites by spawning their children detached and tracking them with the existing ownedProcesses helper. Why: awaiting only a child's exit still lost to a grandchild writer in 11 of 20 runs, and the ops-ui and tab-speech watchers start such writers; the existing helper covers both cases with no new code. Alternatives: await each child's exit inline in an async hook (rejected: does not cover the watchers' writer doubles); a new endChildren helper in owned-processes.mjs (rejected: new code for what ownedProcesses already does, SEAG-09).
Agent decision (2026-10-29, yolo): the rule scans each after hook to its closing parenthesis, so it also caught tests/ops-menu-pty-teardown.test.mjs:56, which is converted here by awaiting the sentinel's exit. Why: the sentinel stands for an unrelated process in the runner's group, and the multi-line hook is the same race. Alternatives: a line-based rule (rejected: misses multi-line hooks); an allow comment on that hook (rejected: hides a real instance).
Agent decision (2026-10-29, yolo): the rule leaves out process.kill(pid), and its four sites go to found work T-MVSVUVCCYK0F. Why: a pid that is not a child cannot have its exit awaited, so it needs a liveness wait or the group helper, which is a different fix from these six. Alternatives: include it and convert the four sites here (rejected: outside this task's six-site scope and a different fix); leave them unrecorded (rejected: the race survives there).
