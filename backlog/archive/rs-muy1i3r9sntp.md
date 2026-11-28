---
id: RS-MUY1I3R9SNTP
title: Explore revision-bound acceptance evidence and selective independent verification
type: RS
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - RS-MUY1I3NC2TOF
  - DO-MUW8WRA5FLE3
  - T-MUVZAARE8429
  - NF-MUW7E2Q7RX8Y
blocked_reason: null
created: 2026-10-07
kind: docs
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Describe current verification and propose a compact artifact binding task/AC identifiers, check commands/results, tested revision, missing evidence and acceptance disposition. Compare a sidecar or PR artifact with event-schema changes, including stale evidence, compatibility and trust boundaries; never equate agent assertions with executed proof. The report contains a \"Evidence contract\" section. Every claim about current behavior cites a repository path and revision or a dated primary source; verified observations, inferences and proposed changes are distinguished. Current command/path claims are paired with source checks. Proposed interfaces are explicitly labelled, never presented as shipped."
    check:
      command: "test -f docs/research/acceptance-evidence.md && grep -q '^## Evidence contract$' docs/research/acceptance-evidence.md"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Work through a seeded semantic-integration failure, stale-revision result and ordinary low-risk change. State what deterministic checks, independent review and human calibration contribute, where each is unnecessary, and a bounded retry/cost policy. Include negative cases where two individually passing changes fail together. The report contains a \"Verification cases\" section."
    check:
      command: "test -f docs/research/acceptance-evidence.md && grep -q '^## Verification cases$' docs/research/acceptance-evidence.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Using RS-MUY1I3NC2TOF's evidence or explicitly recording its absence, recommend the smallest next experiment or no change, with measurable quality/cost criteria. No mandatory extra reviewer, schema mutation, new integration service or weakening of project checks is authorized. The report contains a \"Recommendation\" section."
    check:
      command: "test -f docs/research/acceptance-evidence.md && grep -q '^## Recommendation$' docs/research/acceptance-evidence.md"
      expected_exit: 0
  - id: AC4
    done: true
    text: "The report includes \"Repository claim checks\": pairs of important report claims with source inspections or existing fixture checks, actual results and limitations. Run the relevant existing fixture suites; they establish current behavior and do not measure live-model effectiveness. A reviewer checks that the recommendation follows from the cited evidence; heading-presence commands alone do not satisfy the substantive criteria."
    check:
      command: "grep -q '^## Repository claim checks$' docs/research/acceptance-evidence.md && node --test tests/program.test.mjs tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The full repository suite passes, including backlog lint, privacy scan and operator-documentation checks. The exploration changes research documentation and its own task only; no runtime, template, schema, grant or model-policy changes."
    check:
      command: "npm test"
      expected_exit: 0
---

Determine whether a compact per-criterion evidence artifact and selective independent checking improve acceptance beyond existing agent checks and merged-tree CI. Keep required checks intact and compare incremental benefit with reviewer overhead.

## Scope

Research and decision support only. Recheck current code and the open and archived backlog before concluding; the originating assessment used revision eaf7a5e. Write docs/research/acceptance-evidence.md with the sections named by the criteria. The future report is proposed; it need not exist when this task is minted.

No runtime implementation, live delivery launch, paid model experiment, grant change or automatic follow-up mint is authorized by this task. Existing authorized evidence may be inspected read-only. If evidence is unavailable, state the gap and give a bounded next step; do not fabricate results or reopen unrelated settled decisions. Retain the operator's choice over product policy and implementation follow-ups. Keep private transcripts and machine-specific paths out of committed reports.

## Starting evidence

chain/briefs/AGENT.md:83-120; chain/briefs/PROGRAM.md:79-85; chain/program-events.mjs:13; docs/PROGRAM.md:1508; https://www.anthropic.com/engineering/harness-design-long-running-apps ; https://arxiv.org/abs/2603.21489v2 .

The references are starting points, not proof that every earlier conclusion remains current. Recheck external claims against primary sources and date the observations. Separate benchmark evidence, engineering case studies and emulation; do not transfer their savings or resource constants to Orbit as measured results.

## Dependencies and follow-up

RS-MUY1I3NC2TOF, DO-MUW8WRA5FLE3, T-MUVZAARE8429, NF-MUW7E2Q7RX8Y. Historical dependencies supply the already-landed contracts and research; new dependencies supply the evidence this exploration consumes. Missing live data in a completed prerequisite is a limitation to report, not permission to invent a baseline or run a paid experiment.

Recommend the smallest supported change, no change, or a bounded future experiment, with relative effort and ownership. Do not implement the recommendation as part of this exploration. Structural report checks are necessary but insufficient: completion requires the substantive acceptance criteria and source-paired review.

## Outcome (2026-10-08, run 2026-10-08-1-research-0-4, unit 4)

docs/research/acceptance-evidence.md, at base 1069c05. Decision: no runtime, schema or reviewer change; a zero-model-cost evidence audit (R) first, with thresholds for adopting a PR-body evidence block or asking for the merge queue.

Agent decision (2026-10-08, yolo): AC4's "a reviewer checks that the recommendation follows" was met by an independent general-purpose subagent reviewing the report against its sources; its ten findings were applied. Why: the criterion asks for a reviewer and none is otherwise recorded. Alternatives: the author's own assertion (rejected: the report argues against exactly that); routing to the operator (not needed under yolo).

Agent decision (2026-10-08, yolo): AC4's check was run with every `CHAIN_*` variable removed. Why: from a program member session, tests/program.test.mjs inherits `CHAIN_PROGRAM_SESSION_ID` and `CHAIN_PROGRAM_LEASE` and 10 lease/settlement tests fail; CI has no such variables. Alternatives: run as-is (fails for an environment reason, not the change).
