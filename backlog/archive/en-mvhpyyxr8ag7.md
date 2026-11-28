---
id: EN-MVHPYYXR8AG7
title: Actuals carry the harness and the routing reason beside the model, and the outcome signals the record already logs
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - NF-MVHOH10JWQDR
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`actualsOf` (ops/backlog_cli.mjs) writes `harness` (the `agent-launched` line's `provider`, else the plan snapshot's `engine.provider`), `reason` (the plan snapshot's recorded routing reason when the plan carries one, else absent), `outcome` (`accepted`, `executed`, `skipped` or `routed`, from `unit-end` and the program's `unit-accepted`, `unit-skipped` and `health` lines) and `refusals` (the count of `coordinator-refused` and `intake-decision: rejected` lines for the unit), each left out when the logs cannot give it; ACTUALS_FIELDS and `actualsErrors` accept them; `backlog_cli.mjs actuals` tables and `--json` carries them. A test in tests/backlog-cli.test.mjs drives a fixture run log with a Codex launch and a program log with one refusal and asserts the four fields, and a second fixture without them asserts they are absent."
    check:
      command: node --test tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md's `actuals` paragraph lists `harness`, `reason`, `outcome` and `refusals` with their sources and the absent-means-unknown rule, and the design note docs/research/routing-evidence.md's Routing ledger section is cited as the field list's origin."
    check:
      command: grep -q 'harness' docs/CONFIG.md && grep -q 'refusals' docs/CONFIG.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-routing-0-1, unit: 1, model: "claude-fable-5-1[1m]", harness: claude, pr: 552, cost_usd: 7.61, cycle_minutes: 24, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Follow-on from NF-MVHOH10JWQDR (docs/research/routing-evidence.md, "Routing ledger" and "Gaps"). A closed task's
`actuals` block is `{ run, unit, model, pr, cost_usd, cycle_minutes, ci_attempts, first_pass }` (docs/CONFIG.md,
ops/backlog_cli.mjs `ACTUALS_FIELDS`). It names the model and never the harness that ran it, so the one committed,
cross-machine record of what a unit cost and how it landed cannot say which provider did the work: 76 of the 77
archived blocks on 2026-10-21 name `gpt-6.1-sol` and one names Claude, and a reader has to know that `gpt-` means
Codex. It records no reason for the choice (the plan brief writes one into PLAN.md's body as an agent decision, where
nothing reads it back), and no outcome beyond `first_pass` and `ci_attempts`, though the program log already carries
`unit-accepted`, `unit-skipped`, `health` (`coordinator-refused`, `test-failure`, `second-crash`, `hang`) and
`intake-decision: rejected`.

This is the schema-adjacent change the research note flagged: new keys on `actuals` (a lint-checked block), with the
same absent-means-unknown rule the block has today. Nothing else changes: the run-log events stay as they are, and
the registry (EN-MVHPYZ2OF657) and the ledger export (NF-MVHPYZ7FAHYF) read what this writes.

`reason` reads a plan-snapshot field the plan schema does not have yet; until the plan brief records its choice in
front matter (a one-line `engine.reason`, for the registry task or a later one), the field stays absent and the test
covers the absent case. Do not widen the plan schema here.

## Tests that prove it

- tests/backlog-cli.test.mjs: `actualsOf` over hand-built run and program logs in the shapes chain/run.mjs and
  chain/program-runtime.mjs write, one case per field and one with none of them; `actualsErrors` refusing a wrong
  type for each new key; the `actuals` command's table and `--json` on a fixture archive.

## Agent decisions

Agent decision (2026-10-21, yolo): `outcome` ranks skipped over accepted over routed over executed, as chain/program-model.mjs's unit disposition does, and a standalone run's `unit-end` naming its merge commit counts as accepted. Why: one reader of dispositions already exists and the committed record should agree with it; a standalone run has no program to accept it yet did land. Alternatives: accepted only from the program's `unit-accepted` (rejected: a merged standalone unit would read as merely executed); routed over accepted (rejected: a landed unit that handed one task on still landed).
Agent decision (2026-10-21, yolo): `refusals` is written as a count, 0 included, whenever the run is a member run and its program's log is on the closing machine, and left absent otherwise. Why: with the log present, zero is a fact; without it, zero would be a guess, which the block's absent-means-unknown rule forbids. Alternatives: always write 0 (rejected: zero would mean unknown); write only a positive count (rejected: a reader could not tell no refusal from unknown).
Agent decision (2026-10-21, yolo): a program `health` line concerns this unit when its `run_id` is the run's and either its `first_unit` is the unit or the unit is the last one the run started. Why: the line's `first_unit` is the lane's restart unit (2026-10-20-1's log names 3 for a failure at unit 2), so the run's open unit at the ending is the one the line is about. Alternatives: lane and `first_unit` as `first_pass` matches today (rejected: misses the real shape, recorded as found work); `run_id` alone (rejected: a run spanning units would count every ending for every unit).
