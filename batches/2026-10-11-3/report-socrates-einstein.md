# Program 2026-10-11-3, stage `socrates-einstein`: end-stage report

Plan `batches/p3-socrates-einstein/PLAN.md`, 7 units. Stage started 2026-10-12T23:43Z and ended without running a unit:
all 7 units superseded by stage `socrates-einstein-2` (re-plan landed 2026-10-13).

## Units

All seven (RS-MV3HHV8ZFTH5, EN-MV3GIZSVRK3O, NF-MV3HDH37V1T5, NF-MV3HDH7EKTWV, NF-MV3GIZXE2PNQ, NF-MV3GJ06DWUC9,
NF-MV3GJ01WXBJB) `unit-superseded` by `socrates-einstein-2`. No pull requests, merges or CI.

## Why

Run 2026-10-11-3-socrates-einstein-0-1 was refused at start: `plan-invalid: program task claims: EN-MV3GIZSVRK3O:
EN-MV3G8R5VERFG TODO: outside the plan`. EN-MV3G8R5VERFG had left stage `docs-seedling` as a drop while routed; its
blocker landed (#212) and its route was cleared (#217), but no plan held it. Units 2-7 depend on it.

Re-plan attempt (run-fault, cycle 1 of 2 for logical stage socrates-einstein): the first landing (#242) edited this
stage's plan, and `program rebase` refused it (a stage with `stage-start` is frozen). The second (#243) restored this
plan and inserted `socrates-einstein-2` (`replaces: socrates-einstein`) with the same units plus EN-MV3G8R5VERFG as
unit 2. Rebase landed: `replan` landed, supersedes {socrates-einstein: socrates-einstein-2}.

## Tasks, cost, metrics

- Closed, routed, transferred: none. Found: none.
- Cost: no runs; the boundary sessions are program-level. Appetite USD 60 moves to `socrates-einstein-2` (USD 68).
- Plan churn: 1 attempt, landed. Surface checks: none (no run executed).

## Decisions and rejected alternatives

- Insert a replacing stage rather than run unit 1 alone (rejected: loses six units; the claims check refuses
  non-DONE drops anyway) or regenerate the remaining program (rejected: the critical path is otherwise unchanged).
- Lesson: at a boundary, check the next stage's dependencies against the backlog before logging `stage-start`; a
  stage it names becomes frozen, so a re-plan after that must insert a replacing stage.

## Open risks

- EN-MV3IAG6AWQ82, NF-MV3IAFK5FX90 and EN-MV3IAFOHJG2B (left by `ops-surfaces`) remain outside every plan.
- Logical stage socrates-einstein has one re-plan attempt left.

## Next

Stage `socrates-einstein-2` (`batches/p3-socrates-einstein-2/PLAN.md`, 8 units).
