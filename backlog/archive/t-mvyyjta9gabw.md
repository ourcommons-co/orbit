---
id: T-MVYYJTA9GABW
title: Diagnose handoff delivery and clipboard failures without promising unsupported restore
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
unblock: { kind: build, effort: hard }
created: 2026-11-02
origin: { by: operator }
type: BF
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A new subprocess regression proves save/load share canonical cwd identity (including symlink aliases), and reports missing/expired/already-consumed/failed delivery distinctly without reinjecting twice or weakening consume-before-output. Existing one-shot tests still pass."
    check:
      command: "node --test tests/handoff-delivery.test.mjs tests/handoff.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Save reports disk and clipboard outcomes separately; sandbox-denied write fails before copying, denied/missing/timed-out clipboard preserves saved contents, and a Codex/no-loader caller receives an accurate manual or supported-provider recovery action instead of an unconditional /clear promise. No clipboard content is logged or real clipboard used by tests."
    check:
      command: "node --test tests/handoff-diagnostics.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Command/help text matches these outcomes and explains which provider boundaries load handoff versus the durable plan; no sandbox weakening or automatic permission bypass is introduced."
    check:
      command: "node --test tests/handoff-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence, including scan and static safety."
    check:
      command: "npm test"
      expected_exit: 0
  - id: AC5
    done: true
    text: "Handoff documentation distinguishes optional canonical plan/step references and routing intent from current execution authority: pasted narrative or an old model/effort choice cannot restore a grant or apply a route. Pin this contract in docs tests; keep consume-before-output and one-shot delivery unchanged. Any structured reference this task emits must validate canonical identity and be withheld when stale or foreign; no routing store or required router dependency is introduced."
    check:
      command: "node --test tests/handoff-docs.test.mjs"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.43172, session: 44ee7182-ced2-4719-b54f-dfe9f54d811f, usage: { input: 126, cache_creation: 164318, cache_read: 9390258, output: 61931 } }
---

Repair the reproducible handoff diagnostics and cwd/provider mismatch in docs/research/durable-plan.md. Keep handoff for rich one-shot narrative; durable plans replace only its checklist-carrying role. This does not claim to solve the historical clipboard fixture incident owned by T-MVG44YQFNNVZ.

Tests that prove it: fake clipboard processes with real subprocess exit/error results, controlled denied write/execute, different cwd, symlink cwd, double consumption, expiry, consume failure and Codex with no loader. New tests are proposed. Preserve the real successful-copy assertion and current timeout; do not select a repair for the unrelated historical load flake without its required evidence.

## Initiative and routing crossover

