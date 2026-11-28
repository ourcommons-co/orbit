---
id: T-MVKXJZQ2138Y
title: orbit test affected misses tests/batch-briefs.test.mjs for a standing grant change
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-affected-fixtures-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A CLI fixture diff touching only batches/STANDING-GRANT.md selects tests/batch-briefs.test.mjs, whose standing-grant test reads the configured file; the named regression fails before the fix and passes afterwards, while an unrelated diff still omits batch-briefs."
    check:
      command: node --test tests/test-affected.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-affected-loop-0-1, unit: 1, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 818, cost_usd: 4.22, cycle_minutes: 27, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Sibling found during BF-MVK4JI81658D: `tests/batch-briefs.test.mjs:115-119` reads `config.chain.standingGrant.file` and matches its terms, which `.orbit/config.json` names as `batches/STANDING-GRANT.md`. Neither the main coverage map nor any extra map has a row for that grant. The exact-path lookup at `ops/test_affected.mjs:40-42` consequently omits batch-briefs for a standing-grant-only change. The program-grant/config fix does not cover edits to the standing grant itself.

Reproduction: load `tests/fixtures/review-coverage.json` and `extraMaps(process.cwd())`, then call `selectAffected(['batches/STANDING-GRANT.md'], coverage, null, extras)` from `ops/test_affected.mjs`; its tests list is empty. Check the configured file and reader above before fixing, then add a dedicated extra-map row using the existing directory pattern.

Tests that prove it: add a named standing-grant-only CLI fixture diff to `tests/test-affected.test.mjs`, run it against the parent first and observe the missing batch-briefs assertion, then confirm it passes with the row. Preserve the unrelated-input negative case and the selector's existing missing-test/malformed-map failures in `tests/ops-test-affected.test.mjs`. Run those files, `tests/batch-briefs.test.mjs`, `tests/review-inventory.test.mjs`, affected selection, scan and backlog lint. Final PR ci-ok supplies suite-green evidence under the unit brief.

## Cause (confirmed, 2026-10-28)

The reproduction holds: `selectAffected(['batches/STANDING-GRANT.md'], coverage, null, extraMaps(root))` returned
`{"tests":[],"unmapped":[]}`. Both readers take the grant's path from `.orbit/config.json`
(`config.chain.standingGrant.file`, `batches/STANDING-GRANT.md`): `tests/batch-briefs.test.mjs:135-140` matches its
terms, and `tests/program-pm-practice.test.mjs:42-44` matches its wording. No map row named the file, and `batches/` is
outside the runtime roots, so nothing was reported unmapped either. With the named regression
`CLI selects batch-briefs for a batches/STANDING-GRANT.md-only standing grant change` committed alone at 0aacf228,
`node --test tests/test-affected.test.mjs` failed it with `tests/batch-briefs.test.mjs: []`; the other three cases,
including the unrelated-change negative, passed. The new `tests/fixtures/review-coverage-extra/standing-grant.json`
maps the grant to both readers, plus a row for itself; all four cases pass with it. A mapping change read from each
worktree, so it acts on merge without `orbit update`.

Agent decision (2026-10-28, yolo): map batches/STANDING-GRANT.md to tests/program-pm-practice.test.mjs as well as tests/batch-briefs.test.mjs. Why: it also reads the configured grant's text, and a reader left unselected is this task's bug. Alternatives: batch-briefs only, as the title says (rejected: a wording edit could break program-pm-practice with no local run); adding the row to program-grant-batch-briefs.json (rejected: the directory's pattern is one small file per change, so concurrent pull requests do not conflict).
