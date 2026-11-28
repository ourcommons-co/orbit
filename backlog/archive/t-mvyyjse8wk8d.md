---
id: T-MVYYJSE8WK8D
title: Capture and restore Claude live plans across session boundaries
status: DONE
owner: agent
stream: implement
points: 5
depends_on: ["T-MVYYJF7KPA26"]
blocked_reason: null
unblock: { kind: build, effort: hard }
created: 2026-11-02
origin: { by: operator }
type: EN
kind: hook
acceptance_criteria:
  - id: AC1
    done: true
    covers: hook-test
    text: "Run proposed hooks as child processes with real-shape stdin JSON: successful TaskCreate/TaskUpdate events update the record idempotently, denied/failed updates do not, TaskCompleted is only a veto event, and malformed/unrelated payloads exit safely without modifying state."
    check:
      command: "node --test tests/durable-plan-claude.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "SessionStart startup/resume/clear/compact restores a bounded versioned capsule only for a valid attachment; UserPromptSubmit checks revision/retirement. Seeded integration fixtures prove the next action uses the current revision, not merely that stdout contains a health message. Wrong worktree/task and stale/retired records are visibly withheld. Restore preserves stage routing assignments and their revision; checklist capture cannot reset them."
    check:
      command: "node --test tests/durable-plan-claude-restore.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Task-tool capability is checked for newer models; pin a list per worktree/task lifecycle only when supported and enabled. Explicit opt-in or agent file fallback is documented without silently changing global model/tool settings; restore does not resurrect a completed task or override a new user task."
    check:
      command: "node --test tests/durable-plan-claude-capability.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence, including scan and static safety."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC5
    done: true
    text: "Successful native checklist updates preserve optional canonical routing references by stable step identity; rename/reorder cannot attach a prior choice to another step, and deletion or ambiguous mapping withholds it. Restored capsules distinguish routing intent from actual receipts and mark stale decisions for revalidation; clear/compact/resume cannot revive a grant, change applied model settings or authorize a launch."
    check:
      command: "node --test tests/durable-plan-claude-restore.test.mjs"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 6.66801, session: 33840a59-5714-4a28-9323-ed07b082e3ee, usage: { input: 150, cache_creation: 227229, cache_read: 14696189, output: 95517 } }
---

Implement the Claude adapter from docs/research/durable-plan.md using successful native checklist updates plus the canonical record fallback. This is a build task; the research PR changes no installed hook or setting.

Tests that prove it: subprocess stdin/stdout/stderr/exit contract, duplicate event replay, TaskUpdate rename/status/delete, completion veto, task list id collision, two simultaneous sessions, clear/compact/resume and revision change. Include a bounded real-client smoke procedure with model/version/cost and action evidence. Do not replace one-shot handoff semantics. Proposed test files are named above.

## Initiative and routing crossover

Part of [EN-MVZ2GQPWX1P7 — durable agent plans](en-mvz2gqpwx1p7.md). The
[initiative overview](../docs/plans/durable-agent-plans.md) is the stable reference. Related model-routing
research: [RS-MVX72DYBKZEK](archive/rs-mvx72dybkzek.md). The
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#persistent-choices-and-restoration)
is authoritative for select/revalidate/revise and explicit task/stage inheritance; D3 settles its persistence interface.
No routing activation or native experiment is authorized by these compatibility requirements.

Restore the attached stage assignment and its revision alongside the checklist; capture or progress updates must not overwrite routing choices. The umbrella owns dispatch application and actual-setting qualification. Do not change global provider settings to enforce an assignment.

Operator requirement (2026-11-02): model router choices must persist on dispatch of new tasks or initiatives, including model/effort per plan stage. Do not remake a choice merely because of dispatch or context loss; new facts or changes requiring a different plan or effort can justify an explicit revision.

Consume the canonical plan extension if present. Test duplicate/late TaskUpdate events, delete/reorder, changed plan/qualification revision and clear/compact/resume. Preserve valid intent references and expose stale/unknown state without applying model or effort settings from a capsule. Router prelaunch validation belongs to the router; this adapter must not imitate it with a prompt.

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

## Agent decisions

- Agent decision (2026-11-03, yolo): the plugin hook loads `lib/durable-plan-claude.mjs` from its checkout, else from the installed copy. Why: the plugin cache holds only `plugin/`, and the store lives in `lib/`. Alternatives: copy the store into `plugin/lib` (rejected: two copies of the store contract would drift); spawn `orbit plan` per event (rejected: needs ORBIT_HOME/PATH in the hook env, and adds a process per event).
- Agent decision (2026-11-03, yolo): a session is attached by the same session id, a `/clear` in an attached session's Claude process, or `ORBIT_PLAN_BINDING`, and each attach is recorded in the plan. Why: verifiable continuity without inheriting by folder. Alternatives: match on cwd (rejected: the research forbids inheriting a plan by folder); require manual `orbit plan attach` after every `/clear` (rejected: loses the main boundary this task targets).
- Agent decision (2026-11-03, yolo): a native TaskUpdate rename is a presentation change that keeps the step's semantic revision. Why: the store contract keeps assignments across rename, and the routing state is reported as needing revalidation anyway. Alternatives: treat it as a semantic change (rejected: typo fixes would force routing revisions); withhold renames (rejected: drops real progress).
- Agent decision (2026-11-03, yolo): an agent links a native task to an existing step only explicitly, with `orbit-step:<id>` in the TaskCreate description. Why: real-client arm 0 showed the duplicate-current conflict. Alternatives: match by title (rejected: the store forbids title guessing, AC5); no link (rejected: plans seeded before tasks could never be tracked natively).
- Agent decision (2026-11-03, yolo): an update that would make two steps current, and any update on a pinned list other than the plan's own, are withheld and the agent is told why. Alternatives: demote the earlier current step (rejected: invents state); map a foreign list anyway (rejected: a shared list would corrupt two plans).
- Agent decision (2026-11-03, yolo): the capsule bound is 1600 bytes (about 400 tokens), not the research's proposed 256 tokens. Why: it leaves room for routing references, which shrink first. Alternatives: 1024 bytes (rejected: routing would almost always be cut); unbounded (rejected: amplification and cost).
