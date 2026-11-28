---
id: T-MVP2VB9D7743
title: Give long focused acceptance checks explicit bounded timeouts
type: EN
kind: feature
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A criterion check may declare timeout_s as an integer from 1 through 900. The acceptance-evidence CLI and backlog lint --run-checks honor this bounded override; omission preserves each caller's existing default. A focused command exceeding the default but completing inside its declared budget records pass. Missing checks and suite-covered commands retain their existing classification and are never executed just because a timeout is declared."
    check:
      command: test -f tests/acceptance-timeout.test.mjs && node --test tests/acceptance-timeout.test.mjs tests/acceptance-evidence.test.mjs tests/backlog-lint.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "Lint rejects noninteger, nonnumeric, zero, negative and above-cap timeout_s values. Direct audit execution also rejects invalid budgets before starting the command. A command exceeding its valid budget records timeout and reaps its owned children; no timeout is presented as passing evidence. The evidence artifact records the effective budget per executed criterion and preserves revision and suite dependency provenance."
    check:
      command: test -f tests/acceptance-timeout.test.mjs && node --test tests/acceptance-timeout.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md documents check.timeout_s, the 1–900 second bound, unchanged defaults and when a focused suite needs an explicit budget; it distinguishes a successful suite dependency from timed-out criterion evidence."
    check:
      command: rg -Fq 'check.timeout_s' docs/CONFIG.md
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The final PR head passes required ci-ok; record run ID, head SHA and result in its PR body, leaving the local suite-green mark unset."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a177d3-ee1a-7e91-b610-a2d7017b98fc, usage: { input: 138094, cache_read: 3776128, output: 21808 } }
---

Give legitimate long focused checks a declared, bounded execution budget without raising every acceptance check's timeout. Keep full-suite coverage through the required CI dependency.

Found after PR #763 auto-merged: run 40299617594 passed ci-ok at head fccf15588e741a3b490a667e6448791448e0c34a, but its acceptance-evidence artifact recorded AC1–AC4 of EN-MVOFH5ALM0M1 as timeout after 120 seconds each, disposition not-accepted. Each criterion repeated the same four-file test command, which had passed locally in about 420 seconds. All functional suites passed on macOS and Ubuntu. The timeout is missing criterion evidence, not a functional test failure.

Relevant code: ops/acceptance_evidence.mjs DEFAULT_TIMEOUT_S and auditTask; the acceptance-evidence step in .github/workflows/test.yml; the built-in check schema and backlog lint --run-checks. Existing --timeout is global to an audit and cannot express one known slow focused command in the task. Related historical work: EN-MVIXIGN5E16S (criterion evidence), EN-MVIXIGRMYLHT (check-strength lint), T-MVOORT34MAGE (CI check dependencies). No dependency on these already-landed tasks.

Scope: add the optional validated budget to the check schema, both execution paths, emitted evidence, docs and tests. Do not globally raise the default, claim a timed-out check passed, rerun the full suite inside the audit, or change ci-ok's existing gating policy. Repeated identical check execution is adjacent work to inspect; deduplication is not required here.

Tests that prove it: create tests/acceptance-timeout.test.mjs with named pure validation cases over real task shapes and command-level regressions using scratch git repositories, temporary HOME and withoutOrbitEnv. Drive the real audit and lint entry points. Use a controlled process-boundary fixture to demonstrate a command completing beyond a deliberately shortened default and inside its override without a multi-minute test. Assert the written artifact, effective budget, disposition, exit status and owned-child cleanup. Include invalid-budget no-execution and over-budget failure cases; do not replace the module under test with a stub. Run the new regression on the parent to establish failure before implementing it. Register runtime/test coverage changes and follow the affected-test and final-head CI rules.

Agent decision (2026-10-26, yolo): retain the 120-second audit default and add an explicit check budget capped at 900 seconds. Why: slow focused suites need auditable room without delaying every stuck check. Alternatives: raise the global timeout (rejected: slows unrelated failures); treat any green full suite as proof of every criterion command (rejected: loses command-specific evidence).

Publication history: this follow-up was discovered only after #763 merged. The operator requested publishing the task on 2026-10-26 as a backlog-only change, leaving implementation and done marks pending; that publication landed in commit 46379c4. The subsequent Ops dispatch implements the task.

Agent decision (2026-10-26, yolo): validate all declared budgets in a task before audit execution and treat an invalid budget as an audit input error (exit 2, no artifact). Why: no command in a malformed task should run and no invalid audit should look like accepted evidence. Alternatives: execute earlier valid criteria first (rejected: leaves partial side effects before discovering malformed input); record invalid budgets as advisory criterion failures (rejected: conflates invalid configuration with a command result).

Repeated identical commands still execute once per criterion, as before; deduplication remains outside this task. The existing CI step already runs the updated audit and supplies the suite dependency, so no workflow or gating change is needed.
