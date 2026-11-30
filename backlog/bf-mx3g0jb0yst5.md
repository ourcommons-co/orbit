---
id: BF-MX3G0JB0YST5
title: Diagnose outer PTY cleanup caller timeouts without snapshot diagnostics
type: BF
status: TODO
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
---

A full `node --test tests/ops-ui.test.mjs` affected run on T-MX3DOGZNR7F6 passed 315/316 in 919.49 s on Darwin 25.6.0 / Node v26.13.1 / Python 3.15.2, while other test activity ran on the host. The only failure was the after-hook of `worktree picker refresh: Escape during pending enumeration returns without selecting or launching`. child-status.mjs:17 reported status null, signal SIGTERM, error ETIMEDOUT from open-view-fixture.mjs:22's Python cleanup invocation (timeout: 10000), with empty stderr. The test including cleanup lasted 17.15 s. This is an outer cleanup timeout, not evidence that Escape behaviour failed.

All controlled PTY snapshots passed in that same run: first-query timeout at 2.008 s, reaped -9 at 2.010 s, fresh census exit 0 at 2.050 s; persistent unknown queries refused scratch deletion after the five-second budget. PR #67's retry repair is present. No cause has yet been established for the outer timeout; an isolated pass cannot explain it. Keep this distinct from T-MX3DOGZNR7F6's reproduced two-second snapshot failure and T-MX3D6A9LT6BO's idle-clock assertion.

Follow templates/kinds/bugfix.md: capture controlled timing, state one hypothesis before edits, prove the named regression fails before the fix, and keep the smallest confirmed repair. Inspect the unbounded kill/communicate reaping path and per-row getsid/getpgid scan without assuming either is at fault. Retain a genuinely unreadable snapshot negative that preserves scratch and never signals unowned processes. Run affected files and final-head CI; do not weaken guards or widen timeout values.

Tests that prove it: add `PTY cleanup caller remains bounded under controlled scheduling` beside the snapshot controls in tests/ops-ui.test.mjs; run on the parent before implementation, exercise both successful delayed cleanup and persistent unreadable ownership, retain missing-prompt, child-failure and deadline negatives. Suite evidence comes from CI.
