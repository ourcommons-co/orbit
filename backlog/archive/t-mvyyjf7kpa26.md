---
id: T-MVYYJF7KPA26
title: Persist a versioned live plan per worktree with explicit ownership and retirement
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
unblock: { kind: build, effort: hard }
created: 2026-11-02
origin: { by: operator }
type: EN
kind: feature
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A versioned record preserves goal provenance, stable step ids/statuses, revision history, current step, task bindings and lifecycle across reload; atomic compare-and-swap rejects stale/concurrent updates and distinct worktrees stay isolated. Native task ids map without losing deleted/reordered steps. Stage-scoped model/effort assignments retain requested versus actual state, scope, provenance, revision and history; checklist-only updates preserve them and explicit revisions affect only the intended stages."
    check:
      command: "node --test tests/durable-plan-store.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "The proposed orbit plan command can create/read/update/attach/retire a plan, validates canonical Git/worktree ownership and bounded plain-text fields, rejects symlinks/foreign identities/control sequences and exposes stale/conflict states. No network call or provider config edit occurs."
    check:
      command: "node --test tests/durable-plan-cli.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "Document the shipped schema, explicit CLI, lifetime, recovery, disabled-provider fallback and trust boundary; pin help and operator docs."
    check:
      command: "node --test tests/durable-plan-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence, including scan and static safety."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC5
    done: true
    text: "Coordinate the versioned optional routing-reference extension in the Router design baseline: stable plan/step identity and decision revision survive rename/reorder; deleted or semantically changed steps invalidate affected intent. Preserve opaque references during unrelated plan updates, keep requested intent separate from immutable attempt receipts, and never interpret restored data as launch or budget authority. Absence of the extension remains supported without requiring a router implementation."
    check:
      command: "node --test tests/durable-plan-store.test.mjs"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a19c01-a940-7570-a2ac-65acdb41d239, usage: { input: 98748, cache_read: 3325056, output: 40678 } }
---

Implement the proposed canonical plan record and explicit agent CLI described in docs/research/durable-plan.md. Keep one active plan per canonical worktree with a task/run identity; allow explicit attachment, replacement and retirement. Native hooks and views consume this contract in later tasks. Never put the only authoritative copy in PR #1015’s disposable observer database.

Tests that prove it: fixture repositories with two worktrees, concurrent revision writers, rename/delete/reorder steps, failed atomic writes, corrupt/oversized/untrusted records and retirement followed by a new task. Spawn the actual CLI; verify persisted bytes and exit messages. New tests above are proposed files. Add operator-help/operator-docs pins and an Unreleased entry when shipping.

## Initiative and routing crossover

Part of [EN-MVZ2GQPWX1P7 — durable agent plans](../en-mvz2gqpwx1p7.md). The
[initiative overview](../../docs/plans/durable-agent-plans.md) is the stable reference. Related model-routing
research: [RS-MVX72DYBKZEK](rs-mvx72dybkzek.md). The
[Router design baseline](../../docs/superpowers/specs/2026-11-02-model-routing-design.md#persistent-choices-and-restoration)
is authoritative for select/revalidate/revise and explicit task/stage inheritance; D3 settles its persistence interface.
No routing activation or native experiment is authorized by these compatibility requirements.

## Implementation decisions

Agent decision (2026-11-02, yolo): keep active state and append-only snapshots in one private, atomically replaced per-worktree ledger with an exclusive writer lock. Why: retirement, history and replacement share one commit point and stale writers cannot lose revisions. Alternatives: separate active/history files (rejected: multi-file crash reconciliation would complicate the foundation); observer database authority (rejected: the observer is disposable).

Agent decision (2026-11-02, yolo): encode D3 as optional version 1 stage assignments plus immutable execution-reference summaries, documented in the Router baseline and the store guide. Why: stable IDs, explicit semantic revisions and requested/actual separation satisfy the shared contract without activating routing. Alternatives: an opaque placeholder without a stage contract (rejected: adapters could not reliably preserve or invalidate intent); full execution receipts inside plans (rejected: duplicates launcher ownership and expands sensitive payloads).

Local evidence: `tests/durable-plan-store.test.mjs`, `tests/durable-plan-cli.test.mjs` and
`tests/durable-plan-docs.test.mjs` exercise the pure contract and actual CLI, including concurrent writers and
an OS-enforced file-size write failure. The final PR head's ci-ok remains the suite-green authority.

Lesson: none. The relevant invariants are encoded in tests and the shipped schema/recovery documentation.

Own persistence of stage assignments and their provenance/history with the plan. Preserve requested model/effort separately from observed actuals; stable stage ids survive reorder and progress updates. The umbrella owns dispatch application after the router specification; this task does not implement selection policy.

Operator requirement (2026-11-02): model router choices must persist on dispatch of new tasks or initiatives, including model/effort per plan stage. Do not remake a choice merely because of dispatch or context loss; new facts or changes requiring a different plan or effort can justify an explicit revision.

Agree the optional extension contract before adapters/views depend on it. Bind intent to canonical plan and stable step IDs, with decision revision and acceptance/policy references; keep actual execution receipts separate. The observer remains a projection. Do not put credentials or whole prompts in plans. Test stale compare-and-swap, rename/reorder/delete, foreign identity, unknown extension preservation and retirement. A draft field spelling is not an approved schema; coordinate the contract without adding a dependency cycle on router implementation.

Revalidate scope, qualification, capabilities, authority and availability before execution; dispatch, restore
and checklist progress alone must not rerun suitability prediction. Materially different child requirements need
a separate assignment. Unavailability holds visibly or uses an already-authorized qualified fallback; affected
revisions retain history and unaffected assignments. The umbrella owns final integration evidence.

## Research and scope

See [durable-plan research](../docs/research/durable-plan.md), especially its probe limits and proposed interfaces. Do not treat a plan as permission to act, and do not make task completion synonymous with every step being mechanically checked. All proposed test files must be implemented by this task.

## Decisions from the brainstorm (verbatim)

- Operator decision (2026-11-01): the target is the live plan/checklist in Claude Code and Codex (steps and where
  the agent is up to), not /handoff; both angles count: the agent always knows the plan, and the operator sees it.
- Operator decision (2026-11-01): the operator's view lives in the agent's own tab and shows done, current step,
  what is left, the worktree, and ideally task id(s) and the PR.
- Operator decision (2026-11-01): where the durable plan comes from is not decided: "Needs investigation and
  research to find optimal solution." Options put to the operator: (1) hooks capture the agent's native checklist
  updates into one Orbit plan file per worktree (agent's recommendation); (2) the agent maintains an Orbit plan file
  itself (Manus / planning-with-files style); (3) both, with the goal line from the plan-mode plan or task record;
  (4) narrow fix: stop the checklist vanishing, no operator view.
- Operator decision (2026-11-01): research plus a hands-on probe before any design: survey prior art, then run
  throwaway hooks in real Claude Code and Codex sessions to measure what survives /clear, compaction, a plan change
  and a long session, and which hooks see checklist updates; end with a ranked recommendation and the build tasks.
  Considered: paper research only; skip research and spike the recommended option.
- Operator observation (2026-11-01): what works well today: after writing a plan in Codex, it asks "Approve this
  plan, start in auto mode in a fresh session?", and on yes the plan is handed to a fresh session, so the plan is
  natively carried across that one boundary.
- Operator decision (2026-11-01): fold the /handoff failures (having to paste after /clear; empty clipboard) into the
  research rather than a separate bug task, since the research may replace /handoff's role; fix later if still
  needed. Considered: separate bugfix task (agent's recommendation); leave it.
