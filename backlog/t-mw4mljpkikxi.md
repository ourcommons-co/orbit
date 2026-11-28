---
id: T-MW4MLJPKIKXI
title: "Move macOS off pull requests: a Darwin subset on main and landing trees, the full macOS suite twice a day"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW4MLJLORRO9
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: MACOS_ON_PR is false; a `test-macos-subset` job runs the files listed in tests/fixtures/darwin-tests.json on pushes to main and land/**; a `test-macos-full` job runs on a twice-daily schedule and workflow_dispatch and is skipped when main's tip already has a green full macOS run; ci-ok's rules match. Pinned by parsing the workflow.
    check:
      command: test -f tests/ci-macos-placement.test.mjs && node --test tests/ci-macos-placement.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/REVIEW.md names the Darwin subset list, how a file joins it, and the schedule.
    check:
      command: grep -q 'darwin-tests.json' docs/REVIEW.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.609896, session: 7a832adf-a62a-467a-a3da-badba20471c1, usage: { input: 48, cache_creation: 203461, cache_read: 3752678, output: 61574 }, context_pct: 21.8 }
---

**Why.** macOS is 74% of Orbit's Actions dollars. In the report's replay 14 of 120 red PR runs were macOS-only,
mostly PTY and timing tests (`ops-ui` 6, `refresh-check-timeout` 3), not Darwin logic; October's audit found 8 macOS-only
failures in 253 macOS jobs, six of them timing. The plan is Enterprise Cloud (50 concurrent macOS jobs), so this is a
dollar change, not a capacity one. Levers 2 and 5 of the report; §4 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** `MACOS_ON_PR: 'false'` (the switch exists, `test.yml` ~L312). Seed `tests/fixtures/darwin-tests.json` with the
Darwin-sensitive files: Seatbelt confinement, the AppleScript deck, BSD process tools, `install.sh`, the zsh layer, and the
timing tests the replay names (`ops-ui`, `refresh-check-timeout`). `test-macos-subset` (≈3 min) on `push: main` and
`push: land/**`; `test-macos-full` on `schedule` (two crons, about 12 h apart) and `workflow_dispatch`, skipped when the
tip has not changed since the last green full run. A failure in the scheduled run that is outside the list is the signal
to add the file: say so in docs/REVIEW.md. CHANGELOG line.

**Writes.** `.github/workflows/test.yml`, `tests/fixtures/darwin-tests.json`, `tests/ci-macos-placement.test.mjs`,
`docs/REVIEW.md`, CHANGELOG. **Depends on** the pre-screen task (same workflow file).

## Agent decisions

Agent decision (2026-11-06, yolo): the reader takes `test-macos-subset` or `test-macos` as a main run's macOS evidence, and a tested-tree proof keeps requiring `test-macos`. Why: without this the green-base gate never goes green, and a subset must not stand in for the full run a proof means. Alternatives: rename `REQUIRED_JOBS` to the subset (rejected: a project still on `test-macos` loses its verdict); drop macOS from the reader (rejected: removes the required platform evidence).
Agent decision (2026-11-06, yolo): no compatibility job for readers older than this change; a machine's reader says `unknown` on Orbit's `main` until its `orbit update`. Why: `unknown` stops safely with a stated reason, the drain does not read it, and the fix is the operator's usual update. Alternatives: display the subset as `test-macos` (rejected: old and new evidence become indistinguishable); a one-step shim job named `test-macos` (rejected: a job claiming a suite it did not run).
Agent decision (2026-11-06, yolo): a merge group runs the subset, and the scheduled skip also applies to `workflow_dispatch`. Why: a merge group is a landing tree and today requires macOS, and the criterion names no exception for a request; re-running the job forces a run. Alternatives: the full suite in a merge group (rejected: the dollars this task removes); a `force` input on dispatch (rejected: more surface than a job re-run).
