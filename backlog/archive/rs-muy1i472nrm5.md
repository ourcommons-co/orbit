---
id: RS-MUY1I472NRM5
title: Assess PM forecast and resource-limit calibration from delivery evidence
type: RS
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - RS-MUY1I3NC2TOF
  - RS-MUW7E096YMB7
  - NF-MUWD1EPKOHSO
  - NF-MUW7E4JRXVQT
  - EN-MUW7E3Y4R4D2
blocked_reason: null
created: 2026-10-07
kind: docs
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Explain the overall-median forecast, minimum sample count, missing-cost treatment, first-pass proxy and relevant retry/replan/admission limits. Trace each metric to available events and identify unobservable CI attempts, process pressure or operator overhead; avoid repurposing Ops activity history as telemetry. The report contains a \"Current model\" section. Every claim about current behavior cites a repository path and revision or a dated primary source; verified observations, inferences and proposed changes are distinguished. Current command/path claims are paired with source checks. Proposed interfaces are explicitly labelled, never presented as shipped."
    check:
      command: "test -f docs/research/program-calibration.md && grep -q '^## Current model$' docs/research/program-calibration.md"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Compare predictions with available actuals and describe when kind/size stratification is supportable. Specify sequential versus parallel comparison, sample sufficiency/uncertainty, overhead and fault cases. If evidence is insufficient, record this and the minimum future capture needed; do not invent universal lane/resource constants. The report contains a \"Calibration evidence\" section."
    check:
      command: "test -f docs/research/program-calibration.md && grep -q '^## Calibration evidence$' docs/research/program-calibration.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Recommend retaining or later changing individual policies with evidence and explicit stop/quality conditions. Document schema implications of any missing measurements. This exploration neither changes grants/thresholds nor enables extra lanes, automatic downgrades or a webhook service. The report contains a \"Recommendation\" section."
    check:
      command: "test -f docs/research/program-calibration.md && grep -q '^## Recommendation$' docs/research/program-calibration.md"
      expected_exit: 0
  - id: AC4
    done: true
    text: "The report includes \"Repository claim checks\": pairs of important report claims with source inspections or existing fixture checks, actual results and limitations. Run the relevant existing fixture suites; they establish current behavior and do not measure live-model effectiveness. A reviewer checks that the recommendation follows from the cited evidence; heading-presence commands alone do not satisfy the substantive criteria."
    check:
      command: "grep -q '^## Repository claim checks$' docs/research/program-calibration.md && node --test tests/headroom.test.mjs tests/program.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The full repository suite passes, including backlog lint, privacy scan and operator-documentation checks. The exploration changes research documentation and its own task only; no runtime, template, schema, grant or model-policy changes."
    check:
      command: "npm test"
      expected_exit: 0
---

Assess whether current cost forecasts, retry/replan limits and admission thresholds match real workload evidence. Use the existing metrics before proposing more telemetry or parallelism; preserve the current grants while evaluating policy choices.

## Scope

Research and decision support only. Recheck current code and the open and archived backlog before concluding; the originating assessment used revision eaf7a5e. Write docs/research/program-calibration.md with the sections named by the criteria. The future report is proposed; it need not exist when this task is minted.

No runtime implementation, live delivery launch, paid model experiment, grant change or automatic follow-up mint is authorized by this task. Existing authorized evidence may be inspected read-only. If evidence is unavailable, state the gap and give a bounded next step; do not fabricate results or reopen unrelated settled decisions. Retain the operator's choice over product policy and implementation follow-ups. Keep private transcripts and machine-specific paths out of committed reports.

## Starting evidence

chain/program-model.mjs:159-204; docs/research/program-pm-practice.md:226-239; docs/PROGRAM.md:1505,1512,1536,1553; https://research.google/blog/towards-a-science-of-scaling-agent-systems-when-and-why-agent-systems-work/ .

The references are starting points, not proof that every earlier conclusion remains current. Recheck external claims against primary sources and date the observations. Separate benchmark evidence, engineering case studies and emulation; do not transfer their savings or resource constants to Orbit as measured results.

## Dependencies and follow-up

RS-MUY1I3NC2TOF, RS-MUW7E096YMB7, NF-MUWD1EPKOHSO, NF-MUW7E4JRXVQT, EN-MUW7E3Y4R4D2. Historical dependencies supply the already-landed contracts and research; new dependencies supply the evidence this exploration consumes. Missing live data in a completed prerequisite is a limitation to report, not permission to invent a baseline or run a paid experiment.

Recommend the smallest supported change, no change, or a bounded future experiment, with relative effort and ownership. Do not implement the recommendation as part of this exploration. Structural report checks are necessary but insufficient: completion requires the substantive acceptance criteria and source-paired review.
