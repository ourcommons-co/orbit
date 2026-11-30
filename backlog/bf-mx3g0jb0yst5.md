---
id: BF-MX3G0JB0YST5
title: Diagnose outer PTY cleanup caller timeouts without snapshot diagnostics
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
    text: Reproduce the outer ten-second PTY cleanup Python timeout using controlled query reaping or census scheduling, with a named parent-failing regression. Localise whether query reaping, per-row ownership queries or scheduling consumes the outer bound, then fix the confirmed cause while preserving refusal of unknown ownership, scratch retention, safe signalling and existing deadline negatives. Do not merely increase timeouts.
    check:
      command: "rg -q 'PTY cleanup caller remains bounded under controlled scheduling' tests/ops-ui.test.mjs && node --test --test-name-pattern='PTY cleanup caller|PTY cleanup snapshot|PTY ownership|Escape during pending enumeration' tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/helpers/open_view_processes.py }
    - { kind: path, ref: tests/helpers/ps_probe.py }
    - { kind: path, ref: tests/helpers/open-view-fixture.mjs }
  outputs:
    - { kind: interface, ref: Bounded conservative outer PTY cleanup, ac: [AC1] }
  effects:
    writes: [tests/helpers/open_view_processes.py, tests/helpers/ps_probe.py, tests/helpers/open-view-fixture.mjs, tests/ops-ui.test.mjs]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22d3b-a9e5-7091-8bcd-f688eed068c4, usage: { input: 51247, cache_read: 797312, output: 5288 }, context_pct: 13.6 }
---

A full `node --test tests/ops-ui.test.mjs` affected run on T-MX3DOGZNR7F6 passed 315/316 in 919.49 s on Darwin 25.6.0 / Node v26.13.1 / Python 3.15.2, while other test activity ran on the host. The only failure was the after-hook of `worktree picker refresh: Escape during pending enumeration returns without selecting or launching`. child-status.mjs:17 reported status null, signal SIGTERM, error ETIMEDOUT from open-view-fixture.mjs:22's Python cleanup invocation (timeout: 10000), with empty stderr. The test including cleanup lasted 17.15 s. This is an outer cleanup timeout, not evidence that Escape behaviour failed.

All controlled PTY snapshots passed in that same run: first-query timeout at 2.008 s, reaped -9 at 2.010 s, fresh census exit 0 at 2.050 s; persistent unknown queries refused scratch deletion after the five-second budget. PR #67's retry repair is present. No cause has yet been established for the outer timeout; an isolated pass cannot explain it. Keep this distinct from T-MX3DOGZNR7F6's reproduced two-second snapshot failure and T-MX3D6A9LT6BO's idle-clock assertion.

Follow templates/kinds/bugfix.md: capture controlled timing, state one hypothesis before edits, prove the named regression fails before the fix, and keep the smallest confirmed repair. Inspect the unbounded kill/communicate reaping path and per-row getsid/getpgid scan without assuming either is at fault. Retain a genuinely unreadable snapshot negative that preserves scratch and never signals unowned processes. Run affected files and final-head CI; do not weaken guards or widen timeout values.

Tests that prove it: add `PTY cleanup caller remains bounded under controlled scheduling` beside the snapshot controls in tests/ops-ui.test.mjs; run on the parent before implementation, exercise both successful delayed cleanup and persistent unreadable ownership, retain missing-prompt, child-failure and deadline negatives. Suite evidence comes from CI.

## Diagnosis

Hypothesis before implementation: cumulative scheduling delays in per-row getsid/getpgid can exhaust the five-second deadline without any check, then return verified absence or hit the outer ten-second timeout. Confirm with a controlled finite census whose ownership calls each yield briefly; refute if the unchanged helper refuses at its deadline. Separately inspect query reaping with held output pipes; no claim that either explains the historical host event without evidence.

Parent reproduction (implementation unchanged at 97e4858e8374a467b0043a96f55fb61ca3ed0916): `node --test --test-name-pattern='PTY cleanup caller' tests/ops-ui.test.mjs` failed in 11.01 s. The 80-row census with 150 ms per getsid hit open-view-fixture.mjs:22's unchanged 10000 ms caller timeout: status null, SIGTERM, ETIMEDOUT, empty stderr. The two-row delayed-success control completed first. Evidence localises the reproduced failure to open_view_processes.py:54 (per-row getsid/getpgid), which has no deadline checks; snapshot querying is replaced by an immediate finite census in this control. This confirms the stated hypothesis for the controlled failure, not the historical host event.

Agent decision (2026-12-01, yolo): Check the existing ownership deadline throughout the census and before returning absence. Why: the controlled regression confirms cumulative row scheduling bypasses that budget. Alternatives: widen the outer timeout (rejected: hides unbounded work and violates AC1); rewrite query reaping without a reproducer (rejected: no evidence that it causes this reproduced timeout).

## Repair and validation

`members` now checks the original deadline before every row, between getsid and getpgid, after getpgid, and before returning its census. An expired scan raises unknown ownership, so the existing fixture hook retains scratch and never treats incomplete work as absence. No timeout, signalling guard, query retry or fixture caller changed.

AC1 passed: `rg -q 'PTY cleanup caller remains bounded under controlled scheduling' tests/ops-ui.test.mjs && node --test --test-name-pattern='PTY cleanup caller|PTY cleanup snapshot|PTY ownership|Escape during pending enumeration' tests/ops-ui.test.mjs` (11/11, 39.70 s). Delayed getsid/getpgid successes completed in 715/744 ms; sustained delays refused in 5507/5455 ms, with last-row timings 5.060/5.063 s. The persistent unreadable-query control preserves scratch and forbids all signalling.

Reaping inspection: ps_probe.py:49-51 kills then calls communicate without a timeout, and its Popen context also waits. Existing controlled query tests observed SIGKILL reaping in 0.0004–0.006 s and a fresh successful census around 2.06 s; persistent unknowns refused around 5.01 s. This path did not consume the outer bound in these controls; rewriting it would not be supported by this reproduction. The historical Darwin event remains unattributed.

Sibling search: inspected all getsid/getpgid and communicate calls under tests/helpers, plus the open-view/menu fixture callers. The shared members function covers both outer cleanup callers. Other direct getpgid calls are single-child PTY drivers, not unbudgeted full-table scans. No additional confirmed sibling defect or initiative-needed found-work task.

Closure is proposed conditional on final-head CI; AC2 remains unset locally and must be discharged by CI. Full affected files and teardown negatives are being validated; the PR carries their final results and CI evidence without an evidence-only commit.
