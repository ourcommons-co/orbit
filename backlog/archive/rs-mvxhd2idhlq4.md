---
id: RS-MVXHD2IDHLQ4
title: Research and probe how to keep an agent's live plan durable across /clear and compaction, and visible in its tab, in Claude Code and Codex
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 8
depends_on: []
blocked_reason: null
created: 2026-11-01
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-01-is-there-a-way-to-ensure-that-an-agent-s-plan-wh.md", session: 749b4773-24dd-41d3-ac34-952a927ab69e }
acceptance_criteria:
  - id: AC1
    done: true
    text: "Review item: docs/research/durable-plan.md has a 'Problem and current behaviour' section. It states the two goals (the agent always knows its plan; the operator sees it in the agent's own tab) and records, per provider and version, where today's plan and checklist live and what happens to them on /clear, /compact, auto-compaction, a plan change mid-work, a long session, resume, and plan approval into a fresh session (Claude Code's showClearContextOnPlanAccept, Codex's 'start in a fresh session'). Each row is marked docs, source code, issue report or probe-observed, with its URL or probe id. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Problem and current behaviour$' docs/research/durable-plan.md"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Review item: docs/research/durable-plan.md has a 'Prior art' section covering at least Manus todo.md recitation, Anthropic's structured note-taking, planning-with-files, Cline Memory Bank, spec-kit / Kiro tasks.md and Cursor plan files, plus the upstream issues (anthropics/claude-code #41667, #58137, #47533, #54508, #27919; openai/codex hooks and update_plan). One line each on the mechanism (where the plan lives, when and where it is re-injected, who updates it), read from primary sources with access dates. It includes the placement evidence (top of context versus recited near the end; Liu et al. 2023 and whatever is newer) and labels inference as inference. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Prior art$' docs/research/durable-plan.md"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Review item: docs/research/durable-plan.md has a 'Probe' section recording a hands-on probe in real Claude Code and Codex sessions (versions and models recorded), using throwaway hooks configured only in a scratch repository under $TMPDIR (project-level settings, or a temporary CODEX_HOME holding only the hook config, never a copy of credentials). It answers, with observed evidence: which hook events see checklist updates (Claude TaskCreate/TaskUpdate/TaskCompleted, Codex update_plan) and with what payload; whether CLAUDE_CODE_TASK_LIST_ID pinned per worktree keeps the list across /clear; whether the task tools are on for the models the operator runs (the docs say on by default only for older models); what SessionStart(clear/compact/resume) and UserPromptSubmit injections cost and whether the model then follows the restored plan; how plan approval into a fresh session carries the plan, and whether that plan survives a later /clear or compaction there; whether Codex's TUI has a scriptable status line or other in-tab surface. Each probe has an id, the exact steps and the observed result. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Probe$' docs/research/durable-plan.md"
      expected_exit: 0
  - id: AC4
    done: true
    text: "Review item: docs/research/durable-plan.md has a '/handoff failures' section. It finds why the operator sometimes has to paste a handoff by hand after /clear (the SessionStart clear hook did not load it) and why the clipboard copy is sometimes empty, testing at least: a Codex session (no hook), a sandboxed Bash call blocking pbcopy or writes under ~/.claude/projects, and a --cwd at save that differs from the hook payload's cwd at /clear. It says whether the recommended design replaces /handoff's role or what fix /handoff still needs. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## /handoff failures$' docs/research/durable-plan.md && test -f plugin/hooks/handoff-load.mjs && test -f plugin/scripts/handoff-save.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    text: "Review item: docs/research/durable-plan.md has an 'Options and recommendation' section comparing at least: (1) hooks capture the agent's native checklist updates into one Orbit plan file per worktree; (2) the agent maintains an Orbit plan file itself; (3) both, with the goal line taken from the plan-mode plan or the backlog task record; (4) a narrow fix that only stops the checklist vanishing; (5) relying on native plan approval into a fresh session. For each: provider parity (Claude, Codex, Mirror), reliance on agent discipline, token cost per turn, failure behaviour, the risk of re-injecting untrusted text every turn, and relative effort. It ranks them with the evidence that decides the ranking. Proposed interfaces and file locations are marked proposed. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Options and recommendation$' docs/research/durable-plan.md"
      expected_exit: 0
  - id: AC6
    done: true
    text: "Review item: docs/research/durable-plan.md has an 'Operator view' section designing the in-tab view the operator asked for: done steps, the current step, what is left, the worktree and branch, the task id(s) and the PR with its check state, and the goal line; for Claude via Orbit's status line (claude/statusline-throttled.sh, which today wraps ccusage) and for Codex via whatever surface the probe found. It names, for each field, where the data comes from and how it stays current. Proposed interfaces are marked proposed. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Operator view$' docs/research/durable-plan.md && grep -q 'ccusage statusline' claude/statusline-throttled.sh"
      expected_exit: 0
  - id: AC7
    done: true
    text: "Build tasks for the recommended option are minted in backlog/ in the same pull request, each with a kind, criteria with checks and points, listed with their ids in a 'Build tasks' section of docs/research/durable-plan.md; the decision lines below are copied into each. If the research finds no option worth building, the section says so and why, and no task is minted."
    check:
      command: "grep -q '^## Build tasks$' docs/research/durable-plan.md && node ops/backlog_cli.mjs lint"
      expected_exit: 0
  - id: AC8
    done: true
    covers: docs-accurate
    text: "Every repository path, command, hook event and setting the note names as current exists as written (for example plugin/hooks/hooks.json registers handoff-load.mjs on SessionStart clear; claude/statusline-throttled.sh exists); proposed ones are marked proposed."
    check:
      command: "node -e \"const h=require('./plugin/hooks/hooks.json').hooks.SessionStart;process.exit(h.some(e=>e.matcher==='clear'&&e.hooks.some(x=>x.command.includes('handoff-load')))?0:1)\" && test -f claude/statusline-throttled.sh && grep -q -i 'proposed' docs/research/durable-plan.md"
      expected_exit: 0
  - id: AC9
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included (no machine paths, names or home folders in the note: probe transcripts are summarised, not pasted)."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a19b25-fe9d-74e0-a38b-2c57f942ce4d, usage: { input: 353351, cache_read: 11206912, output: 53691 } }
---

