---
id: RS-MUY1I433APG6
title: Clarify newly READY task admission and finite program completion
type: RS
status: DONE
owner: agent
stream: implement
points: 1
depends_on:
  - DO-MUW8WRA5FLE3
  - NF-MUW7E2Q7RX8Y
  - AR-MUW7E24G3OEG
  - NF-MUW3YPSJPFTT
blocked_reason: null
created: 2026-10-07
kind: docs
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Trace new external mints, new dependencies, out-of-grant work, idle boundaries and terminal wake behavior through code. Distinguish reading the backlog from admitting work and planned-stage completion from draining the entire READY backlog. The report contains a \"Current guarantees\" section. Every claim about current behavior cites a repository path and revision or a dated primary source; verified observations, inferences and proposed changes are distinguished. Current command/path claims are paired with source checks. Proposed interfaces are explicitly labelled, never presented as shipped."
    check:
      command: "test -f docs/research/program-intake-policy.md && grep -q '^## Current guarantees$' docs/research/program-intake-policy.md"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Compare fixed scope with bounded in-grant intake using concrete scenarios and expected admitted/deferred/excluded reports. Include completion, starvation/budget caps and terminal behavior. Recommend an option, state consequences and proposed tests; record an actual operator decision if supplied, otherwise explicitly route the unresolved choice rather than invent consent. The report contains a \"Policy options\" section."
    check:
      command: "test -f docs/research/program-intake-policy.md && grep -q '^## Policy options$' docs/research/program-intake-policy.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "The report includes \"Repository claim checks\": pairs of important report claims with source inspections or existing fixture checks, actual results and limitations. Run the relevant existing fixture suites; they establish current behavior and do not measure live-model effectiveness. A reviewer checks that the recommendation follows from the cited evidence; heading-presence commands alone do not satisfy the substantive criteria."
    check:
      command: "grep -q '^## Repository claim checks$' docs/research/program-intake-policy.md && node --test tests/program.test.mjs tests/program-brief.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The full repository suite passes, including backlog lint, privacy scan and operator-documentation checks. The exploration changes research documentation and its own task only; no runtime, template, schema, grant or model-policy changes."
    check:
      command: "npm test"
      expected_exit: 0
---

Resolve the product ambiguity between finishing an agreed finite program and taking newly READY work while it runs. Document current guarantees and a precise proposed intake/reporting policy within existing grants, without introducing a permanent manager.

## Scope

Research and decision support only. Recheck current code and the open and archived backlog before concluding; the originating assessment used revision eaf7a5e. Write docs/research/program-intake-policy.md with the sections named by the criteria. The future report is proposed; it need not exist when this task is minted.

No runtime implementation, live delivery launch, paid model experiment, grant change or automatic follow-up mint is authorized by this task. Existing authorized evidence may be inspected read-only. If evidence is unavailable, state the gap and give a bounded next step; do not fabricate results or reopen unrelated settled decisions. Retain the operator's choice over product policy and implementation follow-ups. Keep private transcripts and machine-specific paths out of committed reports.

## Starting evidence

chain/program-model.mjs:153-156,296; chain/program-runtime.mjs:245-262; chain/briefs/PROGRAM.md:72-75; docs/PROGRAM.md:1500,1515.

The references are starting points, not proof that every earlier conclusion remains current. Recheck external claims against primary sources and date the observations. Separate benchmark evidence, engineering case studies and emulation; do not transfer their savings or resource constants to Orbit as measured results.

## Dependencies and follow-up

DO-MUW8WRA5FLE3, NF-MUW7E2Q7RX8Y, AR-MUW7E24G3OEG, NF-MUW3YPSJPFTT. Historical dependencies supply the already-landed contracts and research; new dependencies supply the evidence this exploration consumes. Missing live data in a completed prerequisite is a limitation to report, not permission to invent a baseline or run a paid experiment.

Recommend the smallest supported change, no change, or a bounded future experiment, with relative effort and ownership. Do not implement the recommendation as part of this exploration. Structural report checks are necessary but insufficient: completion requires the substantive acceptance criteria and source-paired review.

## Outcome

Report: docs/research/program-intake-policy.md (inspected at 74f74f0). Agent decision (2026-10-08, yolo): recommend Option A (fixed scope with an intake report) and route the A/B policy choice to the operator through the unit's `found` list, not decide it. Why: this task reserves product policy to the operator and forbids inventing consent; routing this task itself would leave it unclosable, and the plan grants `mint: none`. Alternatives: route RS-MUY1I433APG6 as product; adopt A under yolo.
