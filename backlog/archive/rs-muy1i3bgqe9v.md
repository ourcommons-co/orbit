---
id: RS-MUY1I3BGQE9V
title: Evaluate canonical template guidance across every mint and dispatch path
type: RS
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - T-MUV5TF88XFS5
  - T-MUV6RLPVTLJG
  - NF-MUW7E2Q7RX8Y
blocked_reason: null
created: 2026-10-07
kind: docs
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Map every producer/consumer to its source template, injected sections or pointers, and omitted guidance, citing current files and revisions. Compare the same representative task across paths and distinguish observed omission from assumed agent behavior. The report contains a \"Path coverage\" section. Every claim about current behavior cites a repository path and revision or a dated primary source; verified observations, inferences and proposed changes are distinguished. Current command/path claims are paired with source checks. Proposed interfaces are explicitly labelled, never presented as shipped."
    check:
      command: "test -f docs/research/template-guidance-reuse.md && grep -q '^## Path coverage$' docs/research/template-guidance-reuse.md"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Compare shared rendering and canonical pointers, adapter behavior, template provenance and compatibility; recommend one bounded follow-up with parity-test scenarios, relative points and ownership. No runtime or template edits in this exploration. The report contains a \"Recommendation\" section."
    check:
      command: "test -f docs/research/template-guidance-reuse.md && grep -q '^## Recommendation$' docs/research/template-guidance-reuse.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "The report includes \"Repository claim checks\": pairs of important report claims with source inspections or existing fixture checks, actual results and limitations. Run the relevant existing fixture suites; they establish current behavior and do not measure live-model effectiveness. A reviewer checks that the recommendation follows from the cited evidence; heading-presence commands alone do not satisfy the substantive criteria."
    check:
      command: "grep -q '^## Repository claim checks$' docs/research/template-guidance-reuse.md && node --test tests/templates.test.mjs tests/brainstorm-brief.test.mjs tests/batch-briefs.test.mjs tests/program-brief.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The full repository suite passes, including backlog lint, privacy scan and operator-documentation checks. The exploration changes research documentation and its own task only; no runtime, template, schema, grant or model-policy changes."
    check:
      command: "npm test"
      expected_exit: 0
---

Determine the smallest way to give interactive dispatch, brainstorm minting, BATCH execution and unattended PROGRAM/unit minting the same authoritative task-kind guidance. Compare a shared renderer with explicit canonical pointers; preserve custom adapters and avoid a competing document-template engine.

## Scope

Research and decision support only. Recheck current code and the open and archived backlog before concluding; the originating assessment used revision eaf7a5e. Write docs/research/template-guidance-reuse.md with the sections named by the criteria. The future report is proposed; it need not exist when this task is minted.

No runtime implementation, live delivery launch, paid model experiment, grant change or automatic follow-up mint is authorized by this task. Existing authorized evidence may be inspected read-only. If evidence is unavailable, state the gap and give a bounded next step; do not fabricate results or reopen unrelated settled decisions. Retain the operator's choice over product policy and implementation follow-ups. Keep private transcripts and machine-specific paths out of committed reports.

## Starting evidence

ops/templates.mjs; ops/task_brief.mjs:61-63; ops/backlog_mint_brief.mjs; ops/brainstorm_brief.mjs; chain/briefs/BACKLOG-UNIT.md:18-30; chain/briefs/AGENT.md:68-71; chain/briefs/PROGRAM.md; T-MUV5TF88XFS5's explicit follow-up scope.

The references are starting points, not proof that every earlier conclusion remains current. Recheck external claims against primary sources and date the observations. Separate benchmark evidence, engineering case studies and emulation; do not transfer their savings or resource constants to Orbit as measured results.

## Dependencies and follow-up

T-MUV5TF88XFS5, T-MUV6RLPVTLJG, NF-MUW7E2Q7RX8Y. Historical dependencies supply the already-landed contracts and research; new dependencies supply the evidence this exploration consumes. Missing live data in a completed prerequisite is a limitation to report, not permission to invent a baseline or run a paid experiment.

Recommend the smallest supported change, no change, or a bounded future experiment, with relative effort and ownership. Do not implement the recommendation as part of this exploration. Structural report checks are necessary but insufficient: completion requires the substantive acceptance criteria and source-paired review.

## Outcome

Report: docs/research/template-guidance-reuse.md (inspected at af6381e). Agent decision (2026-10-08, yolo): recommend canonical pointers (one exported `TEMPLATE_POINTER` in ops/templates.mjs, rendered by five JavaScript renderers on the built-in backlog, and one fixed sentence in AGENT.md, BACKLOG-UNIT.md and PROGRAM.md, pinned by a parity test like tests/yolo-briefs.test.mjs), not a shared renderer. Why: the kind is not known when most uncovered briefs are written, the Markdown briefs are read rather than rendered, replacing adapters bypass either shape equally, and the YOLO_POINTER pattern already exists and is tested. Alternatives: a shared renderer; no change (lint already enforces required tags); embedding sections in the handover only. The follow-up (a 5-point feature, owner agent, in a tooling stage of its own) is not minted: the plan's `mint: none`; it is listed as found work for the operator to mint or decline.
