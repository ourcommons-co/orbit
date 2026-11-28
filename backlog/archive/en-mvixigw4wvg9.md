---
id: EN-MVIXIGW4WVG9
title: Chain launch records the brief blob hashes on agent-launched and a report groups unit outcomes by brief version
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The `agent-launched` event carries `briefs: {agent: <git blob sha>, unit: <sha>, supervisor: <sha>}` for the brief files the agent was launched with, and `unit-end` records are joinable to it by run and unit. A test over the run fixtures proves the hashes are the blobs of the files at the launch commit and that a changed brief changes the hash."
    check:
      command: node --test tests/chain-launch.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit chain briefs-report [--since <date>]` groups accepted and stopped units by brief hash set and prints, per version, the unit count, median `ci_attempts`, median `cost_usd`, stops and routes, with the units listed, so two versions can be compared pairwise; a test over fixture records proves the grouping and the medians."
    check:
      command: node --test tests/chain-turnaround.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md documents the `briefs` field and the report, and AGENTS.md's making-a-change steps say a pull request changes one brief section at a time so the report can attribute an outcome."
    check:
      command: "grep -q 'briefs-report' docs/BATCH.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-program-runtime-0-1, unit: 8, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 646, cycle_minutes: 47, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Briefs are versioned in git and structurally tested, and a brief change reaches the next launched agent at once, but no record ties a unit's outcome to the brief text it ran under, so a brief change cannot be judged or reverted on evidence. The agent-engineering sources reviewed in docs/research/agent-coding-lessons.md (2.3, 7.5) call unmeasured prompt iteration superstition and give the discipline: one variable per change, every version tagged, pairwise comparison of outcomes rather than absolute rates. Orbit already records the outcomes (`unit-end`, task actuals, `chain/turnaround.mjs`); the missing piece is the version key on the launch event and a report that groups by it.

Tests that prove it: tests/chain-launch.test.mjs for the hashes on the event; tests/chain-turnaround.test.mjs (or a sibling) for the grouping and medians over fixture records.

Agent decision (2026-10-22, yolo): git blob hashes of the brief files, not a version number in the brief. Why: nothing to maintain by hand, and a blob hash identifies the exact text. Alternatives: a `version:` line in each brief (rejected: forgotten edits produce two texts with one version); canary brief paths in plans (rejected: medium cost, and the per-version report must exist before a canary can be compared).
