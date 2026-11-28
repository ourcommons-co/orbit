---
id: T-MW4MLL4CUE1K
title: "Typed task specs: an optional spec block (inputs, outputs, effects, capabilities) with lint, ready codes and a capability catalogue"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: backlog lint accepts an optional spec block { inputs[{kind,ref,from?}], outputs[{kind,ref,ac[],contract?}], effects { writes[], changes[] }, capabilities { required[], tier_hint }, consequence }, fails an output naming a missing criterion or a capability not in templates/capabilities.yaml; `backlog ready` reports spec_missing as a warning only, plus output_unmapped and capability_unknown.
    check:
      command: test -f tests/backlog-spec.test.mjs && node --test tests/backlog-spec.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/TEMPLATES.md documents the spec block and the catalogue; the mint brief asks for it.
    check:
      command: grep -q 'capabilities.yaml' docs/TEMPLATES.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.315737, session: ef21d0cd-e187-40b3-a730-9a8e9cc7c78a, usage: { input: 30, cache_creation: 144616, cache_read: 1659643, output: 41338 }, context_pct: 16 }
---

**Why.** Orbit types the checks (`covers`, `check { command, expected_exit }`) but not the spec: scope, interface,
inputs and outputs are free text in every task body (`ops/backlog_cli.mjs:19-57`). A compiled planner (next tasks) and
the write-set overlap check need them. CGAP's catalogue is capabilities with input/return schemas and pre/effects. §9 of
[docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** Schema in the CLI header and lint, `ready` codes, `templates/capabilities.yaml` (harness capabilities and per-route
capabilities from `chain/harnesses.mjs`), the mint brief's request. Optional for one release; EN-3 makes it required for
feature, bugfix, refactor and hook. CHANGELOG line.

Agent decision (2026-11-07, yolo): spec.consequence takes the router's own scale (low, high), imported from lib/router/eligibility.mjs. Why: section 9 says it feeds the router's existing inputs, and characterize refuses any other value, so its `medium` example would be off-scale. Alternatives: low, medium, high as the plan's example shows (rejected: a value the router cannot read); free text (rejected: not a typed field).
Agent decision (2026-11-07, yolo): spec_missing warns only on open feature, bugfix, refactor and hook tasks, in a new `warnings` array beside `reasons`, and on stderr in text. Why: those are the kinds EN-3 will require it for, and BATCH, PROGRAM and the Ready lens read `reasons`, so no live decision changes. Alternatives: warn on every kind (rejected: warns on tasks the block will never be required for); a reason with a severity field (rejected: every consumer of `reasons` would have to learn to skip it).
Agent decision (2026-11-07, yolo): output_unmapped and capability_unknown hold a task back in ready, and output_unmapped also covers a criterion no output names unless it covers suite-green, while lint leaves that mapping and an empty `ac` to ready. Why: section 9 asks for the mapping, the task's criterion lists only the broken-reference failures for lint, and lint stays permissive for drafts. Alternatives: warnings too (rejected: the criterion calls only spec_missing a warning); fail the mapping in lint (rejected: a half-written draft could not lint).
Agent decision (2026-11-07, yolo): a route row is (harness, model) with an `efforts` list rather than one row per effort, and max_context is null where the harness reports the window at run time. Why: effort changes none of the row's facts, and Orbit fixes a window only for [1m] models. Alternatives: one row per effort (rejected: dozens of identical rows); invented windows for Codex and Mirror (rejected: a guess a validator would trust).
