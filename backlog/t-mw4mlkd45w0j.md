---
id: T-MW4MLKD45W0J
title: "PlanFence for orbit plan: derived_from on every revision, orbit plan validate, and an append detector"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit plan` records derived_from { task_file_sha, deps, base_sha, kind_template_sha, pack_revision } on each revision; `orbit plan validate` exits 3 replan-required naming each changed input the first time and blocks the second; a revision is refused when a step id repeats, when the change only appends at the tail with every prior block byte-identical, when Status/Next exist twice, or when a pinned section changed silently. Steps gain result and external_job_id."
    check:
      command: test -f tests/durable-plan-fence.test.mjs && node --test tests/durable-plan-fence.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/DURABLE-PLAN.md documents derived_from, validate and the append rule.
    check:
      command: grep -q 'orbit plan validate' docs/DURABLE-PLAN.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.757579, session: 801ad561-651f-4726-b581-52ca493c27dc, usage: { input: 36, cache_creation: 160100, cache_read: 1918973, output: 54642 }, context_pct: 17.5 }
---

**Why.** `orbit plan` already has immutable revisions, CAS and per-step `semantic_revision` (`lib/durable-plan.mjs`),
but nothing cites external inputs and nothing checks them before a protected action. PlanFence's live study: owner-head
freshness valid 0/30, lineage validation 30/30 with 0 invalid actions, 231 ms per action. An appended plan is a rival
value for the same key; one rival statement multiplied retrieval loss 9–110× while neutral filler cost nothing (Liu,
126k trials). §5 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** Fields, `validate` (exit 3 once, block on the second consecutive mismatch), the append/silent-rewrite detector at
the CLI, `result` (short text or §sha handle) and `external_job_id` on steps. Backwards compatible: old records validate
as "no citations" and pass. CHANGELOG line.

Agent decision (2026-11-07, yolo): revisions inherit `derived_from`, and only create, replace or `update` with `"replan": true` cite new inputs. Why: re-citing on every write would let a progress update silently clear a mismatch. Alternatives: re-cite on every revision (rejected: launders any change before validate sees it); a separate `orbit plan replan` verb (rejected: an extra verb for what one update field declares).
Agent decision (2026-11-07, yolo): `task_file_sha` leaves out the lifecycle fields (`status`, `owner`, `stream`, `blocked_reason`, `actuals`, `route`, each criterion's `done`). Why: an agent ticking its own criterion or closing its task changes no input its plan came from. Alternatives: hash the raw file bytes (rejected: every `ac` mark would force a replan); hash only the criteria and body (rejected: a changed `kind` or `depends_on` would go unseen).
Agent decision (2026-11-07, yolo): `base_sha` is the fork point with the base branch, not its head. Why: the study this task cites found owner-head freshness valid 0/30 and lineage 30/30. Alternatives: cite `origin/<base>`'s head (rejected: every landing elsewhere would be a false mismatch); cite HEAD (rejected: every commit of the task's own work would be one).
Agent decision (2026-11-07, yolo): the mismatch count is a disposable `fence-state.json` beside the record, and blocked exits 5. Why: a check must not move other writers' compare-and-swap, and a caller must tell a block from a first mismatch. Alternatives: count in plan revisions (rejected: validate would write history and race writers); blocked as exit 3 with a different state (rejected: a script reading only the exit code cannot tell them apart).
Agent decision (2026-11-07, yolo): the append detector runs only for the `orbit plan` CLI, through a `fence` option on `writePlan`, under the writer lock. Why: the task places it at the CLI, and native capture must record a task its client already created. Alternatives: fence inside `transition` (rejected: Claude's TaskCreate adds at the tail and would be refused); check before taking the lock (rejected: it would compare against a revision that may be stale).
