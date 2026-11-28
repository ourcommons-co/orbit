---
id: T-MVQ5MDSUCZAU
title: REFRESH must honour tasks reserved by unfinished program stages
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 3
depends_on: [BF-MVNNIB5CODSV]
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Over a fixture with a non-terminal program reserving a TODO task in an unfinished stage and no live run, REFRESH excludes that task from every writable pile and names its program and stage. The named regression fails before the fix and passes afterward.
    check:
      command: "grep -q 'REFRESH respects unfinished program reservations' tests/backlog-refresh.test.mjs && node --test tests/backlog-refresh.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: Malformed program state or log refuses REFRESH instead of treating reservations as absent; terminal programs, ended stages and disposed tasks release reservations. Keep the existing live-agent, worktree and batch refusal cases.
    check:
      command: "grep -q 'REFRESH refuses unreadable program reservations' tests/backlog-refresh.test.mjs && node --test tests/backlog-refresh.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a17bfa-52b7-78c3-9f0a-f202b0c48d6f, usage: { input: 93034, cache_read: 1697792, output: 10609 } }
---

Found while implementing BF-MVNNIB5CODSV. `ops/backlog_refresh.mjs:140` fills only `live.batch`;
`heldReason` at line 48 handles agent, worktree and batch tags only. REFRESH can therefore close or unblock
a task reserved by an unfinished program stage before its member run starts, causing the same unseen drop
that BACKLOG and dispatch now prevent.

Reuse `ops/program_claims.mjs` separately from batch claims when gathering REFRESH facts. Honour its program
holds and fail closed on its read errors before producing writable piles. Do not broaden the program's own
start-time batch claim checks. The program reservation lifecycle is documented in docs/OPS-MENU.md.

Related: BF-MV8PX8D3PZ8W added REFRESH's existing live claims; BF-MVNNIB5CODSV adds the reservation reader
this task depends on. No duplicate program-reservation REFRESH task was found in the backlog, archive or log.

## Tests that prove it

Use the existing fixture in tests/backlog-refresh.test.mjs, writing a program.json snapshot and log.jsonl
under CHAIN_PROGRAMS_DIR. Add the named AC1 case before implementation and record its failing command and
output. Cover both a future stage and a started stage between runs. AC2 supplies malformed JSON and a missing
log, plus terminal, stage-end, unit-skipped, unit-superseded and task-transferred release cases. Assert both
summary reasons and exclusion from every writable pile. Keep filesystem writes inside fixture directories.

## Hypothesis to confirm

REFRESH never loads program reservations, and heldReason lacks a program case. Confirm by running AC1 on the
parent; if it already excludes the reserved task, investigate again before selecting a fix. Follow the bugfix
kind procedure, consult the routed design map after reproduction, and record root-cause evidence in this task.

## Reproduction and root cause

Before any runtime change, added the named regression on parent
`4dae5f19c55e27a7ffb6d175e91ecf47d4b8e587` and ran:

```sh
node --test --test-name-pattern='REFRESH respects unfinished program reservations' tests/backlog-refresh.test.mjs
```

Exit 1: both `future stage` and `started stage between runs` failed with
`AssertionError [ERR_ASSERTION]: closable excludes reserved tasks`; actual was
`[{ id: 'T-CLOSEME00001', title: 'Task T-CLOSEME00001' }]`, expected `[]` (0 pass, 3 fail
including the parent test). The fixture also reserves a TODO, an unblockable and an unjudged task;
there is no member run directory.

Root-cause hypothesis, stated before the fix: `scanLive` in `ops/backlog_refresh.mjs:140`
only populates batch claims, and `heldReason` at lines 57–60 drops the program tag already
supported by `backlog_view.mjs:234`. Consequently `piles` sees a program-reserved row as
unheld and offers it for closing or unblocking. The parent failure confirms the missing
hold. Loading `scanProgramClaims` independently and handling its program tag should make
both cases pass; if either still offers a reserved task, this hypothesis needs revisiting.
Reader errors must abort scanning before piles are produced.

The fix adds the separate program reader to `scanLive`, passes the backlog rows so routed
tasks release their holds, and uses the reader's program/stage phrase for program tags.
Program errors throw before the initial piles, worktree rescan or final mutation check.
The original named regression now passes for both stages. Batch readers and program
start-time admission are unchanged.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Consulted after reproduction and the hypothesis, before the runtime fix, using the launch's
design-map session. Project hybrid/rerank was unavailable because the configured embedding
Python was absent; the identical project query succeeded with ordinary search. Domain queries
used ordinary search. Two fitting entries were read; no queries were rephrased.

Queries, in order (project first):
- project: "what broke when REFRESH live claims omitted unfinished program reservations"
- testing-and-verification: "Prefer regression tests with real program snapshots and logs when verifying reservation lifecycles"
- code-design-and-refactoring: "Prefer reusing a separate reservation reader over duplicating lifecycle logic when adding a consumer"
- reliability-and-operations: "Prefer refusing mutations when reservation state is unreadable over treating read errors as absent holds"

- SEAG-11-SIZE_AND_SCOPE_DISTINCT: applied: the narrow REFRESH reservation tests execute the real reader and CLI against scratch repositories; their resources are fixture files, git and child processes, with agent probes and publication stubbed.
- PHA2D4B19133C04F6A59D1-S1-MEMBER_EVENTS_WITHOUT_SLOT_METADATA: not applicable: REFRESH consumes snapshot reservations, not member-event slot provenance.
- none found with fitting applies_when in code-design-and-refactoring or reliability-and-operations.

## Agent decisions

Agent decision (2026-10-27, yolo): reuse the program reader in REFRESH's shared live scan and abort on its errors. Why: all three existing safety scans then protect reservations with the documented lifecycle. Alternatives: add program holds to batch claims (rejected: would block a program on its own reservation); filter only the initial picker (rejected: would miss holds acquired before mutation).

## Found work

Sibling search covered `inFlightTag`, `scanBatchClaims` and `scanProgramClaims` callers.
BACKLOG and dispatch already load program claims. The program start's live-batch-only checks
are intentional. REFRESH also discards batch reader errors: recorded separately as
T-MVQAHVHW8QZ9 — REFRESH must refuse unreadable batch claims before offering writable piles.

Lesson: none. The violated reservation invariant is covered by the regression tests.
