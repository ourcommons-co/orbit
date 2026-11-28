---
id: EN-MUYTT40FFTAW
title: Run program and BATCH unit agents on Codex as well as Claude, chosen per plan
type: EN
status: DONE
owner: agent
stream: implement
points: 8
depends_on: []
blocked_reason: null
created: 2026-10-08
kind: feature
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "plan-check accepts an optional `engine.provider` of `claude` or `codex` (default `claude`, so every existing plan checks unchanged), refuses any other value, refuses a model that does not belong to the named provider (a `gpt-*` model under `claude`, a Claude model under `codex`), and records `engine.provider` in the plan snapshot. A `codex` plan without a model gets a documented Codex default model."
    check:
      command: "node --test tests/plan-check.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "With `engine.provider: codex`, chain/launch-agent.sh starts the unit headless with `codex exec --json` (non-interactive, approvals off, the model from the plan, the handover as the prompt), in the same checkout, hold-file release, ulimit, log path and environment (`CHAIN_*`, `ORBIT_HEADLESS=1`) as a Claude unit, and still prints `pid= session= guard= log=` for run.mjs. The session id is Codex's own thread id, read from its `thread.started` event and recorded in `agent-launched`. Proved with a fake `codex` on PATH that records its argv and emits Codex-shaped JSONL; a `claude` plan's command line is unchanged."
    check:
      command: "node --test tests/run.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "A Codex unit is overseen like a Claude one: its liveness, a dead agent's usage-limit detection (Codex's own limit messages, alongside chain/usage-limit.mjs's Claude ones), and its `unit-end` usage read from Codex's JSONL or rollout rather than Claude transcripts. Codex has no `--max-budget-usd`: a Codex unit's spend is recorded as tokens with `cost_usd` null (or a documented estimate), and run.mjs `status` and program-model.mjs budget accounting treat it without counting it as dollars spent or charging it the Claude allowance. The per-unit cap Codex does enforce (for example a turn or time limit) is documented as the replacement for the dollar budget."
    check:
      command: "node --test tests/run.test.mjs tests/chain-usage.test.mjs tests/program.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "Lane admission judges headroom for the plan's `engine.provider` (chain/program-model.mjs no longer infers the provider from a `gpt` model prefix), so a Codex plan is admitted on Codex headroom while Claude is at its warn or block threshold, and refused when Codex is at its block."
    check:
      command: "node --test tests/program.test.mjs tests/headroom.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/BATCH.md and docs/PROGRAM.md document `engine.provider`, the Codex command line, its cap in place of the dollar budget, and what stays Claude-only. chain/briefs/SUPERVISOR.md and AGENT.md give a Codex unit working steps (no `~/.claude/projects` transcript paths or `orbit chain context-pct`/`usage` calls that only read Claude transcripts, or Codex equivalents of them), and the `models.prefer` advice names `engine.provider: codex` in the next plan or re-plan as the way to route work to Codex."
    check:
      command: "grep -q 'engine.provider' docs/BATCH.md && grep -q 'engine.provider' docs/PROGRAM.md && grep -q 'engine.provider' chain/briefs/SUPERVISOR.md && node --test tests/batch-briefs.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: suite-green
    text: "The whole suite passes, including shellcheck of chain/launch-agent.sh."
    check:
      command: "npm test && shellcheck -S warning chain/launch-agent.sh"
      expected_exit: 0
---

The operator has much more Codex quota than Claude quota and wants to send whole BATCH and program plans to
either. Today every unit agent a plan starts runs on Claude Code: chain/launch-agent.sh builds
`claude -p --session-id --model --max-budget-usd` (and `CLAUDE_CODE_*` caps), and the plan's `engine` block holds only
`model` (chain/plan-check.mjs). The briefs already tell a supervisor to route work to Codex when `models.prefer`
names it (chain/briefs/SUPERVISOR.md, AGENT.md), but nothing in the chain can launch Codex, so that advice cannot
be acted on. chain/program-model.mjs judges a `gpt-*` model against Codex headroom, but launch-agent.sh would then
pass that model to `claude` and the unit would fail.

## Scope

