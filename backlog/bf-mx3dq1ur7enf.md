---
id: BF-MX3DQ1UR7ENF
title: Diagnose PTY teardown process snapshot timeouts under contention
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22cff-fe5c-7420-b639-acfe300c96cb, usage: { input: 88830, cache_read: 3910272, output: 13187 }, context_pct: 22 }
---

While validating T-MX35Z0U9132M on macOS, the full tests/ops-ui.test.mjs run passed 310/311 checks in 849.9 seconds. Only 'sibling producer: NOT LANDED retains raw mode after Node exits; Enter' failed, in its after hook (open-view-fixture.mjs:25). The diagnostic localises to open_view_processes.py:27: process snapshot is unknown. The real /bin/ps -ww -o pid=,uid=,stat=,pgid=,tty= -A exceeded ps_probe.py's two-second communicate deadline: status -9, empty stdout/stderr. The focused Enter rerun passed unchanged in 1.5 seconds; that is not a diagnosis. No cleanup guard was weakened. This is local evidence, not a CI recovery rerun.

The same snapshot timeout was recorded during BF-MVTHB30KYNOC (archived validation evidence), so this is a repeated failure surface, separate from the repaired worktree idle-clock assertion. No new host load was manufactured.

Reproduce first with an injected process-query boundary or controlled delayed child scheduling, state one hypothesis before fixing, and record the confirming/refuting trace. Keep snapshot states alive/dead/unknown distinct, preserve the ownership registry and owned-fork protections, and never delete scratch after an unknown result. Do not merely widen the timeout or ignore failed queries. Use tests/ops-ui.test.mjs's existing ownership-query negative controls and teardown probes. Keep a named failing-query or never-completing-query negative alongside the scheduling regression. Run affected tests; whole-suite evidence comes from CI.

## Diagnosis

Hypothesis before the fix: snapshot() aborts on the per-query two-second communicate timeout even though end_sessions() still has time in its five-second verification budget. A controlled first ps child that cannot complete, followed by a real successful census, should currently refuse scratch deletion; a bounded retry should obtain a fresh verified census. Confirmation requires a trace of the killed timed-out query followed by a real completed query and deletion only afterward. Refutation: the initial query completes, readiness is missing, or a retry cannot establish ownership. Persistent timeouts and nonzero query exits must continue to preserve scratch.

Agent decision (2026-12-01, yolo): retry only timed-out snapshot queries within the existing teardown deadline. Why: transient scheduling can consume a query budget without exhausting the caller budget, and fresh successful ownership evidence remains mandatory. Alternatives: widen the two-second query timeout (rejected: hides the budget mismatch and delays persistent-failure reporting); treat unknown snapshots as empty (rejected: permits deleting scratch while owned writers survive).

Parent reproduction at f0045d9b514e62676fe6948071127d616087a9fa (before any helper changes): `node --test --test-name-pattern '^PTY teardown: controlled snapshot scheduling preserves verified cleanup$' tests/ops-ui.test.mjs` failed in 2.54 s at open-view-fixture.mjs:25. Trace: end_sessions:93 -> members:34 -> snapshot:27 raised `process snapshot is unknown`, status -9, empty stdout/stderr, `sleep 60` timed out after 2 seconds. The injected boundary replaced only the first process query; PTY registration had already completed. This confirms premature caller abort rather than registry readiness failure for the controlled scheduling case; it does not claim to reconstruct the host scheduler's historical state.

Confirmed cause and fix: the per-query timeout was treated as a terminal teardown failure at snapshot(), independently of the caller's remaining verification budget. read_ps() now exposes timed_out while retaining state=unknown and killing/reaping the child. end_sessions() passes its unchanged five-second deadline through every census and pre-signal ownership recheck; snapshot() retries only timed-out queries, limiting each communicate call to min(2 seconds, remaining budget). Non-timeout unknown readings still raise immediately. Registry parsing, session/group ownership and fork-race classification are unchanged. The fixture's deletion guard is unchanged.

Validation on Darwin: the AC1 selection passed all 16 checks in 24.34 s. Controlled trace: timeout at 2.006 s; same query reaped with status -9 at 2.010 s; fresh census returned status 0 at 2.062 s, after which cleanup removed scratch. Never-completing trace: queries killed/reaped at 2.006, 4.012 and 5.010 s; cleanup raised unknown and scratch remained until a subsequent successful absence proof. Existing process-table/session/group failure negatives, registry readiness, owned-fork races and Enter/raw-mode case passed.

Sibling search: inspected all read_ps() callers and snapshot() replacements. acceptance-processes.py performs explicit fail-closed selected-PID observations rather than this bounded PTY session teardown; no equivalent retry-budget defect was established there. Existing snapshot fault-injection wrappers in open-view-processes.test.mjs and open-view-teardown.test.mjs now forward the deadline keyword; their assertions are unchanged. No out-of-scope defect was identified to mint.

Whole-suite evidence remains pending CI; no local npm test run or suite-green mark. Proposed closure is conditional on the final PR head's ci-ok and merge.

Final affected validation: full tests/ops-ui.test.mjs passed 313/313 checks in 734.85 s on macOS; tests/open-view-processes.test.mjs plus tests/open-view-teardown.test.mjs passed 18/18; the other seven selected files passed 149/149. `orbit test affected` was run after the last helper change. Backlog lint and git diff --check passed. No local full-suite run.
