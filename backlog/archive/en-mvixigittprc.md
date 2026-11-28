---
id: EN-MVIXIGITTPRC
title: Feature template and unit brief carry the red-commit rule, a failure-mode test, assertions through the named surface and one named test per rule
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
    text: "templates/kinds/feature.md's 'Tests that prove it' says: a failure mode, not only the happy path, naming the feature's own boundary (the malformed input, missing file or failed subprocess it will meet) and asserting it refuses or reports; assert the outcome the criterion states (printed JSON, exit code, the file written), never a private field, a stub's call count or that a row merely exists, with a stub standing in for a process boundary and never for the module under test; one named test per criterion rule, and no case that proves nothing a named case already proves. tests/batch-briefs.test.mjs or tests/operator-docs.test.mjs pins each sentence."
    check:
      command: "grep -q 'happy path' templates/kinds/feature.md && grep -q 'process boundary' templates/kinds/feature.md && grep -q 'one named test' templates/kinds/feature.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "chain/briefs/BACKLOG-UNIT.md step 3 says to commit the test before the implementation, run it at that commit and paste its failing output under the criterion in the pull request body, and to start a new test file as a copy of the nearest existing one in tests/ using the fixture helper the kind template names; step 2 gives the approach note a fixed shape written before the first edit: files to change, files not to change, tests to add, assumptions to verify with the command that verifies each. The brief test pins both."
    check:
      command: "grep -q 'failing output' chain/briefs/BACKLOG-UNIT.md && grep -q 'files not to change' chain/briefs/BACKLOG-UNIT.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-briefs-tooling-0-1, unit: 7, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 662, cycle_minutes: 16, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

The bugfix template already requires the regression test to run against the parent commit and a failure-mode case; the feature template says only that the test "would fail without the change" and names no failure path, and REVIEW.md's findings R6, R7, R8, R10 and R13 are all features that carried on after a failed read. The sources reviewed in docs/research/agent-coding-lessons.md (1.1, 2.4, 3.1, 3.2, 6.3, 8.1, 8.4) show the specific ways generated tests mislead: a stub that makes the next test pass unchanged, assertions on internals or on the stub, trivial existence checks, and suites that grow without proving anything new; and that a file-level plan written before the first edit is the cheapest review. These are template and brief lines, each pinned by the brief test, not generic advice (the critic study found generic directives add noise).

Tests that prove it: the brief and template tests grep each sentence; nothing else changes.

Agent decision (2026-10-22, yolo): template and brief sentences only; no CI tautology check yet. Why: the sentences are tiny and testable now; the CI step that checks out a PR's tests onto base is medium and is recorded in the lessons note for a later task. Alternatives: add the CI check first (rejected: a gate before the rule is written); leave feature.md as is and rely on review (rejected: the ledger shows the class recurring).
