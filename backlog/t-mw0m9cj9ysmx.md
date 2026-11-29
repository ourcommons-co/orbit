---
id: T-MW0M9CJ9YSMX
title: Launch the design-map consultation A/B on the next program and fill its outcomes record
type: T
status: WONTFIX
owner: operator
stream: needs_operator
kind: docs
points: 5
depends_on:
  - RS-MVNHYCNU96A6
  - EN-MW3FCC6X1U3C
blocked_reason: null
created: 2026-11-03
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: false
    covers: docs-accurate
    text: "Review item: docs/research/design-map-consultation-ab/outcomes.json names the enrolled program and the tooling's seed from the frozen assignment.json, and carries one row per assigned unit with every unit_record field filled (null only for an outcome whose window has not closed); docs/research/design-map-consultation-ab.md's Cohort, Assignment and Exposure sections record the roster with its exclusions, the frozen assignment and each unit's exposure result; its Decision block is verdict.mjs's recount of that record. The substance is reviewed in the pull request; the check proves the record is enrolled, non-empty and agrees with the report."
    check:
      command: "f=docs/research/design-map-consultation-ab/outcomes.json; grep -q 'the consultation A/B outcomes record names its cohort and one row per assigned task' tests/operator-docs.test.mjs && node -e \"const r=JSON.parse(require('fs').readFileSync('$f','utf8'));if(!r.program||!r.seed.tooling||!r.units.length)process.exit(1)\" && node docs/research/design-map-consultation-ab/verdict.mjs"
      expected_exit: 0
  - id: AC2
    done: false
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
route: { class: product, detail: "premise: its cohort is the next program, and programs retired (Operator decision 2026-11-05, docs/research/drain-vs-program.md); EN-MW3FCC6X1U3C re-points the study to drains. Swept by DO-MWXJLF7QVFTQ." }
spec:
  inputs:
    - { kind: interface, ref: "orbit design-map study assign, enrol and teardown for a task cohort", from: EN-MW3FCC6X1U3C }
    - { kind: doc, ref: docs/research/design-map-consultation-ab.md }
    - { kind: path, ref: docs/research/design-map-consultation-ab/verdict.mjs }
  outputs:
    - { kind: fixture, ref: docs/research/design-map-consultation-ab/outcomes.json, ac: [AC1] }
    - { kind: path, ref: tests/operator-docs.test.mjs, ac: [AC1] }
  effects:
    writes: [docs/research/design-map-consultation-ab/outcomes.json, docs/research/design-map-consultation-ab.md, tests/operator-docs.test.mjs]
  capabilities:
    required: [node-tests, design-map, gh-api]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1582)

Still wanted, and still the operator's: on 2026-11-27 the operator decided the study's cohort is a list of task ids
read at headless dispatch, with a registered size of 50, and that launching the study stays theirs
(EN-MW3FCC6X1U3C). The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. A spec block was added, an edge to EN-MW3FCC6X1U3C, and a
named test in AC1's check. The route's reason predates that decision and still calls the cohort a program.

**What below is now out of date**, and is re-pointed by EN-MW3FCC6X1U3C when it lands (its last criterion says so):
the title's "on the next program", step 1's wait for a program, step 2's program flag and its size of 60, step 3's
"run the program", and AC1's "names the enrolled program". What stays: the freeze on the registered rule, the
60-day cap and the 14-day defect window, the outcome sources, the blinded review, the verdict render, and private
details kept in the study folder.

**One thing to keep straight.** The verdict script reads and prints the record's `program` field, and
EN-MW3FCC6X1U3C must not change that script. So the outcomes record carries the cohort's name in that field; the
field is not renamed.

**The edge to EN-MW3FCC6X1U3C is a real prerequisite:** nothing can be enrolled until the cohort commands exist.

**The operator's step:** choose the 50-task roster and run the assignment and the enrolment, which freeze a
write-once assignment. After the windows close, an agent can fill the rows, run the verdict script and update the
report and its test. tests/operator-docs.test.mjs asserts today that the record says "not launched" with no units,
so filling the record changes that test: AC1 now requires the named test that replaces those assertions. The
check fails today. A second run would be a new study, hence `consequence: high`.

RS-MVNHYCNU96A6 wrote the consultation A/B's pre-launch record (docs/research/design-map-consultation-ab.md): the
amendments before launch, stage 0 on 2026-11-03, the registered procedure and a verdict script. It could not launch
the arm: the cohort is the next program, and none was running; the product repository's programs are the operator's
to start. This task runs the arm and fills the record. Do not change `RULE` in verdict.mjs or any registered rule
after a launch; a change is a new study.

## Steps

1. **Wait for a program.** The operator starts one: in the product repository under
   docs/research/design-map-test-validity.md '## Re-test design' (the private manifest beside `STUDY` names it), or
   an Orbit program of at least 50 eligible units beside it. The two never share a program. Under 50 eligible units
   the run is inconclusive by construction (25 merged per arm); say so in the report before launching rather than
   after.
2. **Prepare, roster, assign, enrol**, with the commands in the report's Assignment section: `prepare --exposure
   consultation --project-dir <served project map>`; a roster of the program's agent-owned bugfix, feature,
   refactor, hook and ops-view units, excluding work on the map, the study, the brief or the measurement with a
   reason each; `assign --size <even n, 60 or the roster's largest even count>`; `enrol`; `verify`. Copy the frozen
   `assignment.json` `seed` to `outcomes.json` `seed.tooling` and record the study and snapshot hashes. The design
   half is not enrolled (stopped at stage 1).
3. **Run the program** as the operator dispatches it; the launcher records each exposure in
   `STUDY/records/exposures.jsonl`. After the 60-day cap from the first launch and the 14-day defect window of the
   last merge, fill one `units[]` row per assigned unit from the sources the report's Exposure and Outcomes sections
   name (exposures.jsonl and the query log by session; reverts and later bugfix tasks naming the id; a blinded
   review with the `## Design map` section and entry codes removed; `## CI attempts`; unit-end or task actuals).
4. **Render and record.** `node docs/research/design-map-consultation-ab/verdict.mjs --markdown` replaces the
   report's recomputed block; the plain run must print PASS. Write the verdict per half under '## Decision' and
   report per-kind results without using them to keep a half for one kind. Private details (the product
   repository, people, local paths) stay in `STUDY`; the Orbit report publishes counts, hashes and verdicts.

## Tests that prove it

- tests/operator-docs.test.mjs already runs verdict.mjs against the committed record and the report; extend its
  assertions to the filled record (program named, units counted) rather than adding a second check.

Sweep (2026-11-27, DO-MWXJLF7QVFTQ): obsolete, routed to the operator as product to decline or re-point. Evidence: step 1 waits for a program, and docs/research/drain-vs-program.md records Operator decision (2026-11-05) that programs retire, says this task's cohort will not come and moves it to drains under EN-MW3FCC6X1U3C (TODO).
