---
id: BF-MWSO8QUCCWH9
title: Close several tasks from one session without stamping the session's running total on each
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Two tasks closed one after the other by one interactive Claude session (no ORBIT_DISPATCH_RUN), with more usage in its transcript at the second close: the second block's `cost_usd` and every `usage` counter are only what the session added since the first close, or absent; the two blocks together never exceed the session's own totals. Closing the first again still refreshes it without counting it twice, and a single task closed by its own Ops or headless session records what it records today. The case 'actuals: a session that closes several tasks never records one total twice' in tests/backlog-cli.test.mjs holds it and fails on the code before the fix, where the second block carries the whole running total."
    check:
      command: "grep -q 'actuals: a session that closes several tasks never records one total twice' tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "An interactive session that closes a task a headless dispatch did (a run folder under the state's dispatch/ names that task and another session) does not stamp its own harness, model, cost or usage on it: the block is the dispatched session's, when its record is readable, else absent. With no such run, the interactive close behaves as in AC1. The case 'actuals: closing a task another session did does not borrow the closer figures' in tests/backlog-cli.test.mjs holds it and fails on the code before the fix."
    check:
      command: "grep -q 'actuals: closing a task another session did does not borrow the closer figures' tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    done: true
    text: "backlog/README.md's paragraph on dispatched actuals says what a close records when its session has already closed another task, and when another session did the work, in place of the bare statement that a block is a cumulative session snapshot; docs/CONFIG.md's sentence on a close outside a batch run agrees. changelog.d/bf-mwso8quccwh9.md has one bullet on it."
    check:
      command: "grep -q 'closes several tasks' backlog/README.md && test -f changelog.d/bf-mwso8quccwh9.md"
      expected_exit: 0
  - id: AC4
    done: true
    text: "backlog/bf-mwq52f62h98s.md no longer carries session b45025e9's running total (6.072002): its block is the session's growth since it closed BF-MWQ3AWA6HXDX, or is removed, and this task's body records which and why, and why BF-MWQ3AWA6HXDX's 3.309408 (the same session's first close) was kept or removed. No other closed task is edited. Review item: the reasons are reviewed in the pull request."
    check:
      command: "! grep -q 'cost_usd: 6.072002' backlog/bf-mwq52f62h98s.md && grep -q '^## The two corrected figures' backlog/bf-mwso8quccwh9.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/task_actuals.mjs" }
    - { kind: path, ref: "ops/backlog_cli.mjs" }
    - { kind: path, ref: "tests/backlog-cli.test.mjs" }
    - { kind: doc, ref: "backlog/README.md" }
    - { kind: doc, ref: "docs/CONFIG.md" }
  outputs:
    - { kind: interface, ref: "closeActuals and dispatchedActuals: the growth since the session's last close, and no block borrowed from the closer", ac: [AC1, AC2] }
    - { kind: doc, ref: "backlog/README.md and docs/CONFIG.md, dispatched actuals", ac: [AC3] }
    - { kind: path, ref: "backlog/bf-mwq52f62h98s.md", ac: [AC4] }
  effects:
    writes: ["tests/mirror-dispatch.test.mjs", "ops/task_actuals.mjs", "ops/backlog_cli.mjs", "tests/backlog-cli.test.mjs", "backlog/README.md", "docs/CONFIG.md", "backlog/bf-mwq52f62h98s.md", "backlog/bf-mwq3awa6hxdx.md", "changelog.d/bf-mwso8quccwh9.md", "backlog/bf-mwso8quccwh9.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a206be-bf28-7181-a307-bf5f5a86a7e7, usage: { input: 74226, cache_read: 1849856, output: 9547 }, context_pct: 19 }
---

`backlog_cli.mjs done` records the closing session's whole running cost and tokens on each task it closes. A session
that closes several tasks counts its earlier work again on every one, and a session that only closes another agent's
task records itself as the one that did it. Readers sum and average these blocks.

## Evidence

- Session b45025e9 (interactive, 2026-11-21 to 2026-11-23). Two closes are on main: BF-MWQ3AWA6HXDX with
  `cost_usd: 3.309408` and BF-MWQ52F62H98S with 6.072002, cumulative in one session. Its later closes stamped 7.87
  (T-MWA9ASKQY63Q), 23.72 (T-MWINU9DKL4C8), 79.06 (EN-MWQ2ZKMTWCUI) and 115.23 (EN-MWRSKKN0XYKY), and those four blocks
  were removed by hand before each commit.
- Three of those four were not that session's work at all: a headless Codex worker did T-MWINU9DKL4C8, and the two
  initiatives were drained. The stamped block said Claude.
- It is not one session. On main 520756af one interactive session (f40c12b9) is recorded on 18 closed tasks with
  `cost_usd` rising from 17.04 to 158.39, and others on 16, 9, 9 and 7. Summing them counts the early work up to 18 times.

## What is wrong

Verified on origin/main 520756af. `dispatchedActuals` (ops/task_actuals.mjs) finds the session (the calling Claude
ancestor, CODEX_THREAD_ID or Mirror's record) and returns `sessionActuals` over its whole transcript. Nothing asks
whether that session already recorded a block on another task, or whether the task was another session's: only a
*headless* launch is matched to its task (`headlessSession`). The ledger (ops/backlog_ledger.mjs) and the plan selector
(ops/plan_select.mjs `observationsOf`) read `actuals.cost_usd` as the task's own cost.

## Was this intended?

Searched before minting. CH-MVNHYCNRJOTS (done, 2026-10-25), which added these blocks, is about a *dispatched* task, and
backlog/README.md says "These are cumulative session snapshots at closure, including any earlier work in a resumed
session": one task's session, resumed. No closed task or doc decides what a session that closes several tasks records.
The one recorded decision on the same question goes the other way: BATCH takes each unit's figure as the session's
reading less its previous one, because "the delta is the one figure comparable across units" (NF-MVHPYZ7FAHYF). So a
single dispatched task keeps its snapshot, and this task covers the two cases nothing decided.

## Root-cause hypothesis

The block was designed for one session per task, and an interactive close has no such limit. Confirming evidence: a
fixture session that closes two tasks writes its total on both. It is refuted if a caller already subtracts; none does.

## How

Follow templates/kinds/bugfix.md. The smallest rule that follows BATCH's precedent: when blocks of the same session are
already on other task files in this checkout, record the totals less what those blocks sum to (an absent counter stays
absent, and a negative result is unknown, never zero). A close in another worktree may not see a block not yet merged;
say so in the README rather than guess. Whether the second case (AC2) reads the dispatch run's own record or leaves the
block out is the implementer's choice: absent means unknown.

## Out of scope

Rewriting the historical blocks of other sessions (f40c12b9's 18 and the rest), and the ledger's readers. If a reader
should skip blocks written before this, that is its own task.

## Agent decisions

Agent decision (2026-11-23, yolo): mint this although backlog/README.md calls a block a cumulative session snapshot. Why: that sentence covers one dispatched task's session, resumed; no decision covers a session that closes several tasks or another agent's task, and BATCH's recorded decision is the delta. Alternatives: mint nothing (rejected: the readers count one session's work up to 18 times and credit the closer with another harness's work); change every reader to subtract instead (rejected: two readers and a command would each need the same rule, and the stored block would still name the wrong session).

## Reproduction and localisation

Before changing runtime code, ran `node --test --test-name-pattern='actuals: (a session that closes several|closing a task another)' tests/backlog-cli.test.mjs` against the parent runtime. Both regressions failed: the second close reported input/cache_creation/cache_read/output 15/26/37/48 instead of 5/6/7/8, and the other worker's task acquired the closer's Claude block (cost 0.000946).

Confirmed hypothesis: `ops/backlog_cli.mjs:607` returns `dispatchedActuals` without consulting already recorded blocks; `ops/task_actuals.mjs:100` selects the interactive ancestor without checking dispatch history. The final call to `sessionActuals` reads the entire transcript. A caller subtraction or task ownership check would refute the hypothesis; neither exists on this path. Fix at closure accounting and interactive identity selection, preserving BATCH's separate accounting.


## The two corrected figures

Kept BF-MWQ3AWA6HXDX's 3.309408 and all its usage counters unchanged: it was the session's first recorded close,
so no earlier allocation must be subtracted. Corrected BF-MWQ52F62H98S to 2.762594 (6.072002 minus 3.309408),
with usage input 103, cache_creation 52857, cache_read 8703931 and output 29927, each its snapshot less the
first close's counter. Its model, session, harness and closure context reading remain valid. No other historical
closed task is edited. Review these reasons in the pull request.

## Implementation decision

Agent decision (2026-11-23, yolo): omit new actuals on interactive closes when local dispatch history names another or unknown worker, retaining any existing block. Why: absence is truthful and avoids choosing among retries or borrowing the closer. Alternatives: read a dispatch worker's telemetry (rejected: selecting a retry and attributing its full session adds unnecessary ambiguity); stamp the closer (rejected: credits the wrong worker and double counts its usage).

Session allocation subtracts other visible blocks of the same harness/session, excluding the task refreshed.
Missing prior counters and negative differences remain absent. The dispatch history check does not require the
worker's worktree or transcript to survive. BATCH retains its own delta accounting.

## Sibling search

Searched `closeActuals`, `dispatchedActuals` and `sessionActuals` callers in ops, chain and tests. The only ordinary
close writer is this CLI. Headless dispatch uses `dispatchedActuals` for worker telemetry under its matching launch;
it intentionally needs the session snapshot, not a task allocation. BATCH already differences snapshots. Ledger
and plan selector readers stay unchanged as scoped. No additional sibling defect found.


## Validation follow-up

The first affected run exposed the existing Mirror closure assertion in `tests/mirror-dispatch.test.mjs:555`:
it expected the same total on a later task, after another task had closed with unreadable measurements.
Updated that assertion to expect unknown usage, consistent with subtraction requiring known prior counters.
The focused case reproduced the assertion failure independently. No runtime change was needed for this correction.
