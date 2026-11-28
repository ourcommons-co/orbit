---
id: BF-MUWLBBYZC3ZA
title: Filter the yolo report's merged PRs by the exact since time, not its day
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: In tests/yolo-report.test.mjs, mergedPrs with a stubbed gh that returns a PR merged hours before since (same calendar day) and one after keeps only the later one; the test fails on the code before the fix.
    check:
      command: node --test tests/yolo-report.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

orbit yolo report asks gh for merged:>=<YYYY-MM-DD> (lib/yolo-report.mjs mergedPrs), so a --since 1d report lists every PR merged on the cutoff's calendar day, hours before the cutoff (seen 2026-10-06: PR #1, merged 2026-10-05T04:08Z, in a report since 2026-10-05T11:22Z). Keep the gh search as the coarse filter and drop rows whose mergedAt is before since.

Agent decision (2026-10-07, yolo): a row whose mergedAt is missing or unparseable makes mergedPrs throw, naming the PR. Why: a silent keep would reintroduce the bug for that row and a silent drop would hide a PR from the report; the bugfix kind asks for a failure mode that refuses rather than carries on. Alternatives: keep such rows (old behaviour), drop them quietly.

