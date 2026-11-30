---
id: BF-MX3DQ1UR7ENF
title: Diagnose PTY teardown process snapshot timeouts under contention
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
    text: Reproduce the PTY teardown snapshot timeout with controlled process-query scheduling and identify whether the caller budget or readiness is at fault. Add a named parent-failing regression and fix the confirmed cause without treating unknown process state as dead or deleting scratch before verified cleanup. Persistent process-query failures must still refuse cleanup. If the premise is refuted, record evidence and route it.
    check:
      command: "grep -qF 'PTY teardown: controlled snapshot scheduling preserves verified cleanup' tests/ops-ui.test.mjs && node --test --test-name-pattern 'PTY teardown|PTY ownership|sibling producer: NOT LANDED retains raw mode after Node exits; Enter' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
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
    - { kind: path, ref: tests/ops-ui.test.mjs }
  outputs:
    - { kind: path, ref: tests/ops-ui.test.mjs, ac: [AC1] }
  effects:
    writes: [tests/helpers/open_view_processes.py, tests/helpers/ps_probe.py, tests/helpers/open-view-fixture.mjs, tests/ops-ui.test.mjs]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

While validating T-MX35Z0U9132M on macOS, the full tests/ops-ui.test.mjs run passed 310/311 checks in 849.9 seconds. Only 'sibling producer: NOT LANDED retains raw mode after Node exits; Enter' failed, in its after hook (open-view-fixture.mjs:25). The diagnostic localises to open_view_processes.py:27: process snapshot is unknown. The real /bin/ps -ww -o pid=,uid=,stat=,pgid=,tty= -A exceeded ps_probe.py's two-second communicate deadline: status -9, empty stdout/stderr. The focused Enter rerun passed unchanged in 1.5 seconds; that is not a diagnosis. No cleanup guard was weakened. This is local evidence, not a CI recovery rerun.

The same snapshot timeout was recorded during BF-MVTHB30KYNOC (archived validation evidence), so this is a repeated failure surface, separate from the repaired worktree idle-clock assertion. No new host load was manufactured.

Reproduce first with an injected process-query boundary or controlled delayed child scheduling, state one hypothesis before fixing, and record the confirming/refuting trace. Keep snapshot states alive/dead/unknown distinct, preserve the ownership registry and owned-fork protections, and never delete scratch after an unknown result. Do not merely widen the timeout or ignore failed queries. Use tests/ops-ui.test.mjs's existing ownership-query negative controls and teardown probes. Keep a named failing-query or never-completing-query negative alongside the scheduling regression. Run affected tests; whole-suite evidence comes from CI.
