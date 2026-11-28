---
id: EN-MVOJ0ANQA7FO
title: "Dispatch backlog tasks to Mirror with native session resume and accounting"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: ["NF-MVOJ06M8FWHS","EN-MV3G8PS98Q9W","CH-MVNHYCNRJOTS"]
blocked_reason: null
unblock: { kind: build, effort: hard }
created: 2026-10-26
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-26-i-want-to-add-the-option-of-using-beam-by-reflec.md" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "BACKLOG task dispatch and task's matching agent selection offer Beam (Mirror) alongside Claude/Codex. Real shell/backlog entry-point tests preserve eligibility, dependencies and live-holder checks, create/reuse the correct task worktree, and launch native Mirror through the shared adapter with the task brief and explicit hosted Beam selection. They assert no Claude/Codex executable is launched."
    check:
      command: "node --test tests/mirror-dispatch.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Missing CLI/setup, cancelled selection, failed launch and an already-held worktree produce actionable results without provider fallback, false task progress or a leaked reservation. Orbit's ownership/installed-copy/permission rules continue to apply; the assigned worktree boundary is retained when Mirror uses native child agents."
    check:
      command: "node --test tests/mirror-dispatch.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Native session identity is attached to the task/worktree and shown as Mirror. Live detection/status handles stale or reused pids. Worktree and NOT LANDED resume target that exact Mirror session and provider/model; mismatches refuse or require deliberate fresh-session selection, never choose a newest unrelated session."
    check:
      command: "node --test tests/mirror-dispatch.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "Task closure records harness mirror, actual model and available native session usage/cost. Missing/unreadable values remain unknown and repeated closure does not double-count. Actuals/ledger readers accept these records and existing Claude/Codex dispatch/resume/accounting regressions still pass."
    check:
      command: "node --test tests/mirror-dispatch.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "New native Mirror regression cases and existing adjacent provider behaviours pass together; use process-boundary fixtures, not real accounts."
    check:
      command: "node --test tests/mirror-dispatch.test.mjs tests/ops-tooling.test.mjs tests/ops-tooling-agent-holds.test.mjs tests/ops-backlog.test.mjs tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md includes Beam (Mirror); docs/PROVIDERS.md names only the launch sites and capabilities actually implemented, checked against the pinned native CLI. Documented commands/paths are paired with fixture and operator-doc checks; proposed later roles are labelled proposed."
    check:
      command: "grep -qF 'Beam (Mirror)' docs/OPS-MENU.md && node --test tests/mirror-dispatch.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs"
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: "The whole suite passes, including scan and operator documentation checks. Required ci-ok on the final PR head supplies suite-green evidence; record run id, head SHA and result in the PR body. Leave this unmarked until evidence exists and follow AGENTS.md's local test restrictions."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 21.461457, session: 9d4e78f8-ef72-4974-9631-9eff85f9e6f7, usage: { input: 1222, cache_creation: 469469, cache_read: 12297626, output: 179709 } }
---

Deliver BACKLOG -> task -> dispatch -> Beam (Mirror) using the provider's native CLI in an Orbit-owned worktree. Mirror is the harness identity; Beam is the hosted model. Consume NF-MVOJ06M8FWHS, retaining the native toolset and conversation loop.

Ownership: ops/agents.zsh picker/native wrapper; relevant brief, ownership/holds, tab/status, stranded/worktree resume and task-actuals readers; tests/mirror-dispatch.test.mjs plus existing regression homes; docs/OPS-MENU.md, docs/PROVIDERS.md and actuals documentation. Reuse the existing task eligibility and landing rules instead of creating a separate workflow.

Evidence: ops/backlog.zsh:79–94 passes the task id to _task_pick; ops/agents.zsh:1479–1483 has two choices and :1520–1544 launches bare Codex. ops/stranded_resume.mjs:112–176 selects only Claude/Codex; ops/task_actuals.mjs:19–91 already stores harness/model. EN-MV3G8PS98Q9W and CH-MVNHYCNRJOTS supply landed resume and actuals behaviour. Native session metadata and provider selection must survive each boundary.

Document prerequisite local Mirror/auth setup and native instructions/skills discovery. Distinguish existing Git/command protections from Claude-only plugin hooks; never claim automatic parity. Missing setup must not silently launch Reflection's default, GPT or Claude. Installing Mirror/acquiring keys is not part of automated verification.

Unattended dispatch/BATCH is EN-MVOJ0ATHSDVY. Supervisors, review/brainstorm modes, self-hosting, model comparisons and removal of the existing Codex Beam route are outside this task. Read-only modes must not inherit dispatch permissions just because Mirror exists.

## Decisions from the seedling

Operator decision (2026-10-26): the goal is to reduce Codex/OpenAI and Claude/Anthropic token spend, avoiding their model usage where possible. A hosted Beam route must be assessed by which model endpoints actually receive requests, not by the local CLI's name. The operator also requested verification that CH-MVHREO6SD9QN is unfinished; distinguish task status and missing evidence from proof that no run occurred.

