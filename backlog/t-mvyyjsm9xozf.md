---
id: T-MVYYJSM9XOZF
title: Capture and restore Codex live plans while preserving goal authority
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
kind: feature
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Actual hook subprocess fixtures capture successful update_plan whole arrays; replay is idempotent and rejected calls, disabled tools, unknown versions and truncated payloads never replace a good plan. SessionStart clear/compact/resume and UserPromptSubmit deliver the latest bounded attached revision with action-level restore tests. Restore preserves stage routing assignments and their revision; whole-array checklist updates cannot reset them."
    check:
      command: "node --test tests/durable-plan-codex.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "The adapter discovers supported/trusted project hook configuration without overwriting user config, credential copying or trust bypass; unsupported clients receive an explicit agent CLI fallback. Existing /goal objective/status/budget is read-only and attaching or restoring a checklist never creates/resumes a goal. A new thread is attached only under the authorized task identity."
    check:
      command: "node --test tests/durable-plan-codex-capability.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "Document provider/version capability, native tool opt-in, /goal versus checklist semantics, new-thread behavior, native plan approval limits and Mirror fallback; pin actual help and provider docs."
    check:
      command: "node --test tests/durable-plan-provider-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence, including scan and static safety."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC5
    done: true
    text: "Whole-array native plan replacement preserves optional routing references only through validated canonical stable-step mapping, never array position or ambiguous title matching. Fresh-thread/clear/compact restore shows intent and stale-revalidation status without applying model/effort, reviving a grant or changing /goal. Unsupported or ambiguous mapping visibly withholds the reference while preserving authoritative history."
    check:
      command: "node --test tests/durable-plan-codex.test.mjs"
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1a08d-402f-72d3-8c70-277b9f73ebc6, usage: { input: 108767, cache_read: 4177280, output: 34823 } }
---

Implement the Codex adapter and explicit fallback in docs/research/durable-plan.md. Qualify installed versions rather than assuming update_plan is present: 0.166.0 required tools.update_plan.enabled. Keep /goal as user-controlled thread objective and continuation, separate from the Orbit checklist.

Tests that prove it: child processes with sanitized 0.166.0 hook payloads; enabled/disabled update_plan, failed PostToolUse, duplicate events, fresh thread versus same-thread resume, unknown/untrusted config, clear followed by no goal, compact restoring current marker. Add a bounded live-client qualification with exact token counts. Proposed files above; retain goals permission/lifecycle authority.

## Initiative and routing crossover

Part of [EN-MVZ2GQPWX1P7 — durable agent plans](en-mvz2gqpwx1p7.md). The
[initiative overview](../docs/plans/durable-agent-plans.md) is the stable reference. Related model-routing
research: [RS-MVX72DYBKZEK](archive/rs-mvx72dybkzek.md). The
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#persistent-choices-and-restoration)
is authoritative for select/revalidate/revise and explicit task/stage inheritance; D3 settles its persistence interface.
No routing activation or native experiment is authorized by these compatibility requirements.

Restore the attached stage assignment and its revision alongside the checklist; native update_plan replaces checklist steps, not routing decisions. Keep /goal authority separate. The umbrella owns dispatch application and actual-setting qualification; no global provider-config mutation.

Operator requirement (2026-11-02): model router choices must persist on dispatch of new tasks or initiatives, including model/effort per plan stage. Do not remake a choice merely because of dispatch or context loss; new facts or changes requiring a different plan or effort can justify an explicit revision.

Coordinate stable-step reconciliation with the plan store before consuming routing intent. Test renamed/reordered/deleted and duplicate-titled steps, failed update_plan, stale plan or qualification revision and authorized new-thread attachment. A reconstructed checklist, saved routing preference or /goal is not dispatch permission; retain the old receipt and require the router to revalidate any future launch.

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

Agent decision (2026-11-03, yolo): qualify only installed Codex 0.166.0 with read-only app-server discovery, preserve stages through explicit canonical markers and reject stale delivered baselines. Why: these are the observed payload/config shapes and the store's stable-ID contract; configuration and routing authority stay outside capture. Alternatives: accept a semver range (rejected: later versions are unqualified); reconcile by title or position (rejected: duplicate titles, renames and reordering can move routing intent).

## Implementation evidence

- Adapter: `codex/hooks/durable-plan.mjs`, `lib/durable-plan-codex.mjs`, `lib/durable-plan-codex-capability.mjs`;
  read-only `orbit plan codex-capability` proposes project hooks without installation or trust changes.
- Bounded actual-client fixture: 0.166.0, normally reviewed scratch project hooks, SessionStart restoration and
  successful native update_plan committed CLIENT-84 at r3; two scripted loopback responses, all token counts zero.
- Authenticated fallback: gpt-6.1-sol/low, one read-only ephemeral turn under a 60-second wall limit; CURRENT-84
  observed, input 18,422 (cached 9,088), cache-write 0, output 62 (reasoning 0). No global config change or goal
  creation. Exec JSON did not expose a plan event; retained as fallback-only evidence after removing that harness
  assertion, not a model-driven hook claim. Full reproduction and limitations: docs/DURABLE-PLAN.md.
- Suite-green remains pending final-head ci-ok; proposed closure is conditional on CI and merge.
