---
id: T-MVQLMIA31EJQ
title: Project-history intake refuses archived tasks with dotted IDs such as D.100
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named test in tests/design-map-project.test.mjs adds an archived task whose front matter ID is `D.100` to the intake fixture and asserts that `orbit design-map segment --class project` succeeds and records the identity `task:D.100` beside `task:BF-123`; it also asserts `projectIdentityFaults` accepts `D.100`, `BF-123` and `T-MVQLMIA31EJQ` and still refuses `d.100`, `D..100`, `D.`, `.100`, `D-1.2` and `D 100`. It fails on the parent commit with `invalid project source identity` and passes with the fix."
    check:
      command: node --test tests/design-map-project.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The final PR head passes ci-ok with run ID, head SHA and result recorded in the PR body.
    check:
      command: npm test
      expected_exit: 0
---

Found during NF-MVPWU8SQ5NVB phase 5 (2026-10-27): `orbit design-map segment --class project` over the product
repository stopped with `design-map: invalid project source identity` and wrote nothing. That repository's archive
holds 1,152 tasks, 282 of them with IDs from an earlier numbering: a type letter, a dot and a number (`D.100`,
`B.41`, `G.3`). Orbit's own backlog lint accepts those files; only the intake refused them.

## Cause and fix

Red before the fix: the AC1 test failed with `design-map: invalid project source identity`. `projectIdentityFaults`
(ops/design_map_project.mjs) required a task identity to match `^task:[A-Z][A-Z0-9]*-[A-Z0-9]+$`, so one dotted ID
anywhere in the archive refused the whole snapshot. No other code assumes the dash: source files and entry codes are
named by a hash of the identity, and duplicate identities are refused separately.

Fix: the separator may be `-` or `.` (`^task:[A-Z][A-Z0-9]*[-.][A-Z0-9]+$`); everything else about the shape holds.
Green after it, with the affected files (backlog-lint, design-map-project, review-inventory, static-safety) at 102 of
102. Live check with the dev copy's own command, into a scratch folder: the product repository's history now
segments into 3,206 segments (1,154 tasks, 1,640 pull requests, 92 research notes, 320 memory topics).

Sibling search: `task:` identities are built and checked only in ops/design_map_project.mjs; refresh compares them as
opaque strings.
