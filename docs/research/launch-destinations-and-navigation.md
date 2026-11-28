# Launch destinations and navigation

[Documentation index](../README.md) · Task T-MVUD3KAWIMP3 · 2026-10-30

Reliable native tab routing can ship independently. It needs a validated project destination and an
explicit failure result; it does not need to decide how sessions are backgrounded. A later navigator
must join work across terminals, provider sessions and run records without making a terminal the
condition for a task to exist. The recommended sequence is routing, capability/identity qualification,
then navigation using existing records. Automatic backgrounding remains a policy question.

This is an option study, not an implementation specification for a screen. All packages and interfaces
described as **proposed** are unshipped. No UI, registry, configuration, launch default, permission,
ownership rule or lifecycle transition is implemented here. No implementation tasks were minted.

## Evidence and scope

Repository evidence is pinned to **7376b532005b292321191aa8bfc310febbae5dd7** (the task base),
rechecked against the seedling's 6450d342 anchors. Paths and function names below refer to that revision
unless explicitly identified as this documentation correction. Line numbers in the provider guide are
current-source navigation aids, not immutable evidence.

- **S — source-derived:** executable paths read at the pinned revision. These establish what Orbit
  asks a process to do, not whether the installed terminal/provider accepts every request.
- **F — fixture:** existing tests exercise the real Orbit orchestration with fake providers/process
  boundaries or AppleScript hosts. Test names below identify the asserted behavior. They do not prove
  live Ghostty or provider behavior. Local execution results belong in the PR, not in these claims.
- **O — observed, read-only:** on 2026-10-30, the installed Ghostty bundle's Info.plist reported **1.4.0**;
  `Contents/Resources/Ghostty.sdef` exposed window/tab/terminal IDs, `new tab` with a window target,
  `focus`, `select tab`, `split`, `input text`, and terminal working directory. Reading a dictionary
  proves the advertised local interface only. No live session was opened, focused, moved or attached.
- **D — documented:** primary documentation retrieved **2026-10-30**, with version applicability below.
  This is not installed-version qualification. **U — unqualified:** an integration or transition has
  not been proved here. An unavailable capability is distinct from an unsupported one.

The source audit followed every provider-guide launch family, then all `_agent_tab`, `_mirror_tab`,
`_codex_tab`, `new tab`, `new window`, provider spawn and provider-argv constructors under `ops/`,
`chain/`, `lib/` and `plugin/`. Arbitrary adopter commands, manual provider invocations and test/research
probe executables are not additional Orbit-controlled destinations. They are explicitly bounded below.
The separate Aristotle live qualification task RS-MVTJFCX9YM0O is still TODO at this base; it supplies no
live orchestration evidence to this study.

### Primary references and applicable versions

