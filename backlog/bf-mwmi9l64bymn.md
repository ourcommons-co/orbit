---
id: BF-MWMI9L64BYMN
title: "Router managed-child teardown races a child still writing (ENOTEMPTY)"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The tests in tests/router-managed-child.test.mjs that run `ops/router.mjs child run` (runCommand) end the supervisor that command starts (lib/router/supervisor.mjs, detached with --controller-pid) before the fixture folder is removed, the way tests/helpers/owned-processes.mjs ends a zsh fixture's process group, so practicalFixture's rmSync never meets a writer. A test 'the managed-child fixture ends its supervisor before removing the folder' keeps a supervisor writing into the folder and shows the teardown removes the folder without ENOTEMPTY."
    check:
      command: "grep -q 'the managed-child fixture ends its supervisor before removing the folder' tests/router-managed-child.test.mjs && node --test tests/router-managed-child.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/router-managed-child.test.mjs }
    - { kind: path, ref: tests/helpers/practical-router.mjs }
    - { kind: path, ref: tests/helpers/owned-processes.mjs }
    - { kind: path, ref: lib/router/managed-child.mjs }
    - { kind: path, ref: lib/router/supervisor.mjs }
    - { kind: doc, ref: docs/research/test-reliability.md }
  outputs:
    - { kind: fixture, ref: "the managed-child CLI fixture's teardown: the supervisor `ops/router.mjs child run` started is ended before practicalFixture removes the folder", ac: [AC1] }
  effects:
    writes: ["tests/router-managed-child.test.mjs", "tests/helpers/practical-router.mjs", "tests/helpers/owned-processes.mjs", "tests/fixtures/review-coverage-extra/*.json"]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 79.630625, session: 9d1c8043-e524-45c3-b023-2eb2000e51dc, usage: { input: 454, cache_creation: 489903, cache_read: 61932475, output: 157911 }, context_pct: 49 }
---

On CI (run 44374463385, Ubuntu shard 1, 2026-11-18) "a readable answer cannot turn a failed executor, unknown receipt or failed acceptance into success" in tests/router-managed-child.test.mjs failed in its teardown, not its assertions: `failureType: hookFailed`, `ENOTEMPTY: directory not empty, rmdir '/tmp/orbit-project-…'` from `rmSync` in tests/helpers/practical-router.mjs:13. The test calls `runCommand` three times, and each spawns `ops/router.mjs child run`, which starts `lib/router/supervisor.mjs` detached (`runManagedChild`'s default `supervise = spawn`). The supervisor polls and writes its events file under the fixture root for up to its deadline, so it can still be writing while `t.after` removes the folder. The same file passed 5 of 5 runs locally on macOS. The unit-level tests inject `supervise` and never start one; only the CLI path does. The same race was fixed for the zsh fixtures by BF-MVHBIAXJUL0X (end the group, then remove).

Seen again on macOS on 2026-11-19: full run 44474853884, attempt 1, "child run prints final message, artifact, receipt and acceptance in JSON" failed the same way (`hookFailed`, ENOTEMPTY from tests/helpers/practical-router.mjs:13).

Agent decision (2026-11-19, yolo): the fixture teardown ends every process that still names the fixture root on its command line, then removes the folder. Why: the supervisor is started detached by the command under test, so the test never holds its pid; the root is a unique mkdtemp name that every such process carries in its arguments. Alternatives: record the supervisor pid in the events file so the test can read it (rejected: a runtime change for a test need, outside this task); wait for the supervisor to exit by itself (rejected: it has just written or is writing its hold, and a supervisor whose controller lives never exits); `rmSync` with retries (rejected: it reaps nothing; R3 and R4).
