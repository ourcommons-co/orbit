// Read-only operator help. No project discovery, lifecycle imports or subprocesses.
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { wordmark } from '../ops/style.mjs';

const HELP = {
  mint: `orbit mint --from <draft> [--from <draft> ...] [--repo <main checkout>] [--pr <n>] [--check] [--json]
Publish finished task files to this repository's built-in backlog, without a prompt.
For operator intake, open WORK → SEEDLING (wt seedling).
Use MINT-ID (mint-id in filenames) for the allocated id. id, status, created and origin are stamped.
Must pass: lint, ready and the project's backlog.preflight commands, from the mint worktree.
Advisory: lint --run-checks executes the draft's check commands and shows warnings without blocking.
Left to CI: deps: true preflight entries whose dependencies cannot be resolved; never reported passed.
--check runs these checks and shows what would be pushed, then removes temporary worktrees and branches.
On an existing attempt it preserves the committed branch and receipt.
Retry the same draft path to resume its id, branch and pull request; corrected drafts add a commit.
An already merged pull request is refused. Concurrent attempts on one draft are refused.
Outside yolo, stop at the open pull request: no merge was requested. In yolo, follow landing.authority.
--from again: several drafts, one pull request, each its own id. MINT-ID-<n> (mint-id-<n>) names the
  run's n-th draft, in depends_on or text; a cycle is refused. One failing draft lands none of them.
--repo <main checkout>: land in another adopted project, reading its config, backlog, hooks and yolo only.
  The push and pull request go ahead on this session's grant; the merge or ready-to-land label only
  where that project is in yolo. A worktree, the installed copy or a custom backlog is refused.
--pr <n>: repair an open chore/mint-* pull request of task files that no attempt here knows:
  its head branch, its tasks' ids, the files replaced from the drafts and a new commit, never forced.
--note <note.md> [--allow-degraded <reason>] | --skip-panel <reason>: under socrates.specPanelGate: true,
  verify panel check --require-all --require-rewrite on the source spec/plan note (or record explicit skip
  provenance) when minting RS/AR/NF/EN, >= 2 drafts, or any consequence: high task.
Reference: docs/CONFIG.md#the-built-in-backlog`,
  freeze: `orbit freeze set --scope pull|update|refresh --owner operator|agent --reason <text>
  [--project <directory> | --machine] (--for 2h | --until <ISO date> | --holder-bound) [--holder <pid>]
orbit freeze list [--json]
orbit freeze check --scope pull|update|refresh [--project <directory> | --machine] [--mode automatic|press|dispatch] [--json]
orbit freeze report [--project <directory> | --machine] [--older-than 1d] [--json]
orbit freeze lift <id> --owner agent --holder <pid>
orbit freeze lift <id> --owner operator --confirm 'lift <id>'
Agent freezes need a holder PID. Holder-bound freezes have no expiry; otherwise an expiry is required.
Agent freezes and unreadable state stop automation only. Operator PULL freezes also refuse PULL and dispatch.
Operator lift is a logged typed override. Owner class is attribution, not authentication.
Report emits notices for active blocks older than one day by default; check also prints those notices.
Reference: docs/OPS-MENU.md#freezes`,
  maintain: `orbit maintain on [--project <directory>] [--check]
orbit maintain off [--project <directory> | --machine] [--check]
orbit maintain auto-update on [--cadence 6h|daily] [--all-brew] [--check]
orbit maintain auto-update off [--check]
orbit maintain status [--json]
orbit maintain --tick [--no-auto-clean] [--no-scorecard] [--no-auto-update] [--json]
One machine-wide tick, every 15 minutes once on: it fast-forwards each opted-in project's main checkout through
PULL's automatic path (freezes, clean and on-base checks, launch.lock) and records pulls and refusals in Ops activity.
When auto-update is opted in, the tick also runs orbit update --automatic (including 3rd-party tools) when due or behind
and clear of update freezes. Desktop notices report version changes, health-check rollbacks and blocks over 24 hours.
A pull runs the project's own post-merge hook. on, off and auto-update refuse from a dev copy unless --check.
Reference: docs/OPS-MENU.md#orbit-maintain-automatic-pull`,
  tools: `orbit tools status [--json]
orbit tools check [<id>...] [--json]
orbit tools upgrade [<id>...] [--check] [--all-brew] [--automatic] [--json]
Inspect and safely upgrade Orbit-managed 3rd-party tools (harnesses, runtimes, CLIs, GUI) declared in tools.json.
Detects each tool's actual package manager on this machine (Homebrew Cask, Homebrew Formula, npm global, or self-update),
skips versions listed in tools.json blocked, warms upgraded harness binaries, and runs fast zero-LLM CLI smoke checks.
Ghostty is never disrupted while running. --all-brew also upgrades non-Orbit Homebrew formulae (never arbitrary GUI casks).
status is strictly offline; check refreshes ~/.cache/orbit/tools-status.json without mutating tools.
Example: orbit tools status; orbit tools upgrade --check
Reference: docs/TOOLS.md`,
  plan: `orbit plan create|show|history|update|attach|retire|replace|revise|receipt|validate [options]
Mutations require --input <file.json|-> and --expected-revision <n> (0 for first create).
Use --plan <id> for every mutation of an existing ledger, including create after retirement.
show and history accept --plan <id>; all commands accept --json.
One canonical plan per worktree; private versioned history survives session loss and retirement.
Explicit attach records task/run/initiative and session ownership; replace retires the old identity.
revise appends stage routing intent; receipt appends immutable actual-execution references.
No model selection, provider configuration, launch, budget or acceptance authority is granted.
orbit plan validate [--plan <id>] [--check] [--json] compares the plan's cited inputs (derived_from) with the current ones before
  a protected action: 0 current or no citations, 3 replan-required naming each change, 5 blocked from the second mismatch.
  --check previews without writing or clearing mismatch state.
  Update with "replan": true cites the current inputs. Update refuses a tail-only append, a repeated step id, a second
  Status or Next and a silently changed pinned section (exit 3).
orbit plan claude-env [--model <id>] [--json] prints the plan's Claude task-list pin, only when task tools are on.
orbit plan codex-capability [--json] discovers qualified project hooks read-only and prints proposed hooks; never installs or trusts them.
orbit plan route --step <id> --binding <kind>:<id> --input <file.json> [--out <decision.json>] [--plan <id>] [--json]
  applies a stage's recorded assignment to a dispatch: reuse without predicting, or revise; --out is the launch sites'
  decision file, applied only as router.mode and the gates allow. A held stage launches nothing.
orbit plan view [--once|--watch] [--compact|--full] [--width n] [--cwd dir] [--no-pr] shows the plan in this tab:
  --once prints one bounded frame (the Claude status line's compact segment, the plain fallback); --watch is the
  companion tab (wt plan, or ORBIT_PLAN_PANE=1 at a launch): q quits, r refreshes the PR check through gh.
  The view reads shared observations; it selects no route and shows requested and observed settings apart.
Exit 2: invalid/untrusted/I/O; 3: stale/conflict/uncertain (reread) or a fence refusal; 4: no active/known plan; 5: validate blocked.
Example: orbit plan show --json
Reference: docs/DURABLE-PLAN.md`,
  changelog: `orbit changelog compile      fold changelog.d/*.md into CHANGELOG.md [Unreleased], delete them, keep the README
orbit changelog check --base <rev> [--head <rev>]   refuse a change to [Unreleased] that is not a compile, or a malformed fragment
A fragment is changelog.d/<task-id>.md, lowercase, one bullet. Both act on the repository you run them in.
compile commits nothing: land what it leaves through a pull request. check reads commits from git and runs on every pull request in Orbit's CI.
Exit 1: refused, and compile wrote nothing; 2: bad arguments or an unreadable revision.
Example: orbit changelog check --base origin/main
Reference: changelog.d/README.md`,
  pr: `orbit pr audit [--repo owner/name] [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--quick-minutes n] [--reserve n] [--window-days n] [--json]
A repository's pull request pipeline health, one row per ISO week of the pull requests' creation: opened and merged,
open-to-merge minutes at p50/p75/p90, reopened, merged the base in, pull-request runs (total, failed, cancelled,
failed under --quick-minutes, default 3), failed heads by failing job, and pin-to-landed minutes where the pull
requests carry ready-to-land: pins and landed: comments (unknown where they carry none). Read-only, through gh:
pull requests with their timelines and comments, workflow runs on pull_request events in --window-days windows
(default 3; a window over GitHub's 1,000-result cap is an error), and check runs on each failed head. Runs join
pull requests by head SHA; the run list shows a run's latest attempt only. Works in any repository gh can read:
--repo names one, otherwise the checkout's origin; no .orbit/config.json is needed. --since defaults to six weeks
before --until (today). The report ends with what the sweep cost the API pool, read before and after; it refuses
to start when a pool holds fewer points than --reserve (default 1000).
Exit 0: the report; 1: a read failed or was cut short, nothing reported; 2: a bad argument, no repository, or a pool under the reserve.
Example: orbit pr audit --since 2026-10-05 --json
Reference: docs/AGENT-REFERENCE.md`,
  status: `orbit status [--json]      my open PRs, runs and unlanded tasks (read-only)
Lists the authenticated GitHub user's open PRs and their ci-ok state, live BATCH runs,
unfinished programs (including waiting/dead ones), NOT LANDED tasks, and failed lanes for this project.
The lanes section names each task, verdict, run and worktree; tasks absent from the backlog are orphaned.
--json prints { prs, runs, stranded, lanes }. Unreadable sources report unavailable, never empty.
Partial stranded results retain tasks beside unavailable. Unreadable runs identify kind/id.
No fetch, cache writes or run reconciliation. Source failures exit 0; invalid arguments exit 2.
Example: orbit status --json
Reference: docs/OPS-MENU.md#daily-work`,
  cloud: `orbit cloud doctor [--json]       what works in this cloud Claude Code session, and what to do about the rest
orbit cloud setup [--check] [--json]       fetch each adopted repository's base branch and run its cloud.setup command
orbit cloud setup-script                    print the setup script to paste into the cloud environment's settings
A cloud session (CLAUDE_CODE_REMOTE=true) is an ephemeral Linux container on a fresh clone. In one, orbit refuses
the commands that need the operator's Mac or a headless agent launch (dispatch, drain, BATCH, land, deck, update,
wt and the like) and says why. Exit 0: done or reported; 1: a setup step failed; 2: a bad argument.
Example: orbit cloud doctor
Reference: docs/CLOUD.md`,
  pm: `orbit pm [--provider claude|codex|antigravity] [--model <m>] [--effort <e>] [--topic <t>] [--note <file>] [--resume] [--sandbox] [--print-cmd]
orbit pm status [--offline] [--json]       unified initiatives, agents, PRs, blockers, tip drift and next dispatch candidates
orbit pm health [--json]                   systems, Einstein pool, Claude auto-memory, cross-harness sync, packs and stale ideas
orbit pm orbit-info [--json]               this repository's Orbit config, checkout role, version, grants and docs index
orbit pm mint --title "<t>" [...] | --plan <plan.json>   detached background task or initiative-batch minting
orbit pm mints [--prune] [--clear-failed] [--json]   list running, failed and recent background mint jobs
orbit pm critique <note.md | initiative-id> [--reviewer antigravity|claude|codex] [--single] parallel frontier Socrates panel by default (--reviewer for one reviewer, --single for Carbon-first fallback)
orbit pm notebook [--decide "<text>"] [--prune]   manage capped <ideas>/pm/DECISIONS.md
Temporal shift-work Project Manager front door: starts fresh on latest origin/<base> with a live Project Pulse,
no yolo bypass, wide view/web/browser access, and cross-harness PreToolUse guardrails.
Example: orbit pm --provider claude; orbit pm status --json
Reference: docs/PM.md`,
  wt: `wt                         pick a worktree; opening it does not dispatch a task
wt <branch> [base]          open or create a worktree
wt <task-id> [type]         open a task's worktree
wt list                    list worktrees
wt map [--plain]            inspect worktrees; c cleans, n previews cleanup
wt clean [-n] [--unattended]              remove eligible worktrees; -n previews first; --unattended keeps all sessions
orbit wt clean [-n] [--unattended]        the same from any shell, a headless one too
orbit wt drop <path>        judge and remove one worktree, or explain every blocker
orbit wt archive <path>     snapshot tracked/untracked work and remove; branch stays
orbit wt archive list       list permanent refs/orbit/archive snapshots
wt footprint [--json] [<worktree>...]   files under node_modules and in all, per worktree
wt plan [<worktree>]        the durable plan view in a companion tab (plain frame outside Ghostty)
orbit wt footprint         the same from any shell
orbit wt claim <path>      operator recovery inside Claude: ! orbit wt claim <path>
                          refuses another live holder; needs the current session record
wt mint                    compatibility interview using commands.mint and commands.mintBrief
wt seedling                WORK → SEEDLING: start an idea or task, or resume a saved note (wt brainstorm also works)
  Ready tasks go in the built-in backlog worktree. Other projects get a draft in the idea note.
  Handoff accepted means it is safe to close the tab. Progress follows the PR until its task revisions
  are verified on the base, then shows officially in the backlog. Outside yolo the PR awaits review.
  Reopen with the printed --progress command. For a failed landing, inspect the log and Ops → NOT LANDED.
wt stranded [--plain]      inspect tasks not landed; r resumes selected work
wt chain [run]             print a run's events
wt chain --browse          browse all runs
Example: wt clean -n
Reference: docs/OPS-MENU.md`,
  task: `task                       pick a backlog task, then choose Claude, Codex or Beam (Mirror)
task claude                dispatch to background Claude
task codex                 prepare Codex with the task brief in this shell
task codex-tab             dispatch Codex in a new tab
task mirror                prepare Beam (Mirror) with the task brief in this shell
task mirror-tab            dispatch Beam (Mirror) in a new tab: one unattended turn, then interactive
Tab changes backlog lens; Esc cancels. Existing work is continued.
Mirror defaults to Reflection (REFLECTION_API_KEY). task mirror-tab --host openrouter explicitly selects
OpenRouter (OPENROUTER_API_KEY); task mirror --host openrouter uses the same route in this shell.
Both need mirror on PATH; missing setup refuses, never another provider. Resumes keep the recorded host.
Reference: docs/OPS-MENU.md#backlog-the-backlog-in-six-lenses`,
  'backlog-state': `orbit backlog-state snapshot|watch|status|rebuild|plan [--json] [--task ID] [--fresh] [--watch]
--harness on snapshot or status also requests shared harness observations.
plan prints the shared durable-plan projection for every worktree (--watch streams it); orbit plan view renders it.
Shared derived backlog observations across linked worktrees. watch emits JSON lines with --json.
Landed state uses the observed origin base revision; local completion never satisfies dependencies.
--fresh refuses unavailable sources within five seconds. Ordinary commands allow 25 seconds.
Disable background indexing with backlog.liveIndex.enabled=false; direct reads remain bounded.
Reference: docs/CONFIG.md#shared-backlog-state`,
  backlog: `orbit backlog <verb> [args]    run the current project's configured backlog CLI
Works from any directory in an adopted checkout, using its .orbit/config.json.
Runs from the checkout root; forwards arguments, output and exit status.
Built-in backlog verbs (a custom backlog.cli may provide different verbs):
orbit backlog list [--actionable] [--type BF,NF] [--json]
orbit backlog blockers|unblockers --json
orbit backlog map [--json|--mermaid] [--width n]
orbit backlog show <id> [--json]
orbit backlog delivery-map <id> [--json]
  An initiative's member tasks (its depends_on and task links) with live status; exit 2 for an unknown id.
orbit backlog ready <id> [--json]
orbit backlog new <title> [--type CODE] [--owner owner] [--stream stream] [--points n]
  [--depends-on ID,ID] [--summary text] [--json]
orbit backlog status <id> <STATUS> [--reason text]
orbit backlog type <id> <CODE>
orbit backlog kind <id> <kind>
orbit backlog kind --untagged [--json]
orbit backlog ac <id> <AC-id> [--undo]
orbit backlog route <id> <class> --detail <why> | --undo
orbit backlog done <id> [--run <run-id> --unit <n>]
orbit backlog actuals [--kind kind] [--origin agent|operator|program:<id>|run:<id>|unit:<n>] [--json]
orbit backlog ledger [--json] [--ci] [--since YYYY-MM-DD]
orbit backlog ledger --gate <harness>/<model> [--incumbent <harness>/<model>] [--ci] [--json]
  Offline landing evidence by default; --ci reads bounded GitHub test-attempt evidence.
orbit backlog lint [--json] [--run-checks [<id>]] [--strict]
Example: orbit backlog new "Improve help" --owner agent --points 2
Reference: docs/CONFIG.md#the-built-in-backlog`,
  adopt: `orbit adopt [dir] [--default] [--check] [--no-hygiene]
orbit adopt --all [--check] [--no-hygiene]
Register a configured project and apply its machine setup.
--check reports changes without writing; --default selects Agent Deck's project.
The hygiene step excludes worktree folders from Time Machine and Spotlight,
turns off git maintenance and prints a checklist; --no-hygiene skips it.
Example: orbit adopt --check
Reference: docs/CONFIG.md`,
  update: `orbit update [--check] [--rollback | --to <version>] [--no-hygiene] [--no-tools] [--all-brew] [--automatic]
Fast-forward the installed Orbit copy to the newest eligible version (update.follow: main for manual updates to main's head), upgrade managed 3rd-party tools, refresh its plugin and reapply projects.
With no eligible version the copy stays put and the step says why; --check prints the target.
--to moves to exactly that eligible version, an older one too, or refuses saying why; the next plain update moves forward.
Managed 3rd-party tools (tools.json: harnesses, CLIs, Node/Python) upgrade via their detected package manager before npm ci and plugin refreshes; --no-tools or ORBIT_TOOLS=off skips them, and --all-brew expands to non-Orbit Homebrew formulae.
Activation serialises with run starts; a phase journal reports interruptions. Fresh CLI health checks gate success.
--rollback restores last-good checkout and dependencies, but cannot undo plugin, tool or adopter-file writes.
Failed health checks attempt rollback automatically; an abandoned gate needs operator inspection (docs/OPS-MENU.md).
Reapplying runs the machine hygiene step (orbit help adopt); --no-hygiene skips it.
The read-only backlog step warns when built-in backlog tasks fail the kind lint, also with --check.
Warnings do not stop the update; use backlog_cli.mjs kind --untagged, then kind <id> <kind>.
Run from the installed copy; develop changes in a dev copy.
Example: orbit update --check; orbit update --to 2026.11.04-3
Reference: README.md#update`,
  deck: `orbit deck [--check] [--open]
Compile Agent Deck.app for the default project (macOS), with Orbit's icon.
Compiling alone opens no window; --open compiles if needed, then opens the app.
--check writes nothing and opens nothing.
Example: orbit deck --open
Reference: docs/OPS-MENU.md`,
  config: `orbit config check [dir]       validate project config
orbit config get <key> [dir]   read one resolved value
orbit config env [dir]         print shell exports
orbit config main [dir]        locate the main checkout
orbit config projects          list registered projects
orbit config default           print the default project
Example: orbit config get base
Reference: docs/CONFIG.md`,
  chain: `Programs are retired and removed. Run a set of tasks with Ops → DRAIN or orbit drain <EN-id>.
Each project needs its own drain.grant before a drain can start (docs/DRAIN.md).
Inspect standalone batch runs: wt chain --browse.
orbit chain plan-check <plan> [--json]
orbit chain ready <plan> <run-id> [--json] [--no-dry-run]
orbit chain start <plan> <run-id> [--smoke|--no-smoke] [--first-unit N] [--yes-drops]
orbit chain run init <plan> <run-id> [--first-unit N] [--smoke] [--unit-cap N]
  [--wall-clock-hours H] [--budget-usd B] [--handover-pct P] [--body-file F] [--adopt]
orbit chain run status <run-id> [--json]
orbit chain run next <run-id>
orbit chain run preflight <run-id> <unit>
orbit chain run log <run-id> <event> [--json '<fields>'] [--session <id>]
orbit chain run ack <run-id> --goal "<sentence>" [--unit N] [--read a,b] [--recovery]
orbit chain run unit-shell-start <run-id> --unit N [task-id ...]
orbit chain run unit-shell-close <run-id> --unit N --pr P --merge-mode coordinator|none
  --body-draft F --body F --handover-body F --unit-end-file F
orbit chain run boundary <run-id> --unit N [--pct P]
orbit chain run handover <run-id> <unit> [--body-file F] [--replace]
orbit chain run stop <run-id> --unit N --reason "<code>[: detail]"
orbit chain run supervise <run-id> --dry-run [--ack-timeout-seconds S] [--timeout-seconds S]
orbit chain launch <run> <unit> [--dry-run]
orbit chain transcript --provider <claude|codex> --session <id> --json   path, subagents and newest activity; exit 0 found, 2 not found, 1 usage
orbit chain context-pct --transcript <file> | --session <id>
Example: orbit chain run status <run-id> --json
Watch: wt chain --browse. Stop at a unit boundary: create <runs>/<run>/STOP.
References: docs/PROGRAM.md and docs/BATCH.md#9-command-surface`,
  test: `orbit test affected [--base <ref>] [--json] [--measure]
Print sorted, unique test paths for committed, staged, unstaged and untracked changes.
Uses the merge base with origin/<base>; defaults to the checkout's configured base, or main.
--base accepts a branch or origin/<branch>. --json prints an array of paths.
Follows static imports to depth four and direct ops script spawns, maps overrides through
tests/fixtures/review-coverage.json, and adds the further tests
tests/fixtures/review-coverage-extra/*.json name, and includes changed test files.
Preserves base-map dependents when deleting runtime rows or changing their test mappings.
Deleted tests are omitted. Unmapped runtime paths and an absent map are named on stderr;
neither changes exit 0. Invalid arguments, refs or maps exit 2.
Run the listed files with node --test from the repository root; an empty list means no run.
Keep affected tests outside the heavy slot. PR ci-ok is the suite-green evidence.
--measure runs npm test once and reports observed module/test pairs the selector misses.
Use orbit load run --priority side -- orbit test affected --measure [--json].
Costs a full suite plus tracing; JSON is a report object, not the ordinary path array.
Incomplete runs exit 1; traces and logs stay in a temporary directory. No map is written.
Shell-child reads, sanitized child reads and unexecuted/platform-specific paths are blind spots.
Example: orbit test affected --base main
Reference: docs/BATCH.md#4-the-unit-loop`,
  load: `orbit load run [--priority program|side] [--wait <minutes>] -- <command>
Hold the user's one heavy slot across checkouts; run each full suite through it.
Program callers precede waiting side callers, without preempting a running suite.
Default priority: program with CHAIN_RUN_ID, otherwise side. Side runs under nice -n 10.
Wait defaults to 30 minutes (fractional/zero allowed); prints holder PID, command and age
once a minute. Exit 3 with 'load run: wait expired' means the command never ran; 2 usage/error.
Otherwise passes through the command's exit code; signals use 128+signal, launch errors 126/127.
State: ~/.cache/orbit/load-slot. Dead holders are reclaimed after their process group drains.
Launcher death cancels its group. To cancel stuck work, signal the reported holder PID.
Targeted test files stay outside the slot. Direct commands/detached daemons bypass it.
Each full suite is 12 to 15 minutes of all cores; the machine fits one at a time with headroom.
On 2026-10-15 two side suites beside a program unit pushed load to 35 on 8 cores
and the unit's pull request 30 minutes late.
Example: orbit load run --priority side -- npm test
orbit load check [--mem-gb <n>] [--cpu <cores>] [--json]
Check machine capacity before a full test suite, build, model or parallel fan-out.
Exit 0 fits, 1 refuses on memory pressure or requested memory/CPU capacity, 2 usage.
Unknown readings and GPU utilisation are advisory. GB means 1024 cubed bytes.
git-maintenance warns when automatic maintenance/gc remains on in the main checkout;
its detail prints commands to turn both off. fseventsd-wedged warns when macOS fseventsd
is at 50% CPU or 1 GiB resident or more; only a reboot clears it (killall and launchctl
kickstart fail under System Integrity Protection). These warnings never refuse work.
Example: orbit load check --mem-gb 4 --cpu 2
orbit load strays [--json]
Read-only report of deleted-folder orphans, abandoned agent debug browsers, idle Docker VMs
and unowned containers aged at least one day. Excludes live session trees and live folders.
macOS top MEM counts compressed pages; unavailable footprints stay unknown, never RSS.
Missing readers are explained in JSON. Nothing is stopped or offered for killing.
orbit load forecast [--horizon <minutes>] [--json]
Read-only advisory forecast in 15-minute slots (default 60 minutes, maximum 10080).
Learns from local process trees; insufficient kinds are named, never guessed. Exit 0, or 2 usage.
Reference: docs/OPS-MENU.md#load-machine-load`,
  'ui-design': `orbit ui-design preflight [--provider claude|codex] [--task-json <json> | --topic <topic>] [--json]
orbit ui-design scope (--task-json <json> | --topic <topic>) [--json]
orbit ui-design handoff init --task <id> [--title <title>] [--input <kind:ref>]... [--dir <folder>] [--worktree <path>]
orbit ui-design handoff select --task <id> --artifact <artifact> --revision <revision> --export <file> [--dir <folder>]
orbit ui-design handoff check --task <id> [--dir <folder>] [--worktree <path>] [--json]
orbit ui-design brief --flow task|brainstorm [--provider claude|codex] [--task-json <json> | --topic <topic>]
orbit ui-design smoke [--check <record.json>]
Refero (the refero-design skill and its read-only MCP research) and Claude Design (/design in an attended Claude Code
session; Codex consumes an export) in UI-scoped work: a task tagged ui, a #ui brainstorm topic, or --ui.
preflight reads each tool's state from the client's own inventory: ready, installed, auth-required, unavailable or error;
it never reads or prints a token, and a headless session reports auth-required once and starts no sign-in.
Sign in once, interactively: claude mcp login refero, codex mcp login refero, or /mcp in a Claude Code tab.
handoff keeps the design session's record in the task worktree (default design/handoffs/<task id>/HANDOFF.md):
init names inputs and output, select records the chosen artifact, revision and export hash, check reports drift.
smoke prints the bounded operator-run trial, or checks a recorded result (done needs evidence; pending is allowed).
Example: orbit ui-design preflight --provider claude; orbit ui-design handoff check --task T-0123456789AB
Reference: docs/UI-DESIGN.md`,
  einstein: `orbit einstein run [--lens <lens>] [--provider claude|codex] [--dry-run] [--scheduled]
orbit einstein schedule daily|weekly|off [--check]
orbit einstein scan [--json]
orbit einstein outcomes [--replay]
Join host verdicts and task actuals into pool OUTCOMES.md files without executing falsifiers.
--replay also re-runs each falsifier command once, confined (macOS: no network, writes only in its run folder,
einstein.replay timeout and output cap), and appends a dated reading; a drain's end starts it when the schedule is on.
Investigate problems in a headless seedling sandbox; write Markdown only in a unique ideas/einstein run folder.
Refuses blocked provider headroom or another live Einstein run. No automatic backlog minting.
Schedules use per-user launchd or cron; --check previews without writes.
Scheduled runs also skip recent attempts and unqualified-proposal backpressure.
Claude uses einstein.budgetUsd; Codex uses einstein.agentMinutes and records unknown cost.
--dry-run prints the launch and starts nothing, with no ledger or folder writes.
Example: orbit einstein run --lens verification-gaps --provider codex --dry-run
Scan computes recurring patterns without a model and writes only <state>/einstein/candidates.json.
Reference: docs/EINSTEIN.md`,
  bugbash: `orbit bugbash hunt [--focus <area>] [--since <ref>] [--target <url>] [--provider claude|codex] [--dry-run]
Hunt bugs in a headless seedling sandbox over the static and records sources, re-triaging open BF tasks.
With a runtime target (bugbash.app, which Orbit starts from HEAD, or --target on a bugbash.staging origin the main checkout lists; any other --target exits 2), also drives it in a contained browser and probes the CLI/API.
Loads the bughunt skill and pack; writes notes, reproducers/, evidence/ and a proposed PLAN.md in a unique ideas/bugbash run folder.
Uses the einstein provider, budgetUsd and agentMinutes; refuses blocked headroom or another live hunt in the project.
The host validates PLAN.md (ops/bugbash_format.mjs) and appends one row to <state>/bugbash/runs.jsonl: plan, none, invalid, failed or capped.
Mints nothing: the operator approves a plan as a whole before any task is minted.
--dry-run prints the launch, sources, focus and runtime servers and starts nothing, with no ledger or folder writes.
Example: orbit bugbash hunt --since origin/main --provider codex --dry-run
Reference: docs/BUGBASH.md`,
  aristotle: `orbit aristotle [--codex | --provider claude|codex] [--dry-run] [--brake <manifest.json>] [--qualification <receipt>] [--voice off]
orbit aristotle qualify [--codex] [--force]
orbit aristotle finish --session <id> [--drop-answer]
orbit aristotle stop
A read-only teaching session on the adopted project: the baseline quiz until <ideas>/aristotle/PROFILE.md exists, then a chat;
--brake feeds a fresh session the digest of a brake. Every launch is fresh through the qualified session host, from a neutral
directory, writing Markdown only under <ideas>/aristotle/. qualify writes the receipt a launch needs, for the operator to review.
--dry-run prints the plan (mode, launch, context bounds, voice readiness) and writes nothing.
Example: orbit aristotle --dry-run; orbit aristotle --codex; orbit aristotle finish --session 2026-10-29-chat-ab12
Reference: docs/ARISTOTLE.md`,
  diagrams: `orbit diagrams [list|check|open|schedule] ...   the project's architecture diagrams, checked with no model
orbit diagrams [list] [--json]   each diagram listed in .orbit/config.json \`diagrams\` and its last check
orbit diagrams check [--scheduled] [--json]   runs the project's \`<command> check <rules>\` for each diagram
  Exit 0 when every diagram is fresh, 1 when any is stale or could not be checked. Writes <main checkout>/.orbit/diagrams/.
orbit diagrams open <id> [--print]   runs \`<command> render <rules>\` and opens the HTML it prints (--print only prints the path)
orbit diagrams schedule daily|weekly|off [--check]   the scheduled check: launchd on macOS, cron on Linux; refuses from a dev copy
  orbit update turns the daily check on for a project that names diagrams; schedule off opts out, and later updates respect it.
Example: orbit diagrams schedule daily
Reference: docs/DIAGRAMS.md`,
  review: `orbit review <pr> accept|refuse [--reason <text>] [--json]   the operator review seat
Records your decision on a dispatched gate-trial pull request in <main checkout>/.orbit/dispatch/reviews.jsonl.
refuse can be recorded at any time; accept needs the pull request merged and names its merged head.
Run it from your own terminal: it refuses inside an agent session (Claude, Codex, Mirror or an Orbit dispatch).
The routing ledger counts a dispatched row's refusals only once an accept names the merged head.
Example: orbit review 1042 refuse --reason "missed AC2"
Reference: docs/CONFIG.md (The operator review seat)`,
  socrates: `orbit socrates --reviewer codex|claude|antigravity --file <document.md> [--context <dir>] [--profile <name>] [--deny-credentials]
orbit socrates panel --file <document.md> [--context <dir>] [--reviewers codex,claude,antigravity] [--profile <name>] [--again <reason>] [--require-all] [--allow-degraded <reason>] [--deny-credentials]
orbit socrates panel check --file <document.md> [--context <dir>] [--require <reviewers>] [--require-all] [--allow-degraded <reason>] [--require-rewrite]
orbit socrates profiles [--context <dir>] [--json]
orbit socrates eval --set <dir> --profile <a> [--profile <b> ...] [--reviewer codex|claude] [--json]
Read-only adversarial review by one frontier reviewer or a parallel 3-seat panel blinded to sibling critiques.
Seats resolve from FRONTIER_REVIEW_SEATS at high effort (codex: astra-62-high -> astra-high; claude: fable-high -> opus-high; antigravity: carbon-sub-high -> carbon-high) unless a named profile sets model, with preflight headroom/qualification checks and runtime quota/402/429 fallback down each vendor ladder.
panel --require-all requires codex,claude,antigravity on macOS and codex,claude off macOS unless --allow-degraded <reason> is given.
panel check verifies the ## Adversarial review table, Synthesis, and normalized per-## Heading SHA-256 digests (--require-rewrite and whenever Accepted findings target ## <Heading> sections).
Example: orbit socrates panel --file docs/proposal.md --require-all
Reference: docs/SOCRATES.md`,
  router: `orbit router request|gate ...   the Router's route input and the operator's gate records
orbit router request <task-id> --role <role> --out <file> [--boundary manual|headless] [--session <id>]
    [--declare <field>=<value>]... [--tool <name>]... [--permission <name>]... [--dispatch <file.json>]
  Writes the {request, ctx} input orbit plan route takes, from the project's live sources: the task row and its
  dependencies, live holds, the roster, the operator's grants under .orbit/router/, the routing ledger and each harness's account window. --dispatch copies writer, refs, fallbacks and
  reason into the file. A source that cannot be read is named under unknown and on stdout, never filled with a default.
  No predictor is attached, so a decision keeps the incumbent. Nothing here selects, launches or writes a plan.
  Exit 2: usage or input error, nothing written.
orbit router gate record <G1..G7> pass|fail|inconclusive --evidence <ref> --expires <date> [--surface <s>]
orbit router gate except <G2|G3|G4> --reference <ref> --expires <date> --surface <s>
orbit router gate show [--surface <s>] [--json]   each gate's latest record and whether it is current
  Records your statement about a gate's evidence, appended to <main checkout>/.orbit/router/gates.jsonl; history is never rewritten.
  except stands in for G2, G3 or G4 without its evidence: shown as excepted, never as pass, and until it expires automatic is available by exception. G1 cannot be excepted.
  Run record and except from your own terminal: they refuse inside an agent session (Claude, Codex, Mirror or an Orbit dispatch).
  To withdraw a record or an exception, record fail or inconclusive for that gate: the later record replaces it.
  Exit 2: usage error; 1: a record or exception refused.
orbit router grant qualification|incumbent|exception|bound|fallback|boundary <flags>
orbit router grant bugbash --initiative <EN> --max-attempts <n> --ladder <profile>... --reference <decision> --expires <date>
  The scoped exception that lets one bugbash initiative's drain climb its ladder past two attempts (docs/BUGBASH.md, "Bash"):
  shown excepted, never pass; at most 30 days; a later record for the initiative replaces it, withdraw ends it at the next rung.
orbit router grant show [--json]   each kind's current records, a granted qualification apart from a proven one
orbit router grant withdraw <kind> <id> --reference <why>
  Writes the records the Router decides from to <main checkout>/.orbit/router/, each checked field by field, and appends
  every write to the private grants.jsonl, which is never rewritten. With no records nothing is eligible.
  Run grant and withdraw from your own terminal: they refuse inside an agent session. show answers anywhere.
  Each kind's flags are in docs/ROUTER.md#operator-grants.
  Exit 2: usage error; 1: a grant refused, nothing written.
orbit router severity <base> <head> [--task <id>]... [--json]   a change's severity tier, with every reason
  High, Medium or Routine, read from the two commits alone: the diff from their merge base, the project's
  router.severity lists and the backlog graph at the base. An input that cannot be read makes the tier unknown, never
  Routine. A review signal: it decides no route, launches nothing and writes nothing, so it answers anywhere.
  Exit 0: an answer was printed, unknown included; 2: usage error, or not inside a git repository.
orbit router seat run <pr> [--task <id>]... [--author <harness>] [--reviewer <harness>] [--no-load-slot] [--json]
orbit router seat run --range <base>..<head> [--commit <sha>]... [--author <harness>]... [--member <json>]... [--drain <id>] [--initiative <id>] [--out <file>] [--reviewer <harness>] [--no-load-slot] [--json]
orbit router seat poll [--no-load-slot] [--json]
orbit router seat watch [--once] [--interval <seconds>] [--no-load-slot] [--json]
  Hidden, one-pass independent review of High and Medium pull requests on a frozen snapshot of the PR head against the
  base task contract, on a cross-provider read-only reviewer, with no parent-written framing. Routine PRs start no
  reviewer; unavailable reviews record their reason, never accept; repeating a head returns the first record.
  Reports live only in <main checkout>/.orbit/router/seat/ (dir 0700, file 0600); no finding reaches stdout, PR
  comments or checks; holds High-tier drain pull requests when enabled and stays report-only elsewhere (exit 0 for
  accept, reject, skipped and unavailable alike; 2 on usage or unadopted repo). poll and watch are off unless
  router.seat.enabled is true in the main checkout's config.
Example: orbit router request T-EXAMPLE --role implement --out route.json
Example: orbit router severity origin/main HEAD --json
Example: orbit router seat run 42
Example: orbit router gate record G1 pass --evidence docs/research/model-routing-probes.md --expires 2027-02-01 --surface claude
Example: orbit router gate except G2 --reference docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments --expires 2027-02-01 --surface claude
Example: orbit router grant incumbent --harness claude --model claude-opus-5-5 --reference runs-today
Reference: docs/ROUTER.md#the-route-input, docs/ROUTER.md (Operator modes), docs/ROUTER.md#operator-grants, docs/ROUTER.md#severity-tiers and docs/ROUTER.md#independent-seat`,
  dispatch: `orbit dispatch <task-id> --headless --provider claude|codex|mirror|auto [--note <file>] [--outside-program]
orbit dispatch <task-id> --headless --provider antigravity --profile <gemini-profile> [--note <file>] [--outside-program]
orbit dispatch status [--silent-minutes <n>] [--json]
orbit dispatch record   validate JSON on standard input and atomically record it in the current headless run; refuses outside a headless run
Dispatch a backlog task as Ops does, with no terminal: pull the main checkout, cut or continue its worktree,
run npm ci there when it has a lockfile, then start claude -p, codex exec or one unattended mirror exec turn
detached, told no operator is there.
--provider auto lets the Router choose the harness under automatic routing (fallback: codex under fixed or shadow, or when no decision applies); cannot be combined with --profile.
--outside-program explicitly hands a program-reserved task outside its stage and records the handoff for its next start. Live agent and batch holds still refuse.
--profile pins a Gemini profile and needs --provider antigravity. Activation, qualified build, key, home and allowance
checks run before cutting a worktree; no other fallback. Inspect orbit router report and TOKENS.
--provider antigravity runs one unattended turn of a pinned Gemini 4 profile (hydrogen-low, hydrogen-xhigh, carbon-medium,
carbon-high, neon-high, neon-xhigh, or subscription variants hydrogen-sub-low, hydrogen-sub-xhigh, carbon-sub-medium,
carbon-sub-high, neon-sub-high, neon-sub-xhigh) through Google's agy, on GEMINI_API_KEY (google) or Google AI Pro/Ultra sign-in (google-sub) in its
dedicated worker home, under yolo only; the same checks run first, with no other fallback (docs/ROUTER-ADOPTING.md, "Adopting Gemini").
--note appends a file to the brief. Logs: <main checkout>/.orbit/dispatch/<run>/ (brief, events, final message).
status lists headless runs as running, silent (nothing logged for 20 minutes), exited, crashed (its monitor is gone and it left no exit record) or unknown (its pid lives but ps cannot read it).
--provider mirror runs the brief through Mirror on Reflection by default (REFLECTION_API_KEY).
Add --host openrouter to pin OpenRouter with reflection/beam-1.0-501b-a23b and OPENROUTER_API_KEY;
--host reflection pins Beam-1.0-501B-A23B. --host requires --provider mirror and bypasses automatic routing.
The selected host's fixed endpoint and key presence are checked; OPENROUTER_BASE_URL overrides refuse.
It needs mirror on PATH and Mirror's usage notice accepted once; a missing piece
refuses before anything is cut, and never starts Claude or Codex. The turn ends when Mirror answers or fails
(exit.json says which); it cannot be resumed unattended (docs/OPS-MENU.md, "Beam (Mirror) dispatch").
Example: orbit dispatch T-0123456789AB --headless --provider codex
Reference: docs/OPS-MENU.md`,
  drain: `orbit drain <EN-id> [--workers n] [--provider claude|codex|mirror|antigravity|auto] [--profile <id>] [--budget-usd n] [--wall-clock-hours n] [--hard] [--land-routes] [--json]
orbit drain <EN-id> --check [--provider claude|codex|mirror|antigravity|auto] [--profile <id>] [--json]
Work through an initiative's member tasks unattended: each tick reads the backlog fresh, takes the initiative's
delivery-map members plus the tasks its own agents minted, and starts orbit dispatch <id> --headless for the free
ones, most-unblocking first, up to --workers (default 2) at once. The loop makes no model call.
--provider antigravity requires --profile <gemini-profile>; readiness is checked at start, resume and --check, and a spent paid bound holds while own runs live or stops cleanly (ended_by: paid-bound).
--provider auto leaves each task's harness to the Router (fallback: codex) and records what launched; cannot be combined with --profile.
It needs the operator's recorded grant (drain.grant in .orbit/config.json) and refuses without one.
--budget-usd and --wall-clock-hours warn when reached; with --hard they stop new launches.
--land-routes authorizes one backlog-only PR for twice-failed tasks when the loop ends; the loop never merges it.
Without it routes stay in the report. Publication failures add routes_pr_error without changing the drain exit code.
--check prints what the next tick would launch and writes nothing.
State: <main checkout>/.orbit/drain/<en-id>/ (drain.json, attempts.jsonl, log.jsonl, REPORT.md, report.json).
Create a file named STOP there to stop new launches; live runs finish. Run the same command again to resume.
Exit 0: every task in scope landed; 1: the report names tasks that did not; 2: refused to start.
Example: orbit drain EN-0123456789AB --workers 2
Reference: docs/DRAIN.md`,
  land: `orbit land [start|status|stop|costs] [--shadow] [--size n] [--once] [--json]
orbit land unhold [<batch>] [--with <pr>] [--json]
With landing.authority: lander, land tested batches: push the tip to land/<id>, fast-forward the base on a green run, and
judge a red one (docs/LAND.md). Anything else refuses without --shadow.
--shadow records what a single-writer lander would land, and lands nothing. Each tick reads the open pull requests labelled
ready-to-land with a green ci-ok and a pinned head, drops one whose head moved, builds the batch tip with git merge-tree
in plan order then age, and writes a batch record. It holds a local lock and the lease ref refs/orbit/land-lease, in
shadow the only thing it writes to origin. The loop makes no model call.
--size is how many pull requests a batch holds, 1 to 6 (default 3); a smaller batch goes after a 20-minute wait.
--once runs one tick. start runs the foreground loop and clears a prior STOP after taking its local lock.
status [--json] reads process, lease and batch state; stop [--json] persists STOP and lets the current tick finish.
A plain invocation respects STOP. start resumes saved batches; it does not install a service.
Above 80% Actions allocation the target size is at least 4; above 95% new batch tests hold. Unknown billing stays unknown.
A classified flake permits one retry, never a red landing; an unverified lease prevents further writes.
A run that failed in setup, before its tests, is rerun once, then held naming the job and step. A hold comments once on
each pull request it keeps waiting; status prints it and how many wait. unhold is the operator's: it releases the batch
held on the current base, and --with <pr> builds that ready pull request alone first.
costs [--json] [--rates file] [--actuals file] [--limit n] reports jobs, estimates and receipted actuals by CI category and attempt.
State: <main checkout>/.orbit/land/ (b-<hash>.json for each batch, lander.json, log.jsonl).
Exit 0: a clean end; 1: a --once tick could not finish; 2: refused (landing off, the lock, the lease or a bad argument).
Example: orbit land --shadow --once --json
Reference: docs/LAND.md`,
  session: `orbit session list [--all] [--status <state>] [--project <dir> | --state <dir>] [--json]
orbit session show <name> [--project <dir> | --state <dir>] [--json]
orbit session self [--project <dir> | --state <dir>] [--json]
orbit session register [--provider claude|codex|mirror|antigravity --native-id <id> [--cwd <dir>] [--store <path>] [--run-dir <dir>] [--record-file <f> --host <h>]] [--json]
Inspect project-local spoken session names and exact native conversation bindings in shared project state (<main>/.orbit/sessions/bindings.json).
Names are lowercase adjective-noun pairs (e.g. quiet-fern; numeric overflow quiet-fern-2 once base pairs are exhausted) and are never recycled after exit, withdrawal or supersession.
Bare names resolve strictly within the selected project; linked worktrees share one binding index.
show returns the exact provider, store, native key, optional parent/task and live evidence check, distinguishing bound, pending, conflict, superseded, withdrawn and missing.
self requires positive caller evidence (never cwd alone); missing or conflicting evidence exits 1.
register names a hand-started conversation: from the caller's own evidence (self: verified), or from an explicit native ID verified in its provider's store (Claude transcripts, Codex rollouts, Mirror's cli.db without an Orbit record), which leaves self unknown; hand-started Antigravity has no local evidence (unsupported-evidence). No worktree lock is taken.
Launches through Orbit's claude, codex and agy wrappers and Beam (Mirror) tabs reserve a spoken name before they start and show it at launch (reserve and finish are their plumbing).
Distinct from orbit sessions, which summarizes historical turns in ~/.claude/logs/orbit-sessions.jsonl.
Exit 0: list, or a resolved bound/pending/settled lookup; 1: missing or conflicting evidence; 2: usage, unadopted project or corrupt store.
Example: orbit session list --json; orbit session show quiet-fern; orbit session register --provider codex --native-id <thread>
Reference: docs/PROVIDERS.md#project-local-session-names-and-lookup`,
  sessions: `orbit sessions [--log <path>] [--since 7d|Nh|ISO] [--until ISO] [--json]
Summarize recorded agent sessions; this is distinct from Ops action history.
Example: orbit sessions --since 7d
Reference: README.md`,
  yolo: `orbit yolo on|off|status|rules|report [dir]; orbit yolo status --json [dir]
Switch yolo mode on or off for a repository on this machine; the repository must allow it (.orbit/config.json "yolo").
YOLO is the operator's standing approval, for one repository on one machine, for agents to work and land without asking. It removes each harness's permission prompts and adds no limits of its own beyond Orbit's guards. Its migration ceiling is a rule the agent is told, not a check.
Hooks, git guards and the repository's rules still hold.
orbit yolo status --json reports state (on/off/not-allowed), since, reason, limits (unrestricted),
and migrations: { policy, enforced } (enforced is false: the migration policy is not checked).
Example: orbit yolo on; orbit yolo report --since 1d
Reference: docs/CONFIG.md`,
  version: `orbit version | target [--json] | eligible <version> [--json] | revoke <version> [--reason <text>]
Print the Orbit checkout's version and commit, or untagged; name the newest eligible version, what orbit update moves to (exit 1 if none); say whether a version is eligible (exit 1 if not);
revoke a version for every machine, recorded through origin. Revoking is the operator's act.
Example: orbit version revoke 2026.11.04-3 --reason "broke the tools"
Reference: docs/OPS-MENU.md`,
};

export function operatorHelp(topic = '') {
  if (topic) {
    if (!HELP[topic]) throw new Error(`unknown help topic ${topic}`);
    return HELP[topic];
  }
  return `${wordmark()}\nOrbit operator commands\n${['adopt', 'update', 'tools', 'freeze', 'maintain', 'config', 'backlog', 'status', 'cloud', 'pm', 'changelog', 'plan', 'chain', 'test', 'load', 'diagrams', 'ui-design', 'einstein', 'bugbash', 'aristotle', 'dispatch', 'drain', 'land', 'pr', 'review', 'socrates', 'router', 'session', 'sessions', 'deck', 'yolo', 'version'].map(k => HELP[k].split('\n')[0]).join('\n')}
orbit help <family>            arguments and examples; also orbit <family> --help

ops, wt and task are zsh functions loaded by Orbit's block in ~/.zshrc.
ops opens the menu; wt opens worktrees; task dispatches backlog work.
Use wt --help, task --help, or orbit help wt|task|backlog.
Reference: README.md and docs/OPS-MENU.md`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(operatorHelp(process.argv[2] ?? '')); }
  catch (e) { console.error(`orbit: ${e.message}`); process.exitCode = 2; }
}