| Reference, retrieved 2026-10-30 | Applicable evidence and limit |
|---|---|
| [Ghostty AppleScript](https://ghostty.org/docs/features/applescript) | D: macOS support introduced in 1.3.0; addresses windows, tabs and terminals, creates tabs in a specified window, and focuses terminals. O: the installed 1.4.0 dictionary exposes these operations. U: this study does not execute them. |
| [Ghostty and macOS tiling managers](https://ghostty.org/docs/help/macos-tiling-wms) | D: macOS native tabs have accessibility/window-manager limitations. A project window is not proof of a second-level workspace API. The page supplies no installed-version test. |
| [Ghostty discussion 9179](https://github.com/ghostty-org/ghostty/discussions/9179) | Community request dated 2025-10-13 for second-level tabs, with project windows and multiplexers discussed as workarounds. Prior art, not a supplier commitment or supported grouping interface. |
| [Claude Agent View](https://code.claude.com/docs/en/agent-view) | D: research preview; names for attach/logs require 2.1.290; detach behavior has a 2.1.257 floor. Orbit records 2.1.306. No CLI qualification here. |
| [tmux Getting Started](https://github.com/tmux/tmux/wiki/Getting-Started) | D: server/client sessions can detach and reattach; windows and panes live within sessions. The guide warns that some features require the latest release; no installed tmux version was checked. |
| [Zellij session manager](https://zellij.dev/documentation/session-manager-alias.html) | D: active-session switching, exited-session resurrection, names/layouts, and kill/delete operations. The page does not pin a release; no installed Zellij version was checked. |

For Codex and Mirror, this study assesses Orbit's executable adapters and the checked contracts in
[PROVIDERS](../PROVIDERS.md): codex-cli 0.163.0 and mirror 0.1.1. It makes no new vendor capability claim.

Design-map consultation: two project queries preceded the recommendation:
“why were project deck identity and native terminal routing chosen, and what broke when destinations
followed focus”; “what decisions govern background Claude identity, worktree ownership and navigation
recovery”. Applied **PHD7D1A7C6D22CCC756A9B-S1-DECK_RESULT_SOURCES_PER_SURFACE**: activity preview,
background Agent View and verified worktree terminal jumps are different result sources. One entry
was read. Domains: none required; no design-domain queries. No UI design was developed, so the UI
reference workflow is deferred to the proposed navigator design package.

## Launch inventory

Every row is **S** unless it says D/U. C = Claude Code, X = Codex, M = Mirror. A **root** is an independent
operator workstream or an explicitly delegated execution seat; a **helper** answers to that root. A
run's units have task ownership but should be nested under their run for discovery. That nesting must
not transfer their worktree ownership to the supervisor. “Tab” means a terminal presentation, not a
workspace. “Resume” means a new process continuing saved conversation, not attachment to a live one.

### Task execution and views

| Family and entrypoint/callsite | Provider; root/helper | Assigned workspace and execution mode | Identity source | Current destination and discovery | Operator actions; exit and recovery |
|---|---|---|---|---|---|
| Fresh/continue BACKLOG or `task claude`: `ops/agents.zsh::_task_pick` | C; task root | Creates/reuses linked task worktree; new trees under main's `.claude/worktrees`; `command claude --bg -n` starts there | Task/branch/worktree, launch reservation, generated task name; provider session records read by `ops/agent_holds.mjs` | Provider background host; `claude agents`, WORKTREES, waiting FOR YOU rows when collected | Inspect/answer in Agent View; WORKTREES only prints its background pointer. Failed startup releases reservation. Continue reuses work but is not necessarily conversation resume. Legacy exception below. |
| BACKLOG or `task codex-tab`: `_task_pick` → `_codex_tab` → `_agent_tab` | X; task root | Task worktree under `ORBIT_WT`, or existing work; interactive wrapper via `AGENT_RUN` | Reservation, rollout thread, shell PID/birth and terminal handoff | New tab in **front window**; WORKTREES/FOR YOU verified jump where identity is known | Answer in terminal; saved-thread resume after exit via WORKTREES/NOT LANDED. Startup/tab failure is not success; no cross-provider fallback. |
| `task codex`: `_task_pick` same-shell branch | X; task root | Changes shell cwd into assigned worktree; pretypes `codex <brief>` for operator submission | Reservation precedes submission; rollout only after start | Existing shell, which may be persistent deck WORKTREES role | Operator submits or edits command; shell stays after exit. Preparing a command is not a running session. |
| `task mirror-tab`/BACKLOG and `task mirror`: `_task_pick`, `_mirror_run`; `ops/mirror_dispatch.mjs::prepare/run` | M; task root | Assigned `ORBIT_WT` worktree; unattended exec first turn, then interactive conversation; same-shell form pretypes `_mirror_run` | `.orbit/mirror/<worktree>-<hash>/record.json`, conversation ID, host/model, phase/PID; reservation | Front-window tab, or existing shell; adapter output and WORKTREES/NOT LANDED | Inspect exec result then join interactive conversation; preflight refuses missing setup. Resume checks stored host/model/conversation. An answered first turn is not task completion. |
| WORKTREES resume/fresh: `_wt_view_action`; NOT LANDED resume: `_wt_resume` in `ops/agents.zsh`, `ops/stranded_resume.mjs` | C/X/M; continuation of task root | Existing worktree after fresh holder/branch/work checks; resume saved session where found, otherwise explicitly fresh | Provider transcript/rollout or Mirror record, branch/task evidence | `_agent_tab` front-window route; M uses `_mirror_resume` | Live holder yields navigation instead of duplicate launch. C/X use `--resume`/`resume`; M stores resume brief for operator because interactive CLI takes no prompt. Stale identity must not silently select another session. |
| Manual shell `claude`/`codex` wrappers: `_agent_launch`, `_agent_reserve`; direct provider invocation | C/X; root unless provider says child | Caller cwd; wrappers guard/reserve adopted linked worktrees; main/unadopted scopes have different rules | Provider record; wrapper terminal record only when available | Existing shell; explicit `--bg` uses provider background path | Wrapper applies existing yolo rules unless operator supplied permission flags. Direct `command` invocations can bypass shell wrappers; do not claim universal Orbit control. |
| `orbit dispatch … --headless --provider claude`: `_task_headless` → `ops/dispatch_headless.mjs::launch/monitor` | C; task root | Assigned task worktree, including reused legacy tree directly; detached monitor runs print mode | Run UUID, `run.json` task/worktree/session UUID, monitor PID | No terminal/Agent View destination; `orbit dispatch status`, run folder, task routing | Inspect events/stderr/final/exit; resume saved UUID after holder checks. No live attach endpoint supplied by this launcher. Monitor survives caller terminal exit. |
| Same headless entrypoint, `--provider codex` | X; task root | Same worktree policy; detached monitor runs `codex exec` | Run ID/worktree/PID; thread ID appears in event stream, but `run.json.session` stays null | Same status/log route; last-message output used for final | Inspect logs; recover thread through existing rollout/resume discovery. No Orbit headless attach/detach/suspend interface. |
| Same headless entrypoint, `--provider mirror` | M; task root | Same worktree policy; one unattended adapter turn, no interactive phase | Dispatch run plus Mirror record; conversation published into both when printed | Same status route; stderr/final/exit plus Mirror conversation store | Setup/consent preflight; inspect result; later explicit interactive resume. No unattended resume loop. Adapter cancellation is bounded; it is not a generic headless stop command. |
| Persistent project deck: `ops/agent-deck.applescript::recoverDeck/createRole`; shell `_agent_deck_term` | Ops viewer, C Agent View, WORKTREES viewer; no task roots | Ops/Agent View at main, WORKTREES at configured worktree root; persistent shells | Project-specific deck key; versioned role tab ID + terminal UUID + launch token | Dedicated/recovered project window with ordered role tabs; deck launcher | Reopen views, focus project; validate saved role IDs, journal partial recovery, refuse split-across-windows ambiguity. Closing a view is not task cancellation. `ghostty/config.ghostty` deliberately disables window restoration. |
| Provider-created children and manually backgrounded conversations | Provider-dependent; helper unless independent dispatch | Root-assigned scope, with provider-specific child isolation; no new Orbit dispatch | `ops/agent_holds.mjs` parent/helpers/root-session fields and provider transcripts | Root's presentation or provider UI; not a new obligation per process | Inspect parentage. Do not infer root ownership from shared daemon PID or a background label. Unsupported child lifecycle actions stay with provider/root. |

### Coordinated and scoped work

| Family and entrypoint/callsite | Provider; root/helper | Assigned workspace and execution mode | Identity source | Current destination and discovery | Operator actions; exit and recovery |
|---|---|---|---|---|---|
| Standalone BATCH start: `chain/start.mjs::ghosttyTab/startRun` | C; run supervisor, parent of unit seats | Main checkout; attended supervisor, does not do unit work | Run directory/log, supervisor session events; tab opener lacks `_agent_tab`'s terminal-file handoff | Front-window native tab; Run history/chain status | Answer supervisor, inspect run; failed tab creation prints command for manual start. Run records survive tab loss. |
| BATCH unit, including PROGRAM member units: `chain/launch-agent.sh` → `chain/claude-agent.mjs`, `chain/codex-agent.mjs`, `chain/mirror-agent.mjs` | C/X/M; task root nested under run/unit, not a duplicate run obligation | Starts at main; brief assigns creation/reuse and entry into unit worktree (`chain/briefs/AGENT.md`); print/exec under run caps and grant | Run/unit/launch ID; C chosen session, X thread, M conversation published; agent log and events | Headless child groups; Run history, run logs, PROGRAM status, WORKTREES nesting | Supervisor/chain owns stop/retry/handover; only C supports the question-fork transport. Agent exit, landed PR and run acceptance differ. No user tab per unit. |
| New program planner: `ops/agents.zsh::_wt_program_plan` → `chain/program_brief.mjs` | C; program planning root | New `program-<id>` worktree, kept for later boundaries; interactive | Planning branch/path; wrapper reservation and terminal record | Front-window tab; PROGRAMS and NOT LANDED | Plan with operator; landed program and grant govern later starts. Exiting planner does not stop member runs. |
| PROGRAM member-run supervisor: `chain/program-start.mjs::startMemberRun` (launch block) | C; supervisor nested under program/lane/run | Main checkout; detached held print-mode launch, released after publication | Program `run-started` event: supervisor PID/session; run log | Headless; PROGRAMS, Run history, supervisor log | Inspect/stop via program/run control; reconcile departed supervisor. Not a background Claude Agent View session. |
| PROGRAM boundary/wake: `chain/program-runtime.mjs` boundary launch and waiter | C boundary root under program; timer is infrastructure | Program worktree after ownership checks; headless leased seat, resume only under recorded conditions | Program session ID/lease/PID/log; durable events/state | PROGRAMS status and boundary log | Wake/release held work, inspect, stop/drain program. Busy workspace defers then parks; close of a viewer has no stop effect. Timer itself is not an agent. |
| `program ask`: `chain/transports/run-dir.mjs::resume/runFork` | C; bounded question helper of ended session | Recorded session cwd; forked transcript with tools/MCP disabled | Fork UUID, original session, question/answer records | Caller response/run transport, no tab | Inspect answer; timeout kills owned group. Not resume of original worker execution. X/M return unavailable, not a provider substitution. |
| MINT: `ops/agents.zsh::_wt_mint` | C; scoping root | Mint command creates isolated task worktree; interactive scoping role | Mint task/branch/worktree, wrapper session/tab record | `_agent_tab` front-window tab; NOT LANDED until landed | Answer interview; resume unlanded work through existing path. Project command may override preparation, not the native tab call. |
| UNBLOCK: `ops/backlog.zsh::_backlog_unblock` (tab call) | C; scoping root | Selected scoping worktree; interactive `/unblock` | Task/worktree, wrapper record and scoping role | `_agent_tab` tab; BACKLOG/NOT LANDED | Resolve routing decisions; no new dispatch eligibility implied by navigation. Exit retains work until landed/cleaned. |
| SEEDLING new/reopen and Einstein qualification: `ops/agents.zsh::_wt_brainstorm`, `ops/brainstorm.mjs::launch`, `ops/einstein.zsh::_ops_einstein_qualify` | C/X; idea root | Shared detached read-only brainstorm snapshot; separate writable note and optional locked backlog worktree | Note/session metadata, backlog-worktree link, wrapper terminal | `_agent_tab` tab; ideas/seedling note; failed publication in NOT LANDED | Interview/reopen; sandbox and explicit writable paths persist. Shared read snapshot is not independent writable task isolation. Host handles backlog publication after exit. |
| EINSTEIN run/manual/scheduled: `ops/einstein.zsh::_ops_einstein_run`, `ops/einstein.mjs::einsteinLaunch/agentTurn` | C/X; investigation root; critics are helpers | Main checkout read-only, writes limited to run output; bounded print/exec | Einstein run/live records and output directory; provider session when available | Manual Ghostty entry opens runner tab; elsewhere foreground runner; schedule unattended. EINSTEIN page follows records | Inspect proposals, stop live run, qualify into seedling. Provider child can be headless even while runner has a tab. Exit/timeout records outcome. |
| Socrates review/eval: `ops/socrates.mjs::reviewTurn/reviewerArgs`, eval caller | C/X; critique helper, or standalone review root | Explicit context, read-only profile; one print/exec turn | Source/profile/reviewer and critique artifact; ephemeral/no-persistence flags | Caller output and critique file, no new tab | Inspect critique; timeout/error returns failure. Rerun review, not attach/resume the ephemeral helper. |
| Design-map study arm: `ops/design_map_study.mjs::launchExposure`, called by `chain/launch-agent.sh` | C/X; same unit seat, no additional root | Unit workspace plus study exposure; substitutes permission arguments/brief | Run/unit/launch and exposure record | Unit logs and study artifacts | Inspect arm/evaluation; normal unit cap/exit path. M study arms refused. Does not create a separate presentation. |
| Design-map distillation/project refresh: `ops/design_map_distill.mjs::invokeProvider/runTurn`, refresh caller | C/X; bounded transformation helpers under map operation | Empty temporary cwd; stripped session environment, tools disabled; C no session persistence, X isolated read-only exec | Input/provenance, result/cost logs and refresh cursor; X quota evidence persists | Invoking command/output artifacts, no tab per turn | Inspect/retry or resume refresh cursor; this is operation recovery, not resuming each provider turn. |
| Aristotle chat/quiz/brake and qualification: `ops/ops_menu.zsh::_ops_aristotle`, `ops/aristotle.mjs::planSession/runAristotle`, `ops/aristotle_session.mjs::launchSession/probeSession` | C/X; teaching root, brake related to task parent; turns are helpers | Neutral host cwd, restricted context digest, separate output; fresh headless provider per chat turn | Host session/manifest, qualification receipt, turn records; brake pins parent session/transcript | Ops opens tab via `_agent_tab`; CLI uses current shell. `ops/aristotle_bar.mjs::ghostty.tab` opens brake launch in front window | Chat/finish, inspect pending outputs; finish may retry publication. `aristotle stop` is speech control, not task stop. Provider conversation is not parent task continuation. |
| Aristotle inline bar: `ops/aristotle_bar.mjs::openBar/ghostty.split` | No model; parent-bound control helper | Parent terminal's tab split; bar process carries parent identity | Parent terminal UUID/session/transcript plus bar record | Native split under identified parent; launches preceding row | Recreate missing bar only after parent checks; parent loss refuses. F orchestration only; live qualification remains RS-MVTJFCX9YM0O. |
| Memory consolidation: `ops/ops_menu.zsh::_ops_memory_consolidate` (tab call) | C; maintenance root | Main checkout, interactive `/memory-consolidate`; memory workflow owns its output | Wrapper/session/tab, memory proposal state | `_agent_tab` front-window tab; MEMORY row/proposal | Inspect/approve proposal through memory workflow; exit returns shell; do not treat it as a task worktree. |

Provider helper commands (version/help/MCP inventory), map embedding/reranking children
(`ops/design_map_setup.mjs`, `ops/design_map_resident.mjs`), audio workers, notification watchers and
synthetic dry agents are infrastructure, not independent coding conversations. They remain owned by
their caller. Adopter-configured project commands can launch other tools; Orbit cannot promise their
identity or lifetime without an adapter contract. This bounds completeness to shipped launch families.

### Launch-map reconciliation and inconsistencies

The provider guide's flags table is not a destination inventory. This change adds Aristotle's omitted
profile constructors and a routing crosswalk: wrapper/same-shell paths, scoped tab callers, persistent
roles and delegation.
The old headless section said Mirror was refused; executable `PROVIDERS` in `ops/dispatch_headless.mjs`
contains C/X/M and the adapter monitor is wired. The corrected Ops text includes Mirror setup, records
and absence of an interactive headless phase. Relevant fixture: `tests/mirror-workers.test.mjs`.

Other inconsistencies at the pinned base, recorded for review rather than changed as launch behavior:

- `ops/agents.zsh::_engine_preview` still describes OpenRouter and `OPENROUTER_API_KEY` as the Mirror
  default; `ops/mirror_dispatch.mjs::BEAM` and the provider guide use Reflection. This is a preview-copy
  inconsistency within this audit, not evidence for changing provider choice.
- The provider table described all Codex dispatch as pretyped. Only the same-shell branch pretypes;
  the tab branch executes through `AGENT_RUN`. The guide now distinguishes them. The documentation index also incorrectly called Mirror BATCH workers proposed; its provider summary is corrected here.
- `ops/agents.zsh::_wt_agent_go` gives both `kind == bg` and `tool == chain` the same Agent View pointer.
  A chain print-mode unit has a run log, not necessarily an Agent View row. Navigation needs a mode-aware
  action, not another generic pointer.
- `ops/for_you.mjs::aggregate` includes only waiting C/X roots; Mirror is not included. A missing terminal
  does not itself suppress a C/X waiting row, but this is not a complete headless/history index.
- Headless X events identify a thread, but `run.json.session` is never populated for X. Completion state
  `exited` does not mean task succeeded; consult exit/result and backlog/PR evidence separately.

These are inputs to the proposed packages below. This task does not mint those implementation packages.

## Identity and lifecycle

### Five independent identities

| Concern | Existing authority | Proposed join/use; missing evidence |
|---|---|---|
| Task/workstream | Backlog task ID; program/run/unit IDs; idea or Aristotle host session | Project-qualified work key. Several execution attempts can serve one task; maintenance/research need a non-task label. Grouping cannot grant execution ownership. |
| Execution session | C UUID and background short ID; X rollout thread; M conversation; launch/run IDs and process birth | Keep provider ID distinct from process PID and launch attempt. A shared daemon hosts multiple roots; task name is a label, not a unique attach key. |
| Workspace ownership | Linked git worktree, branch, `plugin/lib/worktree-owner.mjs` reservation/claim, `ops/agent_holds.mjs` live holds | Recheck with existing judges before resume/restart. Read-only snapshot/neutral helper cwd is not a writable task worktree. |
| Presentation destination | `_AGENT_TERM`/`_TAB_TERM`, shell PID + `.start`; deck project key/role/tab/terminal/token; provider view; run log | Optional address plus validation provenance. A vanished terminal invalidates focus only, never the execution or task. |
| Attention | FOR YOU fresh snapshots; provider status; routed backlog ownership; program holds; exit/result records | Keep working/waiting/done/failed/unknown distinct; record who can act and how. Silence is not completion and failure is not disappearance. |

Independent C dispatches share one Agent View **presentation**, not a worktree: `_task_pick` creates or
reuses the assigned branch/tree, reserves it, sets `launch=$dir; inside=1` for main's `.claude/worktrees/`,
then runs the background command there. Legacy work outside that directory starts from main and its
brief instructs entry into the assigned tree, with the known approval prompt. Thus the launch cwd alone
is insufficient to join the legacy task; use assigned workspace plus session evidence. Headless dispatch
starts directly in `dir` even for reused legacy work.

D: Agent View hosts independent conversations. Its documented isolation exceptions include already-linked
worktrees and foreground sessions moved to background; child agents inherit the parent's cwd unless
separately isolated. The shared view is not an isolation boundary. [Claude Agent View](https://code.claude.com/docs/en/agent-view)

S: `agent_holds.mjs` separates infrastructure, root sessions and helpers. `for_you.mjs::aggregate` skips
`parent` rows and expands multiple roots hosted by one daemon. Preserve that distinction: expose parentage
on demand, but a helper waiting on its root is not a second operator obligation. BATCH task units still
own their assigned worktrees; nesting under the run must not collapse their reservation identities.

### Provider/mode capabilities

**S** = wired Orbit route, **D/U** = vendor-documented but unqualified here, **—** = no Orbit interface
for that transition, **U** = not established. “Inspect” may read files without a live process.
Suspend means pausing execution without ending it; detach merely removes a viewer. Stop, transcript
resume and fresh restart are different operations. No generic OS signal is offered as a safe substitute.

| Provider/mode | Focus | Inspect logs | Attach live | Detach/background | Suspend | Stop | Resume saved conversation | Restart/fresh |
|---|---|---|---|---|---|---|---|---|
| C native interactive | S exact terminal if recorded | S transcript | — separate attach path | D/U provider move to background | U | S guarded cleanup for eligible idle session; provider UI otherwise U | S stranded/worktree `--resume` | S explicit fresh path after holds |
| C provider background | S generic Agent View pointer | D/U `logs`; S local transcript | D/U `attach` | D/U attach detachment; no Orbit transition | U | S `_wt_stop` for cleanup; D/U provider stop | S saved UUID route; provider attach restart D/U | D/U `respawn`; S fresh task path |
| C headless dispatch | —; status is viewer | S events/stderr/final | — | — already headless | — | — generic CLI stop absent | S UUID recorded, normal resume after holds | S explicit dispatch/continue eligibility |
| X native interactive | S exact terminal when mapped | S rollout | — focus existing terminal instead | — no Orbit background conversion | U | S guarded eligible-idle cleanup | S `codex resume` via recovery | S explicit fresh after holds |
| X headless dispatch | — | S events/last-message | — | — | — | — generic CLI stop absent | S recovery discovery; run-to-thread join incomplete | S explicit fresh/continue |
| M tab exec → interactive | S terminal map | S adapter/provider record | S transition to same conversation after exec, not concurrent attachment | — | U | Adapter cancellation S for exec; interactive control U | S adapter `resumePlan` | S fresh path, setup checked |
| M headless dispatch | — | S stderr/final/exit + record | — | — | — | S monitor SIGTERM handler/adapter bound, no operator stop verb | S later interactive adapter resume | S new explicit dispatch; no unattended retry loop |
| BATCH C/X/M units | — per unit | S run/provider logs | — | — | — | S run-owned process control/caps | C question fork only; X/M ask unavailable | S supervisor-directed next attempt, grant/caps apply |
| C standalone supervisor/planner | S tab when mapped; standalone handoff gap | S run/transcript | — | No Orbit conversion | U | S run controls; closing planner is not program stop | Session recovery where recorded; orchestration state still authoritative | S existing start/plan policy |
| C program supervisor/boundary | — | S run/boundary log | — | — | — | S program/run control and drain | Boundary conditional resume S; supervisor re-entry is a new launch | S program policy, never focus-triggered |
| C question fork, C/X critique/distillation | — | S result/log artifacts | — | — | — | S caller timeout/cancellation as implemented | —; fork copies history, ephemeral helpers do not resume | S rerun bounded operation |
| C/X seedling | S tab | S note/transcript metadata | — | No Orbit conversion; provider behavior U | U | Scoped process/UI exit | S note reopen/session path | S new scoped command |
| C/X Einstein | S runner tab if present | S run output | — provider child | — | — | S EINSTEIN stop | — provider turn; qualify proposals separately | S new investigation within existing guard |
| C/X Aristotle | S chat tab/bar | S host/turn/output files | — provider turns | — | — | Host interruption/quit; speech stop is separate | — fresh turns; pending finish retry S | S new qualified host session |
| Deck viewers/infrastructure | S validated role | S view-specific previews | Opens view, not task attach | View close only | Not applicable | Close viewer only | Reopen view S | Recover missing role S |

D/U assessment of exact C background navigation: list with `--json --all` so completed rows remain;
join short `id` to full `sessionId` and cwd; read `state`, `status`, `waitingFor`. `attach` can restart a stopped session,
so it is not always read-only navigation. Detach leaves execution running; `stop` ends execution.
The documented listing is preferable to depending on private provider state files. Proposed package Q
must qualify versions, malformed/missing fields and stopped-session behavior before wiring it.
[Claude Agent View](https://code.claude.com/docs/en/agent-view)

S: `ops/agents.zsh::_bg_sessions` already reads `claude agents --json` for background PID/short-ID/state
and cleanup. The missing navigation join is not the absence of any listing integration. Q should extend
that boundary after qualification, keeping cleanup ownership separate from navigation capability.

### Returning a headless question to an owner

Today `ops/task_brief.mjs` instructs headless sessions to route the task with the reason, finish what
they can and leave a logged final message. `ORBIT_HEADLESS=1` reaches the ask guard; X/M rely on brief and
provider behavior, not Claude hook parity. On the built-in backlog this becomes operator-owned work in
the relevant BACKLOG owner/stream view; `orbit dispatch status` supplies the log path. Program seats use
their held/wait/run events and PROGRAMS owner/action display (`ops/program_watch.mjs`).

There is no guaranteed push-to-owner delivery for a plain headless run, nor a generic live stdin reply
channel. A provider refusal/crash may occur before it routes anything. Proposed navigation must retain
the run and show unavailable/failed attention alongside the task; it must not invent an answer channel
or report every quiet process as “needs you”. Exact back-reference from run to owner and reason is a
missing cross-mode join, not a reason to weaken permissions or move the job into a tab automatically.

### Missing fields: derive first, extend only if needed

Already present: canonical project/worktree, task/branch, provider session records, run/unit parentage,
PID birth, shell terminal handoff, deck role tokens, exit artifacts. Derivable: project group from the
git common directory; terminal's current window by validated live membership; task/run grouping from
existing records; available actions from mode and current evidence. Not reliably present everywhere:
captured launch destination, C background short-ID/UUID join in Orbit's navigation snapshot, X headless
thread in run status, non-task parentage across helpers, and explicit attention owner/reason for every
failed unattended attempt. Qualify those joins before selecting persistence. A new persistent registry
is not selected; optional fields in existing records may suffice and require separate review.

## Options and recommendation

All three options are **proposed**. The operator's 2026-10-30 priorities are reliable routing first,
grouped navigation in the direction of FOR YOU/WORKTREES, and investigation before changing defaults.
They do not authorize automatic backgrounding, a mux or new dispatch policy.

| Option | Who chooses; when presentation changes | Waiting/completed/failed discovery | Permissions, isolation, focus, lifetime and recovery |
|---|---|---|---|
| **A. Explicit per-launch placement** | Operator selects a destination for a new launch from capabilities that mode actually supports. Running work moves only through a separate explicit supported action. | Task/run record remains the anchor; destination shown as a route. Completed/failed attempts remain inspectable after viewer loss. | Easiest to explain and undo; adds launch friction. Placement cannot change argv permissions/worktree. Validate destination after focus races; unsupported placement refuses. Native process lifetime stays native; background/headless lifetime stays provider/monitor-owned. |
| **B. Capability-aware defaults with explicit override** | Resolver proposes a project/deck destination for native launches and preserves the existing provider background/headless modes. Operator can override among qualified destinations; no idle-triggered transitions. | Same durable work-first index as A; waiting attention independent of terminal; provider history and run records cover completed/failed attempts. | Less repeated choice but requires transparent policy and stale-destination fallback. It can preserve all current permission/isolation contracts. Focus policy is independent of creation target. Restart still rechecks holds/grants; missing view never starts another worker implicitly. |
| **C. Automatic backgrounding/escalation** | Policy moves attended work after idle/time/phase thresholds and brings it forward when input is needed. Operator would choose policy/caps in advance. | Must retain transition receipts, visible owner and waiting/completed/failed history even when no viewer exists; otherwise it worsens the original problem. | Highest risk of hidden questions and focus stealing. Some modes cannot detach; converting print/exec into interactive requires ending/restarting, with permission and context differences. Isolation and subprocess lifetime cannot be assumed preserved. Requires per-provider qualification, crash recovery and rollback before any rollout. |

Recommendation: ship reliable native routing as an independent correction, then investigate B using A's
explicit selection/override principles. Preserve present mode choices while adding discovery. Do not
choose C now: Orbit has no common attach/detach/stop contract, and headless question handling is routing,
not a waiting terminal. The recommendation selects a delivery order, not a new launch default.

### Native/provider routes versus a multiplexer

| Requirement | Native deck + existing navigation | tmux (proposed only) | Zellij (proposed only) |
|---|---|---|---|
| Prevent focus changes from misplacing a task | Explicit validated window/terminal route can solve it with existing Ghostty API | Named target could solve it for mux-hosted work, after integration | Named session/layout could solve it for mux-hosted work, after integration |
| Find tasks across C background, headless, runs and tabs | Requires joins above; no need to host those processes again | Mux lists cannot supply provider/run/task identity by themselves | Session manager lists cannot supply those identities by themselves |
| Keep arbitrary interactive terminal processes alive after viewer loss | Not a general native tab guarantee; C background and headless already have their own hosts | D: server/client separation and detach/reattach meet this additional requirement | D: session manager switches active sessions and resurrects exited layouts/commands; U here for exact workload lifetime |
| Recover after process/server exit | Orbit transcripts, worktrees and run logs remain relevant | Server lifetime is not machine-reboot or task recovery proof | Resurrection is not proof of preserved live process/conversation; replay needs qualification |
| Cost of integration | Reuse project deck identity, terminal joins, FOR YOU/WORKTREES actions | New pane/session identity, titles, focus/cleanup, wrappers, environment and stop semantics | Same integration boundaries plus session-manager/resurrection policy |

Only consider a mux pilot if the operator requires arbitrary interactive-process survival across native
viewer closure (or remote attachment). Neither requirement follows from grouping alone. Sources:
[tmux guide](https://github.com/tmux/tmux/wiki/Getting-Started),
[Zellij session manager](https://zellij.dev/documentation/session-manager-alias.html).
Ghostty's [native-tab limitations](https://ghostty.org/docs/help/macos-tiling-wms) and
[grouping request](https://github.com/ghostty-org/ghostty/discussions/9179) do not establish that a mux is
necessary for Orbit's navigation problem.

A mux cannot simply replace the executable argv: `ops/agents.zsh::_agent_term/_ghostty_close` couple
terminal identity to title and cleanup authority; `ops/tab_status.mjs` targets a particular terminal;
Aristotle splits and tracks a native parent terminal. A mux layer changes each boundary. It must also
avoid treating the shared server PID as one task holder, and killing a grouped session must never be the
default “finish this agent” operation. Those costs exceed a routing fix.

## Scenarios and delivery boundaries

### Common scenario evaluation

“Expected” below is the proposed outcome, not shipped behavior. A/B/C refer to the options above.
Evidence F means fixture assertions, not a claim of a live qualification run in this study.

| Scenario | Evidence/current gap | A | B | C | Expected outcome and follow-up |
|---|---|---|---|---|---|
| Focus changes while dispatch prepares | S three front-window openers: `_agent_tab`, `chain/start.mjs::ghosttyTab`, `aristotle_bar.mjs::ghostty.tab`; O explicit-target API exists | Chosen target retained | Resolve project/parent target once, revalidate at effect | Must retain target across transition too | Unrelated front window receives no command. R tests focus switch, target closed during preparation and stale ID. Live test separately. |
| Two projects, many tasks in each | F `agent-deck.test.mjs`: project-specific stable identity; recovery fixture rejects reused tab ID/wrong UUID | Repeated explicit project choice | Project default reduces choices | Adds cross-project escalation conflicts | Separate project work groups, root tasks distinct, no title-based identity. R/N test same names and relocated tabs. |
| C background + headless + native tabs | S inventory; F `dispatch-headless.test.mjs` detached launch and status | Each mode declares route | Mode-specific action resolves route | Cannot uniformly convert modes | All remain discoverable; logs for print/exec, exact background session only after Q. N joins without terminal filter. |
| Input needed with no viewer | S headless brief/ask guard; FOR YOU only C/X waiting roots | Explicit owner/reason and route | Same; never infer no viewer = no work | Requires escalation policy and qualified input path | Routed owner sees task/log; early crash still visible. N/AW test refusal before route, unknown state and failed refresh. |
| Resume after exit | S `_wt_view_action`, `_wt_resume`, Mirror resumePlan; F tooling resume fixtures | Explicit resume versus fresh | Suggest eligible recovery, never start on focus | Automatic restart risks duplicate work | Recheck holds/branch/provider record; retain prior attempt result. Q/N test missing transcript and live duplicate. |
| Stale/missing terminal or provider ID | F FOR YOU stale/birth checks; F headless reused PID; F deck reused tab ID | Refuse focus and expose evidence | Same; resolver returns unavailable | Must not fallback to arbitrary active window | Record survives with actions limited to proven ones. R/Q/N test recycled PID/ID, missing provider, expired snapshot. |
| Closed deck | S deck recovery; F partial creation journal/retry; no-window-restoration config | Operator explicitly reopens | Closed-deck fallback needs decision | Automatic reopen steals focus and may duplicate viewers | Tasks still exist; recover roles without restarting tasks. R tests no surviving role, conflicting role windows, persistence failure. |
| Finish one agent without ending peers | S per-worktree cleanup identity and `_wt_stop`; F holder/cleanup tests | Target one execution | Same; grouping grants no stop authority | Automatic group lifecycle particularly risky | Root stop never kills another root/daemon or removes another task's worktree. Q/N test two tasks sharing host; helper remains subordinate. |

Fixture entry points: `tests/agent-deck.test.mjs`, `tests/agent-deck-recovery.test.mjs`,
`tests/ops-ui.test.mjs` (FOR YOU), `tests/ops-tooling.test.mjs` (launch/recovery),
`tests/ops-tooling-agent-holds.test.mjs` (root/helper/ownership), `tests/dispatch-headless.test.mjs`,
and `tests/mirror-workers.test.mjs`. The non-suite task checks establish report structure and source
anchors only; reviewers must assess inventory truth, scenario outcomes and option tradeoffs.

### Minimum contract for independent routing

**Proposed R contract:** caller supplies canonical project/main identity, assigned cwd (kept separate
from destination), and either a validated originating terminal or validated project deck role identity.
At creation, re-resolve that terminal/role's window from live membership; verify project association,
tab + terminal identity and launch token when available. Do not trust a title, tab number or frontmost
window. Return created terminal identity to the launching shell, or a typed unavailable/ambiguous
result before sending a command. Preserve `_AGENT_TERM` cleanup ownership versus `_TAB_TERM` view-only
identity. A retry after partial creation must identify what succeeded rather than open duplicates.

The caller's cwd is not proof of destination: a task may be launched from main into a worktree; a
legacy background task initially runs at main; a neutral research host has no project cwd. Capture the
project at the request boundary. If neither caller nor deck can be validated, the proposed conservative
fallback is refusal with an explicit manual route; creating/recovering a window is a separate policy
decision. No user configuration key is necessary to implement the contract itself.

This lets R ship before a grouped navigator or background policy. R fixes **placement**, not session
attachment, discovery or persistence. It must cover all three native tab openers, preserve Aristotle's
separate explicit-parent split path, and keep provider argv/environment/worktree choice unchanged.
The [Ghostty AppleScript interface](https://ghostty.org/docs/features/applescript) and installed dictionary
support the design; live focus/race qualification is still a delivery gate.

### Separately reviewable packages (proposed, not backlog tasks)

| Package | Scope/dependencies | Acceptance scenarios | Adoption and opt-out effects |
|---|---|---|---|
| **R — reliable native routing** | Minimum contract above; all `_agent_tab` callers, standalone BATCH opener, Aristotle brake tab. Independent of Q/N; choose closed-deck policy before coding. | All focus/project/stale/closed-deck cases; same cwd/argv/permissions before/after; created-terminal handoff; no accidental cleanup authority for persistent roles. Native live qualification in a dedicated operator-approved session. | Future `orbit update` routing change needs changelog and explicit fallback explanation. No mode changes. Decide whether an explicit current-window override is needed; do not silently retain focus-sensitive fallback. |
| **Q — identity and capability qualification** | Read adapters for existing provider/run/terminal records; no registry selected. Qualify C list/attach IDs and versions, X headless thread join, M record/host recovery; differentiate stop/resume/restart. Can proceed independently of R. | Missing provider/ID/transcript, malformed/expired record, stopped C attach, same daemon with two roots, M answered versus task complete, no viewer while run remains live. Fixture checks plus separate live approval. | Read-only joins first. Unsupported/unqualified actions remain unavailable with existing manual route. No mandatory provider upgrade until a version requirement is explicitly adopted. |
| **N — grouped discovery/navigation design and delivery** | Depends on Q for action safety; uses R for newly opened viewers. Start from FOR YOU/WORKTREES, program/run history and log routes. Apply UI design research before specifying a screen. | Every inventory row mapped to a root/parent/action; completed/failed history; no duplicate helpers; chain logs never mislabeled Agent View; exact C route only if Q passes. | Proposed additive navigation, preserving existing commands and direct views as opt-out. No ownership transfer. Retention/grouping policy requires operator decision. |
| **AW — unattended attention ownership** | Can audit source with Q; delivery depends on qualified joins and N's visible route. Cover headless dispatch and program/Einstein failure before normal routing. | Question routes to visible owner; refusal/crash before route remains findable; missing terminal does not hide run; no fabricated live reply path. | Existing ask/permission policy preserved. New notices/retention require explicit scope; logs/status remain usable without navigator. |
| **P — presentation policy, if requested** | After R/Q/N/AW. Compare explicit choices with capability defaults using observed usage; automatic transitions require a separate decision. | Same scenario set for each enabled transition, failed transition rollback, permissions/env preserved, no duplicate execution, no focus stealing outside chosen policy. | Explicit opt-in/override/opt-out and rollback required for any changed default. No configuration proposed now; consult BF-MVU5JZH9IK5G only if config schema changes. |
| **M — optional mux pilot** | Only if arbitrary interactive lifetime/remote attachment becomes a requirement; Q plus native-parent/cleanup design first | Viewer loss without process loss; individual stop with peers alive; title/focus/Aristotle integration; server death and restart distinguished from resume | Isolated opt-in pilot with native routes retained; no replacement of existing provider hosts or blanket migration. |

```mermaid
flowchart LR
  R["R: native routing"] --> N["N: grouped discovery"]
  Q["Q: capability and identity qualification"] --> N
  Q --> AW["AW: unattended attention"]
  N --> AW
  R --> P["P: optional presentation policy"]
  N --> P
  AW --> P
  Q --> M["M: optional mux pilot only for added requirements"]
```

Coverage check for decomposition: R covers native task, resume, MINT, UNBLOCK, program planning,
SEEDLING/reopen/qualification, Einstein runner, Aristotle and memory tabs plus standalone supervisor.
Q/N cover those roots **and** provider background, same-shell launches, headless C/X/M, BATCH units,
PROGRAM supervisors/boundaries/ask, scoped critique/map/Aristotle turns and persistent viewers.
Infrastructure stays nested. AW covers unattended question/failure paths. No launch family is made
dependent on a terminal for discovery. M is not a dependency of any other package.

## Operator decisions needed

These are handback decisions for implementation, not blockers to completing this study. The study
recommends choices but does not silently adopt them, including under yolo.

1. **Routing destination:** prefer the caller's verified project window, or always the project's deck
   window when both exist? Recommendation: caller when project-validated, deck when no caller target;
   reject conflicts. Decide the closed-deck policy (explicit reopen versus automatic recovery) with it.
2. **Focus after launch:** keep current selection behavior or launch without stealing focus?
   Recommendation: preserve current behavior in R; offer a separately reviewed explicit placement/focus
   choice later. Reliable destination does not by itself settle activation.
3. **Navigation semantics:** should opening a stopped background row be allowed to restart it?
   Recommendation: inspect first, explicit resume for a stopped session; qualify provider behavior before
   exposing an action. Pick retention for completed/failed attempts and how non-task work is grouped.
4. **Attention:** which owner and notice receives a headless failure that never routed its task?
   Recommendation: project operator via existing BACKLOG/program routes plus durable run evidence;
   decide whether notices require acknowledgement, without adding automatic provider replies.
5. **Backgrounding:** is manual mode selection sufficient, or should capability defaults/automatic
   escalation be tested later? Recommendation: retain today's modes until Q/N/AW provide evidence.
6. **Additional lifetime requirement:** must arbitrary interactive C/X/M sessions survive native viewer
   loss or attach remotely? If yes, authorize a bounded mux pilot; grouping alone does not warrant it.

No provider calls, live-session manipulation or installed-tool changes are needed for this decision
record. Lesson: none; the stable findings are captured here and documentation drift is checked in tests.