In: unit agents (the lanes' work) of BATCH runs and programs, selectable per plan via `engine.provider`, with the
chain's oversight (launch, liveness, usage limits, usage and spend, headroom admission) working for both.

Out (stay Claude, documented as such): the run supervisor (chain/program-start.mjs), the program boundary session
(chain/program-runtime.mjs) and `program ask` (chain/transports/run-dir.mjs already returns `unavailable` for a
non-Claude engine, and that stays). Per-lane or per-unit provider choice and automatic fallback from one provider to
the other are follow-ups, not part of this task; mint them if the work shows they are cheap.

## Starting points

- Launch: chain/launch-agent.sh (command, env, session id, `pid= session= guard= log=` line parsed by
  chain/run.mjs); dry runs through chain/dry-agent.mjs.
- Plan: chain/plan-check.mjs (`engine` block, `DEFAULT_MODEL`, snapshot); `run.mjs preflight` prints what the
  launcher reads.
- Readback that assumes Claude: chain/context-pct.mjs and chain/usage.mjs (Claude transcripts, chain/prices.json),
  chain/usage-limit.mjs (Claude CLI messages), run.mjs liveness and cost sums, program-model.mjs budget and the
  provider guess at its headroom check.
- Headless Codex already in the repo: ops/review_once.mjs (`codex exec --json`, JSONL parsing). Codex session
  liveness and rollouts: ops/tab_status.mjs, ops/agent_holds.mjs.
- Tests that run without live models: tests/run.test.mjs, tests/program.test.mjs, tests/plan-check.test.mjs,
  tests/chain-usage.test.mjs, tests/headroom.test.mjs; brief and doc text in tests/batch-briefs.test.mjs and
  tests/operator-docs.test.mjs.

Recheck the current Codex CLI (`codex exec --help`) for the non-interactive flags, the model and reasoning options,
the JSONL event shapes and any turn or time cap, and record the version checked. No live model runs are needed to
meet the criteria; one optional dry BATCH with a single trivial Codex unit, inside the operator's grant, is welcome
evidence in the pull request.

Agent decision (2026-10-08, yolo): minted as one EN task covering unit agents only, with the supervisor, boundary
session and `program ask` staying on Claude. Why: unit agents are where nearly all of a plan's tokens go, and they
are the part the operator wants to move to Codex; the other three sessions depend on Claude-only resume and fork
features. Alternatives: an RS spike first (rejected: the coupling is already mapped above), or all four sessions at
once (rejected: much larger, and `program ask` needs session forking that Codex does not offer the same way).

## Implementation decisions

Agent decision (2026-10-08, yolo): use `gpt-6.1-sol` as the Codex default, optional
`engine.reasoning_effort`, and a launcher-enforced `limits.agent_minutes` (60 by default, clamped to the run's
wall-clock allowance). Why: codex-cli 0.160.1 and the installed model catalog were checked; exec has no dollar,
turn-count or elapsed-time flag. A monitor can enforce elapsed time and terminate the worker's process group.
Alternatives: invent a dollar estimate or pass an unsupported CLI cap (rejected); leave Codex unbounded (rejected).

Agent decision (2026-10-08, yolo): publish the real Codex thread through `CHAIN_SESSION_FILE` after
`thread.started` and `agent-launched`; run commands resolve it, and the generated handover explains shell use.
Hand over after each Codex unit so each gets a fresh cap. Why: Codex allocates its own thread ID after startup.
Alternatives: use a synthetic session UUID (rejected: it would not identify the rollout); add a resume/bootstrap
model turn (rejected: unnecessary model work and lifecycle complexity).

Agent decision (2026-10-08, yolo): keep Codex cost null and exclude its workers from program dollar reservations
and forecasts; record tokens from rollout snapshots and the final exec event. Add `codexBlockPct` (100 by default)
and use the snapshotted provider in both BATCH ready and program admission. Keep the existing machine-wide HOLD
protocol, and keep supervisors, boundary sessions and question transport Claude-only. Why: these preserve the
existing control-session and hold contracts while making unit selection actionable. Alternatives: mix token
counts into Claude dollars or change HOLD scope and all control-session transports (rejected as incorrect or
outside this task). Per-unit routing and automatic fallback remain follow-ups; neither is a cheap addition here.

Verification uses scratch repositories, temporary homes, fake Codex/Claude binaries, and dry program workers.
No live model run was made.
