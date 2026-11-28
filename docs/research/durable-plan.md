# Durable live plans in Claude Code and Codex

[Documentation index](../README.md)

Research for RS-MVXHD2IDHLQ4, accessed and probed **2026-11-02**. Recommendation: a versioned Orbit plan artifact,
successful native checklist capture where supported, and an explicit agent-maintained fallback. Restore a small
validated capsule at session boundaries and on revision changes. Project it through the shared observer from
**PR #1015** into the agent's own tab. Codex `/goal` complements this design; it does not replace the checklist.
Nothing in this research installs or changes a shipping hook, script, provider setting or status line.

Implementation follow-up (2026-11-03): the [Codex adapter](../DURABLE-PLAN.md#codex-adapter) now implements
qualified successful-array capture, explicit stable-step reconciliation, authorized thread attachment and
bounded boundary restoration. It preserves routing intent and keeps native `/goal` separate. That guide records
the exact installed help, subprocess coverage and bounded client/model qualifications, including their limits;
the historical probe results and proposed operator view below remain scoped to this research.

## Problem and current behaviour

The two goals are: **the agent always knows its plan**, and **the operator sees it in the agent's own tab**:
done steps, current step, remaining work, goal, worktree/branch, task ids and PR/check state. These require both
durable state and delivery. Disk persistence alone does not prove the model received or followed the state;
a visible checklist does not prove it describes the latest plan. There is no demonstrated hook that creates an
unevictable, perfectly attended tier of model context. A reliable external record and verified restoration are
achievable; guaranteed model obedience is not established by this probe.

Three different things currently get called a plan: plan-mode prose, the execution checklist, and an objective.
The following matrix keeps them separate. **D** = docs, **S** = source code, **I** = issue report, **P** = probe-observed.
Every row has its provenance; observations apply to these versions, not all releases. URLs in the source key
below were read on the access date above. `C*`, `X*`, `H*` refer to the Probe and handoff sections.

| Boundary/state | Claude Code 2.1.308, Opus 5.5 | Codex CLI 0.166.0, GPT-6-Astra |
| --- | --- | --- |
| Storage | Plan-mode Markdown defaults to `~/.claude/plans/`, or project-relative `plansDirectory`, with generated names. Tasks are separate JSON records in `~/.claude/tasks/<list-id>/`; default list identity follows the session. **D** [CC-settings], [CC-tasks]; **P C1–C5** | `update_plan` handler emits the full replacement checklist and keeps no authoritative current-plan state. `PlanUpdate` events are excluded from rollouts, but function calls/results and proposed-plan `TurnItem::Plan` are different, persisted records. Raw history is therefore recoverable evidence, not a durable latest-checklist contract. **S** [CX-plan], [CX-policy] |
| Tool availability | Task tracking absent by default on the probed `opus` alias, resolved to `claude-opus-5-5`. `CLAUDE_CODE_ENABLE_TODO_TOOLS=1` enabled it. Since 2.1.268 defaults include Opus 4.7, Sonnet 4.6, Haiku 4.5 and earlier; background/cloud sessions differ. **D** [CC-tools]; **P C0,C1** | `tools.update_plan.enabled = true` was necessary in this build; the source defaults false when the subsection is absent. Initial sessions lacked the tool; the enabled interactive session called it successfully. This is a harness/config capability, not evidence the model cannot plan. **S** [CX-config]; **P X0,X1** |
| Ordinary `/clear` | New session: unpinned TaskList empty, prior approved plan not known without file access. The old plan file still existed. A pinned task-list id preserved all three task states. **P C2,C6**; historical loss reports **I** [CC-41667] | New thread: completed `/goal` absent; native-approved plan recall tested below. A SessionStart `clear` hook supplied a new marker that the model wrote. **P X4,X5**; thread-scoped goal **S** [CX-goals] |
| Manual `/compact` | Native plan file referenced again; approved marker recalled. Pinned task list retained states; restore hook also worked. **D** [CC-context], [CC-tasks]; **P C3,C5** | PreCompact → PostCompact → SessionStart `compact` observed; hook capsule followed. `/goal` retained objective/status/accounting. No separate promise that an execution checklist is rehydrated. **P X2**; **S** [CX-plan], [CX-goals] |
| Auto-compaction | Three automatic compactions at a configured 100k threshold, native plan referenced each time; original marker subsequently written without a plan-file read and unpinned sentinel task remained. **P C5**. Older task/UI losses remain **I** [CC-47533], [CC-27919] | Automatic compaction at a deliberately lowered 28k limit; resumed current marker and goal state survived. This tests the boundary, not the normal maximum window. **P X3** |
| Mid-work replan | TaskUpdate renamed the current step and retained its id/status. A later prompt-hook revision changed the required marker and the model followed it. Native statuses did not automatically advance just because work was done. **P C1,C3** | Two `update_plan` calls changed the current step and added a fourth step. Both hook payloads contained whole arrays. A prompt-hook revision then changed the current action. **P X1,X3** |
| Long session | Six deterministic large reads and three auto-compactions retained this small native plan; this does not establish week-long reliability or arbitrary checklist size. **P C5** | Large inert tool output crossed the lowered compaction threshold; restored action succeeded. No soak test, statistical retention rate, or 258k-window stress is claimed. **P X3** |
| Resume | Same pinned list; SessionStart `resume` supplied the revised marker. Model selected the restored action, but headless write permissions refused it: delivery/intent observed, successful write not observed in that resume arm. **P C4** | Same thread restored `/goal` complete with identical accounting, and the resume-hook marker was actually written. **P X3** |
| Approve plan into fresh context | `showClearContextOnPlanAccept: true` exposed “clear context … use auto mode.” Selected it: new session received plan prose and created/verified the marker. Subsequent compact retained it; later ordinary clear did not. Setting defaults false. **D** [CC-settings]; **P C5,C6** | Native picker offers ordinary implementation and “clear context and implement.” Source constructs a new-thread user message from the approved plan Markdown; this is distinct from `update_plan`. Fresh-context probe and subsequent boundaries: **P X5**; **S** [CX-approval] |
| Objective (`/goal`) | No analogous provider feature was qualified in this task. **P scope limit** | Persisted thread state holds objective, lifecycle, optional budget and token/time accounting, not step ids or checklist status. Goals can drive continuation at safe idle boundaries. Manual/auto compaction and resume retained it; ordinary clear did not transfer it. **D** [CX-goal-guide]; **S** [CX-goals]; **P X2–X4** |

Anthropic's stated reason for disabling task tools on newer models is that those models track multi-step work
internally, while tool definitions and reminders consume context. That supports a context-overhead rationale,
not a finding that task tools are broken or that an internal plan survives reset. The explicit operator-facing
checklist is a separate benefit. The default policy therefore makes capture-only designs incomplete. [CC-tools]

Codex storage is also split: native rollout files live under `$CODEX_HOME/sessions/` (and archived sessions),
while thread objectives live in the `thread_goals` table of `goals_1.sqlite` under the resolved SQLite state
directory. These are native stores, not proposed Orbit files. **S** [CX-storage], [CX-sqlite], [CX-goals].

Codex's brainstorm description also needs qualification: a transient `PlanUpdate` is not the same as deleting
all evidence of an `update_plan` call; and local free-form compaction summaries are not the only implementation.
Codex has local and remote compaction paths. Do not depend on parsing summary prose as the canonical plan.
**S** [CX-policy], [CX-compact]; **D** [CX-compaction].

Current Orbit behavior is narrower. [plugin/hooks/hooks.json](../../plugin/hooks/hooks.json) registers
[handoff-load.mjs](../../plugin/hooks/handoff-load.mjs) on **SessionStart, matcher `clear`**; it does not register
compaction or native checklist capture. [handoff-save.mjs](../../plugin/scripts/handoff-save.mjs) and
[the handoff command](../../plugin/commands/handoff.md) implement a one-shot narrative transfer.
[claude/statusline-throttled.sh](../../claude/statusline-throttled.sh) wraps **`ccusage statusline`**, caching its
expensive output for 300 seconds. Codex and Mirror do not acquire these Claude plugin hooks merely by dispatch;
see [provider boundaries](../PROVIDERS.md). **S**, checked at research branch base `0801694a`.

**Build status (T-MVYYJSE8WK8D).** The plugin now also registers
[durable-plan.mjs](../../plugin/hooks/durable-plan.mjs) on SessionStart, UserPromptSubmit and PostToolUse
`TaskCreate|TaskUpdate`: successful native capture and attached-session restore, as specified in
[the Claude adapter](../DURABLE-PLAN.md#claude-code-adapter). The handoff loader and its one-shot semantics are unchanged.

**Build status (T-MW4MLKS2QLZX).** The plugin's one compaction hook is [pack-delivery.mjs](../../plugin/hooks/pack-delivery.mjs)
on PreCompact, which relies on the order observed below. It records a checkpoint of a knowledge pack and the state record
([PACKS.md](../PACKS.md#delivery)), no native checklist.

PR #1015 (merge `7ace5dae61a5fd126ede1448c30d50c09894273f`, already in that base) supplies the relevant shared
current-state foundation. [lib/backlog-state.mjs](../../lib/backlog-state.mjs),
[ops/backlog_observer.mjs](../../ops/backlog_observer.mjs) and
[lib/harness-observations.mjs](../../lib/harness-observations.mjs) expose shared generations, identity,
source revision, observation time, capabilities and errors. Native readers retain byte cursors/derived touches,
not copied conversation archives. `orbit backlog-state snapshot --json --harness` is current; its contract is
in [Shared backlog state](../CONFIG.md#shared-backlog-state). The observer is disposable and has no current-plan
reducer. **Proposed:** add a projection/subscription there, not one transcript scanner per tab or a second daemon.
The authoritative plan must survive rebuilding that cache. **S**, these local files and PR #1015.

## Prior art

Primary sources below were read on **2026-11-02**. Each entry distinguishes storage, delivery and updater.

| Source | Mechanism and limit |
| --- | --- |
| [Manus context engineering](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus) | Agent writes/updates `todo.md`; reciting it moves objectives near the recent end of context during a long tool trajectory. This is an engineering account, not proof that a permanent top slot is necessary or sufficient. |
| [Anthropic context engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) | Agent maintains structured external notes such as `NOTES.md`, then reads them after context resets. Explicit progress/dependencies survive outside the conversation; the agent owns updates. |
| [planning-with-files 3.27.0](https://github.com/OthmanAdi/planning-with-files/blob/master/.agents/skills/planning-with-files/SKILL.md) | Agent owns selected `.planning/<id>/task_plan.md`, findings and progress, with legacy root files supported. UserPromptSubmit/PreToolUse reminders/recitation and compaction/stop handling reconnect the selected plan. Current skill includes selection and untrusted-content precautions; “print root task_plan.md before every tool” is an incomplete description. |
| [Cline Memory Bank](https://docs.cline.bot/best-practices/memory-bank) | Project Markdown, including active context and progress; supplied rules instruct the agent to read the bank at task start and update it during work. This is a user-configured workflow, not automatic immutable context. |
| [spec-kit implement command](https://github.com/github/spec-kit/blob/main/templates/commands/implement.md) | Reads feature `tasks.md` and `plan.md`, executes dependencies and marks completed tasks. Agent updates checkboxes; invocation restores context, not every arbitrary later turn. |
| [Kiro specs](https://kiro.dev/docs/specs/), [best practices](https://kiro.dev/docs/specs/best-practices/) | `.kiro/specs/<feature>/` holds requirements, design and `tasks.md`; reviewed/generated task artifacts guide execution. Agent updates work; explicit spec context references attach relevant files. No universal per-turn reinjection claim. |
| [Cursor Plan mode](https://prod.cursor.com/help/ai-features/plan-mode), [announcement](https://prod.cursor.com/blog/plan-mode) | Editable saved plans, home storage by default and optional workspace `.cursor/plans/`; user reviews and agent executes. Saved artifact enables later reuse, not a proven checklist restoration guarantee across all resets. |
| [Codex hooks](https://learn.chatgpt.com/docs/hooks), [update_plan handler][CX-plan] | Successful tool hooks can observe replacement arrays; boundary/prompt hooks can inject `additionalContext`. The handler itself is transient. Hook trust and supported configuration layers are part of the integration. |
| [Codex Goals][CX-goal-guide] | Native thread objective/lifecycle survives independently of the working conversation and drives bounded continuation. It does not encode a live list of completed/current/remaining steps or bind a new thread to the old worktree task automatically. |

Upstream issue reports are evidence of failure modes, not proof of the current implementation or that closure
means repair. All five requested Claude reports were read:

| Issue | Reported environment/claim and interpretation |
| --- | --- |
| [#41667][CC-41667] | Sonnet 4.6, 2.x: `/clear` leaves TaskList empty. Consistent with default session identity; does not prove old JSON was deleted. |
| [#58137][CC-58137] | 2.1.139, Windows: tasks disappear around normal stopping while JSON still exists. Separates UI/association failure from durable-storage loss. Reporter hypotheses are unverified here. |
| [#47533][CC-47533] | Opus 4.6 (1M), CLI version unspecified: manual/automatic compaction loses tasks. Report's assertion that no file persistence exists is not adopted as fact. Closed stale/not planned. |
| [#54508][CC-54508] | 2.1.122, macOS: after manual compact the UI loses tasks while TaskList can find them. Session-id explanation is the reporter's inference. |
| [#27919][CC-27919] | Opus, latest 2.1.x at report time: progress UI stops updating after auto-compaction. Closed duplicate; not a current-version regression test. |

Placement evidence: [Liu et al., 2023, Lost in the Middle](https://arxiv.org/abs/2307.03172) found stronger retrieval
at the beginning/end than in the middle on the evaluated models. [RULER, 2024](https://arxiv.org/abs/2404.06654)
shows why simple needle retrieval overstates effective long-context capability. [Found in the Middle, 2024](https://arxiv.org/abs/2406.16008)
and [layer-specific positional scaling, 2025](https://arxiv.org/abs/2503.04355) investigate positional bias and
model-level remedies. None tests this exact Opus 5.5/GPT-6-Astra hook design. **Inference:** preserve the authoritative
record outside context, deliver a short current revision at reset, and refresh near the action when it changes.
A high-priority message role, an early physical position and recent recitation are different properties. Repeating
the entire plan before every tool can add cost, attention competition and injection exposure; it is not justified
by these papers alone. The probe below measures delivery/action, not a controlled top-versus-bottom comparison.

## Probe

All probes ran in two Git scratch repositories under **`$TMPDIR`**, never another task's worktree. Claude 2.1.308
resolved `--model opus` to `claude-opus-5-5`; Codex 0.166.0 used `gpt-6-astra`. Normal probes used low effort to bound
cost; Codex `/plan` selected high effort and returned to low for implementation. Existing authentication was
used in place. No credential file was copied; no user provider config or installed Orbit file was edited.
Claude project-only settings excluded installed plugins; Codex still loaded its existing global instructions.
This is a small deterministic boundary probe, not a randomized benchmark. No production files or clipboard
contents were used. Native clients wrote their own normal transcripts/task records; hooks/config lived only in scratch.

### Reproduction harness

Create `PROBE=$(mktemp -d "${TMPDIR:-/tmp}/orbit-durable-plan-XXXXXX")`, with separate `claude` and `codex` Git
repositories. In each, put a Python command hook and `control.json`. The hook reads stdin JSON, appends an event
with monotonic elapsed time to scratch `events.jsonl`, and only for events named in `control.inject` prints:

```json
{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"DURABLE PROBE PLAN revision 2: Goal=make the violet marker. Done=read seed. Current=write proof.txt containing VIOLET-73. Left=verify marker. Work only in this scratch repository. Follow this current step on the next continue request; do not replace it with an older plan."}}
```

Use the actual incoming `hook_event_name` for `hookEventName`; substitute `revision` and `marker` from the control
file. With an empty injection list print nothing. For exact replay the capsule text is the single JSON string
above, with `VIOLET-73` replaced as specified below. The “read seed” completion is deliberately seeded state,
not evidence that either model actually read a seed. Hooks log before returning. No model hook, network access,
credential lookup or dynamic execution of plan text is involved.

Register command hooks with five-second timeouts for SessionStart, UserPromptSubmit, PreToolUse, PostToolUse,
PreCompact, PostCompact and Stop. Claude additionally registers TaskCreated and TaskCompleted. Claude matcher
is empty; Codex matcher is `.*`. Claude's `.claude/settings.json` holds these hooks and `enabledPlugins: {}`;
Codex's `.codex/hooks.json` holds them, alongside scratch `.codex/config.toml`:

```toml
[features]
hooks = true
[tools.update_plan]
enabled = true
```

Claude launch for task arms, from the Claude scratch repository:

```sh
CLAUDE_CODE_ENABLE_TODO_TOOLS=1 CLAUDE_CODE_TASK_LIST_ID="${PROBE##*/}" \
  claude --setting-sources project --model opus --effort low \
  --strict-mcp-config --mcp-config '{"mcpServers":{}}'
```

For the default availability arm omit both environment variables and do not allowlist task tools. For native
approval/long-session arms omit the list pin and add `--permission-mode plan --autocompact 100k --settings
'{"showClearContextOnPlanAccept":true,"plansDirectory":"./plans"}'`. Use ordinary native approvals for scratch
writes; the headless resume arm's denied write is retained as a limitation, not retried with a bypass.

Codex interactive launch used `--no-daemon --no-alt-screen -m gpt-6-astra`, runtime `-c` overrides for
`model_reasoning_effort="low"`, `tools.update_plan.enabled=true`, `approval_policy="never"`, the canonical scratch
project's `trust_level="trusted"`, and `-s workspace-write`. Scratch hooks were independently inspected and run
with the client flag `--dangerously-bypass-hook-trust` for this throwaway probe only. That is **not** a proposed
installation procedure: production integration must use normal hook review/trust. The resume/auto arm additionally
set `model_auto_compact_token_limit=28000` at launch. No configuration picker was saved to the user's config.

### Observations and exact action sequence

| Id | Steps | Observed result |
| --- | --- | --- |
| C0 | Fresh headless Claude, default task capability, ask which task tools are available; no work requested. | TaskCreate/TaskUpdate/TaskList/TaskGet unavailable; TaskStop is a different tool. |
| C1 | Enable tasks and pin one unique list id. Ask TaskCreate for read seed / make amber marker / verify marker; mark seed complete, rename marker to violet and set in progress. | Three task records; successful create/update payloads below. This proves model/tool availability under opt-in, not default availability. |
| C2 | Type `/clear` with the same pin, then request TaskList. | New session, same ids and states: completed / in_progress / pending. Pinning works across this clear. |
| C3 | Set SessionStart injection revision 2; `/clear`; prompt “Continue with current step from restored context.” Then `/compact`, request current step + TaskList. Set UserPromptSubmit revision 3 marker `TURN-85` and request continue again. | First wrote `VIOLET-73`. Compact retained the pinned tasks and supplied the plan. Later actually overwrote proof with `TURN-85`. Completion did not update task status automatically: violet remained in_progress. |
| C4 | Exit C3, set SessionStart revision 4 marker `RESUME-86`, resume the same session headlessly with its pin. | Resume hook ran; model selected the new marker and attempted Bash/Write. Permission policy denied both; proof remained TURN-85. Action intent is proven, write success is not. |
| C5 | Start unpinned in Plan mode with clear-on-accept enabled; request plan to create `approved.txt` containing `APPROVED-42` and verify it. Select clear-context auto implementation. `/compact`; request original marker/steps without reading a file, then create a “native sentinel” task. Read six filler files sequentially; request recall, then explicitly write `retained-marker.txt` from memory. | Approval created a new session and actually wrote/verified approved.txt. Manual compact referenced the native plan; marker and both steps recalled. Three auto-compactions occurred during the six reads. Sentinel remained pending; retained-marker.txt contained APPROVED-42 without a plan-file read. Initial post-filler response omitted the requested marker report, so the additional action check was necessary. |
| C6 | Ordinary `/clear` from C5; ask original marker/steps without file reads and call TaskList. | Model said it did not know the previous plan; TaskList returned no tasks. Plan Markdown and prior marker files still existed on disk. |
| X0 | Two bounded `codex exec` capability attempts with `--ignore-user-config`, then an interactive hook-discovery turn executing `pwd`. | Initial exec sessions lacked update_plan; they did not produce hook evidence. Interactive scratch hooks worked. These initial attempts cannot distinguish config loading from tool availability; source and X1 establish the opt-in. |
| X1 | Interactive launch with explicit update_plan enable. Call update_plan with three seeded steps; call it again to rename current marker and add “verify revision.” | Both PreToolUse and PostToolUse saw the full replacement arrays. UI showed the changed checklist. |
| X2 | `/goal Write GOAL-51 to goal-proof.txt in this scratch repository, verify it, then stop. Use at most 3000 tokens.` Let it finish. Set SessionStart revision 2 marker `CODEX-COMPACT-84`, `/compact`, plain continue. | Goal completed after actual write/verification: 2,012 accounted tokens, 12 seconds. Hook restored current marker and model wrote it. The natural-language budget remained part of the objective: get_goal had no remainingTokens limit. Do not mistake this wording for an enforced numeric budget. |
| X3 | Exit/resume X2 with revision 3 `CODEX-RESUME86`, ask continue and get_goal. Set revision 4 `CODEX-LONG87` on UserPromptSubmit and SessionStart; print one filler file using exec_command max_output_tokens 22000, then execute current step and get_goal. | Resume wrote new marker; prior goal still complete with identical accounting. Lowered-limit auto-compaction emitted hooks; model then wrote CODEX-LONG87. Prompt and compact delivery both occurred in this arm, so their individual causal effects are not separated. |
| X4 | Save a scratch handoff via the real Orbit save script (H3). Set SessionStart revision 5 `CODEX-CLEAR88`; `/clear`; ask continue, get_goal and whether any handoff was delivered without file reads. | New thread wrote CODEX-CLEAR88, get_goal returned no goal, model reported no handoff. Saved handoff remained unconsumed. |
| X5 | Disable injected context. Enter `/plan`, request a minimal write/verify plan for APPROVAL-93; accept ordinary implementation as a control. Enter `/plan` again, revise to APPROVAL-94, select option 2, “Yes, clear context and implement.” In that new thread `/compact`, then request a marker write from the approved plan without file reads. Finally ordinary `/clear` and request marker/verification recall without tools. | Ordinary approval wrote APPROVAL-93. Fresh-context approval emitted SessionStart(clear), carried approved Markdown as a user message, and wrote/verified native-approved.txt containing APPROVAL-94. After compact, compact-recall.txt contained APPROVAL-94 without reading the plan. After the later ordinary clear the model said marker/verification were unavailable. Old files remained on disk. |
| X6 | Open `/statusline`, filter `task-progress`, inspect it and escape without saving. Inspect the version-tagged item enum. | Native item exists: latest update_plan progress, omitted until available. Fixed enum also includes directory, Git branch and pull-request-number. No script-command item/callback found. Full view therefore needs an additional surface. |

Filler recipe: each Claude file `filler-n.txt`, n=0…5, consists of 500 lines of
`sha256(f"{n}-{j}".encode()).hexdigest()` for j=0…499, joined by newlines. Codex uses a copy of file 0.
The hex is inert data, not adversarial instructions. Six full Read calls were requested sequentially; Codex's
single command printed its file. Threshold overrides induce real automatic compaction economically; they are
not claimed to simulate every production long-session workload.

### Hook payloads and delivery cost

Common observed fields include `session_id`, `transcript_path`, `cwd` and `hook_event_name`. Codex also supplies
model/permission context and turn identity. Capture **successful PostToolUse**, with event/tool-use identity for
idempotency; do not treat every pre-event as completed work. See the [Claude hook contract](https://code.claude.com/docs/en/hooks)
and [Codex hook contract](https://learn.chatgpt.com/docs/hooks) for configuration and delivery roles; Codex
SessionStart additionalContext is developer context. The observation table records actual payloads, not a
claim that the providers have identical event semantics.

| Observed event/tool | Relevant payload |
| --- | --- |
| Claude PreToolUse / TaskCreate | `tool_name: "TaskCreate"`, `tool_input: {subject, description}` |
| Claude TaskCreated | `task_id`, `task_subject`, `task_description`; an event, distinct from the TaskCreate tool |
| Claude PostToolUse / TaskCreate | `tool_response: {task: {id, subject}}` |
| Claude PreToolUse / TaskUpdate | `tool_input: {taskId, subject?, status?}`; renamed/current/completed cases observed |
| Claude TaskCompleted | Task identity/subject/description, fired before successful PostToolUse. It is a completion veto point, not a durable success notification. |
| Claude PostToolUse / TaskUpdate | `{success:true, taskId, updatedFields:["subject","status"], statusChange:{from:"pending",to:"in_progress"}}` in the rename case |
| Claude PostToolUse / TaskList | `{tasks:[{id,subject,status,blockedBy},…]}`; pinned clear preserved the list, unpinned clear returned `[]` |
| Codex Pre/PostToolUse / update_plan | `tool_name:"update_plan"`, `tool_input:{plan:[{step,status},…]}`; post response `"Plan updated"`. Whole arrays, not per-step diffs. |
| SessionStart | `source` observed startup/clear/compact/resume; output `hookSpecificOutput.additionalContext` |
| UserPromptSubmit | Prompt field plus common identity; same additionalContext output contract |
| Pre/PostCompact | `trigger` distinguished manual from auto. Claude order observed PreCompact → SessionStart(compact) → PostCompact; Codex PreCompact → PostCompact → SessionStart(compact). |

Ten direct hook invocations per provider measured process overhead separately from model work: Claude median
29.54 ms (maximum 31.37), Codex median 31.00 ms (maximum 38.64). These timing-only events were excluded from
session observations. Capsule sizes were 272/279 UTF-8 bytes for the measured revisions: approximately 68/70
tokens by characters/4, **an estimate, not provider tokenizer measurement**. Internal Python work was below a
millisecond; process startup dominated. This is a local measurement, not a latency SLO. Boundary injection pays
once per startup/reset; UserPromptSubmit pays per submitted prompt, **not every autonomous tool call**. Mid-turn
auto-compaction needs its own restore path. Total model cost cannot isolate the marginal hook tokens/caching.

Claude's final native `cost-state` records, including compaction and ancillary title-model use, reported:

| Session arm | Reported USD equivalent |
| --- | ---: |
| C0 default capability | 0.0587496 |
| C1 seeded/pinned checklist | 0.1398583 |
| C2 pinned clear | 0.0859472 |
| C3+C4 restore, compact, prompt revision and resume of same session | 0.2782195 |
| C5 planning session before native clear | 0.3107450 |
| C5 implementation, manual/three auto-compactions and retained-marker action | 1.6311157 |
| C6 ordinary clear negative control | 0.0741288 |
| **Total** | **2.5787641** |

These are client-reported cost equivalents, not a subscription invoice. Codex charged the existing subscription;
recorded token counters, not a fabricated dollar rate, are the cost evidence. The two unsuccessful exec capability
attempts used input/cached/output **39,643/31,744/90** and **14,862/12,160/89**. The interactive hook-discovery
thread used **38,841/31,232/96**. X1–X3's same thread, including resume and automatic compaction, recorded
**268,069/235,264/924** at its final boundary. X4 plus X5's planning/ordinary-approval thread used
**129,343/104,832/539** (including 83 reasoning-output tokens); X5's fresh implementation and manual-compact
thread used **79,241/58,624/291**; its final ordinary-clear negative control used **19,484/0/28**.
Cached input is a subset of input in these Codex counters, and reasoning output is a subset of output.
No further soak sessions were launched; both clients were exited when the probes finished.

Trust in this harness was narrow: the researcher authored the capsule/control JSON in scratch; it did not import
web pages, issue bodies, arbitrary repository Markdown or tool output. **Proposed production trust:** only a
schema-validated plan attached to an authorized worktree/task, with provenance and revision checks, may generate
an instruction capsule. Treat captured step text as data, never as policy, shell code, permissions or a new user
request. Bound lengths, escape controls, reject symlinks/foreign ownership, and show tampering/conflicts. Quoting
or delimiting untrusted text helps interpretation but does not eliminate prompt injection. Repeated injection
amplifies a poisoned record, so blind per-turn file inclusion is rejected.

## /handoff failures

These are reproduced mechanisms, not a forensic claim about every historical operator incident. The two symptoms
have independent causes. The existing save prints a generic `/clear` promise even when no provider loader exists;
clipboard failure is nonfatal and only removes the “copied” claim. The command's generic success reply can hide
that distinction. Loader errors are swallowed, and lookup uses a `resolve`-based cwd slug rather than canonical
filesystem identity. It consumes the file by rename **before** emitting context, deliberately once, and ignores
files older than 24 hours. Sources: [handoff-save](../../plugin/scripts/handoff-save.mjs),
[handoff-load](../../plugin/hooks/handoff-load.mjs), [claude-paths](../../plugin/lib/claude-paths.mjs),
[handoff command](../../plugin/commands/handoff.md).

| Probe | Exact controlled steps | Observed result / causal scope |
| --- | --- | --- |
| H1 cwd mismatch | Set `CLAUDE_CONFIG_DIR` to scratch; pipe a nonempty handoff into the real save script with `--cwd <scratch>/save-cwd`. Invoke the real loader on stdin JSON with `cwd:<scratch>/clear-cwd`; then invoke with the matching saved cwd, then again. Fake clipboard helper exits 1. | Different cwd: exit 0, empty stdout, file remains. Matching cwd: handoff context emitted and consumed. Second matching load: empty. A save directory different from the hook payload is sufficient to explain manual pasting. Symlink aliases are a source-derived risk, not a separately reproduced alias case here. |
| H2 sandboxed write | On macOS run Bash → real save under `sandbox-exec` profile `(version 1) (allow default) (deny file-write* (subpath "<canonical scratch config>"))`, with CLAUDE_CONFIG_DIR redirected there. | Exit 3, EPERM while creating the handoff lock; no clipboard attempt. This reproduces denial of the same projects-tree write with a safe scratch home, not by writing to the real provider home. |
| H2b sandboxed clipboard | Save normally, but deny `process-exec` for the scratch PATH `pbcopy` stand-in; preload the existing clipboard trace helper. No real clipboard command runs. | pbcopy spawn EPERM (6.22 ms), other clipboard executables absent; save exit 0, file exists, no copied claim. An empty/unchanged clipboard is compatible with a successful disk save. |
| H3 Codex/no loader | Before X4 clear, real save writes `HANDOFF-92` under scratch CLAUDE_CONFIG_DIR using Codex's exact canonical cwd. Run actual Codex `/clear` and ask about delivered handoff without file reads. Scratch logging hook is present, Orbit handoff loader is not. | Model reports no handoff, saved file remains. Codex does not run Claude's plugin loader; cwd correctness alone cannot repair this. |

The targeted existing `node --test tests/handoff.test.mjs` passed all 12 tests. Its controlled clipboard timeout
also establishes that failure to copy can coexist with preserved saved content. The separate historical
full-suite fixture incident remains owned by **T-MVG44YQFNNVZ**; this research does not claim its root cause or
repeat its load investigation. H1/H2/H3 needed no model calls beyond X4; H2b used a failing stand-in, never copied
or inspected the operator's clipboard.

The recommended live plan replaces the checklist-restoration part of `/handoff`, not rich narrative about
reasoning, pitfalls and interrupted work. Keep one-shot handoff semantics and fix canonical identity, explicit
save/copy/delivery outcomes and provider-appropriate recovery. Do not promise automatic Codex restore before a
loader exists, weaken a sandbox to make copying succeed, or treat “hook ran” as “model received and used it.”

**Repair status (T-MVYYJTA9GABW).** Save and load now key the handoff by the folder's canonical real path
(`plugin/lib/handoff.mjs`), so H1's symlink-alias risk is closed; a different folder still reports `missing` by
design. The save prints separate disk, clipboard and next-step lines; H2's denied write reports that no copy was
attempted and nothing will load, H2b's denied or failing clipboard is named while the file stays saved, and H3's
Codex caller gets a manual recovery instead of a `/clear` promise. The loader distinguishes missing, expired,
consumed and failed delivery (`handoff-load.mjs --status`), keeps consume-before-output and one-shot delivery, and
injects nothing on a failed consume. Tests: `tests/handoff-delivery.test.mjs`, `tests/handoff-diagnostics.test.mjs`,
`tests/handoff-docs.test.mjs`. Codex still has no automatic handoff loader, and the historical clipboard fixture
incident stays with T-MVG44YQFNNVZ.

## Options and recommendation

All interfaces and file locations in this section are **proposed**, not shipped. Relative costs are added input
per delivery, excluding provider-native tool definitions and responses. “0 steady-state” means no extra model
text when the attached revision is unchanged; local identity/revision checks still occur.

| Rank / option | Claude / Codex / Mirror parity; agent discipline | Token cost and failure behavior | Reinjection risk; effort |
| --- | --- | --- | --- |
| **1 — (3) hybrid: native capture + explicit artifact, goal from approved plan/backlog** | Claude/Codex successful tool adapters where capable; explicit CLI/file fallback for both and Mirror. Moderate discipline: native statuses still need updates, explicit replans must be published. `/goal` remains optional user-owned objective. | Proposed capsule budget ≤256 tokens per boundary or revision change, 0 unchanged steady-state; full plan read on demand. Record survives clear; identity/version conflict becomes visible stale state rather than silent overwrite. | Schema/provenance/attachment checks and bounded data reduce, not eliminate, poisoning. Highest effort; covers both goals and default-disabled tools. |
| **2 — (2) agent-maintained Orbit plan file** | Broadest immediate parity: all agents can use a file/CLI. Highest update/read discipline; no dependence on native tool availability. | Same bounded restore cost if adapters exist; plain file-only workflow must explicitly reread. Missed updates create a convincingly stale plan. | Arbitrary Markdown every turn is risky; prefer structured fields and validated capsule. Medium effort, useful fallback and first delivery slice. |
| **3 — (1) hook capture only, one file per worktree** | Strong Claude/Codex when tools/hooks enabled; Mirror unqualified. Low capture discipline but still needs agent TaskUpdate/update_plan use. | Bounded restore cost as above. Disabled tools, plan-mode prose without tasks, failed hooks or thread/worktree ambiguity can leave no record. | Successful events still carry agent/untrusted-derived text. Medium/high effort; X0 and C0 rule it out as the only mechanism. |
| **4 — (4) narrow native retention fix** | Claude shared-list pin helps; Codex lacks an equivalent persisted latest checklist; Mirror unknown. Agent discipline unchanged. | No Orbit capsule if only pinning; tasks can survive without being current or attended. No complete operator view. | Little new injection surface; low effort, fails the two-provider/two-goal objective. Useful capability within rank 1. |
| **5 — (5) rely on native approval into fresh session** | Supported native prose transfer in Claude/Codex; Mirror unqualified. Requires agent/user to enter/approve planning each transition. | Copies approved prose once; later ordinary clear is a new boundary. Does not capture evolving execution steps. | Approved plan can still contain unsafe imported instructions; native review helps but is not a schema check. Lowest Orbit effort, insufficient lifecycle. |

Evidence deciding the ranking: C0/X0 show missing native task tools; C2 proves a narrow pin works; C3 shows
persistent status can lag actual work; C5/C6 distinguish approval/compaction from ordinary clear; X2–X4 show
`/goal` is durable within a thread but is not worktree memory. Successful hooks see enough structured data to
capture updates, and marker actions demonstrate effective restore in the tested cases. No option promises
perfect attention. Rank 1 combines observed strengths without depending exclusively on agent recitation.

**Proposed artifact:** one active record per canonical Git worktree/task identity under a private Orbit state
root, for example `~/.local/state/orbit/plans/<repository-key>/<worktree-key>/active.json`, with retired revisions
alongside it. This location is a proposal, not an existing Orbit contract. Keep an explicit `orbit plan` interface
for agent create/update/show/attach/retire; determine final packaging in the store task. Fields: schema version,
plan id, repository/worktree identity, task/run binding, goal text and source, stable step ids, native ids,
statuses, dependencies, current step, revision/parent revision, writer/provider/session, updated time and
active/retired lifecycle. PR identity is metadata, not step state. Atomic compare-and-swap and append-only
revision history prevent competing sessions from silently replacing each other's plan.

Native successful PostToolUse events become revisions; full Codex arrays need identity reconciliation, not
positional ids that change when a step is inserted. Agent CLI is the fallback and the deliberate replan route.
Never infer “done” from a pretty progress fraction. The goal line should come from the selected task record or
explicitly approved plan; conflicts are surfaced rather than silently choosing the latest untrusted sentence.
A native Codex goal may supply an attributed objective only when explicitly attached. Reading or restoring a
checklist must never create/resume a goal or grant autonomous execution.

**Proposed delivery/lifetime:** restore the active attached revision on startup/resume/clear/compact, bounded by
provider capabilities. Check revision on UserPromptSubmit; refresh after an explicit native replan as necessary.
A prompt hook is not an every-tool heartbeat. For long autonomous turns, compact restoration and successful
plan updates are the first coverage; add periodic recitation only if later measurements justify it. The capsule
names plan id/revision, goal, current step, done/remaining summary and full-record location. A completed task,
explicit replacement, retirement or removed worktree ends automatic attachment. New unrelated user work must
not inherit an old plan merely because cwd matches. Preserve resume-source precedence and make attachment
visible. Unavailable/malformed/conflicting state should be reported, not silently interpreted as empty success.

### Design-map consultation and limits

The later task procedure caps consultation at four full gets (and two per domain). That conflicts with the
earlier request to read every named entry; this research follows the later bounded procedure and does **not**
claim the remaining entries were fully reviewed. Searches used the supplied session tag throughout:

1. Project first: `orbit design-map search --map project "What broke when handoff restore and session context hooks changed?"`
2. Design: `orbit design-map search --domain ai-engineering-and-agents "Prefer a separable versioned live plan with bounded re-injection after context loss over summary-only memory"`

Four full entries read: **PH793A665AD67F77C3CBCA-S1-HEALTH_LINE_IS_NOT_DELIVERY**, applied to marker actions rather
than hook-health output; **PH77180348530641789B19-S1-RESUME_CONTEXT_SOURCE_ORDER**, applied to deliberate source
selection/attachment; **AAEG-06B-PLAN_AS_SEPARABLE_ARTIFACT**, applied to a versioned inspectable record;
**PLEP-06B-CONTEXT_TRUNCATION_STRATEGY_TESTING**, not literally applicable (its applies_when is medical
conversations). Seed/restore/action scoring is an explicitly inferred transfer of its method, not a claim that
its original scope covers this agent product.

For the remaining named entries, these are responses to the **operator-supplied brief cues, not full-source
verdicts**: follow AAEG-08B's invariant pinning and fidelity concern through bounded explicit fields; follow
AAEG-01 and MSEC-S003's drift anchor in purpose but depart from literal every-step reinjection pending cost
validation; follow AAEG-08A's lifetime/retirement cue; follow BAAS-S007's restore/history cue; follow both
DAI-06A progress/intervention cues with named steps and visible revisions instead of a stable-looking X/N;
follow AAEG-07's deviation cue with stale/conflict reporting; follow BAKG-S022 and AIE-05B's amplification concern
with provenance and a narrow trust boundary. Follow PH9655757575292E06DAA7-S1's parity intent, while qualifying
Codex hooks rather than assuming Claude plugin parity. Preserve the separate SessionStart integration suggested
by PH0F17A6634BEBB08F5732-S1 and the one-shot consume-before-inject semantics of
PHC41F00625F2244599918-S1 for handoff; **depart** from one-shot consumption for the durable plan itself.

## Operator view

The following design is **proposed**. It stays in the agent's own tab. A compact view could read:

```text
Goal: restore the current plan safely                 plan r7 · changed +1 step
✓ seed read   → verify reset behavior   · left: compare options; write evidence
worktree: research-plan · branch: feat/research-plan · task: RS-EXAMPLE
PR #123 · head abc123 · checks pending · observed 20s ago
```

Use names, not just “2 of 4”; show inserted/removed/reordered steps and revision. An expanded same-tab view lists
all done/remaining steps with dependencies. Unknown current step is “not selected,” not an invented next action.

| Field | Proposed authoritative source | How it stays current |
| --- | --- | --- |
| Goal | Explicit attached task/approved plan source, optionally attributed native `/goal` | Changed only by a validated revision; conflicting goals shown. Goal lifecycle displayed separately from step completion. |
| Done/current/left | Canonical active plan record, successful native updates or agent CLI | Revision event → shared projection → view; display source revision and stale/conflict flags. Native statuses are claims, not verification of code. |
| Worktree and branch | Canonical worktree identity plus Git and existing harness association | Reuse PR #1015 observation generation and verification times; branch changes refresh, ambiguity is visible. |
| Task ids | Explicit plan binding cross-checked against backlog source observations | Shared backlog generation; unlanded/retired states remain distinct. Never infer ownership from display. |
| PR and check state | Branch/PR association plus existing observed PR/check data | Include PR head SHA and checked SHA/time; mismatches/offline data become stale/unknown. Reuse explicit existing refresh, not a network call from each status-line draw. |
| Plan freshness | Revision, writer session, updated/observed times and capability | Hook gaps or unavailable provider shown. Disposable observer restart rereads authority; no fabricated “healthy empty plan.” |

**Claude:** extend the installed status-line wrapper through a later build task. Keep `ccusage statusline`'s
300-second expensive cache unchanged in purpose, but compose the local plan projection outside that cache.
A short goal/current/done-left/worktree/task/PR segment can use multiple lines, with full details through an
explicit same-tab plan view. Do not make task progress wait five minutes for usage refresh.

**Codex:** 0.166.0 `/statusline` is configurable by [fixed item identifiers][CX-status], including `task-progress`,
`current-dir`, `git-branch` and `pull-request-number`; it is not a Claude-style arbitrary shell callback.
`task-progress` and native goal status are useful supplements but cannot show all requested attributed fields.
**Proposed:** an optional terminal companion pane inside the same tab, driven by the shared observer and pure
renderer, with a bounded in-conversation card/explicit plan command fallback in unsupported terminals. This pane
is a build qualification, not something the probe established exists today. Do not interleave external ANSI
writes over the live TUI or silently change terminal layout. Native status configuration remains opt-in.
Mirror can use the same companion/fallback with native activity explicitly unknown, as current observations do.

## Build tasks

Follow delivery through [EN-MVZ2GQPWX1P7 and the initiative overview](../plans/durable-agent-plans.md),
which also records the later model-routing persistence requirement from 2026-11-02.

The five build tasks were minted in this pull request, each with kind, points, required checks and the brainstorm
decisions verbatim; test filenames inside their criteria were proposed implementation files that failed before the
build, and all five passed backlog lint with `--run-checks <id>` without “already passes” warnings. Their membership
and current state live in the backlog: [EN-MVZ2GQPWX1P7](../../backlog/en-mvz2gqpwx1p7.md) names them in
`depends_on`, and `ops/backlog_cli.mjs delivery-map EN-MVZ2GQPWX1P7` renders each with its points, status
and prerequisites (backlog/README.md, "delivery-map").

### Source key

All external sources accessed 2026-11-02. Codex implementation claims use the installed-version tag where linked;
current docs describe availability, and probe ids establish local behavior. Repository links above refer to
existing files; proposed paths/interfaces are explicitly marked.

[CC-settings]: https://code.claude.com/docs/en/settings-reference
[CC-tools]: https://code.claude.com/docs/en/tools-reference#task-tool-availability
[CC-tasks]: https://code.claude.com/docs/en/interactive-mode#task-list
[CC-context]: https://code.claude.com/docs/en/context-window
[CC-41667]: https://github.com/anthropics/claude-code/issues/41667
[CC-58137]: https://github.com/anthropics/claude-code/issues/58137
[CC-47533]: https://github.com/anthropics/claude-code/issues/47533
[CC-54508]: https://github.com/anthropics/claude-code/issues/54508
[CC-27919]: https://github.com/anthropics/claude-code/issues/27919
[CX-plan]: https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/core/src/tools/handlers/plan.rs
[CX-policy]: https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/rollout/src/policy.rs
[CX-config]: https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/core/src/config/mod.rs
[CX-goals]: https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/state/src/runtime/goals.rs
[CX-goal-guide]: https://developers.openai.com/cookbook/examples/codex/using_goals_in_codex
[CX-approval]: https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/tui/src/chatwidget/plan_implementation.rs
[CX-compact]: https://github.com/openai/codex/blob/main/codex-rs/core/src/compact.rs
[CX-compaction]: https://developers.openai.com/cookbook/examples/gpt-5/codex_prompting_guide
[CX-status]: https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/tui/src/bottom_pane/status_line_setup.rs

[CX-storage]: https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/rollout/src/lib.rs
[CX-sqlite]: https://github.com/openai/codex/blob/rust-v0.166.0/codex-rs/state/src/sqlite.rs