The plan an agent works to (the step checklist Plan mode and the task list show in Claude Code, and Codex's
`update_plan` checklist: the steps and which one it is on) keeps dropping out of sessions: almost always on /clear or
compaction, and also when the plan changes or the session grows long. The operator wants two things: the agent always
knows its plan, as if it sat in a top tier of context that the working context below cannot push out; and, in the
agent's own tab, a view of what is done, where it is, what is left, the worktree, and ideally the task ids and the PR.

The operator did not pick a mechanism: research and a hands-on probe come first, then a ranked recommendation and
the build tasks. This task is research only: it writes docs/research/durable-plan.md and mints the build tasks; it
changes no hook, script or setting that ships, and the probe's hooks live only in a scratch repository.

Starting facts (from the brainstorm, 2026-11-01; re-verify before relying on them):
- Claude Code writes the plan-mode plan to `~/.claude/plans/` (or `plansDirectory`) under a random name, and its docs
  say compaction re-injects that plan and that tasks persist across compaction
  (https://code.claude.com/docs/en/context-window.md, https://code.claude.com/docs/en/interactive-mode). /clear starts
  a new session; the checklist is stored per session id in `~/.claude/tasks/<session id>/`, and users report /clear
  and compaction losing it (https://github.com/anthropics/claude-code/issues/41667,
  https://github.com/anthropics/claude-code/issues/58137). `CLAUDE_CODE_TASK_LIST_ID` names a shared list.
- Codex's `update_plan` keeps no state and its PlanUpdate events are not saved to the rollout
  (https://github.com/openai/codex/blob/main/codex-rs/core/src/tools/handlers/plan.rs,
  https://github.com/openai/codex/blob/main/codex-rs/rollout/src/policy.rs); compaction is a free-form summary. Codex
  has hooks: SessionStart (startup, resume, clear, compact, fork), UserPromptSubmit, Pre/PostToolUse, Pre/PostCompact,
  Stop (https://learn.chatgpt.com/docs/hooks).
- Orbit today: /handoff saves a handoff that a SessionStart(clear) hook loads once (plugin/commands/handoff.md,
  plugin/hooks/handoff-load.mjs); no Orbit hook acts on compaction or on plan or checklist tools
  (plugin/hooks/hooks.json); Orbit installs Claude's status line (claude/statusline-throttled.sh).
- Prior art to start from: Manus todo.md recitation
  (https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus), Anthropic structured
  note-taking (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents), planning-with-files
  (hooks print task_plan.md before tool calls).

Design map and project map entries to start from (`orbit design-map search --map all`; read each in full, and say in
the note which the recommendation follows or departs from):
- AAEG-08B-WORKING_MEMORY_EVICTION_SCORING ("operator pins for high-stakes invariants"; naive summarization loses
  fidelity), AAEG-01-FAILURE_MODE_CONTEXT_EXHAUSTION (re-inject the goal each step), MSEC-S003-ANCHOR_AGAINST_DRIFT,
  AAEG-06B-PLAN_AS_SEPARABLE_ARTIFACT, AAEG-08A-THREE_LAYER_MEMORY_MODEL (the plan is session-layer state: give it a
  lifetime and a retirement rule).
- PLEP-06B-CONTEXT_TRUNCATION_STRATEGY_TESTING (seed facts, run to the limit, score retention: a method for the
  probe), BAAS-S007-CONTEXT_SWITCHING_PRESERVE_RESTORE_MERGE (interrupt, switch, return, verify full restore; keep
  a change history), DAI-06A-PLAN_PROGRESS_AND_INTERVENTION and DAI-06A-REACT_PROGRESS_AND_ESCALATION (show steps, beware a fixed
  "X of N" when the plan changes), AAEG-07-PLAN_EXECUTION_DEVIATION_MONITORING.
- BAKG-S022-TOOLS_AND_MEMORY_AMPLIFY_AGENT_MISUSE, AIE-05B-PROMPT_LEVEL_HARDENING (re-injection both anchors and
  amplifies).
- Project map: PH9655757575292E06DAA7-S1-OPERATIONS_LIST_REACH_SESSIONS (Claude hook + Codex global AGENTS.md parity
  precedent), PH0F17A6634BEBB08F5732-S1-SEPARATE_SESSIONSTART_HOOK, PHC41F00625F2244599918-S1-CONSUME_HANDOFF_BEFORE_INJECTING
  (one-shot, unlike a durable plan), PH793A665AD67F77C3CBCA-S1-HEALTH_LINE_IS_NOT_DELIVERY (prove the agent acted on
  the restored plan, not only that the hook ran), PH77180348530641789B19-S1-RESUME_CONTEXT_SOURCE_ORDER.

Decisions from the brainstorm (verbatim):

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

Probe limits: never edit `~/.claude/settings.json`, Codex's own config or the installed Orbit copy; never copy a
credential file. Keep the probe to the sessions needed to answer AC3 and record what each cost. A probe hook that
re-injects a file every turn is a prompt-injection path: write down what it would trust and why.

## Research decisions

Agent decision (2026-11-02, yolo): recommend a versioned plan artifact with successful native capture and an explicit agent fallback, reusing PR #1015 for shared projections. Why: both probed providers can omit native checklist tools, and ordinary clear loses session-scoped associations. Alternatives: capture native hooks only (rejected: disabled tools and Mirror leave gaps); rely on native fresh-plan approval and Codex /goal (rejected: neither preserves an evolving worktree checklist across later clear).

Agent decision (2026-11-02, yolo): follow the later four-get design-map consultation cap and label remaining named entries as brief cues only. Why: the later explicit bound conflicts with the earlier request to read every named entry. Alternatives: exceed the cap (rejected: breaks the later task procedure); claim all entries reviewed from summaries (rejected: unsupported evidence).

Agent decision (2026-11-02, yolo): qualify auto-compaction with bounded threshold overrides and synthetic inert filler. Why: real boundary/action evidence answers the research question without a full-window soak. Alternatives: force the largest production windows (rejected: unnecessary token cost); infer behavior solely from docs (rejected: would not meet the hands-on probe requirement).

Research: docs/research/durable-plan.md. Build tasks: T-MVYYJF7KPA26, T-MVYYJSE8WK8D, T-MVYYJSM9XOZF, T-MVYYJT2CVD48 and T-MVYYJTA9GABW. No shipping hooks, scripts or settings changed.
