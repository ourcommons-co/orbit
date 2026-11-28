---
id: BF-MVLD6IKXOC7C
title: Program first-pass metrics attribute test-failure to the failed unit instead of its restart position
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-program-runtime-0-1, unit: 4 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a three-unit lane whose run last started unit 2, ended units 1 and 2 with one CI attempt each and successful unit-accepted records, then logged test-failure with first_unit 3, both program and stage metrics report accepted_units 2 and first_pass_share 0.5 instead of 1. A named test beside the existing status metrics case fails on the parent code and passes after the fix."
    check:
      command: node --test tests/program-state.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Named cases prove a test-failure still excludes the failed plan unit when first_unit equals that unit, a failure from another stage or lane leaves these metrics unchanged, and a healthy lane keeps its existing share. Preserve the metric's existing treatment of earlier failed attempts of the same plan unit across member runs."
    check:
      command: node --test tests/program-state.test.mjs tests/program.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17b7a-31e6-72f3-b2d6-6d481e246045, usage: { input: 58962, cache_read: 1274240, output: 10045 } }
---

chain/program-model.mjs:312 computes first_pass_share by matching test-failure health on stage, lane and
first_unit. That last field names the lane's next open position, so a health line about a run that stopped at
unit 2 can name restart position 3. Unit 2 then still counts as first pass. T-MVICZO3ZWZCK corrects committed
task actuals independently; this task is the remaining program/stage metrics sibling.

Reproduced during unit 4 of run 2026-10-23-1-program-runtime-0-1 using the real program model and
tests/helpers/program-test-fixture.mjs: extend context()'s stage-0 lane to three units; run(c, { ends:
[{ci_attempts:1}, {ci_attempts:1}], reason:'test-failure' }); add unit-start 1 and 2, successful
unit-accepted records for both, and health { run_id: r.run_id, stage:'stage-0', lane:0,
code:'test-failure', response:'retry', first_unit:3 }. evaluate(c).metrics.program prints
{ accepted_units: 2, first_pass_share: 1 }; expected share is 0.5. The analogous real log mapping is program
2026-10-20-1 log.jsonl:31 (restart 3) and run 2026-10-20-1-fixtures-0-1 log.jsonl:20/:30 (last start/stop 2).

Investigate metrics() and laneState() before choosing a mapping: program metrics aggregate plan units across
attempts, so blindly copying actualsOf's run-scoped predicate would change that separate contract. Add the
smallest named failing case beside "status metrics include cycle time, first pass, retry, route outcomes,
churn and usage coverage", then correct only the attribution and retain isolation tests. No report rewrite.

Program mint slot: 10. Found work does not block any criterion of this run's remaining tasks.

## Investigation

Reproduced on parent `6f2c8ed69fac2614c9846070a908f895753acf71`, before any production edit:
`node --test --test-name-pattern='status metrics attribute test-failure to the last started unit instead of the restart position' tests/program-state.test.mjs`
exited 1. Both program and stage reported `{ accepted_units: 2, first_pass_share: 1 }`,
where the named regression expects `{ accepted_units: 2, first_pass_share: 0.5 }`.

Root-cause hypothesis (before the fix): `metrics()` at `chain/program-model.mjs:312` mistakes
health's restart `first_unit` for the failed plan unit. `laneState()` at lines 157–166 aggregates
ends across member runs and selects the next open position; lines 190–199 reconstruct that
position for health. The health event's referenced run last started unit 2, but the predicate
matches position 3. Resolving the failed unit from that run's last `unit-start`, with the
existing `first_unit` as a fallback when start evidence is absent, should fix attribution while
retaining stage/lane isolation and failures from earlier member runs of the same plan unit.
Confirmation: the regression becomes 0.5 for both scopes, a later healthy restart unit stays
first pass, and earlier failures still exclude a subsequently accepted plan unit. Refutation:
those checks fail or the health producer identifies a different failed unit.

Confirmed: the regression and nine companion cases pass after resolving each test-failure to
the referenced run's last started unit, falling back to its recorded health position only
when that run/start evidence is absent. Stage and lane remain part of the plan-unit identity;
the accepted attempt's run id does not constrain earlier failures. The healthy restart unit
is not charged with the failed unit's episode. `docs/PROGRAM.md` section 11 defines the same
accepted-plan-unit metric. The report consumers need no changes.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations

Queries (project first, then one per routed domain; each used `--hybrid --rerank` and the
assigned `ORBIT_DESIGN_MAP_SESSION`):
- project: "What broke when program first_pass_share metrics used health first_unit and laneState across member runs?"
- testing-and-verification: "Prefer a named failing regression and isolation cases when correcting program first-pass failure attribution across member runs"
- code-design-and-refactoring: "Prefer resolving failure identity from the referenced run over reusing restart position when preserving plan-unit aggregation across attempts"
- reliability-and-operations: "Prefer recorded execution evidence with a legacy fallback when attributing health failures to plan units"

Unavailable: all four searches exited 1 because the configured embedding Python executable
was missing. No results were returned and no entries were read; no rephrased queries were run.

## Agent decisions

Agent decision (2026-10-27, yolo): Prefer the failed run's last unit-start, with first_unit as a missing-evidence fallback, while retaining stage/lane plan-unit aggregation. Why: execution evidence identifies the failed unit and preserves the existing metric contract. Alternatives: copy the run-scoped actualsOf predicate (rejected: loses earlier failures across member runs); match both last-started and restart positions (rejected: also penalizes a later healthy restart unit).

## Found work

Searched first-pass consumers and nearby health predicates in `chain/` and `ops/`.
The actuals sibling is already covered by T-MVICZO3ZWZCK and has a distinct run-scoped contract;
program record/watch only format the computed share, and lane retry logic intentionally uses
the restart position. No additional actionable sibling found; no task minted.

Lesson: none (the invariant is covered by the regression tests).

## Local validation

- AC1: `node --test tests/program-state.test.mjs` exited 0 (165 passed).
- AC2: `node --test tests/program-state.test.mjs tests/program.test.mjs` exited 0 (277 passed).
- AC3: pending the final PR head's required `ci-ok`; `npm test` was not run locally,
  as required by AGENTS.md. Proposed task closure is conditional on that CI result and merge.
