---
id: T-MVP5ADEIURL5
title: Honor declared criterion timeouts during REFRESH check execution
kind: feature
status: DONE
owner: agent
stream: implement
points: 2
depends_on: [T-MVP2VB9D7743]
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "REFRESH honors a valid check.timeout_s when rechecking a closable task, rejects invalid declared budgets before executing that task, and prevents closure when the budget expires. Omission preserves REFRESH's existing execution policy."
    check:
      command: test -f tests/refresh-check-timeout.test.mjs && node --test tests/refresh-check-timeout.test.mjs tests/backlog-refresh.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "An over-budget REFRESH check stops its owned descendants and reports timeout distinctly from a successful expected exit; the task remains open and its marks are not fabricated."
    check:
      command: test -f tests/refresh-check-timeout.test.mjs && node --test tests/refresh-check-timeout.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "The built-in backlog documentation explains how REFRESH honors check.timeout_s and what happens when a recheck times out."
    check:
      command: rg -q 'REFRESH.*check.timeout_s' docs/CONFIG.md
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The final PR head passes required ci-ok; cite run ID, head SHA and result in the PR body, leaving the local suite-green mark unset."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17806-9a31-7d13-8319-e1a09453304d, usage: { input: 168331, cache_read: 17104000, output: 45496 } }
---

Found while implementing T-MVP2VB9D7743. That task deliberately covers acceptance-evidence and lint --run-checks.
REFRESH also executes criterion commands: ops/backlog_refresh.mjs failedCheck uses unbounded spawnSync and
ignores a declared check.timeout_s. A task can therefore declare a bounded budget honored by those two runners
but still hang REFRESH during closure verification.

Reuse the shared lib/check-timeout.mjs validation and preserve REFRESH's eligibility and closure rules. Give
explicit budgets their documented 1–900 second semantics, stop the whole owned process group on timeout,
and return a reason that prevents closure. Do not introduce a new global default or rerun CI suites as audit
evidence. Keep the implementation local to REFRESH and its check runner.

Tests that prove it: add tests/refresh-check-timeout.test.mjs with named cases over real closable row shapes;
drive the real REFRESH entry point in scratch git repositories with temporary HOME and withoutOrbitEnv.
Use controlled short-lived criterion subprocesses at the process boundary, not a replacement failedCheck
implementation. Assert diagnostics, exit status, unchanged task state on failure, budget enforcement and
owned-child cleanup. Include invalid budget no-execution, over-budget failure and successful bounded execution.
Run the regression on the parent first. Follow the feature template's pure policy, real command and failure-mode
requirements; register runtime/test coverage and use affected tests locally with final-head CI suite evidence.

Agent decision (2026-10-26, yolo): Keep REFRESH's advisory drop policy and unbounded omitted-budget path, with asynchronous process-group supervision only for explicit budgets. Why: this enforces the declared contract while preserving existing closure policy. Alternatives: a spawnSync timeout alone (rejected: it does not terminate the owned descendant group); a new global timeout (rejected: omission must retain existing behavior).
