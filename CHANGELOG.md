# Changelog

Changes an adopter of Orbit notices: a new step in `orbit update`, a new command, a changed default, a new
contract for a project's commands. Each entry says what changes on the next `orbit update` and how to opt out where
there is a way. The layout follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); entries are dated by
the day they landed on `main`. A new entry goes in `changelog.d/` (its README says how), which `orbit changelog compile`
folds in here.

## [Unreleased]

- After the next `orbit update`, the green-base reader reports a proven never-acquired macOS hosted runner on
  a failed main push as `unknown`, with guidance to re-run failed jobs. Actual test failures and unreadable
  shortage evidence stay `red`; main's `ci-ok` still requires macOS success. There is no opt-out for this correction.

### Added

- After the next `orbit update`, a seedling's shell cannot reach gh's token by the three routes left to it, on Claude
  and Codex alike. `~/Library/Keychains` is denied (a sandboxed `security find-generic-password -w` read a keychain secret
  before), so anything in a seedling's shell that reads the keychain now finds nothing. `GH_TOKEN`, `GITHUB_TOKEN`,
  `GH_ENTERPRISE_TOKEN` and `GITHUB_ENTERPRISE_TOKEN` no longer reach its shells; a Codex seedling keeps any
  `shell_environment_policy.exclude` your config has. gh's config folder is denied where `GH_CONFIG_DIR` or `XDG_CONFIG_HOME`
  puts it, and a value that is not an absolute path, or that has glob characters, now refuses the launch: make it absolute.
  Socrates and Einstein take the same denies. There is no opt-out; docs/OPS-MENU.md has the limits.

- After the next `orbit update`, a project-map refresh also starts when a drain ends, for any end but a signal, if the
  project's refresh schedule is on: in the background, logged to `<state>/project-map/drain-end.log`, with the trigger
  `drain-end` in `refresh-log.jsonl`. A program still recorded starts it at its own end as before. With no schedule
  nothing changes; `orbit design-map refresh --class project schedule off` opts out.

- After the next `orbit update`, BACKLOG, headless and BATCH dispatch build Router decisions in shadow and automatic
  using cached ledger rows, with a five-second input bound and fixed fallback on input failure. Worktree config may
  only lower main's mode; `mode-raise-refused` reports a raise. Keep `router.mode: fixed` to opt out of decision building.

- After the next `orbit update`, Einstein's brief points investigators to retained program/chain history
  and drain reports, attempts and dispatch evidence, including unknown spend coverage. Existing records
  stay in place; no new collection or migration is required. There is no separate opt-out for these read-only pointers.

- After the next `orbit update`, `orbit router gate except <G2|G3|G4> --reference <ref> --expires <date> [--surface <s>]`

- After the next `orbit update`, projects with a `router` key record interactive, BATCH and headless launches in the
  main checkout's private `.orbit/router/launches.jsonl`, retained forever with 64 MiB size rotation. `orbit router report`
  shows cached launch and ledger metrics (`--json`, `--since <days>`, `--fresh`). Leaving `router` unset opts out of
  logging; Orbit itself starts in fixed mode. Fixed launch arguments and environment are unchanged.

- After the next `orbit update`, `backlog-state plan` and harness snapshots can answer with bounded reads when
  observer state writes are refused; watch mode still requires writable state. Design-map MCP retrieval uses the
  CLI's default runtime manifest when `ORBIT_DESIGN_MAP_RUNTIME` is unset. Run `orbit design-map setup` to repair
  Codex's Jev key inheritance (`env_vars`, never the key value); set `designMap.rerank.jev` to false and rerun setup
  to opt out. An explicit `ORBIT_DESIGN_MAP_RUNTIME` continues to override the default.

- After the next `orbit update`, a sandboxed Codex seedling has one temporary folder of its own, so a zsh here-document
  works in it: each launch makes a private folder under the host's temporary root, the `brainstorm` profile can write
  it, `TMPDIR` and `TMPPREFIX` point at it in the session's shells, and the tab removes it when Codex exits. `/tmp` stays
  read-only. A launch that cannot make the folder refuses to open. There is no opt-out; docs/OPS-MENU.md has the limits.

- After the next `orbit update`, `orbit router grant qualification|incumbent|exception|bound|fallback|boundary`,
  `show` and `withdraw` are available: the operator's own records of what the Router may choose, written from your own
  terminal to `.orbit/router/` in the main checkout, with every write appended to a private history
  (`grants.jsonl`). A qualification carries `authority` (`evidence` or `operator-exception`), which stays with the decision,
  `inspect` and the stored assignment. `orbit router request` now checks each store record field by field and reports a
  malformed one as `unknown`: a store written by hand before this, with no `authority`, `reference` or `expires_at`, stops
  counting until it is granted again. It also reports `fallbacks` and `boundaryQualifications` as unknown until they exist.
  Fallback consequence is on eligibility's `low`/`high` scale: `medium` no longer exists and covers nothing. Orbit grants
  nothing itself and `router.mode` still defaults to `fixed`, so nothing changes unless you run the command; to undo a
  grant, `orbit router grant withdraw`. docs/ROUTER.md, "Operator grants".

