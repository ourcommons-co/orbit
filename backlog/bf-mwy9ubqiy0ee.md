---
id: BF-MWY9UBQIY0EE
title: Let a task's canonical domain tags widen the design-map record check, as they already widen its brief
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With --task naming a docs task tagged architecture-and-boundaries, orbit design-map check-pr accepts an applied design entry in that domain; with no tag, a different domain's tag or non-domain tags it still refuses it as outside required domains; and a tag does not make the Design map section mandatory. The named test 'CLI: a task's canonical domain tags widen the required domains, as they widen its brief' in tests/design-map-check-pr.test.mjs fails on the parent commit (the tagged case exits 1) and passes after the fix."
    check:
      command: node --test tests/design-map-check-pr.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The existing test 'empty required domains allow project history but reject applied design guidance' is unedited and passes: an untagged task, and a record with no task, keep the narrower check."
    check:
      command: "grep -q \"^test('empty required domains allow project history but reject applied design guidance'\" tests/design-map-check-pr.test.mjs && node --test tests/design-map-check-pr.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "docs/DESIGN-MAP.md's C2 paragraph says --task reads the canonical domain tags, that a tag widens what may be applied without making the record mandatory, and that study domains are not widened; docs/REVIEW.md's review boundary says the same; changelog.d/bf-mwy9ubqiy0ee.md says what the next orbit update changes."
    check:
      command: "grep -q 'canonical domain tags (case-insensitive) from task front matter' docs/DESIGN-MAP.md && grep -q 'routed domains plus its canonical domain tags' docs/REVIEW.md && test -f changelog.d/bf-mwy9ubqiy0ee.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes; the final pull request's ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/design_map_check_pr.mjs }
    - { kind: path, ref: lib/design-map-routing.mjs }
    - { kind: path, ref: lib/design-map-brief.mjs }
    - { kind: path, ref: lib/design-map-pr.mjs }
  outputs:
    - { kind: path, ref: ops/design_map_check_pr.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/design-map-check-pr.test.mjs, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/DESIGN-MAP.md, ac: [AC3] }
  effects:
    writes: [ops/design_map_check_pr.mjs, tests/design-map-check-pr.test.mjs, docs/DESIGN-MAP.md, docs/REVIEW.md, changelog.d/bf-mwy9ubqiy0ee.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 26.018166, session: a616796d-68dc-4876-be85-849c694a87ce, usage: { input: 174, cache_creation: 656174, cache_read: 16941990, output: 91222 }, context_pct: 27.4 }
---

## What is wrong, and why it matters

`orbit design-map check-pr --task <file>` (step C2 in docs/DESIGN-MAP.md, run before a pull request is published)
checks each `applied` design-map entry against the task's required domains. It computes them as
`routeDomains(task, routing).required` (`ops/design_map_check_pr.mjs:60` before this fix), which ignores the task's
`tags:`. The task's brief computes its domains with `taskDomains(task, routing)` (`lib/design-map-brief.mjs:86`),
which adds the task's canonical domain tags (`lib/design-map-routing.mjs:30`). The bugfix kind's own procedure says
to query "this task's kind/type and explicit tags" (templates/kinds/bugfix.md, How step 4). So the brief told an
agent to consult a domain, and the check refused what it applied there.

For a docs or research task, which routes no domain (`lib/design-map-routing.mjs:10`), the checker refuses any
applied design entry at all. That stalled DO-MWXCHUS4B5SB on 2026-11-26: its headless run
(`.orbit/dispatch/do-mwxchus4b5sb-20261126T115800Z-8a63`) wrote its plan but could not publish it, because C2
refused MSEC-S002-GOALS_WITH_SUCCESS_CRITERIA (ai-engineering-and-agents) and SDAE-14-DEPENDENCY_TEST_QUESTION
(process-and-delivery), which the task told it to apply. It routed itself to the operator.

Operator decision (2026-11-27): Fix the checker first: let check-pr honour a task's explicit canonical domain tags, as its brief does, then tag the review task with the domains it applies and resume it.

## Cause and fix

Cause: the check and the brief compute a task's domains with two different functions. Fix: the check uses
`taskDomains`, the brief's set. The narrower behaviour stays where it was meant: an untagged task, a record with no
`--task`, and a study's frozen domains (a study comment still overrides the task) check exactly as before, and
`Domains:` in the body still grants nothing. A tag widens what may be applied; it does not make the record mandatory,
since only a study's arm B does (`lib/design-map-pr.mjs:65`).

Siblings searched: `routeDomains(...).required` is also read at `lib/design-map-brief.mjs:163` to decide whether a
brief carries the consultation procedure at all, which is a separate gate (required consultation) and is left as is.

## Checks

AC1 fails on the parent commit: the tagged case exits 1 with "applied code GEN-5-ONE_JUDGE is outside required
domains (architecture-and-boundaries)". AC2 and AC3 are preservation and documentation checks and pass with the fix
in place; AC2 also passes before it, by design (it proves the old behaviour is kept). The suite criterion is met by
the pull request's ci-ok run.
