---
id: EN-MVIXIGRMYLHT
title: Backlog lint can run each non-suite criterion check before the work exists and warn when it already passes
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`backlog_cli.mjs lint --run-checks [<id>]` runs each open task's criterion checks whose command is not the suite (`npm test`, `orbit test`) on the current tree, with a timeout, and prints `check already passes: <id> <AC>` for every check that exits as expected before the work exists; the exit code stays 0 unless `--strict` is given. Over a fixture backlog with one check that already passes, one that fails and one suite check, a test proves the warning, the skip and the strict exit."
    check:
      command: node --test tests/backlog-lint.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md's built-in backlog section documents `lint --run-checks`, and the orbit-mint skill's last step tells the minter to run it and either fix the check or record in the task why it already passes (a docs criterion that greps a line already present is a real case)."
    check:
      command: "grep -q 'run-checks' docs/CONFIG.md && grep -q 'run-checks' plugin/skills/orbit-mint/SKILL.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-briefs-tooling-0-1, unit: 1, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 655, cycle_minutes: 32, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

A criterion's check is the oracle the agent did not write, and the kind templates name "a command that passes whether or not the feature exists" as the bad case, but nothing detects it: `lint` checks shape, not strength, so a check that already passes on the parent tree is only found when acceptance evidence re-runs it after the fact. The testing sources reviewed in docs/research/agent-coding-lessons.md (3.5) make the point that automation can only enforce an expectation someone else stated; a check that cannot fail states nothing. Running the non-suite checks at mint time, before the work exists, is the cheapest strength test there is.

Tests that prove it: tests/backlog-lint.test.mjs over a fixture backlog with a passing, a failing and a suite check, asserting the warning lines, the skip and the `--strict` exit.

Agent decision (2026-10-22, yolo): a warning by default, a nonzero exit only with `--strict`. Why: some checks legitimately pass early (a docs grep for a line already present) and the minter records why. Alternatives: refuse to mint a task with a passing check (rejected: blocks real cases); run the checks in CI only (rejected: that is acceptance evidence, which already exists and runs after the work).
