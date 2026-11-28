---
id: EN-MVIXIGN5E16S
title: Agent brief's CI failure path reproduces locally first, tags the fix-round layer, routes a premise diagnosis and stops a repeated diagnosis
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "chain/briefs/AGENT.md's CI failure path says: before changing anything, run the failing test file locally with the shard's environment from the log; if it fails, trace it to a file:line and say so in the CI attempts line; if it passes locally, change no code, name the cause `flaky retry` or `environment` with the evidence, re-run once and stop with `test-failure` if it fails again. The CI attempts cause vocabulary gains `fix round (code|test|env|premise)`; a `premise` diagnosis routes `product` at once instead of a second round; a second fix round states what changed in the diagnosis, and an unchanged diagnosis stops now. The brief test pins each sentence and the evidence collector still reads the first two words of the cause."
    check:
      command: "grep -q 'fix round (code|test|env|premise)' chain/briefs/AGENT.md && grep -q 'diagnosis' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/BATCH.md's CI attempts and reversal-rule sections describe the layered cause and say the series now splits fix rounds by layer."
    check:
      command: "grep -q 'premise' docs/BATCH.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-briefs-tooling-0-1, unit: 6, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 661, cycle_minutes: 20, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

The agent brief's failure path is "read the log, fix it, push, watch again; after two failed rounds stop", with no local reproduction and no requirement that the second round differ from the first. The sources reviewed in docs/research/agent-coding-lessons.md (5.1, 5.2, 7.3) give the procedure and the evidence: reproduce before fixing (the LDB result came from feeding the failing run's state, not the error message), classify the failure layer first because a misread instruction is not a coding issue, and mutate the approach or stop because a retry with the same diagnosis is futile and reflection degrades past one or two rounds. Each automatic re-entry costs a full CI run, so a round spent on an unchanged diagnosis is the most expensive kind of wasted turn.

Tests that prove it: tests/batch-briefs.test.mjs pins the sentences; the acceptance-evidence collector's cause parsing has a test for the layered form.

Agent decision (2026-10-22, yolo): layer tags inside the existing `fix round` cause rather than a new field. Why: the evidence collector and the reversal-rule series keep working on the first two words. Alternatives: a separate `layer:` field in the CI attempts line (rejected: a second parser); leave classification to the stop code (rejected: that is after the round is spent).

Agent decision (2026-10-24, yolo): record a no-code environment diagnosis as `flaky retry (environment: <evidence>)` in CI attempts. Why: the existing collector recognizes the canonical prefix and the evidence still names the environment cause. Alternatives: add a standalone `environment` parser cause (rejected: a runtime change is outside this docs task); leave an unrecognized standalone cause (rejected: the collector would lose the stated retry classification).