- After the next `orbit update`, a design-map search inside a seedling keeps its query log row instead of warning
  `query log unavailable`: the row waits in a `design-map-query-spool-*` file in the project's ideas folder, and the
  seedling's tab moves it into `designMap.log` when the agent exits (`orbit design-map collect-log`, also run by any
  search that can write the log). `orbit backlog-state` now answers from a fresh read when its cache folder cannot be
  written. No new sandbox permission. To opt out of both the log and the spool, leave `designMap.log` unset.
  docs/DESIGN-MAP.md, "Optional query log".

- After the next `orbit update`, `orbit router gate except <G2|G3|G4> --reference <ref> --expires <date> --surface <s>`
  is available from your own terminal. With a passing G1 and a pass or current exception for each of G2-G4, `automatic`
  can apply a decision on that surface: `orbit router gate show` prints `automatic available by exception` with the
  gates shown as `excepted`, never `pass`, and each launch resting on one says so and logs the gates. Leaving
  `router.mode` at `fixed` opts out, and nothing changes until you record an exception. To withdraw one, record `fail`
  or `inconclusive` for that gate. `orbit router gate show` now answers automatic per surface once a record names one,
  and a named gate file's `pass` with no `expires_at` no longer counts.

- After the next `orbit update`, Ops HOME's AGENTS shows one line per worktree: its most urgent session's state
  (idle sessions no longer show a spinner), who is there and its task, `not open` for a task that has closed. When a
  slow local collection leaves the snapshot stale, AGENTS and BACKLOG keep their last-known lines, dimmed and aged,
  for up to five minutes instead of disappearing, and the header says how long the collection took. Nothing to opt
  out of. docs/OPS-MENU.md, "HOME overview and FOR YOU detail preview".

- After the next `orbit update`, `orbit drain <EN-id>` is available: a loop with no model call that works through
  an initiative's member tasks unattended, starting `orbit dispatch <id> --headless` for each as it becomes free
  (most-unblocking first, `--workers` at once, default 2), holding while the machine's load or a spent Actions
  budget refuses, and writing `REPORT.md` and `report.json` under `<main checkout>/.orbit/drain/<en-id>/`. Tasks
  its agents mint are stamped `origin: { by: agent, via: drain, drain: <id> }` and join its scope once they land;
  `list --origin` accepts `via:drain` and `drain:<id>`. Nothing changes unless `orbit drain` is run, and it refuses
  until the project's `.orbit/config.json` names the operator's grant (`drain.grant`), so there is nothing to opt
  out of. Programs stay available. The operations list every session loads gains one line, "Drain an initiative".
  docs/DRAIN.md.

- After the next `orbit update`, TOKENS shows GitHub Actions spend against its budget once `github.enterprise` or
  `github.org` is set in `~/.config/orbit/tokens.json` (the `gh` token needs billing read access to that scope; the
  older `github.billing` keeps working as `github.org`), with the top repositories and the runner split, read at most
  every 15 minutes. This replaces the `actions min` window: `github.includedMinutes` is no longer read, and with no
  scope set the login's own account is no longer read either. A spent Actions budget that stops usage now blocks
  `orbit chain start` and holds program admission (`headroom-actions-budget`), since CI cannot run; opt out with
  `chain.headroom.actionsBlock: false`, or by leaving the billing scope unset. From `actionsWarnPct` (80) of the
  budget it warns; `orbit chain headroom` reads an unset scope as `headroom-unknown`, which never blocks. HOME's Actions
  row and NEEDS YOU follow. The API pools collapse to one dim `API/hr` line until either nears its ceiling. Each reset
  shows the time left, each window in `--json` its `source` and `as_of`, and a `resets disagree` note names an account
  and a local reading more than 5 minutes apart. docs/OPS-MENU.md, "TOKENS".

- After the next `orbit update`, Ops HOME adds HEADROOM and LIMITS: CPU and memory over the last hour, the heavy
  slot's holder and CPU by owner; each provider's windows tightest first with what happens at 100% (credits, stop
  or billing), and Actions minutes with the macOS/Linux split. Limits at TOKENS' thresholds and machine pressure
  move into NEEDS YOU. LOAD and TOKENS write the small snapshots HOME reads during their existing builds; nothing
  new polls, and nothing to opt out of. docs/OPS-MENU.md, "HOME overview and FOR YOU detail preview".

