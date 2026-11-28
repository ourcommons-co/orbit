---
id: RS-MUY1I3FG2H1Y
title: Specify task readiness checks distinct from permissive draft lint
type: RS
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - T-MUV5TF88XFS5
  - EN-MUW22U59ZHC1
  - EN-MUW22U84KBL5
blocked_reason: null
created: 2026-10-07
kind: docs
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Give an explicit input/expected-verdict table for zero criteria, missing required coverage, template placeholders, blank checks, invalid expected_exit values, fully specified tasks, legitimate shell redirection and adapter-provided tasks. Show which current entry paths do or do not reject each; report uncertainty rather than assuming lint guarantees dispatch quality. The report contains a \"Cases\" section. Every claim about current behavior cites a repository path and revision or a dated primary source; verified observations, inferences and proposed changes are distinguished. Current command/path claims are paired with source checks. Proposed interfaces are explicitly labelled, never presented as shipped."
    check:
      command: "test -f docs/research/task-dispatch-readiness.md && grep -q '^## Cases$' docs/research/task-dispatch-readiness.md"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Define proposed readiness reasons, integration points, backward compatibility and any schema implications. Preserve draft mint/retrofit workflows, avoid blanket angle-bracket rejection and explain that static checks cannot prove semantic adequacy. Name proposed regression tests and smallest follow-up. The report contains a \"Recommendation\" section."
    check:
      command: "test -f docs/research/task-dispatch-readiness.md && grep -q '^## Recommendation$' docs/research/task-dispatch-readiness.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "The report includes \"Repository claim checks\": pairs of important report claims with source inspections or existing fixture checks, actual results and limitations. Run the relevant existing fixture suites; they establish current behavior and do not measure live-model effectiveness. A reviewer checks that the recommendation follows from the cited evidence; heading-presence commands alone do not satisfy the substantive criteria."
    check:
      command: "grep -q '^## Repository claim checks$' docs/research/task-dispatch-readiness.md && node --test tests/backlog-cli.test.mjs tests/templates.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The full repository suite passes, including backlog lint, privacy scan and operator-documentation checks. The exploration changes research documentation and its own task only; no runtime, template, schema, grant or model-policy changes."
    check:
      command: "npm test"
      expected_exit: 0
---

Explore how unfinished acceptance criteria can remain valid drafts while being kept out of unattended dispatch. Define one readiness contract usable by interactive dispatch, BATCH and PROGRAM without changing adapters or task status semantics implicitly.

## Scope

Research and decision support only. Recheck current code and the open and archived backlog before concluding; the originating assessment used revision eaf7a5e. Write docs/research/task-dispatch-readiness.md with the sections named by the criteria. The future report is proposed; it need not exist when this task is minted.

No runtime implementation, live delivery launch, paid model experiment, grant change or automatic follow-up mint is authorized by this task. Existing authorized evidence may be inspected read-only. If evidence is unavailable, state the gap and give a bounded next step; do not fabricate results or reopen unrelated settled decisions. Retain the operator's choice over product policy and implementation follow-ups. Keep private transcripts and machine-specific paths out of committed reports.

## Starting evidence

docs/TEMPLATES.md:24-39; ops/backlog_cli.mjs:215,246-263,348; ops/task_brief.mjs; chain/ready.mjs; chain/program-ready.mjs.

The references are starting points, not proof that every earlier conclusion remains current. Recheck external claims against primary sources and date the observations. Separate benchmark evidence, engineering case studies and emulation; do not transfer their savings or resource constants to Orbit as measured results.

## Dependencies and follow-up

T-MUV5TF88XFS5, EN-MUW22U59ZHC1, EN-MUW22U84KBL5. Historical dependencies supply the already-landed contracts and research; new dependencies supply the evidence this exploration consumes. Missing live data in a completed prerequisite is a limitation to report, not permission to invent a baseline or run a paid experiment.

Recommend the smallest supported change, no change, or a bounded future experiment, with relative effort and ownership. Do not implement the recommendation as part of this exploration. Structural report checks are necessary but insufficient: completion requires the substantive acceptance criteria and source-paired review.
