---
id: BF-MWN5ERHC72GP
title: The bounded Codex sandbox test fails the full macOS run when codex is not installed, so no version is cut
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
    text: "On macOS with no `codex` on PATH, the test 'bounded Codex headless args enforce offline workspace writes, including against a broader worker configuration' (tests/dispatch-headless.test.mjs) passes: it checks the arguments and returns before the real-sandbox half, instead of failing with `codex --version ended without an exit status: ... error ENOENT`. With `codex` installed it still runs the real sandbox. The check runs the named test with a PATH that holds only node and the system folders; on the code before the fix it fails on macOS."
    check:
      command: "d=$(mktemp -d) && ln -s \"$(command -v node)\" \"$d/node\" && env PATH=\"$d:/usr/bin:/bin\" node --test --test-name-pattern 'bounded Codex headless args' tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence. Pull-request CI runs on Ubuntu, where the test returns before the probe either way, so the macOS evidence is the next full macOS run."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/dispatch-headless.test.mjs }
    - { kind: path, ref: tests/helpers/child-status.mjs }
  outputs:
    - { kind: path, ref: tests/dispatch-headless.test.mjs, ac: [AC1] }
  effects:
    writes: ["tests/dispatch-headless.test.mjs"]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 36.496565, session: 9d1c8043-e524-45c3-b023-2eb2000e51dc, usage: { input: 254, cache_creation: 321684, cache_read: 24883645, output: 103534 }, context_pct: 32.2 }
---

The full macOS suite fails on main, so `version.yml` cuts no version and no machine can update past 2026.11.19-1.

## What is wrong

Run 44467331344 (a requested full run on main `479c66c3`, 2026-11-19T05:45Z) ended `# tests 8173, # pass 8020, # fail 1`. The one failure:

```
not ok 2347 - bounded Codex headless args enforce offline workspace writes, including against a broader worker configuration
  location: tests/dispatch-headless.test.mjs:642:1
  error: codex --version ended without an exit status: status null, signal null, error ENOENT
```

The test came with commit 82ad892a (#1377, merged 2026-11-19T03:49Z). Its real-sandbox half is meant for a Mac with Codex installed, and it guards that with `process.platform !== 'darwin' || spawnExited('codex', ['--version']).status !== 0`. `spawnExited` (tests/helpers/child-status.mjs:22) asserts that the child has an exit status, so a missing binary throws there instead of reading as "not installed". The macOS runner has no `codex`. Ubuntu never reaches the probe, so every pull request and push run stayed green; the last scheduled macOS run (03:24Z, on #1374) predates the test.

## Root-cause hypothesis

A presence probe went through the helper that exists to fail on a child that never started. Confirmed on a Mac: with a PATH holding only node, `/usr/bin` and `/bin`, the test fails with the same ENOENT message; with the probe below it passes, and with `codex` installed it still runs the real sandbox and passes.

## How

Probe with `spawnExited('sh', ['-c', 'command -v codex']).status !== 0`, as tests/brainstorm-codex-walls.test.mjs:26 does for `NO_CODEX`. `sh` always starts, so the helper has an exit status to read, and a missing `codex` is status 1.

## Out of scope

Installing Codex on the macOS runner. Other tests that need a real client already skip on a missing one (`NO_CODEX`, `NO_CODEX_SANDBOX`).

Agent decision (2026-11-19, yolo): look codex up through `sh` with spawnExited, in place. Why: a sibling test already probes this way, it is one line, and it adds no raw spawnSync for tests/child-status.test.mjs to allow. Alternatives: a raw `spawnSync('codex', ['--version'])` probe (rejected: the raw-runner pin in tests/child-status.test.mjs counts six in this file, so it would need its allowance raised); a `skip: NO_CODEX` option on the test (rejected: the argument assertions above the probe should run everywhere, and a skip would drop them where codex is absent); reuse NO_CODEX_SANDBOX from tests/helpers/seedling-sandbox.mjs (rejected: it also requires a working seedling sandbox, a wider condition than this test needs).