Operator decision (2026-10-26): commit to incorporating Mirror as the native Beam harness. Use the provider's own toolset and connect Orbit at its boundaries, with independent components rather than configuring Codex to impersonate the native route. A Beam-in-Codex versus Beam-in-Mirror comparison is not a prerequisite; native Mirror is selected. Hosted inference remains the chosen deployment route. This supersedes the earlier comparison proposal and conditional Mirror preference.

Agent decision (2026-10-26, yolo): deliver a native Mirror boundary adapter, then BACKLOG dispatch with session lifecycle, then BATCH workers as three dependent implementation tasks. Why: the operator committed to the native harness and identified dispatch as the concrete use; process/session primitives must precede consumers. Mirror keeps its native model/tool loop; Orbit keeps task eligibility, worktree ownership, permissions policy, monitoring and completion evidence. No generic worker framework, remote state service, self-hosted GPU stack or comparison research is introduced. Other seats such as supervisors and read-only brainstorm/review flows are explicitly unsupported by this first cut until individually qualified, rather than silently mapped to another harness. No agent-role replacement is inferred from adding a worker option. Alternatives: one all-provider refactor before adding Mirror (rejected: expands scope beyond the required native connections); one monolithic Mirror rollout across every role (rejected: couples interactive delivery to unqualified headless and read-only interfaces).

## Tests that prove it

New tests/mirror-dispatch.test.mjs drives the actual exported/CLI entry points against a fixture native executable and source-backed session/event records. Use scratch adopted repositories and temporary HOME with allow-listed environments, following tests/helpers/ops-fixture.mjs and tests/dispatch-headless.test.mjs. Stubs stand in for the external process, never the adapter/consumer under test. Assert observable launch, session, status, usage and failure outcomes; do not merely count calls or inspect private fields. Named negative cases cover the criteria's own failure boundaries. The new file is intentionally absent at mint time, so its check fails before implementation; existing suites supply compatibility coverage.

Run orbit test affected after the final change and its listed tests from the repository root, plus non-suite criterion checks. Run zsh -n on changed zsh and shellcheck -S warning on changed sh/bash. Full suite evidence follows AGENTS.md through CI; do not mark suite-green from fixtures or run npm test as a unit agent. No lifecycle install/update from a dev copy.

No paid model calls, provider signup, credential inspection or live-machine setup is authorised by this task. CH-MVHREO6SD9QN's old grant is Codex-specific and does not transfer. A live Mirror trial needs a separately agreed endpoint, spend cap and run authorisation; fixture integration must not be described as real-model qualification.

## Agent decisions

Agent decision (2026-10-30, yolo): a Beam (Mirror) dispatch runs the brief as one unattended `mirror exec -` turn through the adapter, then opens that same conversation interactively in the tab with `--conversation-id`; resume opens the recorded conversation, and a fresh start is a new exec turn on the task record. Why: Mirror 0.1.1's interactive session takes no prompt from the command line (a positional argument selects exec), exec is the only way to hand it the brief and the only source of the conversation id, and exec cannot resume while the TUI can, so this is the one shape that both delivers the brief and keeps native resume. Alternatives: open the interactive view at once and have the operator paste the brief (rejected: the brief is the dispatch; a manual paste on every task is the flow the operator asked Orbit to do); run exec only and leave the operator to resume by hand (rejected: the conversation then has no interactive continuation, and approvals outside yolo would end every task on its first tool call).

Agent decision (2026-10-30, yolo): Orbit records Mirror's directory trust for the task worktree on the operator's behalf, only for a linked worktree of the adopted repository, only once the operator has accepted Mirror's usage notice themselves, saying so in the tab with the undo (remove the folder from `trusted_directories` in ~/.mirror/config.json); any other folder is refused with "open mirror there yourself". Why: every dispatch cuts a fresh worktree, so refusing until the operator opens Mirror there would add a manual step to every task, and Mirror would ask the same question in the tab that is about to open; the usage notice stays the operator's own acknowledgement. Alternatives: refuse to dispatch to an untrusted worktree with a message (rejected: one manual step per task, for a worktree Orbit cut on the operator's explicit choice); write trust for any folder the operator names (rejected: the main checkout and folders outside the repository are not Orbit's to trust).

Agent decision (2026-10-30, yolo): `orbit dispatch --headless --provider mirror` is refused by name, no `mirror` shell wrapper is added, no tab-status watcher follows a Mirror tab, and yolo's `--approval-mode auto` goes only to the exec turn. Why: unattended dispatch is EN-MVOJ0ATHSDVY; the wrapper would route yolo's flag into an interactive launch, which Mirror saves as the operator's default approval mode; and no Mirror turn-state source has been qualified, so the title stays static rather than claiming a state. Alternatives: accept `--provider mirror` headless with the same exec turn (rejected: out of this task's scope and unmonitored); a `mirror` wrapper with the guard and reservation like `codex` (rejected: the operator's own launches would pick up a flag that rewrites their config).

