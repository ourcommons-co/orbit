---
id: RS-MUY1I3NC2TOF
title: Establish an evidence baseline and evaluation protocol for agentic delivery
type: RS
status: DONE
owner: agent
stream: implement
points: 5
depends_on:
  - RS-MUW7E096YMB7
  - DO-MUW8WRA5FLE3
  - AR-MUW7E24G3OEG
  - EN-MUW7DO14XE9G
  - CH-MUW7E55C9GJ5
blocked_reason: null
created: 2026-10-07
kind: docs
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Inventory accessible, authorized existing run records without exposing private transcript content. State baseline availability and missing coverage explicitly; validate meanings of first_pass_share, accepted outcomes, costs and unknowns. Include failed/deferred work, planner/reviewer/repair overhead, interventions and infrastructure failures. API-equivalent cost must not be described as subscription savings. The report contains a \"Evidence and metrics\" section. Every claim about current behavior cites a repository path and revision or a dated primary source; verified observations, inferences and proposed changes are distinguished. Current command/path claims are paired with source checks. Proposed interfaces are explicitly labelled, never presented as shipped."
    check:
      command: "test -f docs/research/delivery-evaluation-baseline.md && grep -q '^## Evidence and metrics$' docs/research/delivery-evaluation-baseline.md"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Define reproducible fixture tasks with expected outcomes/reference solutions, including sequential changes to one codebase, regression preservation, overlapping changes, service faults, unnecessary/missed escalations and each intended execution engine. Specify clean environments, versions/resource limits, repeated trials, outcome graders, trace review and holdout cases. Do not confuse dry-run reducer tests with actual model effectiveness. The report contains a \"Evaluation cases\" section."
    check:
      command: "test -f docs/research/delivery-evaluation-baseline.md && grep -q '^## Evaluation cases$' docs/research/delivery-evaluation-baseline.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Report available observations separately from planned experiments and provide a baseline-A capture checklist before prompt/model/session changes. If real-run evidence is unavailable, finish with an explicit evidence gap and bounded future protocol rather than fabricate a baseline. Record budget/grant prerequisites and stop criteria for future live evaluation; this task alone authorizes no paid agent run or replay of live mutations. The report contains a \"Baseline and recommendation\" section."
    check:
      command: "test -f docs/research/delivery-evaluation-baseline.md && grep -q '^## Baseline and recommendation$' docs/research/delivery-evaluation-baseline.md"
      expected_exit: 0
  - id: AC4
    done: true
    text: "The report includes \"Repository claim checks\": pairs of important report claims with source inspections or existing fixture checks, actual results and limitations. Run the relevant existing fixture suites; they establish current behavior and do not measure live-model effectiveness. A reviewer checks that the recommendation follows from the cited evidence; heading-presence commands alone do not satisfy the substantive criteria."
    check:
      command: "grep -q '^## Repository claim checks$' docs/research/delivery-evaluation-baseline.md && node --test tests/program.test.mjs tests/chain-usage.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The full repository suite passes, including backlog lint, privacy scan and operator-documentation checks. The exploration changes research documentation and its own task only; no runtime, template, schema, grant or model-policy changes."
    check:
      command: "npm test"
      expected_exit: 0
---

Carry forward the deliberately deferred evaluation of real delivery. Inventory available run evidence and design a small repeatable task/fault set using existing instrumentation, covering accepted behavior, operator effort and all-attempt consumption rather than model claims or only successful units.

## Scope

Research and decision support only. Recheck current code and the open and archived backlog before concluding; the originating assessment used revision eaf7a5e. Write docs/research/delivery-evaluation-baseline.md with the sections named by the criteria. The future report is proposed; it need not exist when this task is minted.

No runtime implementation, live delivery launch, paid model experiment, grant change or automatic follow-up mint is authorized by this task. Existing authorized evidence may be inspected read-only. If evidence is unavailable, state the gap and give a bounded next step; do not fabricate results or reopen unrelated settled decisions. Retain the operator's choice over product policy and implementation follow-ups. Keep private transcripts and machine-specific paths out of committed reports.

## Starting evidence

docs/PROGRAM.md:1550; docs/research/program-pm-practice.md:226-239; chain/program-model.mjs:180-204; tests/program-brief.test.mjs; docs/research/program-caching.md:257-284. Primary sources: https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents ; https://www.anthropic.com/engineering/infrastructure-noise ; https://huggingface.co/blog/is-it-agentic-enough ; https://arxiv.org/abs/2603.24755v2 .

The references are starting points, not proof that every earlier conclusion remains current. Recheck external claims against primary sources and date the observations. Separate benchmark evidence, engineering case studies and emulation; do not transfer their savings or resource constants to Orbit as measured results.

## Dependencies and follow-up

RS-MUW7E096YMB7, DO-MUW8WRA5FLE3, AR-MUW7E24G3OEG, EN-MUW7DO14XE9G, CH-MUW7E55C9GJ5. Historical dependencies supply the already-landed contracts and research; new dependencies supply the evidence this exploration consumes. Missing live data in a completed prerequisite is a limitation to report, not permission to invent a baseline or run a paid experiment.

Recommend the smallest supported change, no change, or a bounded future experiment, with relative effort and ownership. Do not implement the recommendation as part of this exploration. Structural report checks are necessary but insufficient: completion requires the substantive acceptance criteria and source-paired review.
