---
id: BF-MX35CX6HI1Z2
title: Pass the native environment to headless Mirror completion observations
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-30
origin: { by: agent, via: drain, drain: en-mx32l31eqgl5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Headless Mirror completion reads its recorded session from the monitor environment's native store and records observed model/provider/effort when inference evidence exists. A named fixture regression fails on the parent and passes with the fix. No requested profile is substituted for observation."
    check:
      command: "grep -qF 'Mirror completion reads native environment' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "Absent, unreadable, malformed or unrelated-session native records keep completion observation unknown without crashing completion or changing exit/final-message publication. A named failure-mode regression proves the fallback."
    check:
      command: "grep -qF 'Mirror completion missing records stay unknown' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/mirror-adapter.mjs }
    - { kind: path, ref: lib/router/launch.mjs }
    - { kind: fixture, ref: tests/helpers/mirror-activity.mjs }
  outputs:
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/dispatch-headless.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [ops/dispatch_headless.mjs, tests/dispatch-headless.test.mjs, tests/helpers/mirror-activity.mjs, changelog.d/bf-mx35cx6hi1z2.md]
    changes: [run-log]
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22fd1-63db-7ec2-a622-c1392dc1025f, usage: { input: 68994, cache_read: 1196928, output: 4980 }, context_pct: 16.3 }
---

Headless Mirror completion calls readSessionActivitySync without its required environment; the caught configuration refusal makes observed model and effort unknown even when native records are readable. Pass the monitor's native environment through the existing reader boundary and preserve conservative missing-evidence behavior.

## Evidence and hypothesis

Found during BF-MVUYYW0JIX5K's sibling search. ops/dispatch_headless.mjs's monitorMirror ended callback calls `readSessionActivitySync({ session: outcome.session })`; lib/mirror-adapter.mjs's reader has no env default, and agentDatabase invokes mirrorHome(env), which refuses when env.HOME is absent. The callback catches the refusal and sends observed null to endLaunch.

A direct read with a valid session and omitted env reported `configuration: the launch environment has no HOME; Mirror reads ~/.mirror`. Hypothesis: the missing environment, rather than absent native inference records, makes every completion observation unknown. Confirm with a scratch native database carrying matching inference evidence and a fixture monitor completion; refute if the launched completion already forwards env elsewhere. No real Mirror launch or paid request is needed.

## Tests that prove it

Follow the bugfix template: add the smallest named failing completion regression and run it against the parent before runtime changes; record the hypothesis before fixing. Use a scratch state.db, a stand-in Mirror executable, and the native activity/inference fixture shapes. Extend tests/helpers/mirror-activity.mjs only if an inference payload encoder is needed. Assert the observed receipt comes from decoded inference, not the requested model. Add the named missing/corrupt/unreadable/unrelated-session controls and retain final/exit publication. tests/router-practical.test.mjs already covers observedMirror/launchReceipt's confirmed, mismatch and unknown mapping; reuse that contract rather than changing it. Run affected tests, and use final-head ci-ok for suite-green; no full local suite.

Related: BF-MVUYYW0JIX5K fixes status activity attribution independently; T-MW1EB25ZHDKA records the original observation contract. Neither is a prerequisite. Scope fits EN-MX32L31EQGL5's Router/provider correctness fixes. Backlog/archive and git-log search found no matching open duplicate.

## Reproduction and implementation evidence

Root-cause hypothesis before runtime edits: `monitorMirror` omits the monitor environment at ops/dispatch_headless.mjs:533. `agentDatabase` at lib/mirror-adapter.mjs:123 falls through to `mirrorHome`, whose HOME requirement at line 115 throws; the callback catches it and emits null. Matching decoded inference in a scratch native database must become observable when the caller passes the environment; continued null after that change would refute this hypothesis.

On parent d440ad83f11e44de9cad937622f295a459104f19 (runtime unchanged), `node --test --test-name-pattern='Mirror completion reads native environment' tests/dispatch-headless.test.mjs` failed for both HOME and MIRROR_STATE_DB cases: observed was null instead of model native-observed-model, provider reflection, effort high. Both cases had already published exit code 0 and the final answer.

Agent decision (2026-12-01, yolo): pass process.env at the existing completion reader boundary. Why: this is the monitor's native environment and matches the adjacent usage reader's default without widening adapter behavior. Alternatives: add a global adapter environment default (rejected: changes every caller's explicit environment contract); infer observation from the requested profile (rejected: invents native evidence).

Confirmed cause: passing `env: process.env` at the completion reader boundary makes both native-store regressions pass, with the decoded model deliberately different from the launch model. The named missing-records regression passes all five controls (missing store, corrupt SQLite, unreadable directory, malformed protobuf, unrelated session); each still publishes the answer, answered state, session and exit code 0. Focused command `node --test --test-name-pattern='Mirror completion' tests/dispatch-headless.test.mjs`: 9 passed, 0 failed.

Sibling search: all production readSessionActivitySync/readSessionUsageSync calls under ops/, lib/ and chain/ were inspected. Headless status, interactive Mirror dispatch and chain completion already pass env (or childEnv); no additional missing-environment sibling was found. The regression pins the explicit-environment invariant; no new skill or documentation procedure is needed.
