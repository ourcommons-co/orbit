# Design-map consultation implementation plan

> Execute inline with superpowers:executing-plans; keep the three brief changes in separate pull requests.

**Goal:** Put bounded, project-first retrieval in the task procedure and expose it through the existing study.

**Architecture:** Share consultation rendering beside the map pointer. Freeze `snippet` or `consultation` in the
existing study manifest; assignment, enrolment, launch and isolation remain the sole study path. Consultation
studies may freeze a project-map snapshot as well as the existing design training snapshot.

**Tech stack:** Existing Node ESM modules and fixture-based node:test tests, no new dependencies.

**Spec:** backlog/archive/en-mvnhycnsjokr.md and docs/research/design-map-consultation.md, placement S1.

## Constraints and review focus

- Project decisions and incidents first, routed design domains second; two gets per domain, four total.
- No fitting rows means record queries and `none found`, without rephrasing. Docs consultation stays optional.
- Legacy studies retain snippet behavior; consultation never injects entry text. Control cannot read either map.
- Missing ordinary maps report once; malformed or changed study inputs refuse before launching.
- Do not run the full suite locally; each PR's final ci-ok supplies suite evidence.

## 1. Task procedure and study exposure (PR 1)

- [x] Add named renderer tests for timing, routing, limits, stop rule, optional docs and PR records in
  tests/design-map-brief.test.mjs; scratch CLI tests assert printed briefs.
- [x] Extend tests/design-map-study.test.mjs with consultation preparation, both launched arms, immutable
  project snapshot, invalid exposure and legacy compatibility. Observe failures before implementation.
- [x] Extend lib/design-map-brief.mjs and ops/task_brief.mjs; extend ops/design_map_study.mjs without another
  enrolment switch. Record consultation hashes beside legacy snippet records.
- [x] Update docs/DESIGN-MAP.md Deployment layers and study usage; mark AC1 after targeted checks pass.
- [ ] Run affected tests, review, commit, publish and merge PR 1 under YOLO.

## 2. Bugfix How section (PR 2)

- [x] Pin the consultation step after hypothesis and before fix in tests/templates.test.mjs, then update only
  the How section in templates/kinds/bugfix.md, retaining optional/isolated study gating.
- [ ] Run criterion and affected tests; review, commit, publish and merge PR 2.

## 3. BATCH How to do one (PR 3)

- [x] Pin consultation before the approach in tests/batch-briefs.test.mjs, including study isolation.
- [x] Update only How to do one in chain/briefs/BACKLOG-UNIT.md to give ordinary units the same bounded recipe
  through task_brief.mjs --design-map; existing run/unit context reads enrolment, so control and excluded units
  get no fallback, and treatment reuses its frozen exposure.
- [ ] Run both non-suite AC checks and affected tests; mark AC2 and propose task closure with AC3 pending CI.
- [ ] Review, commit, publish and merge PR 3; record each final head's CI evidence in its PR body.

Implementation is reviewed. PR 1: #717; the bugfix change is committed separately on its own branch.
Final publication, CI evidence and merge outcomes live in the three PR bodies, not evidence-only commits.
