---
id: RS-MUY1I3JE6IH1
title: Refine specification and plan template reuse and verification requirements
type: RS
status: DONE
owner: agent
stream: implement
points: 2
depends_on:
  - DO-MUXJEOBM19FY
  - RS-MUXMYWHKJUSG
  - T-MUV5TF88XFS5
  - DO-MUW8WRA5FLE3
blocked_reason: null
created: 2026-10-07
kind: docs
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Establish shipped versus proposed status from available repositories; if Voyager's implementation cannot be inspected, record that limit. Map the existing eight categories, specifically program-plan/subject: batch-plan, to authoritative formats. Identify any enum/schema/example migration and ownership without implementing it. The report contains a \"Ownership and categories\" section. Every claim about current behavior cites a repository path and revision or a dated primary source; verified observations, inferences and proposed changes are distinguished. Current command/path claims are paired with source checks. Proposed interfaces are explicitly labelled, never presented as shipped."
    check:
      command: "test -f docs/research/document-template-refinements.md && grep -q '^## Ownership and categories$' docs/research/document-template-refinements.md"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Provide concise fixture-based spec and implementation-plan examples linking requirement, decision, AC, command, expected outcome and checked revision; include a negative example where grep proves text presence only. Resolve the docs-accurate tension for explicitly proposed interfaces, preserve proportionality and reuse existing version/override design. The report contains a \"Worked examples\" section."
    check:
      command: "test -f docs/research/document-template-refinements.md && grep -q '^## Worked examples$' docs/research/document-template-refinements.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Prioritize the existing authoring delivery work and smallest Orbit integration refinements. Assess whether adopter-specific task overrides have demonstrated need; retain deferral if not. Record proposed contract changes, relative effort and follow-up ownership; do not implement Voyager, reader/debate polish, category renames or an override engine. The report contains a \"Recommendation\" section."
    check:
      command: "test -f docs/research/document-template-refinements.md && grep -q '^## Recommendation$' docs/research/document-template-refinements.md"
      expected_exit: 0
  - id: AC4
    done: true
    text: "The report includes \"Repository claim checks\": pairs of important report claims with source inspections or existing fixture checks, actual results and limitations. Run the relevant existing fixture suites; they establish current behavior and do not measure live-model effectiveness. A reviewer checks that the recommendation follows from the cited evidence; heading-presence commands alone do not satisfy the substantive criteria."
    check:
      command: "grep -q '^## Repository claim checks$' docs/research/document-template-refinements.md && node --test tests/voyager-design.test.mjs tests/program-spec.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The full repository suite passes, including backlog lint, privacy scan and operator-documentation checks. The exploration changes research documentation and its own task only; no runtime, template, schema, grant or model-policy changes."
    check:
      command: "npm test"
      expected_exit: 0
---

Assess how to deliver and refine the existing Voyager authoring design without duplicating it in Orbit. Clarify prose implementation plans versus executable BATCH and PROGRAM files, proposed versus verified claims, and traceability from requirements to acceptance evidence.

## Scope

Research and decision support only. Recheck current code and the open and archived backlog before concluding; the originating assessment used revision eaf7a5e. Write docs/research/document-template-refinements.md with the sections named by the criteria. The future report is proposed; it need not exist when this task is minted.

No runtime implementation, live delivery launch, paid model experiment, grant change or automatic follow-up mint is authorized by this task. Existing authorized evidence may be inspected read-only. If evidence is unavailable, state the gap and give a bounded next step; do not fabricate results or reopen unrelated settled decisions. Retain the operator's choice over product policy and implementation follow-ups. Keep private transcripts and machine-specific paths out of committed reports.

## Starting evidence

docs/voyager/DESIGN.md:3-19,353-451,445-453,808-820; templates/kinds/docs.md:4-6; docs/TEMPLATES.md:58; docs/BATCH.md; docs/PROGRAM.md.

The references are starting points, not proof that every earlier conclusion remains current. Recheck external claims against primary sources and date the observations. Separate benchmark evidence, engineering case studies and emulation; do not transfer their savings or resource constants to Orbit as measured results.

## Dependencies and follow-up

DO-MUXJEOBM19FY, RS-MUXMYWHKJUSG, T-MUV5TF88XFS5, DO-MUW8WRA5FLE3. Historical dependencies supply the already-landed contracts and research; new dependencies supply the evidence this exploration consumes. Missing live data in a completed prerequisite is a limitation to report, not permission to invent a baseline or run a paid experiment.

Recommend the smallest supported change, no change, or a bounded future experiment, with relative effort and ownership. Do not implement the recommendation as part of this exploration. Structural report checks are necessary but insufficient: completion requires the substantive acceptance criteria and source-paired review.

## Outcome

Report: docs/research/document-template-refinements.md (inspected at caa498d). Agent decision (2026-10-09, yolo): recommend no Orbit runtime change now; keep the Voyager delivery order (F1 to F3 first, after operator decision 20); one small Orbit docs task (about 1 pt, owner agent) that makes `program-plan` cover both `subject: batch-plan` and `subject: program` with a semantic rule, examples and a plan-check/program-check fixture test, plus one sentence in the docs kind saying a claim labelled proposed is checked for its label, not its existence; keep the project-level template override deferral (no demonstrated need). Why: nothing of Voyager exists to integrate with, and both gaps are text with text fixes. Alternatives: a category rename (churn; the subject already disambiguates), an Orbit override engine (no need shown), a traceability lint for specs (no spec format to lint), no change (leaves a batch-only outline for program files and a template rule every design contradicts). Not minted (plan `mint: none`); whether to mint is the operator's call.