Part of [EN-MVZ2GQPWX1P7 — durable agent plans](../en-mvz2gqpwx1p7.md). The
[initiative overview](../../docs/plans/durable-agent-plans.md) is the stable reference. Related model-routing
research: [RS-MVX72DYBKZEK](rs-mvx72dybkzek.md). The
[Router design baseline](../../docs/superpowers/specs/2026-11-02-model-routing-design.md#persistent-choices-and-restoration)
is authoritative for select/revalidate/revise and explicit task/stage inheritance; D3 settles its persistence interface.
No routing activation or native experiment is authorized by these compatibility requirements.

This task owns the residual one-shot handoff diagnostics. Routing persistence belongs to the canonical plan and dispatch integration, not clipboard text; explain this distinction in recovery guidance.

Operator requirement (2026-11-02): model router choices must persist on dispatch of new tasks or initiatives, including model/effort per plan stage. Do not remake a choice merely because of dispatch or context loss; new facts or changes requiring a different plan or effort can justify an explicit revision.

Handoff remains narrative delivery, not a competing plan or route record. Document revalidation of any referenced decision after clear/resume; an old recommendation cannot silently select a new worker. If the repair emits structured references, extend delivery fixtures for foreign/stale identity; otherwise do not widen the bugfix into implementing that feature. Routing and durable-plan work can proceed independently of clipboard diagnostics.

Revalidate scope, qualification, capabilities, authority and availability before execution; dispatch, restore
and checklist progress alone must not rerun suitability prediction. Materially different child requirements need
a separate assignment. Unavailability holds visibly or uses an already-authorized qualified fallback; affected
revisions retain history and unaffected assignments. The umbrella owns final integration evidence.

## Research and scope

See [durable-plan research](../../docs/research/durable-plan.md), especially its probe limits and proposed interfaces. Do not treat a plan as permission to act, and do not make task completion synonymous with every step being mechanically checked. All proposed test files must be implemented by this task.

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

## Reproduction, cause and fix (2026-11-03)

**Reproduced first.** `node --test tests/handoff-delivery.test.mjs tests/handoff-diagnostics.test.mjs` on the parent
commit (6247b21f): all 12 new cases failed. R1 failed with `saved under the canonical folder, not the alias` (the save
through a symlink alias wrote `projects/<slug of the alias>/handoff.md`, which a `/clear` whose payload names the real
folder never reads); R3/R4/R5 got empty stdout and stderr for consumed, expired and failed delivery alike; every
diagnostics case got the single `Type /clear: the new session starts from this handoff.` line regardless of provider
or clipboard result.

**Root-cause hypothesis (confirmed).** Save and load each slug `path.resolve(cwd)` (`plugin/lib/claude-paths.mjs:30`,
called from `handoff-save.mjs:40` and `handoff-load.mjs:23`), a lexical path, so two names for one folder key two
different files. Separately, the loader's catch-all (`handoff-load.mjs:34`) and early `process.exit(0)` returns
collapse missing, expired, consumed and failed into silence, and the save's fixed last line (`handoff-save.mjs:61`)
promises a `/clear` restore that only Claude Code's plugin hook gives. Confirming evidence: R1 passes once both sides
key by `realpathSync` and nothing else changes; refuting evidence would have been R1 still failing with canonical keys.

**Fix.** `plugin/lib/handoff.mjs` holds the one canonical key (`handoffDir`), the read-only `handoffStatus`, and
`consumeHandoff` (rename before returning text, under the existing lock). The loader reports each outcome distinctly
(stderr for consumed/expired, a `systemMessage` for failed, nothing for missing) and gains `--status`; the save prints
`disk:`, `clipboard:` and `next:` lines with a provider-specific recovery. Consume-before-output, one-shot delivery,
the 24-hour expiry, the 3000 ms clipboard timeout and the successful-copy wording are unchanged. No structured plan or
route reference is emitted, so no foreign/stale identity fixture was needed. Siblings: `ops/stranded_resume.mjs:176`
already reads the handoff under `realpathSync(dir)`, so it agrees with the canonical key; none found.

Agent decision (2026-11-03, yolo): an expired handoff is reported on stderr and by `--status`, not as a user-visible `systemMessage`. Why: the existing one-shot test pins empty stdout for an expired handoff, and a notice on every later `/clear` would surprise sessions the 24-hour rule exists to protect. Alternatives: a `systemMessage` on each `/clear` (rejected: changes an existing tested contract and repeats until deleted); silence as before (rejected: AC1 requires expired to be told apart).
Agent decision (2026-11-03, yolo): the provider is read from the caller's environment (`CLAUDECODE` for Claude Code, `CODEX_THREAD_ID` for Codex; neither or both is unknown and gets the manual recovery). Why: these are the variables Orbit already uses to tell the providers apart (`ops/task_actuals.mjs`, `ops/dispatch_headless.mjs`), and an ambiguous caller is told the truth instead of guessed at. Alternatives: a new `--provider` flag (rejected: one more interface the command must pass correctly); always promising `/clear` (rejected: H3 shows Codex never loads it).
Agent decision (2026-11-03, yolo): a failed consume shows the operator a `systemMessage` naming the file and error code while still exiting 0. Why: AC1 needs failed delivery reported, and the hook must never block; the message carries no handoff text. Alternatives: stderr only (rejected: invisible to the operator, the reported symptom); a non-zero exit (rejected: violates the never-block convention).
