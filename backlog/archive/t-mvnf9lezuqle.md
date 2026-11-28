---
id: T-MVNF9LEZUQLE
title: "orbit test affected misses tests/design-map-dev.test.mjs for a change to ops/design_map.mjs"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-project-map-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "For a diff touching only ops/design_map.mjs, orbit test affected selects tests/design-map-dev.test.mjs as well as tests/design-map.test.mjs, through a row in tests/fixtures/review-coverage-extra/ (read from the worktree, so it acts from the merge). A named CLI case in tests/test-affected.test.mjs, 'design_map.mjs selects the dev-set test', fails before the row and passes after it; an unrelated diff still omits it."
    check:
      command: "grep -q 'design_map.mjs selects the dev-set test' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "tests/review-inventory.test.mjs's coverage rules (R16 and the extra-map readers) pass with the new row."
    check:
      command: "node --test tests/test-affected.test.mjs tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-affected-loop-0-1, unit: 3, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 820, cost_usd: 2.51, cycle_minutes: 22, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

tests/fixtures/review-coverage.json maps ops/design_map.mjs to tests/design-map.test.mjs only, although tests/design-map-dev.test.mjs imports it (line 8) and pins its digest. So the pinned-digest failure of project-map unit 2 (#686) surfaced only in CI. Add a review-coverage-extra row; the report's R7 (docs/research/test-reliability.md, 'Selection is measured, not declared') is the general rule. Related: T-MVNF9L6UL7WG, the digest rule itself.

Found at the project-map stage end of program 2026-10-23-1, from a deferred unit-end item, and minted under program slot 20.

Agent decision (2026-10-25, yolo): mint this as an agent-owned bugfix at the project-map stage end. Why: the unit could not mint (plan mint: none), and the item names a concrete failing rule or defect with its evidence. Alternatives: hold it as found-held for a brainstorm (rejected: the report already specifies it and the slots allow it); fold several rules into one task (rejected: each guard converts its own files and closes its own open rows).

## Cause

Confirmed in run 2026-10-27-1-affected-loop-0-1, unit 3. When this task was minted (64a3291c, 2026-10-25 17:07),
`ops/design_map.mjs` had only the exact rows that omit `tests/design-map-dev.test.mjs`. The row that selects it,
`"ops/design_map.mjs": "tests/design-map-dev.test.mjs"` in tests/fixtures/review-coverage-extra/design-map-routing.json,
landed afterwards in 1b1e18cc (2026-10-25 21:15, 'test(design-map): include search helpers in research fixture'). So
the row predates this unit's regression test, and the selector (ops/test_affected.mjs) needs no change. The named CLI
case 'CLI: design_map.mjs selects the dev-set test for an ops/design_map.mjs-only change' in
tests/test-affected.test.mjs copies Orbit's own maps into its fixture. With that one row removed it fails: the selection
lists tests/design-map.test.mjs and nine other tests but not tests/design-map-dev.test.mjs. With the row it
passes. 'CLI does not select the dev-set test for an unrelated change' is the negative control. The digest check for
ops/design_map.mjs is now provenance only (tests/design-map-dev.test.mjs:13, a diagnostic), but the test still imports
the module (line 8). Sibling, recorded as found work: docs/research/design-map-dev/evaluate.mjs:9-12, which the test
imports, also imports four other ops/design_map_*.mjs modules whose changes do not select the dev-set test.
