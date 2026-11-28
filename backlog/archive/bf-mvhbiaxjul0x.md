---
id: BF-MVHBIAXJUL0X
title: tests/ops-ui.test.mjs zshFixture teardown fails with ENOTEMPTY on macOS when a fixture process still writes into its temp folder
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/ops-ui.test.mjs's zshFixture teardown no longer fails a test with ENOTEMPTY when a process the fixture started is still writing into its temp folder: a test that leaves such a writer running at teardown passes, and it fails on the code before the fix."
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by BF-MVGQ727RULME (2026-10-21) in its PR's first CI run, 39514873109, job test-macos: `not ok 1458 - result
line: after an action the reopened header carries its line; a fresh ops has none (delayed action)`
(tests/ops-ui.test.mjs:928), failureType hookFailed, `ENOTEMPTY: directory not empty, rmdir
'/private/var/folders/.../T/ops-ui-RvjEj2'` from the `t.after` rmSync at tests/ops-ui.test.mjs:211
(`maxRetries: 3`). The test itself passed; its teardown raced a fixture process (the delayed action's zsh or a
logger) that was still writing into the folder. The change under test did not touch the Ops UI.

**Cost while open.** One CI rerun per occurrence on macOS.

**Fix shape (the implementer chooses).** Wait for or kill the fixture's child processes before removing the
folder, or retry the removal on ENOTEMPTY for longer; prefer ending the writer to retrying.

## Tests that prove it

- A zshFixture test that leaves a writer running into the fixture folder at teardown passes.

## Cause (2026-10-21)

**Hypothesis, before the fix.** A background job that a fixture run's zsh starts outlives that zsh and keeps
writing under the fixture folder. These are the menu's cache builder and watches that `ops` / `_ops_cache_start`
fork with `&!`, and their children. Once its parent subshell exits, such a job is reparented to init. There
`_ops_cache_stop`'s `pgrep -P` tree walk no longer finds it, and nothing else ends it, so the teardown's
`rmSync` races its writes. A process listing at teardown that shows fixture processes with ppid 1 would
confirm it. An empty listing would refute it.

**Evidence.** A temporary teardown probe (`ps -axo pid,ppid,pgid,stat,command`, filtered to the test runner's
process group) ran at the end of the reported test. It listed 14 live processes from that test's last
`fx.run` (the fresh `ops`): zsh 54473 with ppid 1, its subshells, `chain/headroom.mjs` (ppid 1),
`ops/agent_holds.mjs <fixture>/main`, `claude agents --json`, and ps/awk/sysctl. The run had already
returned. A regression test whose run leaves a writer (`( while (( SECONDS < 30 )); do : > "$TMPDIR/writer.N";
done ) &!`) failed 6 of 6 times on the parent commit. Three runs failed with the reported `ENOTEMPTY,
Directory not empty: .../T/ops-ui-XXXXXX` from the teardown. The other three removed the folder but left the
writer alive.

**Fix.** Each `fx.run` spawns its zsh with `detached: true`. spawnSync honours it: the zsh becomes a session
and process-group leader with no controlling terminal, as on CI. Background jobs stay in that group, because
non-interactive zsh has no job control. The teardown SIGKILLs each run's group and waits, 2 s at most, until
init has reaped every member. Only then does it `rmSync`. A group that is already gone is skipped. Any other
`kill` error fails the teardown. This ends the writer rather than retrying the removal, so no write can land
during the rm. It covers every zshFixture test that uses `fx.run`.

**Regression tests.** In tests/ops-ui.test.mjs, `zshFixture teardown: a writer a run left running in the
fixture folder is ended, then the folder is removed` fails on the parent commit and passes after the fix (6 of
6 runs each way). `zshFixture teardown: a run whose group is already gone (the usual case) is skipped, and the
folder still goes` covers the failure mode.

**Siblings, minted as found work.**
- BF-MVHDYJIS5B1X: two zshFixture tests spawn zsh themselves, outside `fx.run`, and are not tracked.
- BF-MVHDYJN6V8F4: `ops` re-sources ops/agents.zsh each loop, which undoes the fixture's stubs. That is why
  the probe saw a real `claude agents --json`.

Agent decision (2026-10-21, yolo): end each fx.run's process group (spawnSync detached: true, SIGKILL the group at teardown, wait for reaping) before rmSync. Why: the brief prefers ending the writer, and setsid via detached needs no new dependency and matches CI's no-terminal runs. Alternatives: raise rmSync maxRetries or retry on ENOTEMPTY for longer (rejected: a writer that keeps going still wins, and it outlives the test); wrap zsh in python3 os.setsid as the R1 test does (rejected: python3 is optional in this file, and detached does the same without it).
