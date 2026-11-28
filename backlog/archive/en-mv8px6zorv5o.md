---
id: EN-MV8PX6ZORV5O
title: Refuse a memory swap while a program lane or dispatched agent is live, with a typed live override
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit memory swap` (plugin/scripts/memory-swap.mjs) refuses, naming what is live, while the project has a live chain run or program lane (chain/run.mjs's runIsLive over the runs under CHAIN_RUNS_DIR or <main>/.orbit/chain) or a live dispatched agent (ops/agent_holds.mjs's AGENT records); it proceeds only when the operator's typed confirmation is the live override the refusal names, and with nothing live the existing typed confirmation is unchanged. The MEMORY browser's alt-s shows the refusal in its bar. tests/memory-swap.test.mjs covers live run, live agent, nothing live and the override, over fixtures, never the operator's memory folder."
    check:
      command: node --test tests/memory-swap.test.mjs tests/ops-memory-view.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/MEMORY.md's consolidation paragraph and docs/OPS-MENU.md's MEMORY section say the swap waits for a quiet point (no live lane, run or dispatched agent), name the override and why it exists, and say that consolidate (a proposal only) stays free at any time."
    check:
      command: grep -q 'quiet point' docs/MEMORY.md && grep -q 'quiet point' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-ops-docs-0-1, unit: 5, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 652, cycle_minutes: 24, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

A swap replaces the index every new session loads. Done while a program or batch run is live, units dispatched
after it start with a different memory from the units before it, so one run's agents disagree about what the
project knows, and a design-map study's exposure control (docs/DESIGN-MAP.md, "Design-map study") no longer
holds across the run. Today `orbit memory swap` checks the inbox snapshot, the strict lint and the archive
targets, and reads a typed confirmation; it does not look at what is live.

Operator decision (2026-10-15, from the Ops triage): the swap waits for a quiet point and refuses otherwise,
with a typed override for the operator who knows better; consolidate stays free, because it only writes the
three proposal artefacts. Housekeeping actions elsewhere (PULL, cleanup, REFRESH) get row-level awareness
rather than locks (BF-MV8PX8D3PZ8W); the swap is the one whole-index action, so it alone gets the guard.

The live facts already exist: `runIsLive` in chain/run.mjs for runs and lanes, and agent_holds.mjs's AGENT
records for dispatched agents (the BACKLOG view's In-flight tags come from them). Reuse them; do not add a
second liveness probe. A follow-up may show "quiet point now" on the MEMORY row when the inbox is at its
trigger and nothing is live; that is not required here.

Agent decision (2026-10-24, yolo): use the exact terminal phrase `swap live` for the live override and retain `swap` at a quiet point. Why: it extends the existing typed confirmation without weakening its terminal guard. Alternatives: add a force flag (rejected: a scripted flag is not a typed live override); require the run id in the phrase (rejected: multiple live runs and agents make it cumbersome).
