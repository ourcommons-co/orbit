---
id: EN-MV3XVRCS9H9H
title: Reduce Git subprocess overhead across tasks in the actuals report
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - EN-MV3G8QEMXMRP
blocked_reason: null
created: 2026-10-11
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-tooling-0-4, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: An unfiltered actuals report over a scratch repository with at least 100 closed tasks sharing commits performs fewer than 20 Git subprocess calls for report history and blob reads. A test instruments the real Git executable boundary and asserts both this bound and correct report rows, including archive moves, first-parent lifecycle, scope changes and unknown history.
    check:
      command: node --test tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/CONFIG.md describes any new history-query limitations or guarantees; existing actuals report semantics and filter usage remain accurate.
    check:
      command: grep -q 'backlog_cli.mjs actuals' docs/CONFIG.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-briefs-tooling-0-1, unit: 2, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 656, cycle_minutes: 28, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Unit 3 review measured the unfiltered actuals report at 10.688 seconds for 103 archived tasks, and at 13.333 seconds during a concurrent full suite. Batch blob reads already remove per-revision process growth; each task still launches its own history queries. Share or cache repository history and blob lookups across tasks while preserving report semantics. Source: run 2026-10-11-3-tooling-0-4 unit 3 independent review.

Agent decision (2026-10-24, yolo): share a report-local commit graph, batched parent diffs and deduplicated blobs, retaining each task's path-specific merge simplification. Why: this preserves the existing report while bounding Git process count independently of task count. Alternatives: one combined path log treated as every task's history (rejected: merge pruning differs per task); caching only blob reads (rejected: per-task history processes still exceed the acceptance bound).
