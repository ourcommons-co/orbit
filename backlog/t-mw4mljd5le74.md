---
id: T-MW4MLJD5LE74
title: "Changelog fragments: each pull request adds changelog.d/<task>.md instead of editing CHANGELOG.md"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: A fragment file under changelog.d/ is compiled into CHANGELOG.md [Unreleased] by a release step; backlog lint or a scanner fails a PR that edits CHANGELOG.md [Unreleased] directly while fragments exist.
    check:
      command: test -f tests/changelog-fragments.test.mjs && node --test tests/changelog-fragments.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: AGENTS.md step 2 says to add a fragment under changelog.d/.
    check:
      command: grep -q 'changelog.d/' AGENTS.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.835223, session: 144fa3aa-2551-4983-a19a-89e4fdd87ea4, usage: { input: 40, cache_creation: 108924, cache_read: 1742657, output: 30757 }, context_pct: 12.1 }
---

**Why.** CHANGELOG.md appears in 11% of merged PRs and in most catch-up merges (options report hub-file table);
every task in these two initiatives adds a CHANGELOG line, so without fragments they conflict with each other.
§4 (barrier files) of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** `changelog.d/<task-id>.md` (one bullet), a compile step (`orbit changelog compile` or a script the version-tag
job runs) that folds fragments into `[Unreleased]` and deletes them, and a check that refuses direct edits to
`[Unreleased]` once the folder exists. Migrate nothing already in `[Unreleased]`.

Agent decision (2026-11-06, yolo): the release step is `orbit changelog compile`, run by hand and landed through a pull request. Why: Orbit has no version-tag job to host it, and the task offers the command as its first form. Alternatives: add a version-tag workflow (rejected: Orbit cuts no versions, so it would never fire); a scheduled workflow that commits to main (rejected: main refuses direct pushes and it adds a standing job nobody asked for).
