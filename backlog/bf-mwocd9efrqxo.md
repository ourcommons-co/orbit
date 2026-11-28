---
id: BF-MWOCD9EFRQXO
title: The Router launch-log headless test runs a stand-in orbit, so it starts no background ledger refresh in a folder it is removing
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on:
  - BF-MWN35Z30QPNW
blocked_reason: null
created: 2026-11-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In tests/router-launch-log.test.mjs, 'AC1 headless launch entry logs undecided, shadow and malformed decision launches' puts a stand-in `orbit` in its own `bin` folder, first on the launch's PATH, that records each call and exits 1. In automatic mode the stand-in records exactly one `router request` call (the headless launcher's `buildDecision`), the launch log's outcome is `kept-default` as today, and nothing exists under the test's HOME at `.cache/orbit/load-slot` or under the project at `.orbit/router/ledger-request.json` once the launch's monitor has exited. In fixed and shadow modes the stand-in records no call. The assertions fail on the code before the fix, where no stand-in exists and the launch runs whatever `orbit` the machine has on PATH."
    check:
      command: "grep -q 'load-slot' tests/router-launch-log.test.mjs && node --test tests/router-launch-log.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/router-launch-log.test.mjs }
    - { kind: path, ref: tests/helpers/router-site.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/router/dispatch.mjs }
    - { kind: path, ref: lib/router/report-cache.mjs }
    - { kind: path, ref: ops/load.mjs }
  outputs:
    - { kind: fixture, ref: "tests/router-launch-log.test.mjs: the headless case's launch runs a stand-in orbit and leaves no detached ledger refresh behind", ac: [AC1] }
  effects:
    writes: ["tests/router-launch-log.test.mjs"]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1fdb6-dcaf-79a3-b773-d5cb0b311bb1, usage: { input: 95583, cache_read: 2350720, output: 7442 }, context_pct: 41.5 }
---

On a machine with Orbit installed, the Router launch-log test's headless case runs the installed `orbit`, which starts a
detached ledger refresh under the test's temporary HOME, and the test then removes that HOME while the refresh writes
its load slot there. Found by BF-MWN0PQPBD62A (PR #1395, "Found work": "The router launch-log fixture can encounter a
temporary load-slot gate during cleanup. It passed in isolation."; its verification: "a router test cleanup hook
reporting ENOTEMPTY with a load-slot gate in its temporary HOME. All 11 router launch-log tests passed on an isolated
rerun.").

## What is wrong

The test is tests/router-launch-log.test.mjs (its 11 tests are the 11 the PR reran). Confirmed by reading the code on
origin/main (b0752c35):

- 'AC1 headless launch entry logs undecided, shadow and malformed decision launches' (:147-169) runs the real
  `ops/dispatch_headless.mjs launch` with `PATH: ${bin}:${process.env.PATH}` (:155) and HOME the fixture's folder
  `f.dir`, which `routerProject`'s `t.after` removes (tests/helpers/router-site.mjs:18). Its `bin` holds only a
  stand-in `claude`.
- In automatic mode it passes no `--router-decision`, so the launch calls `buildDecision` (ops/dispatch_headless.mjs:297),
  which runs `orbit router request <task> ... --ledger-cached` through `spawnSync('orbit', ...)` resolved on PATH
  (lib/router/dispatch.mjs:26-27, :72). On a developer machine that is the installed copy; on CI, where no `orbit` is
  on PATH, the spawn fails and the decision is unavailable, which is why the test asserts `kept-default` either way.
- `orbit router request --ledger-cached` reads the ledger cache through `ledgerForReport` (ops/router.mjs:187). With no
  fresh cache it writes `ledger-request.json` under the project's `.orbit/router` and spawns a detached, unref'd
  refresh (lib/router/report-cache.mjs:99-105), whose subprocesses run under `ops/load.mjs run --priority side`
  (:47); that makes `<HOME>/.cache/orbit/load-slot/gate` and `queue` (ops/load.mjs:25, :111-112) under the test's HOME.
- Nothing in the test waits for that refresh. `waitExit` waits for the dispatch monitor only, so the cleanup's
  `rmSync(dir, { recursive: true })` can meet the slot folder being written: ENOTEMPTY.

## Root-cause hypothesis

The test's launch is not hermetic: it runs the machine's `orbit`, which starts work the test does not own or wait for.
Confirming evidence: on the code before the fix, on a machine with `orbit` on PATH, `<f.dir>/.cache/orbit/load-slot`
or `<f.root>/.orbit/router/ledger-request.json` exists after the automatic-mode launch's monitor has exited. Refuting
evidence would be neither appearing with `orbit` on PATH.

On parent `47f74704`, with the assertions added and the installed `orbit` on PATH,
`node --test --test-name-pattern='AC1 headless launch entry' tests/router-launch-log.test.mjs` exited 1.
Fixed and shadow passed. Automatic left `.orbit/router/ledger-request.json` after the monitor exited.
`lib/router/dispatch.mjs:72` requested the cached ledger and `lib/router/report-cache.mjs:103-106`
wrote that marker and detached the refresh. The monitor can therefore exit while the refresh still owns the fixture.

## How

Follow templates/kinds/bugfix.md: write the assertions first and run them on the parent commit with `orbit` on PATH.

1. Write a stand-in `orbit` in the case's `bin` (beside its stand-in `claude`) that appends its argv to a log under
   `f.dir` and exits 1, so `buildDecision` records an unavailable decision as it does on CI.
2. Assert the stand-in's calls per mode and that no load slot or ledger request was left, as AC1 says.
3. Search for siblings: another test that runs a launcher reaching `buildDecision` or `orbit router` with the
   inherited PATH and a temporary HOME (tests/router-dispatch-decision.test.mjs, tests/router-practical.test.mjs,
   tests/dispatch-headless.test.mjs) goes under Found work.

Agent decision (2026-11-20, yolo): give the case a stand-in `orbit` rather than wait in its teardown for the detached refresh. Why: the case tests the launch log, not the Router's decision, and a stand-in makes the launch the same on every machine, CI included. Alternatives: wait for the refresh's process group before removing the folder (rejected: the test would still run the installed copy's code, a different version from the one under test); point PATH at the dev copy's `bin/orbit` (rejected: the refresh would still be started and still need waiting for).

## Tests that prove it

- tests/router-launch-log.test.mjs, the existing case named in AC1, extended as it says; a named check per mode.
- The other ten cases keep passing.

## Checks

AC1 passed with the stand-in first on PATH. The automatic request exited 1 before a refresh could be scheduled,
logged `kept-default` with reason `no-decision`, and left neither path behind. Fixed and shadow made zero
calls. All 11 top-level cases and the three mode subtests passed in `tests/router-launch-log.test.mjs`.

## Out of scope

- The detached ledger refresh itself and the load slot (lib/router/report-cache.mjs, ops/load.mjs).
- The installed-Codex trust fixture failure the same PR saw (BF-MWITONUOGFG9).

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on BF-MWN35Z30QPNW for ordering only (lane order). It needs none of that task's behaviour.
