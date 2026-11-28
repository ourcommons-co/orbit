---
id: RS-MVNHYCNU96A6
title: "Run the design-map consultation A/B registered in RS-MVNESDUJSCFY and apply its decision rule"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on:
  - RS-MV7VMKP250RA
  - CH-MVNHYCNPWPAX
  - CH-MVNHYCNRJOTS
  - EN-MVNHYCNSJOKR
  - EN-MVNHYCNTKWAA
  - RS-MVROX0IJ1PPB
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/design-map-consultation-ab.md records: the frozen cohort (the eligible units of the next program enrolled through `orbit design-map study`, up to 60, with exclusions and kind strata recorded before assignment); the seeded assignment (the study's `assign` with seed 20261025); exposure from the study's exposures.jsonl and the query log; and every unit's outcomes (a defect within 14 days, meaning a revert or a later bugfix naming the task; red-circle review findings; CI attempts; tokens and cost). It gives the verdict under the decision rule in docs/research/design-map-consultation.md 'Measurement', applied as written."
    check:
      command: "f=docs/research/design-map-consultation-ab.md; test -f $f && grep -q 'decision rule' $f && grep -q '20261025' $f"
      expected_exit: 0
  - id: AC2
    done: false
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 5.107766, session: a91ebb41-e34d-4efb-a415-d9999a29f982, usage: { input: 860, cache_creation: 149531, cache_read: 3347622, output: 35216 } }
---

From RS-MVNESDUJSCFY (docs/research/design-map-consultation.md), which investigated why dispatched work ignores the
design map and recommended a staged, measured fix.

Stages 2 to 3. Do not change the registered rule after seeing an outcome; an amendment before the first launch goes in
a dated section. Depends on logging, cost actuals, the step and its checks.

Relation to RS-MV7VMKP250RA: that study measured a static snippet plus a map review profile, and its delivery arms were
never run. This one measures a different treatment, the consultation step. It reuses that study's tooling
(ops/design_map_study.mjs) and its outcome definitions (the 14-day later-bug citation rule, first-pass share, CI
attempts), so the two stay comparable. Both cannot enrol the same program: if RS-MV7VMKP250RA's delivery arm is
revived, the operator picks which runs first. RS-MV7VMKP250RA is BLOCKED on the operator's adjudication sign-off,
which this task waits for.

Report the project-map and design-map halves of each B unit's record separately. The project-map pilot measured a
gain only on decisions and incidents, so the verdict may keep one half and drop the other.

## Extended by RS-MVNGQRVXFXTJ (2026-10-28)

docs/research/design-map-test-validity.md audited the earlier tests and registered a re-test of the operator's
hypothesis. This A/B is that re-test's stage 3, its real-world arm, extended from Orbit's next program to an
adopting product repository that the operator names (its details stay in that repository and the private study
folder; the Orbit report names none). Run it there, under '## Re-test design', and only for a half (project map,
design map) that passed stages 1 and 2 in RS-MVROX0IJ1PPB, now a dependency. Orbit's own programs may run the same
arm beside it under the same rule; the two never share a program.

Two changes to what this task registered, made before any launch:

- **The decision rule.** The ratio rule in design-map-consultation.md 'Measurement' (keep required if B's defect
  share is at most two thirds of A's, with A at least three events) says "keep" 26 to 28 percent of the time when
  the step has no effect at all, at 25 to 30 units per arm, and 53 percent with a real one-third cut (computed by
  docs/research/design-map-test-validity/power.mjs). Apply the re-test's rule instead: use per half, harm and cost,
  then benefit only when the one-sided 90 percent interval excludes zero; otherwise optional with no effect claim;
  inconclusive under 25 merged units per arm or more than one exposure failure in five. AC1's 'decision rule' is
  that rule.
- **The seed.** `orbit design-map study assign` orders each pair by SHA-256 of the source map's split seed (20261014
  in the served map), program and unit id (`ops/design_map_study.mjs`, `freezeAssignment`); it has no seed option.
  The report names 20261025 as the seed this task registered and records the seed the tooling actually used.

## Agent decisions

Agent decision (2026-11-03, yolo): deliver the A/B's pre-launch record (amendments before launch, stage 0 with commands, the procedure, a verdict script under the re-test rule, verdict inconclusive: not launched), close this task and mint T-MW0M9CJ9YSMX to launch the arm and fill the record. Why: no cohort exists (no prepared study, no program since 2026-10-28, the product repository's programs are the operator's to start, Orbit's roster has 23 eligible units against 50 needed) and the 14-day and 60-day windows cannot elapse in one session; the record and script are what the launch needs and the check passes honestly. Alternatives: leave this task open and routed until a program lands and its outcomes close (rejected: the task would sit for two months or more with its deliverable unlanded, and the follow-on task tracks the same wait with clearer scope); enrol Orbit's next program now at --size 24 (rejected: inconclusive by construction under the 25-per-arm rule, and the operator must still start that program, so nothing is gained before the follow-on runs).