- After the next `orbit update`, Ops HOME is a home base laid out from the top of the pane: one ranked NEEDS YOU
  list naming the row that acts on each item, YOLO in the header while it is on, a bar per BACKLOG stage
  (including not landed), the running agents, and SYSTEMS facts marked known, reading, stale, failed or not set up
  (naming the configuration that would turn them on) instead of "unavailable; waiting for refresh". It reads only
  the files the menu already keeps; nothing to opt out of. PROGRAMS with no runs now reads "0 live · 0 need you"
  instead of waiting for a count that never came. docs/OPS-MENU.md, "HOME overview and FOR YOU detail preview".
- After the next `orbit update`, TOKENS reads Actions minutes from GitHub's billing usage summary, because the
  per-product billing endpoint it called has been retired by GitHub. Set `"github": { "billing": "<org>" }` in
  `~/.config/orbit/tokens.json` to read an organization's minutes instead of your own account's (this needs an
  organization administrator's `gh` login), and `"includedMinutes"` for a percentage. Billed minutes and their amount
  are named. Billing is read at most every ten minutes. To opt out, leave `github` unset: your own account is read.
  docs/OPS-MENU.md, "TOKENS".

- The next `orbit update` records `evidence.json` beside each headless dispatch’s exit record, with available
  usage, cost and context readings. Task closure also records `context_pct` when measured. Unknown measurements
  stay absent. These local records are automatic; there is no separate opt-out.

- The next `orbit update` judges dispatched routing trials from recorded objective outcomes: final-head required
  checks, independent acceptance reruns and a 14-day linked-defect window. `orbit review` remains optional feedback
  and no longer fills gate refusal counts; a merge alone leaves acceptance unknown. Trial collectors record
  `dispatch/outcomes.jsonl`, and later tasks can carry explicit `defects` links (docs/CONFIG.md). To opt out, do not
  collect trial evidence; the gate remains insufficient. G4's margins are unchanged.

- The next `orbit update` adds `orbit backlog delivery-map <id>` to the built-in backlog: an initiative's member tasks
  (its `depends_on` and the task files its body links to) with each member's live status, points and dependencies,
  read from the backlog on demand; `--json` for the facts, exit 2 for an unknown id. Nothing to opt out of: it reads
  only, and a project with its own backlog CLI is unaffected. docs/CONFIG.md, "The built-in backlog".
- The next `orbit update` shows a Beam (Mirror) tab's work while its unattended turn runs: one line per step (the
  model's reasoning, the command or file, failures), a waiting line after a quiet minute and a closing summary of tool
  calls and tokens, read from Mirror's local store. It replaces the pointer to Mirror's log, which stays empty at the
  default level. Nothing to opt out of: it reads only and keeps nothing. docs/OPS-MENU.md, "Beam (Mirror) dispatch".
- The next `orbit update` adds `orbit router request <task-id> --role <role> --out <file>`: the `{request, ctx}` input
  `orbit plan route` takes, read from the project's backlog, holds, ledger, account windows and the records under
  `.orbit/router/`, with whatever it could not read named as unknown. It selects, launches and writes no plan. To opt
  out, do not run it. `route` now refuses a handout whose `holds` is null (`holds-unknown`).
- After the next `orbit update`, an `automatic` launch with no decision file runs its fixed configuration and prints
  `no-decision`. Before this, once G1-G4 were recorded as passing, that launch refused to start. There is nothing to opt
  out of: `fixed` and `shadow` are unchanged.
- The next `orbit update` adds `orbit router gate record|show`, the operator's Router gate records (G1-G7), kept
  append-only and private in `.orbit/router/gates.jsonl` in the main checkout; `record` refuses inside an agent
  session. BATCH, interactive and headless launches in `automatic` mode now read this store when no run-folder or
  `ORBIT_ROUTER_GATES` file names others, and they check a record's surface against the launch's harness. Fixed and
  shadow never read it. To opt out, record nothing, or leave `router.mode` unset. To withdraw a record, record `fail`
  or `inconclusive` for that gate.
- The next `orbit update` adds `orbit plan route`: a dispatch reuses a durable plan's recorded stage assignment
  (or records a revision) and writes the decision file the launch sites read. Headless dispatch takes it with
  `--router-decision` and appends a receipt to the plan. Nothing routes unless `router.mode` and the gate records
  allow it; to opt out, do not run `orbit plan route`, or leave `router.mode` unset.
- The next `orbit update` shows the worktree's durable plan in the agent's own tab. Claude's status line gains
  a compact plan segment below the ccusage line, refreshed on every draw outside ccusage's 300-second cache.
  `wt plan` (or `ORBIT_PLAN_PANE=1` at a launch) opens `orbit plan view --watch` in a companion Ghostty tab for
  Codex, Mirror and Claude, with a plain one-frame fallback elsewhere. `orbit backlog-state plan` prints the shared
  projection. Opt out of the segment with `ORBIT_PLAN_STATUSLINE=0`; the companion opens only when asked for.

- After the next `orbit update`, BATCH units and the interactive `claude` and `codex` wrappers read `router.mode`
  (docs/ROUTER.md, "Launch sites"). Unset or `fixed`, every launch is exactly as before. `shadow` runs the same
  launch and writes the Router's recommendation to a shadow log. `automatic` applies the routed adapter only with a
  decision file and current gate records. To opt out, leave `router.mode` unset or set `fixed`.

- The next `orbit update` adds `orbit plan codex-capability` and an opt-in Codex 0.166.0 project-hook adapter:
  successful native checklist arrays persist and attached sessions restore the latest revision. The command
  only proposes hooks; normal project/hook trust and `tools.update_plan.enabled` opt-in remain the operator's.
  `/goal`, routing settings and launch grants are unchanged. Opt out by leaving the hooks uninstalled or not
  creating a plan; unsupported clients and Mirror keep the explicit `orbit plan` CLI fallback.

- The next `orbit update` accepts a `router` key in `.orbit/config.json`: `router.mode` (`fixed`, the default,
  `shadow` or `automatic`) and `router.workerHome`, a dedicated logged-in `CODEX_HOME` for routed writable Codex
  workers (the launch-site entry above says what reads them). Opt out by leaving `router` unset, which is
  `fixed`.

- The next `orbit update` registers the plugin's durable-plan hook in Claude Code (SessionStart, UserPromptSubmit,
  PostToolUse `TaskCreate|TaskUpdate`). In a worktree with an active `orbit plan`, it records successful native task
  updates and restores the plan to the session attached to it at startup, resume, `/clear` and compaction. `orbit plan
  claude-env` prints a per-plan task-list pin when task tools are on. Without a plan it does nothing. Opt out by not
  creating a plan. It never enables task tools or edits model or provider settings. See [the Claude adapter](docs/DURABLE-PLAN.md#claude-code-adapter).

- The next `orbit update` adds `orbit review <pr> accept|refuse`, the operator review seat for dispatched gate
  trials. Your decisions go to `.orbit/dispatch/reviews.jsonl`; the routing ledger then counts a reviewed
  dispatched row's refusals and labels every row's `refusal_source`. Nothing changes until you run it; unreviewed
  dispatched rows stay unknown.

- The next `orbit update` adds `orbit plan create|show|history|update|attach|retire|replace|revise|receipt`:
  private, versioned per-worktree plans with atomic revision checks, explicit lifetime and optional stage routing
  references. Use it even when native checklist tools are disabled. Opt out by not creating a plan; this does
  not enable hooks, select models, edit provider settings or grant execution authority. See [the schema and recovery guide](docs/DURABLE-PLAN.md).

- The next `orbit update` shares harness monitoring across Ops and tab watchers, with incremental Claude and
  Codex transcript readers and explicit unknown Mirror activity. `orbit backlog-state snapshot --json --harness`
  includes current observations. Disable indexed monitoring with `backlog.liveIndex.enabled=false`; native
  readers and fresh action-time ownership checks remain available.

- The next `orbit update` adds `orbit backlog-state snapshot|watch|status|rebuild` and shared incremental
  built-in backlog observations for Ops on Node 22.13+. Local completion is shown separately from landed
  task state. Set `backlog.liveIndex.enabled` to false to use bounded on-demand reads instead.

- The next `orbit update` adds opt-in **KEEP AWAKE** in Ops CONFIG and observed status in HOME.
  It is disabled by default. On prevents idle system sleep on macOS battery or AC while allowing
  screen sleep, uses more power, and survives Ops/terminal closure until Off or restart. Choose
  **Off** to opt out; it releases only Orbit's assertion and never changes permanent power settings.

- The next `orbit update` lets the built-in routing ledger derive dispatched tasks' PR and accepted outcome from
  archive landing commits, and compare landed cycles with landed cycles. `ledger --ci` optionally reads executed
  GitHub test attempts; omit `--ci` to keep the ledger offline. Task files are never backfilled.

- After the next `orbit update`, the Router's rules predictor is available: a project can set `router.rules` in `.orbit/config.json` to an ordered matrix over role and declared characterization, and `orbit plan route` will use it to choose among eligible configurations, recording the matrix's version as the assignment's `policy_ref`. With `router.rules` unset nothing changes and routing stays fixed. Opt out by leaving `router.rules` unset (or removing it). docs/CONFIG.md, docs/ROUTER.md.

- After the next `orbit update`, a Claude seedling with no backlog worktree (a project with its own backlog CLI, or
  none) can write and edit its note with Edit and Write instead of a shell here-document. The edit guard confines
  them to `.md` files in the ideas folder, which the shell could already write, so there is no new place to write
  and nothing to opt out of. docs/OPS-MENU.md, "The sandbox".

- After the next `orbit update`, Ops WORK has **🌪️ DRAIN** after PROGRAMS: start a drain from a picker of
  initiatives (its preview is `orbit drain <id> --check`), watch each drain's tasks, holds and spend, STOP one, and
  read its report with what is routed to you first. A drain that stalled or ended not complete shows under FOR YOU.
  `orbit drain` now also rewrites `states.json` in its state folder every tick, for the view. Nothing changes for a
  project without a drain grant beyond the row, whose New drain says a grant is needed. To leave it unused, start no
  drain; the row reads only local files.

- After the next `orbit update`, a seedling on a project with a built design map starts with the `design-map` MCP
  server, for Claude and Codex: a new host-side process, outside the shell sandbox, pre-approved, whose tools change
  nothing and whose only write is its query log. The brief sends the agent to it first and to `orbit design-map search`
  only when it is absent, so search keeps its reranker and its log in a seedling. A project with no built map sees no
  change. There is no switch to turn it off; a `design-map` entry under `brainstorm.mcpServers` replaces the
  definition. docs/OPS-MENU.md, "The design-map server".

- After the next `orbit update`, a seedling of either agent can read its project's own GitHub repository through
  `github_read`, a host-side MCP server that writes nothing: a pull request's title, state, body and checks, the open
  pull requests, and a workflow's recent runs. Its shell still cannot run `gh`: `~/.config/gh` stays denied, and
  `GH_TOKEN`, `GITHUB_TOKEN`, `GH_ENTERPRISE_TOKEN` and `GITHUB_ENTERPRISE_TOKEN` are now scrubbed from a Claude
  seedling's shell too. A seedling that relied on one of those variables to run `gh` from the shell no longer can.
  There is no opt-out setting; a project with no GitHub `origin` gets a door that reads nothing. docs/OPS-MENU.md,
  "The GitHub door".

### Changed

- After the next `orbit update`, programs are retired from Ops planning: PROGRAMS no longer offers New program.
  Program status, Run history and live batch tiles stay reachable; `orbit chain program` commands and existing
  records keep working, as does BATCH. Run a set of tasks with DRAIN or `orbit drain`; each adopted project needs
  its own `drain.grant`. There is no menu opt-out; the program CLI remains available.

- After the next `orbit update`, a Codex seedling or Einstein run cannot spawn a sub-agent, which it could until now on
  most models despite passing `--disable multi_agent`: the launch adds `agents.enabled=false` and both `multi_agent`
  flags off, and a seedling launch refuses to open if Codex still lists sub-agent tools. Work a seedling split among
  sub-agents now runs in the one session. There is no opt-out; docs/OPS-MENU.md has the wall and its limits.

- The next `orbit update` changes what closing a task does on Orbit's built-in backlog: `ops/backlog_cli.mjs done`,
  `wontfix` (`status <id> WONTFIX`) and every other close set the task's `status` and leave the file where it is, so
  closed tasks stay in place under `backlog/` and a `backlog/<id>.md` link holds for life. `status` is the lifecycle;
  `backlog/archive/` is frozen history: nothing is added to it, nothing is migrated out, the lint refuses an open
  status inside it, and reopening an archived task moves the file out, the one move that remains. The acceptance
  ledger, CI's acceptance evidence and the project map's intake read a task's status instead of its path. Nothing
  needs doing to opt in, and there is no opt-out: a project that wants closed tasks in a folder of their own keeps
  its own backlog CLI ([the lifecycle spec](docs/superpowers/specs/2026-11-lifecycle-as-a-field.md)).

- The next `orbit update` tightens `orbit backlog ledger --gate` stage 2: the refusal check passes only when every
  accepted candidate unit carries a refusal observation (one observed unit of five no longer suffices), and it
  counts review refusals (`coordinator-refused`) only. A program unit's closing `actuals` now record rejected
  intakes separately as `intake_rejections`, shown beside the gate's count and not gated. Earlier blocks read as
  before. There is no opt-out: unknown refusals stay `insufficient`, as the evaluation gate requires.

### Fixed

- After the next `orbit update`, a Codex seedling in a yolo project runs under its `brainstorm` permission profile.
  The shell's `codex` launcher added yolo's `--dangerously-bypass-approvals-and-sandbox` to a command line that named
  a profile with `-c default_permissions=...`, which turned the sandbox off; it no longer does, for any such command
  line. Such a seedling can no longer commit, push or read credential files, and meets the temporary-file refusal of
  BF-MW2WV7DAYZPC until that task lands. The launch now also asks Codex what it would run under
  (`codex debug prompt-input`, no model turn) and refuses to open a seedling under anything but that profile, or when
  the answer cannot be read, so a Codex whose wording changes stops Codex seedlings until Orbit follows. There is no
  opt-out: Claude seedlings and a plain `codex` in a yolo project are unchanged.
- After the next `orbit update`, the design map's Jev reranking and the TOKENS account fetch go through the proxy
  named in `HTTPS_PROXY` (or `https_proxy`, `ALL_PROXY`) when one is set, instead of resolving the endpoint directly
  and failing: in a sandboxed session (a seedling), `orbit design-map search --rerank` no longer prints
  `jev reranker: network-error`. Only an `http://` proxy is used; the request stays inside TLS with the endpoint. To
  keep a host off the proxy, name it in `NO_PROXY`; with no proxy variable set nothing changes.
- After the next `orbit update`, a dispatch refused because the live agent scan failed names the scan's error
  instead of asking you to try again. Dispatch stays refused while the scan cannot run. No opt-out is needed.

- The next `orbit update` keeps each binding's recorded stage assignment current when another binding records
  a decision on the same step, so dispatch revalidates its own choice without predicting again. No opt-out is needed.

- The next `orbit update` labels Codex daemon tasks with `codex agents` in WORKTREES and BACKLOG,
  and the worktree picker names headless providers from their run records. Unknown origins no longer imply
  Claude’s Agent View. This label correction has no opt-out.

- The next `orbit update` stops BATCH Codex units and headless Codex dispatch from leaving `trust_level = "trusted"`
  entries for their worktrees in `~/.codex/config.toml` (Codex 0.166.0 writes one for any writable sandbox, even
  over an explicit `untrusted`). Each launch reverses only the entry it caused when Codex exits. To keep a folder
  trusted, trust it yourself first: an already-trusted folder is never touched.

- The next `orbit update` makes `/handoff` key its file by the folder's real path, so a save through a symlink
  alias loads on `/clear` in the real folder (a handoff saved by the previous version under an alias's name is not
  found; save it again). The save now prints separate `disk:`, `clipboard:` and `next:` lines: a clipboard that is
  missing, denied, failing or timed out is named and never fails the save, and Codex or an unidentified caller gets
  a manual recovery instead of a `/clear` promise. The loader stays one-shot and silent on a missing handoff, notes
  an already consumed or expired one on stderr, shows the operator a failed load, and gains
  `handoff-load.mjs --status [--cwd <dir>]` to check delivery without consuming it. There is no opt-out; the
  handoff's text and its 24-hour expiry are unchanged.

- The next `orbit update` installs seedling landing's hangup handler before displaying its consent prompt,
  so closing the tab immediately records a decline and leaves the worktree unchanged. There is no opt-out
  from this correctness fix; answering yes still authorizes the foreground prompt's existing landing flow.

- The next `orbit update` keeps seedling tab titles on `📤 landing…` while the host lands backlog work,
  then `📤 merge queued · PR #N` until GitHub merges it. Failed landing shows `📤 not landed`, and a merged
  PR shows done with the existing merged cue. No backlog changes still shows exited. There is no new toggle;
  `OPS_TAB_SPEAK=off` continues to silence spoken cues.

- The next `orbit update` bounds background trash recovery's ownership-lock wait to two seconds. A stalled
  publisher leaves unclaimed trash untouched and writes a retry instruction to `~/.cache/wt-trash/sweep.log`;
  run `wt clean` again after the current sweep exits. There is no opt-out from this refusal bound.

- The next `orbit update` keeps seedling backlog landing running when its tab closes, after foreground consent.
  The tab follows a log under the Orbit state folder, reports each step, and says **Safe to close this tab** only
  when no local landing work remains. Non-yolo still asks before committing or pushing and never merges;
  decline that prompt to opt out of landing. There is no opt-out from detaching an authorized land.

- The next `orbit update` refuses a Claude design-map study launch before recording exposure or starting an agent
  when the main checkout's origin uses SSH, which fails inside the macOS sandbox, or cannot be read. Set the origin
  to HTTPS to launch; Codex units are unchanged. There is no opt-out from this launch check.

- The next `orbit update` keeps Ops and dispatch available when a project's config has keys newer than the
  installed schema, including keys inside known sections. Runtime loaders ignore those keys and warn once
  with an update hint; malformed known values still refuse loading. `orbit config check` remains strict for
  typo detection. There is no runtime opt-out; run that check explicitly or in CI to enforce the full schema.

- The next `orbit update` preserves non-ASCII worktree and Codex rollout paths when the caller uses the C locale.
  Worktree holds, idle-session cleanup, process warnings, and git lock checks now read lsof names in UTF-8;
  failed destructive probes keep the worktree or lock. There is no opt-out for this correctness fix.

- The next `orbit update` makes HOME the permanent first Ops item and default project overview,
  even without alerts. Key 1 selects HOME; Enter keeps it open. Existing destinations remain
  available, with WORK/MAINTAIN/CONFIG on keys 2–4 and attention below HOME. Live refresh
  preserves selection. There is no new configuration toggle.

### Added

- The next `orbit update` lets a BATCH plan run its units on Reflection's Beam through Mirror (`engine.provider:
  mirror`, `engine.model_provider: openrouter`; docs/BATCH.md, "Mirror workers") and accepts `orbit dispatch <id>
  --headless --provider mirror` (docs/OPS-MENU.md, "Beam (Mirror) dispatch"). Both need `mirror` on PATH,
  `OPENROUTER_API_KEY` in the shell that launches, and Mirror's usage notice accepted once; a BATCH launch also needs
  your own `mirror` trust of the main checkout (open it there once). A missing piece refuses before anything starts
  and never launches Claude or Codex. Mirror units are metered at the hosted provider: no dollar allowance, cost
  unknown, tokens from Mirror's records; set the spend cap on the OpenRouter account. Nothing changes for a plan or
  dispatch that does not name `mirror`; `chain.defaultProvider` still takes `claude` or `codex` only.

- The next `orbit update` adds **🪞 Beam (Mirror), new tab** to the BACKLOG agent choice, `task mirror` and
  `task mirror-tab`, and `mirror` to the NOT LANDED and WORKTREES resume choices: a backlog task dispatched to
  Reflection's Beam through its Mirror CLI, with OpenRouter as the hosted provider (docs/OPS-MENU.md, "Beam (Mirror)
  dispatch"). It needs `mirror` on PATH, `OPENROUTER_API_KEY` in the shell and Mirror's usage notice accepted once;
  without them the choice refuses and nothing else launches. The dispatch records Mirror's directory trust for the
  task worktree on your behalf (undo: remove it from `trusted_directories` in `~/.mirror/config.json`). Closing a task
  in a Mirror-held worktree records `harness: mirror` actuals. Nothing changes for Claude or Codex dispatch; a
  machine without Mirror sees one more row that refuses. `orbit dispatch --headless --provider mirror` is refused.

- The next `orbit update` adds ARISTOTLE after EINSTEIN in Ops: a read-only learner-profile preview and a
  Claude/Codex picker that opens a teaching session in a new tab. Nothing launches until selected; leave
  the row unused to opt out. docs/OPS-MENU.md, ARISTOTLE.
- `orbit chain program chain <program file>` queues a program to start when the active one ends with
  `program-complete`, `budget` or `wall-clock`, with fresh budgets and clock under the same grant and caps as
  `program init`; `orbit chain program chain --tick` is the idempotent step a launchd or cron ticker can drive.
  The operator's STOP (`program stop`, or a STOP file not holding the word `program`) suspends the queue, with a
  recommendation shown by `program status` and Ops PROGRAMS, until `orbit chain program queue resume`. Nothing
  changes on `orbit update` for a project that queues nothing: the queue file is written only by `program chain`.
  docs/PROGRAM.md section 8.2.
- `orbit aristotle`, the read-only teaching session (docs/ARISTOTLE.md): a baseline quiz on the first run, a chat
  after, and a fresh session fed the digest of a brake through `orbit aristotle open`'s inline control. It runs
  only after `orbit aristotle qualify` and the operator's review of the receipt, so nothing changes for a machine
  that never runs it; the optional voice needs the Kokoro worker set up by hand (docs/ARISTOTLE-VOICE.md).
- The next `orbit update` includes `bootstrap.sh` for macOS: prepare Homebrew and Node, clone or fast-forward
  the installed checkout, then run `install.sh`. Streamed runs require `ORBIT_BOOTSTRAP_REPO`; an on-disk run
  derives `origin`. Use `--check` to preview. This entry point is optional; keep the manual clone/install path
  to opt out. README.md, "Set up a machine".
- `designMap.rerank.jev: true` has a project's reranked design-map searches (CLI `--hybrid --rerank`, the MCP
  `search` tool) scored by Jev 1.14 through OpenRouter, with the local cross-encoder order as the fallback and the
  project map never sent. Off by default; Orbit's own config turns it on, so after the next `orbit update` a
  session in Orbit's repository with `OPENROUTER_API_KEY` set sends its design-map queries and candidate passages
  to OpenRouter. Opt out by leaving the key unset or setting the key to `false` in a project's config.
  docs/DESIGN-MAP.md, "Jev reranking".
- `backlog_cli.mjs ledger` fills `cycle_minutes` for a task closed by an Ops or headless dispatch, from the
  session transcript's first timestamp to the commit that landed its archive move, and every row says where its
  cycle came from in `cycle_source` (`unit`, `landed` or null). Nothing to opt out of: it reads only.
  docs/CONFIG.md, the routing ledger.
- The next `orbit update` runs the machine hygiene step for every adopted project: Time Machine and Spotlight are
  kept out of its worktree folders and `~/.cache/wt-trash`, automatic git maintenance is turned off in its main
  checkout, and a checklist names what Orbit cannot do (Spotlight's privacy list, a reboot for a wedged fseventsd).
  Skip it with `orbit update --no-hygiene` (or `orbit adopt --no-hygiene`, `./install.sh --no-hygiene`).
  docs/OPS-MENU.md, "How it loads and updates".
- `orbit load check` warns `fseventsd-wedged` when macOS fseventsd is at 50% CPU or 1 GiB resident or more; only a
  reboot clears it. docs/OPS-MENU.md, LOAD.
- `orbit wt footprint [--json] [<worktree>...]` counts the files under each worktree's `node_modules` and in all.
- Every run of a project's `commands.newWorktree` gets `ORBIT_WORKTREE_INSTALL=lean` and `ORBIT_WORKTREE_PURPOSE`
  in its environment, the hint to install only what the worktree needs. docs/CONFIG.md.

### Changed

- The next `orbit update` defaults Ops and headless Beam (Mirror) dispatch to Reflection's own API
  (`REFLECTION_API_KEY`, `Beam-1.0-501B-A23B`). BATCH plans can select it with `engine.provider: mirror`,
  `engine.model_provider: reflection` and that model. Existing OpenRouter model/host pairs remain selectable in
  BATCH and the adapter; to keep that host, name `openrouter` and `reflection/beam-1.0-501b-a23b` explicitly.
  Ops and headless dispatch have no host override. OpenRouter's tool-using Mirror route remains unqualified.

- After the next `orbit update`, `orbit test affected` reads extra coverage only from the `*.json` files in
  `tests/fixtures/review-coverage-extra/`; the frozen single-map compatibility reader is removed. Projects with
  single-map rows must move them into that directory before updating; there is no compatibility toggle.
- A Claude unit launched in a design-map study now runs its shell under Claude Code's sandbox, denying every
  command the arm's map roots as its Read tool already was (`sandbox.filesystem.denyRead`, writes open, no
  unsandboxed retry, `enableWeakerNetworkIsolation` for `gh`). After the next `orbit update`, a study host whose
  sandbox cannot start refuses to launch Claude units instead of running them open, and a study project's git
  origin must be HTTPS (SSH fails inside the macOS sandbox). Codex units and launches outside a study are unchanged;
  there is no opt-out short of not enrolling the program. docs/DESIGN-MAP.md, "Design-map study".
- The next `orbit update` keeps the WORKTREES preview quiet when its Ghostty-tabs job finishes before the
  facts collector waits for it. The preview's records are unchanged; there is no opt-out.
- After the next `orbit update`, `wt clean` also gently sweeps trash runs left behind by an interrupted sweep,
  keeping runs with live owners and logging each recovered worktree. Use `wt clean -n` to preview without
  starting a sweep; there is no separate recovery opt-out.
- The next `orbit update` makes REFRESH refuse malformed declared `expected_exit` values before running any
  criterion on that task, including rows from custom backlog adapters. Use an integer from 0 to 255, or omit
  the field to expect zero; there is no opt-out from validation.
- BACKLOG's Ready to dispatch lens tags a row whose criteria `ops/readiness.mjs` finds not ready `draft (<codes>)`
  before its title, on Orbit's built-in backlog; the lens's rows and dispatch are unchanged, and a project's own
  backlog CLI sees no tag. docs/OPS-MENU.md, BACKLOG.
- `wt clean` deletes the worktrees it removed one at a time at the lowest priority (`nice -n 19`, `taskpolicy -b`
  on macOS, `ionice -c3` on Linux), logging each to `~/.cache/wt-trash/sweep.log`, instead of one unthrottled
  background `rm -rf`.
- Headless dispatch keeps a worktree's current npm install instead of running `npm ci` over it again.
- `wt clean`, BACKLOG dispatch and a claude/codex launch into a worktree refuse when a live agent's Claude projects
  folder, transcript, sub-agents folder or Codex rollout cannot be read (`hold scan incomplete: cannot read …`),
  instead of reading it as no work there. A missing one still holds nothing. docs/OPS-MENU.md, BACKLOG.
- The next `orbit update` makes worktree ownership's process-name queries use the C locale, so non-ASCII
  ancestor names cannot interrupt session identification. The caller's locale is unchanged; there is no opt-out.
- After the next `orbit update`, the live tab finds an agent, and a Codex daemon's sessions, whose process name holds
  a Unicode line separator (its `ps` reads run in the C locale). `orbit dispatch status` reads a run's command line
  in a UTF-8 locale, so a run in a non-ASCII folder stays running under a C caller, and reports `unknown`, not
  `exited`, for a run whose pid lives but `ps` cannot read. A script reading `--json` should allow the `unknown`
  state; there is no opt-out. docs/OPS-MENU.md, "Status".
