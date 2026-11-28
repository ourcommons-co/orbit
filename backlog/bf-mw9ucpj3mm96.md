---
id: BF-MW9UCPJ3MM96
title: Keep reset provider limits visible and repair router fixture teardown
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: HOME keeps a provider visible after a cached window resets without a fresh percentage; measured usage without a limit stays distinct from missing usage. Gate-exception fixtures await their detached monitor before cleanup.
    check:
      command: node --test tests/ops-home.test.mjs tests/router-gate-exceptions.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: Final-head ci-ok passes with run and head recorded in the PR body; local suite-green remains pending.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1be4f-74a7-7781-9eb1-8e2e759afd1a, usage: { input: 1071822, cache_read: 121243776, output: 265847 }, context_pct: 93.5 }
---

HOME hid Claude when its cached window reset and account refreshes were refused. The provider display release was blocked by a detached headless fixture monitor writing into its temporary HOME during teardown.

Root-cause hypotheses recorded before the fix: HOME filters all nonnumeric percentage windows, so an expired Claude window becomes invisible. The gate-exception headless helper returned before its monitor exited, unlike adjacent helpers; moving only the run directory did not protect its HOME.

Evidence: both new HOME cases failed on the prior implementation (reset/missing percentage and measured usage without a limit). Main run 42614202481 failed with ENOTEMPTY in router-site fixture cleanup after the headless named-gate case. The neighboring router-gates and router-launch-record helpers already await the monitor PID. The exception helper now follows that lifecycle and asserts successful stub completion before deleting anything. Focused reset/usage/headless checks pass, 4 tests.

Agent decision (2026-11-10, yolo): Show an explicit unavailable row and await the fixture monitor before cleanup. Why: preserve unknown usage honestly and remove the writer before deleting its files. Alternatives: carry the expired percentage forward (rejected: stale usage misleads after reset); add cleanup retries (rejected: hides the unowned writer race).

Sibling review: adjacent router-gates and router-launch-record helpers already wait for their monitor. No additional sibling change is needed.
