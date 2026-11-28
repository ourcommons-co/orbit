---
id: T-MVYYJT2CVD48
title: Show durable plan progress in each agent tab using shared observations
status: DONE
owner: agent
stream: implement
points: 8
depends_on: ["T-MVYYJF7KPA26", "T-MVYYJSE8WK8D", "T-MVYYJSM9XOZF"]
blocked_reason: null
unblock: { kind: build, effort: hard }
created: 2026-11-02
origin: { by: operator }
type: EN
kind: ops-view
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "Pure view functions render goal, named done/current/remaining steps, revision/change indication, worktree+branch, task ids, PR+head check state and stale/unavailable/conflict labels from fixture snapshots. Unknown checks never appear green; terminal control text is escaped; rendering writes nothing. Show requested versus observed model/effort for the current stage, assignment provenance/revision and unknown or mismatch states without triggering selection."
    check:
      command: "node --test tests/durable-plan-view.test.mjs"
      expected_exit: 0
  - id: AC2
    text: "Claude statusline keeps ccusage caching while plan revisions refresh independently; Codex full view lives in its own tab alongside the agent and respects terminal resize/exit. Native task-progress and pull-request-number are optional supplements, not a script API or full-plan substitute. Headless/unsupported terminals get a bounded explicit fallback."
    check:
      command: "node --test tests/durable-plan-tab.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Observer subscriptions reuse lib/backlog-state.mjs and ops/backlog_observer.mjs; one collector projects canonical plans without per-tab transcript scans, network polling or full archive copies. Version/identity gaps produce stale state and read bounds are tested. PR results carry checked head and observation time."
    check:
      command: "node --test tests/durable-plan-observations.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md documents the in-tab plan view, keys/fallbacks and its Behaviour the tests pin list; help and status-line installation/opt-out behavior match."
    check:
      command: "node --test tests/durable-plan-view-docs.test.mjs"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence, including scan and static safety."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC6
    done: true
    text: "When optional routing observations exist, render intended and actually applied harness/host/model/effort separately with parent/step identity, policy evidence, stale/blocked/fallback state and an actionable reason or missing decision. Missing observations remain unknown; a stored preference is never shown as applied. Use the shared projection, not a second transcript scanner or authority store; ordinary plans without routing remain supported."
    check:
      command: "node --test tests/durable-plan-view.test.mjs"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 17.7411, session: 36fce6fb-3367-4463-a2e0-421288132463, usage: { input: 1048, cache_creation: 666143, cache_read: 17100577, output: 106554 } }
---

Build the in-tab plan view from docs/research/durable-plan.md on PR #1015’s shared observer. Claude adds a fresh local plan segment outside the 300-second ccusage cache. Codex has fixed native status-line items but no script callback: qualify a same-tab companion pane for the full record, with a plain in-conversation fallback if the terminal cannot host it. Mirror uses the same companion/fallback and reports unavailable native observations honestly.

Tests that prove it: pure rendering fixtures, before/after filesystem digest, narrow/wide terminal geometry, initial empty plan and mid-work replan, shared subscriber fan-out, collector restart, replaced transcript, old PR head, offline checks and ccusage refresh lag. Test shell/zsh wiring both by source pin and real scratch invocation; shellcheck or zsh -n as appropriate. Proposed test files above. Do not invent a Codex command-status-line config or write ANSI over the running TUI.

## Initiative and routing crossover

Part of [EN-MVZ2GQPWX1P7 — durable agent plans](en-mvz2gqpwx1p7.md). The
[initiative overview](../docs/plans/durable-agent-plans.md) is the stable reference. Related model-routing
research: [RS-MVX72DYBKZEK](archive/rs-mvx72dybkzek.md). The
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#persistent-choices-and-restoration)
is authoritative for select/revalidate/revise and explicit task/stage inheritance; D3 settles its persistence interface.
No routing activation or native experiment is authorized by these compatibility requirements.

Show the current stage’s requested and observed model/effort, assignment revision/provenance and unknown or mismatch state. The view reads shared observations and never selects a route or treats requested configuration as proof of actual execution.

Operator requirement (2026-11-02): model router choices must persist on dispatch of new tasks or initiatives, including model/effort per plan stage. Do not remake a choice merely because of dispatch or context loss; new facts or changes requiring a different plan or effort can justify an explicit revision.

Include fixture states for qualified fallback, predictor unavailable, controller unavailable, hard-cap hold, advisory warning, stale choice after replan and unknown applied effort. Present the router/supervisor decision packet with a supported recommendation or explicit evidence gap. The view does not infer recommendations or renew grants. Keep rendering bounded and preserve the existing no-write/no-network contract.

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

- Agent decision (2026-11-03, yolo): the Codex/Mirror "same-tab companion pane" is a companion Ghostty tab beside the agent's tab (new tab, agent tab keeps focus), opened by `wt plan` or opt-in `ORBIT_PLAN_PANE=1`. Why: Ghostty's AppleScript dictionary on this machine exposes tabs and `perform action` but no scriptable split with a command, and Orbit already opens agent tabs this way (`_agent_tab`); a tab never writes ANSI over the running TUI. Alternatives: a `new_split` keybind action (rejected: cannot start a command in the new split or target it by id from a script); an overlay drawn into the agent's terminal (rejected: the task forbids writing ANSI over the running TUI).
- Agent decision (2026-11-03, yolo): the Claude status-line segment reads the worktree's record directly (`orbit plan view --once --compact --no-pr`), not through the observer socket, while the companion subscribes to the shared observer. Why: a status-line draw must stay bounded and must never start the per-user observer or a network call; the direct read is one bounded file read with the same projection code. Alternatives: subscribe from every draw (rejected: starts or holds the observer per draw and adds socket latency); cache the segment with ccusage (rejected: the task requires plan revisions to refresh independently of the 300-second cache).
- Agent decision (2026-11-03, yolo): PR check state comes from an explicit `gh pr list --head <branch>` in the companion, at most once a minute or on `r`, carrying the checked head and time; the status line never calls gh. Why: the observer must stay network-free and the existing PR caches (`_ops_prs_refresh`) live only in a menu session's temp directory. Alternatives: add network polling to the observer (rejected: breaks its no-network contract); read the menu's temp PR cache (rejected: not present outside an Ops session).
