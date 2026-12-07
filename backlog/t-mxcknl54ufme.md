---
id: T-MXCKNL54UFME
title: Stop router-launch-sites R1 teardown racing bounded-recovery dispatch monitor
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-07
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "In `tests/router-launch-sites.test.mjs`, the headless launch tests (including `R1: a headless launch of complex work on an unchecked agy routes past neon-sub-xhigh to opus-high instead of keeping the default` at line 678 and `headlessFixture` at line 42) wait boundedly for every detached dispatch monitor under `state/dispatch/` (including any bounded-recovery successor spawned by `completeWorker`) to finish writing `exit.json` and exit (or reap owned groups) before `tests/helpers/router-site.mjs:18` removes `f.dir`, with a regression assertion covering unsettled dispatch monitors and repeated runs passing without `ENOTEMPTY`."
    check:
      command: grep -q 'exit.json' tests/router-launch-sites.test.mjs && node --test tests/router-launch-sites.test.mjs
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: tests/helpers/router-site.mjs
  outputs:
    - kind: path
      ref: tests/router-launch-sites.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/router-launch-sites.test.mjs
      - tests/helpers/router-site.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
---

Observed on PR #301 CI run `47725581609` (job `146323071497`, Ubuntu shard 5) on 2026-12-07 while fixing `BF-MXCJX4Q04RVP` (unrelated to PR #301's changes):

```text
not ok 806 - R1: a headless launch of complex work on an unchecked agy routes past neon-sub-xhigh to opus-high instead of keeping the default
  location: '/home/runner/work/orbit/orbit/tests/router-launch-sites.test.mjs:678:1'
  failureType: 'hookFailed'
  error: "ENOTEMPTY: directory not empty, rmdir '/tmp/router-site-tAeXgw'"
  stack: tests/helpers/router-site.mjs:18:67
```

## Mechanism (from code)

1. `tests/router-launch-sites.test.mjs:678-697` creates `f = uncheckedAgy(t)` (which registers `t.after(() => { rmSync(root, { recursive: true, force: true }); rmSync(dir, { recursive: true, force: true }); })` in `tests/helpers/router-site.mjs:18`), writes an open fixture task `backlog/t-fixture.md` (line 664), and runs `ops/dispatch_headless.mjs launch --task T-FIXTURE --provider codex --router-harness --dir f.root --state state` where `state = path.join(f.dir, 'state')`.
2. When the first monitor exits after the stub harness exits 0 without closing `T-FIXTURE`, `ops/dispatch_headless.mjs:977-978` writes `exit.json` and invokes `completeWorker(...)` (`ops/dispatch_headless.mjs:836-856`), which sees `state.attempts.length === 1 && verified.failure && verified.pending_ci === false` and calls `launch(...)` (line 852), spawning a **second detached bounded-recovery monitor** under `f.dir/state/dispatch/`.
3. The test only awaits `waitExit(pid1)` for the first monitor (`tests/router-launch-sites.test.mjs:689`) and returns while the recovery monitor (and/or any in-flight `exit.json` writes) can still be writing inside `f.dir/state/dispatch/`, racing `rmSync(dir)` in `tests/helpers/router-site.mjs:18` and failing with `ENOTEMPTY`.
4. Check the sibling `headlessFixture` helper at `tests/router-launch-sites.test.mjs:42-68` (line 60) as well, which launches `ops/dispatch_headless.mjs` into `state = path.join(f.dir, 'state')` and only calls `waitExit(pid1)`.

## Prior art & tests to write

- Prior art: `T-MW7AP1T5BGQ3` (`tests/durable-plan-routing-continuity.test.mjs`, `tests/router-gates.test.mjs`) and `T-MW8NR4KFLLLC`.
- Wait boundedly for every run folder under `state/dispatch/` to publish `exit.json` and for its monitor pid to exit (including any bounded-recovery successor, or prevent/reap recovery groups deterministically in fixture teardown before `rmSync(dir)`), assert no unsettled monitor remains at teardown, and verify repeated runs under load (`orbit load run --priority side`) pass without `ENOTEMPTY`.
