---
id: RS-MUY1I3VASYM1
title: Design and assess a baseline-first prompt caching experiment
type: RS
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - RS-MUY1I3NC2TOF
  - RS-MUW7E1HTO828
  - EN-MUW7DO14XE9G
  - RS-MUW7DP91NJDN
blocked_reason: null
created: 2026-10-07
kind: docs
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Cross-reference RS-MUY1I3NC2TOF and inventory actual baseline-A evidence with launcher/brief hashes, model/CLI/tool settings, billing mode, cache lifetime, first-request and aggregate counters, cold/warm/recovery cases and unknowns. If unavailable, document a blocked experiment with a complete capture protocol; no optimization claim or prompt change may precede baseline. The report contains a \"Baseline availability\" section. Every claim about current behavior cites a repository path and revision or a dated primary source; verified observations, inferences and proposed changes are distinguished. Current command/path claims are paired with source checks. Proposed interfaces are explicitly labelled, never presented as shipped."
    check:
      command: "test -f docs/research/prefix-stability-follow-up.md && grep -q '^## Baseline availability$' docs/research/prefix-stability-follow-up.md"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Specify separate prefix-order and session-reuse comparisons, holding unrelated variables constant. Account for cumulative snapshots/deltas, resumes/forks, missing/crashed attempts, overhead and first-request hits. Explain why file-read ordering is not proof of serialized prefix stability and why cache rate alone is insufficient. The report contains a \"Experiment and attribution\" section."
    check:
      command: "test -f docs/research/prefix-stability-follow-up.md && grep -q '^## Experiment and attribution$' docs/research/prefix-stability-follow-up.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Use authorized existing evidence where available to assess total consumption per comparable accepted outcome and quality/latency guardrails; otherwise state hypotheses and required measurements. Distinguish original decision targets from observed results and current provider facts. No production prompt, model, TTL or session-policy change, paid run or self-hosted router is authorized. The report contains a \"Decision\" section."
    check:
      command: "test -f docs/research/prefix-stability-follow-up.md && grep -q '^## Decision$' docs/research/prefix-stability-follow-up.md"
      expected_exit: 0
  - id: AC4
    done: true
    text: "The report includes \"Repository claim checks\": pairs of important report claims with source inspections or existing fixture checks, actual results and limitations. Run the relevant existing fixture suites; they establish current behavior and do not measure live-model effectiveness. A reviewer checks that the recommendation follows from the cited evidence; heading-presence commands alone do not satisfy the substantive criteria."
    check:
      command: "grep -q '^## Repository claim checks$' docs/research/prefix-stability-follow-up.md && node --test tests/chain-usage.test.mjs tests/run.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The full repository suite passes, including backlog lint, privacy scan and operator-documentation checks. The exploration changes research documentation and its own task only; no runtime, template, schema, grant or model-policy changes."
    check:
      command: "npm test"
      expected_exit: 0
---

Turn the deferred caching research into a concrete, evidence-based follow-up. Examine deterministic stable-prefix assembly first, then session reuse separately, while preserving the exact task/grant context and complete usage attribution.

## Scope

Research and decision support only. Recheck current code and the open and archived backlog before concluding; the originating assessment used revision eaf7a5e. Write docs/research/prefix-stability-follow-up.md with the sections named by the criteria. The future report is proposed; it need not exist when this task is minted.

No runtime implementation, live delivery launch, paid model experiment, grant change or automatic follow-up mint is authorized by this task. Existing authorized evidence may be inspected read-only. If evidence is unavailable, state the gap and give a bounded next step; do not fabricate results or reopen unrelated settled decisions. Retain the operator's choice over product policy and implementation follow-ups. Keep private transcripts and machine-specific paths out of committed reports.

## Starting evidence

docs/PROGRAM.md:1547-1549; docs/research/program-caching.md:100-140,182-297; chain/run.mjs:300-305,542-547; chain/usage.mjs.

The references are starting points, not proof that every earlier conclusion remains current. Recheck external claims against primary sources and date the observations. Separate benchmark evidence, engineering case studies and emulation; do not transfer their savings or resource constants to Orbit as measured results.

## Dependencies and follow-up

RS-MUY1I3NC2TOF, RS-MUW7E1HTO828, EN-MUW7DO14XE9G, RS-MUW7DP91NJDN. Historical dependencies supply the already-landed contracts and research; new dependencies supply the evidence this exploration consumes. Missing live data in a completed prerequisite is a limitation to report, not permission to invent a baseline or run a paid experiment.

Recommend the smallest supported change, no change, or a bounded future experiment, with relative effort and ownership. Do not implement the recommendation as part of this exploration. Structural report checks are necessary but insufficient: completion requires the substantive acceptance criteria and source-paired review.

## Decisions

Agent decision (2026-10-08, yolo): read the per-request usage fields (token counts, model, CLI version, timestamps) of this run's own two agent transcripts, not their text, for the first-request and TTL counters. Why: AC1 asks for counters no run-log event records, and `orbit chain usage` already reads the same fields from the same files. Alternatives: event fields only (no first-request or TTL evidence); full transcripts (excluded by the scope's privacy rule).
