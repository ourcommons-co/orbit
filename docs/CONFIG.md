# The project config: `.orbit/config.json`

[Documentation index](README.md)

A repository adopts Orbit with one committed file, `.orbit/config.json` at its root, and one command, `orbit
adopt`, run once on each machine. Everything Orbit's workflow needs to know about the project comes from that
file: Orbit itself names no project. `plugin/lib/config.mjs` validates it (`orbit config check`), and every part
of Orbit reads it through that module: the Ops shell layer (as `ORBIT_*` variables, `orbit config env`), the
BATCH chain engine, the brainstorm sandbox and the plugin's hooks.

`orbit config check` rejects unknown keys at any depth, so CI and explicit checks still catch typos. Runtime
loading through `loadProject` (`orbit config env|get`, Ops, dispatch, the chain engine and the program waiter)
ignores unknown keys, including members of known sections, when the config has no other problem. It omits them
from the resolved config and warns once per process on stderr, naming the keys and suggesting `orbit update`:
the installed copy may be older than the project's config. The file on disk is unchanged. Known keys with
malformed values, unsupported format versions and invalid paths still refuse loading. The autonomy check uses
the same runtime policy, so unknown keys alone do not disable an existing yolo allowance, and `orbit yolo on`,
`off` and `status` read past them too, naming them once on stderr. `orbit update` (and
`orbit update --check`) reads every registered project's config the same way: its project step is `warn`, naming
the ignored keys, which take effect once the installed Orbit knows them, and its auto-mode step writes the
project's rules with those members omitted, so a key merged ahead of the installed Orbit no longer rolls the
update back. A malformed known key still fails the project step and rolls the update back, and `orbit adopt` in
a repository stays as strict as `orbit config check`. Paths are relative to the repository unless the key says
otherwise.

## A small one

```json
{
  "orbit": 1,
  "name": "demo",
  "branches": { "base": "main", "protected": ["main"] }
}
```

That is enough for the Ops shell layer (worktrees, the picker, PULL, WORKTREES, SEEDLING, MEMORY) and the
plugin's hooks. The keys below add the backlog, the project's own commands, the BATCH chain, a richer brainstorm
and auto-mode rules.

## Keys

| Key | Required | What |
|---|---|---|
| `orbit` | yes | `1`, the config format this Orbit reads. |
| `name` | yes | A short lower-case name (letters, digits, `-`): tab titles, briefs, the registry. |
| `ci.reuse` | no | Boolean, default true. The CI scope and base-verdict read this from the judged revision. False disables PR evidence reuse and backlog-only skipping; pushes validate the full matrix and macOS. Unreadable or malformed configuration also disables reuse. See the safety procedure in docs/BATCH.md. |
| `update.soak` | no | Retired and ignored: a version is eligible as soon as CI tags it (docs/OPS-MENU.md, "Orbit's versions"). A config that still sets it, with any value, passes the check, and `orbit update` notes once that the key is retired. Remove it when convenient. |
| `update.follow` | no | What `orbit update` moves the installed copy to: `tags`, the newest eligible version (the default), or `main`, the head of `main` for manual updates. Automatic updates always follow eligible tags. Read from the Orbit checkout's own committed config, so it applies to every machine on that remote: an edit there would make `orbit update` refuse the checkout. |
| `description` | no | One line saying what the project is; the brainstorm brief and the Socrates prompt quote it. |
| `branches.base` | yes | The integration branch: every worktree is cut from `origin/<base>`, PULL fast-forwards to it, work "lands" when it reaches it. The main checkout should stay on it. |
| `branches.protected` | yes | Branches agents never commit or push to directly; must include `base`. |
| `branches.prefixes` | no | The branch types `wt` accepts (`<type>/<name>`) and a batch plan's workspace branch must start with. Default `fix`, `chore`, `feat`, `docs`. |
| `paths.worktrees` | no | Where `wt` puts worktrees (absolute, or under `~/`). Default `<main checkout>-wt`. The brainstorm space is `<worktrees>/brainstorm`. |
| `worktrees.autoClean` | no | Boolean, default `true`. Set `false` to disable `wt clean --unattended`; manual cleanup is unchanged. See [Unattended worktree clean-up](#unattended-worktree-clean-up). |
| `paths.ideas` | no | The brainstorm sessions' one writable folder, outside the repository. Default `<main checkout>-ideas`. |
| `environments` | no | Named deployment targets, `{ "<name>": { "supabaseRef": "...", "url": "...", "readOnly": true, "hosts": [...] } }`. The brainstorm's Supabase server takes `--environment <name>`; auto-mode rules usually name the same targets. |
| `backlog.dir` | with a backlog | The folder holding the task files (`<dir>/**/<type>-<id>.md`, such as `t-<id>.md` or `bf-<id>.md`, with YAML front matter: `id`, `status`, `owner`, `depends_on`). NOT LANDED and the chain pre-flight read it. |
| `backlog.cli` | with a backlog | The backlog CLI (below). Enables BACKLOG and task scanning. `wt mint` uses mint and mintBrief; REFRESH needs refresh. Unavailable actions are hidden by default (Ops u shows why). |
| `backlog.liveIndex.enabled` | no | Default true for built-in backlogs on Node 22.13+. One shared local observer; false uses bounded on-demand reads. |
| `backlog.specBlock` | no | `optional` (the default) or `starter`. With `starter`, `backlog kind <id> feature\|bugfix\|refactor\|hook` gives an open task with no `spec:` block a starter one (`effects.writes: []`, `consequence: unfilled`, `complexity: unfilled`) that lint refuses until it is filled (docs/TEMPLATES.md, "The typed spec block"). Orbit's own config sets `starter`. |
| `backlog.requireSpec` | no | Boolean, default `false`; Orbit sets `true`. Holds open `feature`, `bugfix`, `refactor` and `hook` tasks without a spec block with `spec_missing`. Before opting in, backfill verified blocks or review the tasks it will hold. Set `false` to restore warning-only readiness. Independent of `backlog.specBlock`, which controls starter creation. |
| `backlog.generalityScan` | no | Boolean, default `false`; Orbit sets `true`. `backlog lint` scans new, untracked and changed task files (including archive moves) against `origin/<branches.base>`, or every task file if that comparison cannot be read. Each hit adds `<file>:<line>: <kind>` to text and JSON errors, never the matched word. Checks denylisted names, personal home folders and secret shapes. The denylist is Orbit's; adopters normally leave this off because their tasks intentionally name their own project. Read from the checkout running lint; set `false` to opt out. |
| `backlog.write` | no | `{ "verbs": [...], "create": "<verb>", "ifRevision": "--<flag>" }`: the subcommands of a project's own backlog CLI that a Seedling changeset may call ("Seedling changesets" below). `verbs` is required; `create` names the verb that creates a task and answers its id as `data.id`; `ifRevision` names the flag that refuses a write to a task that moved past a revision. Ignored on Orbit's built-in backlog, whose seedlings write in a backlog worktree. Without it, a seedling on a custom backlog keeps a ready idea as a draft in its note. |
| `backlog.operator` | no | The `owner` value that means the human operator: the BACKLOG view's "For me" lens, and the default hand-out rule never hands such a row to an agent. |
| `router.mode` | no | The main checkout is the ceiling: a worktree may lower the mode, but a raise is ignored with `mode-raise-refused` (both values are logged); no local config uses main. Raising takes a merged config pull request. `fixed` (default), `shadow` or `automatic` (docs/ROUTER.md, "Operator modes"). Fixed runs the authorized configuration and asks the Router nothing; shadow runs the same and records what the Router would have chosen; automatic applies a decision only with current G1–G4 records or, for G2–G4, operator exceptions (`orbit router gate`; docs/ROUTER.md, "Using the Router"). Headless dispatch, BATCH units and the interactive `claude`/`codex` wrappers read it (docs/ROUTER.md, "Launch sites"). |
| `router.policy` | no | `orbit-best-guess-v2` enables the versioned practical policy on unattended launches; `orbit-best-guess-v1`, which it supersedes, still opts in and routes under v2 (an activation recorded under v1 must be renewed: [Moving to orbit-best-guess-v2](ROUTER.md#moving-to-orbit-best-guess-v2)). It keeps interactive model choices unchanged, respects explicit overrides and role boundaries, and requires machine-local activation before applying grants. Roll back future launches with `router.mode: fixed`; running assignments retain their snapshots. See [practical routing](ROUTER.md#practical-unattended-routing). |
| `router.workerHome` | no | A dedicated, separately logged-in `CODEX_HOME` for routed writable Codex workers (`CODEX_HOME=<dir> codex login`), so their trust writes stay out of yours. Without it a routed writable Codex worker is refused. |
| `router.rules` | no | A rules matrix for the Router predictor (docs/ROUTER.md, "The decision, in order"): `{ "version": "<label>", "rows": [ { "role": "...", "consequence": "low", "ambiguity": "low", "reversibility": "reversible", "verifiability": "independent", "prefer": [ { "harness": "...", "model": "...", "effort": "..." } ] } ] }`. Ordered rows; the first row whose role and declared fields all match the request is used, and its first preference that is eligible is chosen. An undeclared or high field matches no row and keeps the incumbent. Unset leaves routing unchanged (fixed behaviour). |
| `router.severity` | no | The project's severity lists for `orbit router severity` (docs/ROUTER.md, "Severity tiers"): `{ "high": ["<pattern>", ...], "medium": ["<pattern>", ...] }`. A change that touches a `high` path is High (a project's guards, hooks, CI and gates, Router authority); one that touches a `medium` path is Medium (install and update paths, migrations kept elsewhere, the defaults and contracts adopters depend on). Patterns are relative to the repository, never absolute and with no `..`: `*` and `?` stay inside one folder, `**` crosses folders, and a trailing `/` means everything under that folder. Orbit ships no list: unset, a project gets only the built-in change types (a deleted test, a changed acceptance check, a migration folder, a new package, 3+ direct dependents) and the answer says so. Read from the commits being compared, the base's lists joined with the head's, never from the working tree. A review signal only: no route reads it. |
| `router.seat` | no | Opt-in switch and resource caps for the independent seat (`orbit router seat run\|poll\|watch`; docs/ROUTER.md, "Independent seat"). Object of optional keys: `enabled` (boolean, default `false`; read from the main checkout so a worktree cannot turn polling on, and while `false` `poll`/`watch` start nothing), `maxBudgetUsd` (positive number up to `100`, default `1`; hard per-review spend cap in USD), `maxCostShare` (number in `(0, 1]`, default `0.1`; caps each review at the lower of `maxBudgetUsd` and `maxCostShare` of the unit's observed cost), `timeoutSeconds` (positive number up to `3600`, default `600`; wall-clock timeout for one review), `maxConcurrent` (whole number `1`–`8`, default `1`; concurrent seat reviews per checkout), `pollSeconds` (whole number `5`–`3600`, default `60`; `watch` polling interval), and `useLoadSlot` (boolean, default `true`; runs reviewer model turns through `orbit load run --priority side`). Holds High-tier pull requests in a drain (docs/DRAIN.md, "High-tier independent seat hold"); Medium-tier and non-drain work stay report-only. |
| `commands.*` | no | Shell commands the project supplies (below), run in its main checkout with arguments appended. |
| `adapter` | no | A JavaScript module answering project questions in code (docs/ADAPTER.md). |
| `chain.transport.nudge` | no | Boolean, default `false`. Allows the optional transport nudge sender to send only “check the run dir”; run-log polling and deadlines remain authoritative. No messaging backend is installed by default. |
| `chain.plans` | with a chain | The folder holding batch plans, `<plans>/<batch>/PLAN.md` (docs/BATCH.md), and programs, `<plans>/<program>/PROGRAM.md` (docs/PROGRAM.md). No `chain.programs` key is needed; `orbit chain program check|init|status|next|log|rebase|stop` uses this folder. |
| `chain.briefs` | with a chain | `{ "agent": ..., "supervisor": ..., "backlogUnit": ... }`: the default agent and supervisor briefs a plan uses when it names none, and the standard unit brief for batches of ordinary backlog work. |
| `chain.briefs.program` | no | The program planning and boundary brief. Orbit supplies `chain/briefs/PROGRAM.md`; an adopting project may name its own repository path. |
| `chain.programModel` | no | The strong model for program boundary sessions; defaults to `chain.supervisorModel`, or `opus` when neither is set. Status, polling and gates use code. |
| `chain.standingGrant` | no | `{ "file": ..., "terms": { "exactly": { "<plan key>": value }, "atMost": { "<plan key>": number } } }`: the project's standing grant for batch runs, and the terms that put a plan outside it. A project should test that the terms match the file's wording. |
| `chain.programGrant` | no | `{ "file": ..., "terms": { "exactly": { "<program key>": value }, "atMost": { "<program key>": number }, "atLeast": { "<program key>": number } } }`: the program grant over dotted program-file keys. `atLeast` pins a minimum (for example `limits.replan_cooldown_units`); `atMost` pins a ceiling. Every stage plan must also meet `chain.standingGrant`'s numeric limits; run grants stay with `chain start`. `program check` reports grant problems separately from format errors. `init` copies this landed file inside the terms, otherwise requires an operator grant beside the program file. `rebase` retains the recorded terms and needs a new adjacent grant for wider limits (docs/PROGRAM.md section 9). Test the terms against the file's wording. |
| `chain.stopCodes` | no | Stop codes the project's briefs use on top of Orbit's standard ones. |
| `chain.supervisorModel` | no | The model `orbit chain start` opens the supervisor on (default `opus`). |
| `chain.defaultProvider` | no | `claude` or `codex` (default `claude`). Fills an omitted `engine.provider` when validating a plan, including unattended callers with no planning question. An explicit plan provider wins. Invalid values fail validation. Planning reads `orbit chain headroom --json` and writes an explicit provider and model, so this fallback does not override that choice. What each id means is its row in the harness registry, chain/harnesses.mjs (docs/BATCH.md, "Unit providers"); the registry's model rows (`id`, `harness`, `provider`) are the allow-list a plan's `engine.model` passes beyond the harness's `model_pattern`, and a plan's `engine.model_provider` must equal the `provider` field of its model's row. The rows are code, not config: a project adds a model by a row in Orbit, never through `.orbit/config.json`. |
| `chain.orchestratorDoc` | no | The project's own runbook for batch runs, named in messages. |
| `chain.headroom` | no | The pre-flight's headroom thresholds (`orbit chain headroom`, docs/BATCH.md): `{ "claudeBlockPct": 100, "codexBlockPct": 100, "claudeWarnPct": 80, "codexWarnPct": 80, "processesBlockPct": 50, "cpuIdleWarnPct": 10, "gpuWarnPct": 90, "githubWarnPct": 20, "macosConcurrency": 5, "ciWarnRuns": 4, "sessionsHoldCount": 5, "sessionsIdleMinutes": 10, "actionsWarnPct": 80, "actionsBlock": true }` (the defaults). The selected provider’s window at its block percentage with its reset still ahead blocks a start, as do the user's processes at the block share of the per-user limit, critical memory pressure and a GitHub Actions budget spent with usage stopped (`headroom-actions-budget`: CI cannot run, so no unit can pass `ci-ok`; `actionsBlock: false` makes it a warning, and it reads only once the machine file names `github.enterprise` or `github.org`, docs/OPS-MENU.md "TOKENS"). A repository budget spent with usage stopped does the same in that repository's checkouts and no others; the budget read is the tighter of the organization's and this repository's. The rest warn, Actions spend from `actionsWarnPct` of its budget, and what the allowance has covered from the same percentage of `github.includedUsd` in the machine file (`~/.config/orbit/tokens.json`; unset, no percentage and no such warning; docs/OPS-MENU.md "TOKENS" also shows the allowance line, the gross split, the run-out estimate and repository budgets). Percentages are 0 to 100; `macosConcurrency` is how many hosted macOS jobs the account runs at once (five on Free, Pro and Team, 50 on Enterprise Cloud); `ciWarnRuns` is a count of queued or running workflow runs, one under `macosConcurrency` unless set itself; `sessionsHoldCount` is the count of active Claude Code sessions at which program admission holds a second lane (`headroom-sessions`, docs/PROGRAM.md section 6), never the first; `sessionsIdleMinutes` is how long a session's registry record must read `idle` before it is reported as idle rather than counted (the daemon's pre-warmed spare is never counted). All four are whole numbers from 1. |
| `chain.launch` | no | Child caps for interactive wrappers, headless dispatch, unattended jobs and BATCH: `{ "subagents": 5, "subagentDepth": 1, "processes": 2000, "childCaps": true }` (defaults). Claude receives `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` and `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`; unrouted Codex disables native delegation because its V2 backend cannot enforce depth. Routed workers retain their own delegation contract; Mirror has no qualified native child route and gets no added settings. Set `childCaps: false` to opt out of the new caps (including BATCH Codex); existing BATCH Claude limits and routed restrictions still hold. `processes` remains BATCH-only: its `ulimit -u` (at most the hard limit) counts every process of the user, so keep it above what the machine runs anyway. Caps affect new launches only and kill no process. |
| `brainstorm.model` | no | The Claude model a brainstorm and the Claude Socrates review run on (default `opus`). |
| `brainstorm.mcpServers` | no | `{ "<name>": { "command": ..., "args": [...], "deny": [...] } }`: the read-only MCP servers a brainstorm gets. `{main}` and `{ops}` in the arguments are filled in; `deny` lists the server's tools that change something, which Claude never gets. Every server must refuse writes itself. A seedling also gets the `design-map` server when the project has a built map, unless this list defines that name (docs/OPS-MENU.md). |
| `brainstorm.reviewerServers` | no | The names among `brainstorm.mcpServers` the Codex Socrates review may run. |
| `brainstorm.splitMaxChildren` | no | How many children of approved Seedling splits may be outstanding at once in this project, across every parent: a whole number, default `0`, which disables split launches (docs/OPS-MENU.md, "Launch an approved split"). A reserved, starting, opened or unknown child holds a slot until it exits or is released; a whole roster that does not fit is held, never started in part. Admission also holds on fresh headroom (the `chain.headroom` thresholds): critical memory pressure, the processes block, a selected provider's window at its block percentage, or a memory, process or provider reading it cannot take. Review isolation before raising it above zero. |
| `uiDesign` | no | The UI design tools ([UI-DESIGN.md](UI-DESIGN.md)): `{ "enabled": true, "refero": true, "claudeDesign": true, "tags": ["ui"], "handoffs": "design/handoffs" }` (the defaults; a config without the key gets them). No endpoint or token belongs here: Refero's endpoint is the official one, fixed in code, and the clients own sign-in. |
| `uiDesign.enabled` | no | `false` switches the UI flows off for the project: no UI section, no research server, no tool call. |
| `uiDesign.refero` | no | `false` leaves Refero out: a UI brainstorm gains no research server and the briefs do not ask for Refero research. A boolean, never an object. |
| `uiDesign.claudeDesign` | no | `false` leaves Claude Design out of the briefs. A boolean, never an object. |
| `uiDesign.tags` | no | The task tags (lower-case, letters, digits and `-`) that make a task UI-scoped; default `["ui"]`. |
| `uiDesign.handoffs` | no | The repository-relative folder for design handoff records, `<handoffs>/<task id>/HANDOFF.md`; default `design/handoffs`; never absolute or with `..`. |
| `socrates.profilesDir` | no | Profiles root: an absolute directory or under `~/`, default `<main checkout>/.orbit/socrates`. Set a private directory to keep confidential material outside Git. See [SOCRATES.md](SOCRATES.md). |
| `socrates.defaultProfile` | no | Named Socrates context profile, default `default` (falls back to Orbit's shipped profile). `--profile` overrides it. |
| `socrates.researchPanel` | no | Boolean, default `true`. Add the Socrates panel and synthesis step to research (`type: RS`) briefs and an adversarial-review criterion when setting their docs kind. Set `false` to opt out. |
| `socrates.carbonFirst` | no | Boolean, default `true`. Try Gemini 4 Carbon (`antigravity`) first in the seedling single-reviewer `review` tool (`ops/socrates_mcp.mjs`), `orbit pm critique --single` and the pre-drain Socrates gate (`lib/socrates-incorporation.mjs`), falling back to the cross-family `codex`/`claude` reviewer with a `**Carbon did not run:** <reason>` line when no Carbon seat is ready or Carbon fails. Set `false` to turn Carbon-first off on those surfaces and restore the `codex`/`claude` default. |
| `socrates.specPanelGate` | no | Boolean, default `false` for external adopters (`true` in Orbit's `.orbit/config.json`). When `true`, `orbit mint --from` (`ops/mint_land.mjs`) and `orbit pm mint` (`ops/pm_mint.mjs`) require a passing `orbit socrates panel check --require-all --require-rewrite` on the source spec/plan note (`--note <note.md>`, draft `origin.note`, or `plan.panelNote`) whenever minting `RS`, `AR`, `NF`, `EN`, a multi-task wave (`>= 2` tasks or members), or any `consequence: high` task. Seat enforcement is platform-aware (`codex,claude,antigravity` on Darwin; `codex,claude` off Darwin; optional `--allow-degraded "<reason>"`), and `--skip-panel "<reason>"` records an explicit operator override in the mint PR body and receipt. |
| `einstein.provider` | no | Investigator provider, `claude` (default) or `codex`; `orbit einstein run --provider` overrides it. See [EINSTEIN.md](EINSTEIN.md). |
| `einstein.budgetUsd` | no | Positive dollar cap for Claude Einstein runs, default `5`. Codex has no monetary cap and records `cost_usd: null`. |
| `einstein.agentMinutes` | no | Codex Einstein process-group time cap, default `60`; positive, at most `1440`. The launcher terminates the agent and descendant critics at the cap. |
| `einstein.maxOpenProposals` | no | Positive safe integer, default `10`; scheduled runs skip at this many unqualified pool problems. On-demand runs ignore it. See [Einstein scheduling](EINSTEIN.md#schedule). |
| `einstein.replay.timeoutSeconds` | no | Seconds each `orbit einstein outcomes --replay` command may run, its whole process group stopped at the limit and recorded `not run — timeout`; default `60`, positive, at most `600`. See [Falsifier replay](EINSTEIN.md#falsifier-replay). |
| `einstein.replay.outputBytes` | no | Bytes of output each replayed command may print before it is stopped and recorded `not run — output over <n> bytes`; default `65536`, a positive integer at most `1048576`. |
| `einstein.socratesProfile` | no | Profile for the one cross-provider Socrates critique; omitted means `socrates.defaultProfile`. |
| `bugbash.pendingTest.dir` | no | The project's test root for `orbit bugbash approve`'s pending reproducers, relative to the repository, with no `.`, `..` or hidden parts; default `tests/bugbash`. Each approved bugfix lands as `<dir>/<run>-<finding>.test.mjs` (a `node:test` file that runs the committed reproducer, `<dir>/<run>-<finding>.reproducer.<ext>`, from the repository root) and the approval's landing writes no test file outside it. Name a folder your test command reaches: `node --test` with no arguments finds it; a suite that lists `tests/*.test.mjs` needs `tests`. See [BUGBASH.md](BUGBASH.md#approve). |
| `bugbash.pendingTest.marker` | no | `todo` (default) or `skip`: the `node:test` option that keeps a pending reproducer from failing the suite until its fix removes it. `todo` still runs it and reports it failing. Together with `dir`, `bugbash.pendingTest` is the project's pending-test convention. |
| `bugbash.ladder` | no | The escalation ladder a bugbash policy without its own climbs: Router profile ids from `lib/router/profiles.mjs`, lowest rung first, 1 to 8 distinct ids; default `[hydrogen-sub-xhigh, opus-high, neon-sub-xhigh, astra-high]`. A plan's `policy.ladder`, editable at approval, takes precedence. The ladder runs only in the initiative's own drain while the operator's bugbash exception is in force; a rung the Router does not find eligible is skipped. See [BUGBASH.md](BUGBASH.md#bash). |
| `bugbash.app` | no | The local app a bugbash hunt starts and drives: `{ start, reset, baseUrl, readyPath, startTimeoutSeconds }`. `start` (required) and `reset` are one-line shell commands, run with `/bin/sh -c` in a worktree of the main checkout's `HEAD` that the run owns (cut at the start, removed at the end), with the operator's environment minus `ORBIT_*`, `CHAIN_*` and credential variables, plus `PORT` and `BUGBASH_BASE_URL`. A fresh worktree has no ignored files (`node_modules`, `.env`), so make `reset` the install or seed step. `baseUrl` (required) is an `http` or `https` URL on loopback only, `localhost`, `127.0.0.1` or `[::1]`, with no credentials, query or fragment: any other host is refused. `readyPath` (default `/`) is polled until it answers 2xx or 3xx, for at most `startTimeoutSeconds` (default `60`, above 0 and at most 600). With `bugbash.app` set, the app is a hunt's default target. See [BUGBASH.md](BUGBASH.md#runtime-sources). |
| `bugbash.staging` | no | A list of staging origins a hunt may name with `--target`: `http` or `https` URLs with no path, credentials, query or fragment (`https://staging.example.com`), no repeats. A hunt admits the whole origin, so declare a host that is staging alone. Only the main checkout's `.orbit/config.json` counts: a feature worktree's config cannot add one. Staging is never a default target, and its writes reach a shared environment ([BUGBASH.md](BUGBASH.md#runtime-sources)). Production is never a target: do not list it. |
| `projectMap.dir` | no | External folder for this project's history map and immutable `sources/` snapshot. Required for project intake unless `--sources` is supplied. `~` expands to HOME; configured relative paths resolve from the main checkout. Intake refuses a folder inside the repository. See [Project-history intake](DESIGN-MAP.md). |
| `projectMap.memory` | no | An optional separate committed memory repository to snapshot. Configured relative paths resolve from the main checkout. Defaults to the project's Orbit memory folder when present; in-repository `memory/**/*.md` topics are also included. Index files are excluded. |
| `memory.staleMonths` | no | Positive whole months before MEMORY Attention flags a topic as stale, from its committed last change in the memory repo. Default `6`; untracked or locally edited topics are not tagged stale. |
| `autoMode` | no | `{ "environment": [...], "soft_deny": [...], "allow": [...] }`: Claude Code auto-mode rules for this project. Claude Code reads auto mode only from user settings, so `orbit adopt` writes them into `~/.claude/settings.json` (every adopted project's together), replacing only the rules it wrote before. |
| `yolo` | no | `{ "migrations": ... }`: allows yolo mode in this repository. YOLO is the operator's standing approval, for one repository on one machine, for agents to work and land without asking. It removes each harness's permission prompts and adds no limits of its own beyond Orbit's guards. Its migration ceiling is a rule the agent is told, not a check. Its presence lets an operator switch yolo on for this machine with `orbit yolo on`, under `orbit yolo rules`. Read `orbit yolo status --json [dir]` for `state`, `since`, `reason`, `limits` (currently `unrestricted`) and `migrations: { policy, enforced }` (`enforced` is currently `false`). Hooks, git guards and the repository's rules still hold. Remove it to switch yolo off on every machine. |
| `yolo.migrations` | no | The migration ceiling is a rule the agent is told, not a check (not enforced by Orbit): `none`, `additive` (default: new tables, columns, indexes) or `destructive-staging` (also dropping, renaming or rewriting data, only in environments other than production). Production is never written. |
| `drain` | no | `{ "grant": { "file": ..., "terms": { "atMost": { "workers": number } } }, "note": ... }`: lets `orbit drain` run in this repository ([DRAIN.md](DRAIN.md)). Without it the command refuses: dispatch is the operator's, and the grant is their recorded approval for unattended launches. |
| `drain.grant` | no | `file` is the operator's grant for unattended drain launches, read from the main checkout; `orbit drain` records its sha256 (`grant_sha256`) and refuses when it is missing. `terms.atMost.workers` is the most runs a drain may have live at once (2 when absent); `--workers` above it refuses. A project should test that the number matches the file's wording. |
| `drain.note` | no | A Markdown file appended to the brief of every task a drain dispatches: the repository's recurring friction, written as instructions. |
| `morse` | no | `{ "enabled", "stage", "provider", "model", "askWaitSeconds", "hookWaitSeconds", "inbound", "codex", "conversationReserve", "messageLog", "notify" }`: Morse, the project coordinator ([MORSE.md](MORSE.md)). `enabled` (off when absent unless locally activated from Morse) enrolls the project's Claude sessions at start and its headless runs at launch. `stage` is `observe` (the default: proposes, applies nothing), `answer`, `coordinate` or `transfer`. `morse.provider` chooses the worker harness, `claude` (default) or `codex`. A local choice saved with `orbit morse start --provider` takes precedence. `model` is the reasoning turn's Claude model. `askWaitSeconds` (100; 0 to 600) bounds `orbit morse ask`, `hookWaitSeconds` (45; 0 to 100, below the hook's own timeout) the AskUserQuestion hook's wait. `inbound` is `accept` (the default: an enrolled Claude launch gets `crossSessionInbound: accept` in its own `--settings`) or `unchanged`. `codex` (`morse.codex`) is how `orbit dispatch --headless --provider codex` runs Codex in an enabled project: `exec` (the default: `codex exec`, unchanged) or `app-server` (Orbit's managed `codex app-server` client, whose user-input questions become Morse questions; [MORSE.md](MORSE.md), "Codex"); `orbit config check` refuses any other value. `conversationReserve` (`morse.conversationReserve`; 5; 0 to 100) is the reasoning turns an hour kept for workers' questions: a queued conversation message waits rather than leave fewer ([MORSE.md](MORSE.md), "Conversation and standing guidance"). `messageLog` (`morse.messageLog`) bounds `messages.jsonl`, where compaction keeps the messages and questions it prunes: `{ "maxBytes", "keep", "days" }`, `maxBytes` (8388608; 4096 to 1073741824) the size a file rotates at, `keep` (4; 1 to 64) the most files kept, `days` (90; 1 to 36500) the oldest record kept ([MORSE.md](MORSE.md), "Broker and state"). `notify` (`morse.notify`) is the desktop notification for a question that needs the operator: `{ "enabled", "afterSeconds", "perHour" }`, `enabled` (true; false turns them off), `afterSeconds` (30; 0 to 86400) how long a question waits before it is notified, `morse.notify.perHour` (6; 1 to 60) the most sent in a rolling hour, the rest summed into the next; Ghostty shows them even while its window is focused ([MORSE.md](MORSE.md), "Operator surfaces"). Local setup never rewrites this file: explicit `enabled: false` disables activation, and an explicit `stage` caps local settings. Morse acts only under the operator's grant (`orbit morse grant`), not under this key. |
| `gates` | no | `{ "rerank": ..., "backends": { ... }, "modes": { ... } }`: the System One backends `orbit gates check` asks and the design-map rerank goes through, and each gate's mode ([GATES.md](GATES.md)). Unset, a project with `designMap.rerank.jev` on has one backend, TypeSafe direct (`/v1/systemone` with `TYPESAFE_API_KEY`), and any other project has none. |
| `gates.backends` | no | `{ <name>: { "door", "endpoint", "model", "snapshot", "keyEnv", "enabled" } }`. `door` is `typesafe`, `openrouter` or `llamacpp`, defaulting to the backend's name; the door's defaults fill what the entry leaves out. `endpoint` is an https URL, or an http one on the loopback address, with no credential in it. `snapshot` is the model name a response must carry (`null`: any; an entry that sets its own `model` has none unless it names one). `keyEnv` names the environment variable holding the key, never the key (`null`: send none). `enabled: false` keeps a backend out of `orbit gates check`. |
| `gates.rerank` | no | The name of the backend in `gates.backends` that the design-map rerank goes through, when `designMap.rerank.jev` is on. Unset: `gates.backends.typesafe` if there is one, else TypeSafe's door with its defaults. |
| `gates.modes` | no | `{ <gate>: "audit" \| "enforce" }`, legacy key kept as a no-op ([GATES.md](GATES.md)). |
| `landing.authority` | no | Who lands on the base: `agents` (the default: each merges its own pull request, through `commands.land` where the project names one) or `lander` (`orbit land` alone: it tests each batch on `land/**` and fast-forwards the base, the rule-bypass guard refuses `gh pr merge`, and yolo rule 4 says apply `ready-to-land`). [LAND.md](LAND.md). |
| `landing.direct` | no | When the lander lands a lone pull request on the check it has passed: `never` (the default: every landing is a tested batch) or `when-idle` (an idle lander merges one ready pull request with `gh pr merge --match-head-commit`, batches two or more at once, and starts nothing else until the merge commit's push run is judged). Read only under `landing.authority: lander`; otherwise `orbit config check` notes it is ignored. [LAND.md](LAND.md#landing-at-once-when-idle). |
| `landing.workflow`, `landing.rerun` | no | The workflow file whose runs judge a batch (`test.yml`), and the command that reruns one test file, named last (`node --test`). |
| `landing.quarantine`, `landing.darwinQuarantine` | no | Test files whose failure says nothing about a change, on any platform and on macOS. Empty by default, so no failure counts as a flake. |
| `pm` | no | `{ "allowDispatch", "allowDrain", "allowMerge" }`: what an interactive PM session (`orbit pm`, `ORBIT_SESSION_ROLE=pm`) may launch or merge itself ([PM.md](PM.md#orchestration-authority)). Each flag is `true` or `false` (`orbit config check` refuses anything else) and is `false` when absent, so a project without the block keeps PM a read-only planner. Read only from the main checkout's config: a feature worktree that sets it raises nothing. No other agent or worker gains anything from it, and a worker a PM session starts never inherits the role. |
| `pm.allowDispatch` | no | `true` lets a PM session run `orbit dispatch <id> --headless`, admitted as the launcher `pm` (`ORBIT_ADMISSION_BY=pm`, recorded as `admission_by` in the run's `run.json`); any other agent session is still refused. Default `false`. |
| `pm.allowDrain` | no | `true` lets a PM session start `orbit drain <EN-id>` under the project's `drain.grant`, recorded as `started_by: pm` in `drain.json`; without it a PM session's drain refuses before anything launches (`--check` always reads). Default `false`. |
| `pm.allowMerge` | no | `true` lets a PM session merge a pull request of any consequence with `gh pr merge` once GitHub's required checks (`ci-ok`) allow it. A merge with `--admin` or `--bypass` is always refused, and `gh pr create`, commits, pushes, branches, worktrees and edits outside the ideas folder stay blocked. Default `false`. |
| `cloud` | no | `{ "setup" }`: what a cloud Claude Code session does for this repository ([CLOUD.md](CLOUD.md)). Read by `orbit cloud setup` and the plugin's cloud-session hook, which runs it in the background at a cloud session's start. |
| `cloud.setup` | no | One shell command run in the repository's root at the start of each cloud session, such as `npm ci` or `pnpm install --frozen-lockfile`. Its output goes to the setup log `orbit cloud doctor` names. Default: none. |
| `diagrams` | no | `{ "command": ..., "items": [{ "id", "label", "rules" }] }`: the project's architecture diagrams, for `orbit diagrams` and the Ops DIAGRAMS row ([DIAGRAMS.md](DIAGRAMS.md)). Without it the row is unavailable. |
| `diagrams.command` | no | A shell command run in the main checkout as `<command> check <rules>` (exit 0 fresh, 1 stale, anything else an error; last stdout line is the summary) and `<command> render <rules>` (exit 0; last stdout line is the HTML file's absolute path). Orbit runs no model for either. |
| `diagrams.items` | no | One entry per diagram: `id` (lowercase letters, digits and hyphens, unique), `label` (shown in the row) and `rules` (the diagram's rules file, inside the checkout). |

## The backlog CLI contract

`backlog.cli` is run in the main checkout and must answer, as `{ "ok": true, "data": [...] }` on stdout:

The Ops menu's BACKLOG pane is rebuilt every few seconds, and for a custom CLI each rebuild would run it four times
in the main checkout and once in every worktree that holds a task or a branch. So that pane keeps each answer in
`~/.cache/orbit/backlog-queries/` and runs the query again when what it was read from changes (the worktree's
commit, any local or origin branch, a file in the worktree's `backlog.dir`) or after 60 seconds, for a CLI that
reads something Orbit cannot see. The pane says `backlog read N s ago, unchanged since` once a kept answer is 15
seconds old. Only that pane does this: dispatch's guard and scan, the BACKLOG view and its ctrl-r always run the CLI.
A CLI that changes what it answers without touching any of those shows in the pane within 60 seconds.

- `list --json`: every open task as a row (`id`, `title`, `status`, `owner`, `stream`, `points`, `depends_on`,
  `blocked_reason`, and whatever else the project's views use). A row may carry `unblock: { kind, effort }`, what
  clearing it takes when other tasks wait on it, for BACKLOG's blocker map: `kind` decision, signoff, pick_option,
  build or external, `effort` easy or hard. Either half left out is inferred (`ops/backlog_map.mjs`), so a CLI that
  never gives it still gets the map. A row may also carry `type`, the work type code (below); BACKLOG then shows it
  on each row and counts the open rows by type in its header, and a CLI that gives none renders as before. A row
  may carry `route: { class, detail }` too, for a task routed to the operator: `class` product (the answer changes
  what is built), ops (the environment, tooling, CI, credentials) or irreversible (a step outside every grant), and
  `detail` why. BACKLOG's For me lens groups by it and marks the row (`product?`, `ops?`, `irreversible?`); a route
  with no class reads as product, and a CLI that gives no `route` renders as before. A row may carry `origin`, who
  minted the task (`by` agent or operator); BACKLOG ends each such row with `by:agent` or `by:operator`, so typing
  that in the view's query filters on it, and its preview says where the task came from; a row without it renders
  as before. A row may carry `tags`, the task's explicit topic tags (lower-cased; the built-in backlog reads a
  `tags:` list from the task file): `ui` makes a task UI-scoped ([UI-DESIGN.md](UI-DESIGN.md)) and a canonical
  design-map domain adds a routed domain; a CLI that gives none renders and briefs as before;
- `list --actionable --json`, `blockers --json`, `unblockers --json`: the rows the BACKLOG view's lenses group by;
- `show <id>` (text, the view's preview fallback) and `show <id> --json` (`{ "data": { "title", "status", "branch" } }`).

`ledger --json` is optional. A CLI that implements it answers the routing ledger's rows (`ops/backlog_ledger.mjs`'s
shape, below) and the Router reads those. A CLI that does not answers `{ "ok": false, "code": "USAGE", "message": ... }`
to it, as to any command it does not know, and the Router then derives the rows from Orbit's own launch records
([ROUTER.md](ROUTER.md#the-route-input), "The launch ledger"); any other failure leaves the ledger unknown.

A `list --json` row may also carry `summary` (the task's text) and `acceptance_criteria`
(`[{ id, text, done?, check? }]`, `check` being `{ command, expected_exit?, timeout_s? }`). BACKLOG's preview and full view
are then drawn from the row: the criteria one line each under their met count (`done: true` is ✓), the summary
re-wrapped to the pane. A row with neither falls back to the CLI's `show <id>` text, wrapped to the pane, so a
CLI that gives neither still works as before. Orbit's built-in backlog gives both. For a task a local worktree
holds, BACKLOG's live scan also runs `list --json` with that worktree as its working directory and shows that
row's `done` marks over the main checkout's (docs/OPS-MENU.md, "Progress in flight"), so a CLI that reads the task
files of the checkout it runs in shows an agent's progress before anything is pushed.

A row may also carry `close_with`: a command, run in a task's worktree, that closes the task there. Orbit's default
dispatch brief (`ops/task_brief.mjs`) then tells the agent to run it and commit the change with its work, so the
task closes in the same pull request. A row may carry `mark_with` too: a command that, given a criterion id, marks
that criterion done in the task's worktree (`<mark_with> <AC-id>`). The brief then tells the agent to mark each
criterion as soon as it holds and commit the mark with the work that met it, never pushing or opening a pull
request just to record one; a row with `close_with` but no `mark_with` gets the brief as before, with no word of
marks.

## Seedling changesets

A seedling's sandbox writes only Markdown and cannot run a project CLI's mutators: they may lock outside the backlog
folder, refuse the main checkout or need dependencies. On a project whose `backlog.cli` is its own and that declares
`backlog.write`, the seedling writes its backlog changes as data instead, in a changeset beside its idea note
(`<note>.changes.md`), and the host applies them when the session exits (`ops/backlog_changeset.mjs`):

```yaml
---
orbit-changeset: 1
ops:
  - { argv: [new, implement, "Refund a duplicate invoice"], as: NEW-1, why: "Operator decision (2026-12-05): ..." }
  - { argv: [ac, add, NEW-1, "A duplicate invoice is refunded once"], why: "..." }
  - { argv: [resume, T-ABC123], if_revision: "3f2a9c1", why: "..." }
---
```

- Each op is one call of the CLI, `argv` without the program name. Its first word must be one of `backlog.write.verbs`
  and every element is a string. The host appends `--json` and expects `{ "ok": true, "data": ... }`, as the read
  contract above does.
- `as: NEW-<n>` is allowed only on the `create` verb and records the id it answers (`data.id`). A later argv element
  that is exactly `NEW-<n>` is replaced by that id. A reference to a name no earlier op defined is refused.
- `if_revision` adds `<ifRevision> <value>`, so the CLI refuses an op on a task that changed after the session read it.
- `why` is one line, normally the decision line the op carries out. It goes in the commit and the pull request.
- `node ops/backlog_changeset.mjs check --main <main> --file <changes.md>` validates a changeset against this schema
  and the declared verbs, and writes nothing. The seedling runs it before the session ends.

When the session exits, `backlog_changeset.mjs apply` shows the ops and asks once in the tab (default no; under yolo
it does not ask). On yes it cuts `chore/mint-brainstorm-<slug>` from fresh `origin/<base>` through
`commands.newWorktree`, so the project's hooks and env links are in place. It then runs the ops in order there. The
apply is all or nothing: a failed op (a stale revision, a CLI refusal) or a change outside `backlog.dir` removes the
worktree and branch and keeps the changeset for a fix and another `apply`. On success it commits only `backlog.dir`
through the project's hooks, pushes and opens a pull request to the base. It never merges: the project lands the pull
request through its own flow. Its record is kept in `<state dir>/seedling-changeset/`, so a rerun retries a failed
push or pull request and reports one that is already open.

## The built-in backlog

`orbit mint --from <draft> [--check] [--json]` publishes one finished task file in the current
repository's built-in backlog. The full form is
`orbit mint --from <draft> [--from <draft> ...] [--repo <main checkout>] [--pr <n>] [--check] [--json]`;
the options after the first `--from` are described under *Several drafts, another repository, another
session's pull request* below. The draft uses the ordinary task schema and needs no id. Use
`MINT-ID` anywhere its own upper-case id belongs and `mint-id` for its lower-case filename form;
both are replaced throughout the file. The command stamps id, TODO status, creation date and
`originOf` provenance, ignoring those fields in the draft. The draft is never edited.

The command cuts an unlocked mint worktree from fresh `origin/<base>`, without an install,
commits only the new task through the project's hooks, pushes and opens a pull request without
a prompt. It refuses the installed Orbit copy, custom backlogs and protected branch names.
It removes the worktree after pushing, before waiting on checks. Outside yolo it stops with
“no merge was requested”; in yolo it follows the repository's merge rules and merge method,
or pins the head and applies `ready-to-land` when `landing.authority` is `lander`.

Configure `backlog.preflight` as a list of `{ "name": "integrity", "run": "node check.mjs", "deps": true }`.
Each name and run is a nonempty string and deps is a boolean. These are the project's commands,
read from its main checkout's config and executed in the mint worktree, never from the draft.
The three check outcomes are:

- Must pass: backlog `lint`, `ready <id>` and every runnable preflight command. Failure prints
  its output and removes an uncommitted attempt's worktree and branch without pushing.
- Advisory: `lint --run-checks <id>` executes the draft's acceptance check commands in the
  worktree and shows warnings without blocking publication.
- Left to CI: a `deps: true` command with unavailable dependencies. Declared Node dependencies
  are resolved from the worktree; missing-module or missing-command diagnostics also defer a command. It is never
  reported as passed. Other command failures block publication.

The preferred worktree location is a git-ignored state folder under the main checkout, letting
Node resolve its installed dependencies by walking up. Otherwise the configured worktrees root
is used. No packages are installed or linked. CI remains the final gate.

`--check` runs the same preflight, prints what would be pushed and removes the temporary branch
and worktree. On an existing attempt it checks a correction without changing the committed branch
or its receipt. Attempts are recorded in the project's state folder,
keyed by the canonical draft path. Retry that same path to resume the id, branch and pull request,
including after interruption or a failed PR creation. A corrected draft adds a normal commit to
the same branch. Committed attempts remain visible in NOT LANDED. Concurrent runs on one draft
and retries of merged pull requests are refused. `--json` prints the final attempt record and
sends progress to stderr. The record lists its tasks in `tasks`; `id` and `file` name the first.

When the target project sets `socrates.specPanelGate: true`, `orbit mint --from` also accepts
`--note <note.md>`, `--allow-degraded <reason>`, and `--skip-panel <reason>` (falling back to a
draft's `origin.note` when `--note` is omitted) and requires a passing `panel check --require-all
--require-rewrite` before cutting a worktree whenever minting `RS`, `AR`, `NF`, `EN`, two or more
drafts, or any `consequence: high` task. Verified or skipped gate provenance is stamped into the
attempt record and pull request body.

### Several drafts, another repository, another session's pull request

- **A repeated `--from`** lands several drafts as one pull request, each with its own id, on a branch
  named from the first draft's title. A draft names the run's n-th draft (counted from 1, in the order
  given) with `MINT-ID-<n>`, and its filename form with `mint-id-<n>`: in `depends_on` (for example
  `depends_on: [MINT-ID-1]`) or anywhere in its text. The command replaces each with the allocated id.
  A placeholder past the last draft, a draft that depends on itself and drafts that depend on each
  other in a cycle are refused before anything is cut. The checks run on every draft before the commit:
  one failing draft lands none of them.
- **`--repo <main checkout>`** lands in another adopted project. Everything the command reads comes
  from that target: its config, backlog folder, base branch, git hooks (they run on its commit and
  push), state folder (its `.orbit`) and yolo state; the session's own project contributes only the
  drafts, and the target's checks run without the session's `ORBIT_*` variables. The push and the pull
  request go ahead on the session's own push grant, with no prompt, whatever the target's yolo state.
  The landing is the target's: only where the target is in yolo does the command merge, or, under
  `landing.authority: lander`, pin the head and apply `ready-to-land`; elsewhere it stops at the open
  pull request and its last line says no merge was requested. It refuses a worktree or a folder inside
  a checkout (naming the main checkout), a repository that has not adopted Orbit, the installed copy
  of Orbit and a target not on the built-in backlog. `--repo` naming the session's own repository is
  the same as no `--repo`. The command prints paths, never a `cd` or `git -C` line: running one into
  the target would make the session hold its worktree (ops/agent_holds.mjs).
- **`--pr <n>`**, with or without `--repo`, repairs a mint pull request that this draft's attempt
  record does not know, as a session that did not start it. The branch is the pull request's head and
  each task keeps the id, status, created date and origin of its file; the files are replaced from the
  drafts, the checks run again and a new commit is pushed without force. With several task files,
  give each draft the `id` of the one it replaces. It refuses a merged or closed pull request, a head
  that is not a `chore/mint-*` branch, a diff holding anything but new task files under the backlog
  folder, and a branch that another attempt still running on this machine holds.


Run `orbit backlog <verb> [args]` from any directory inside an adopted project, for example
`orbit backlog new "Improve help"`, `orbit backlog ready <id> --json` or `orbit backlog lint`.
It reads the current checkout's `.orbit/config.json`, resolves `backlog.cli` relative to that checkout and runs
it from the checkout root, forwarding arguments, stdout, stderr and exit status. Linked worktrees use their own
config and backlog. A custom CLI receives the same arguments; when no CLI is configured, Orbit invokes its
built-in `ops/backlog_cli.mjs` (which still requires backlog configuration as described below).
Outside an adopted project the wrapper exits 2 and names `.orbit/config.json`.
`orbit help backlog` and `orbit backlog --help` describe the command without needing a project; help flags after
a verb are passed through to the project's CLI.

The CLI reads the current checkout's backlog. Shell `ORBIT_BACKLOG_*` overrides apply when `ORBIT_MAIN` is absent
or identifies the same Git repository (including linked worktrees). If it identifies another repository or no
longer exists, the CLI reads the current checkout's `.orbit/config.json` for the directory, CLI and operator.

`orbit backlog lint --run-checks [<id>]` also checks criterion strength before implementation: it runs each open
task's non-suite checks on the current checkout, or just the named task's checks. This opt-in command executes
the task's shell commands from the checkout root; it does not mark criteria or change task files. It skips
`suite-green` criteria and commands invoking `npm test`, `npm run test` or `orbit test`, including global options
and quoted executable names. A docs grep mentioning a suite command still runs. Each check has a
10-second default timeout, which also stops its child processes. Check output is suppressed; a command that exits with
its `expected_exit` (0 when omitted) prints `check already passes: <id> <AC>`. Review that warning: fix a weak
check or record in the task why it legitimately passes early, such as a docs grep for a line already present.
Warnings are advisory; `--strict` exits 1 when any check already passes. A timeout prints
`check timed out: <id> <AC>` and continues, without treating it as a pass. `--json` returns the warning strings
in `data`; structural lint errors still exit 1. Plain `lint` keeps its existing output and exit status and
executes no checks.

An optional `check.timeout_s` gives one focused criterion command an explicit budget: an integer from **1–900
seconds**, inclusive. Both `lint --run-checks` and the acceptance-evidence audit honor it, including when it is
shorter than their default. Omission preserves the defaults: **10 seconds for lint**, **120 seconds for the
audit**, or the audit caller's `--timeout` value. Declare a budget when a legitimate focused test command is
known to exceed that caller's default; for example, a measured seven-minute focused suite could use:

```yaml
check:
  command: node --test tests/focused.test.mjs
  expected_exit: 0
  timeout_s: 600
```

Lint rejects noninteger, nonnumeric, zero, negative and above-cap budgets before running checks. The audit
also validates each task's budgets before executing any of its commands; invalid input exits 2 without
publishing an audit. A valid budget does not turn a missing check into an executable one or change suite
classification. The audit still uses the full-suite job and required `ci-ok` aggregate as dependency evidence
instead of rerunning the full suite. A successful suite dependency does **not** make a timed-out focused
criterion pass: its evidence remains `timeout`, with a `not-accepted` task disposition. Each executed
criterion records its effective `timeout_s` alongside the result; revision and suite provenance remain in the
artifact. A timeout kills the check's owned process group. The audit's existing advisory exit policy remains
unchanged: criterion failures and timeouts produce warnings and records, while audit errors exit 2.

REFRESH also honors `check.timeout_s` when rechecking a closable task. It validates all of that task's
declared budgets before executing any of its criterion commands. An invalid budget or a timed-out recheck
drops the task from closure, reports the reason (including the budget on timeout), and leaves its status and
criterion marks unchanged. A timeout kills the check's owned process group, including descendants, and
cannot count as a successful expected exit. Interrupting REFRESH also stops its active bounded check's
group. Omission preserves REFRESH's existing unbounded execution;
there is no new default budget. Dropping a candidate keeps REFRESH's existing advisory exit policy.

The shared Ops helpers apply the same Git identity check to their explicit repository. A foreign snapshot's
base, backlog, operator, adapter, ideas and project identity are replaced together from that repository's
main-checkout config. Missing adoption leaves the helper defaults; malformed config reports an error.
Same-repository and unscoped overrides remain supported.

A project with no backlog system of its own can use Orbit's: one Markdown file per task under `backlog.dir`
(`<type>-<id>.md`, YAML front matter for the fields, the body for the summary; `status` is the lifecycle, so a closed
task stays at its path, and `archive/` is frozen history from older closes, holding task files directly or one
folder down, such as one folder per month), kept by
`ops/backlog_cli.mjs`. It answers the contract above (with `close_with`, `mark_with` and `unblock`) and adds
`new`, `status`, `ac`, `route`, `done`, `actuals`, `ledger`, `ready`, `lint`, `map` and `delivery-map`; its header documents the file format. A task routed to the
operator carries `route: { class, detail }`: `route <id> <class> --detail "<why>"` sets it, and owner the operator
and stream `needs_operator`, in one write, so no task is half-routed; `route <id> --undo` clears the field and leaves
owner and stream as they are; lint rejects a class outside product, ops and irreversible and an empty detail, and a
`needs_operator` task with no `route` (an older one) still lints clean. `new` and the mint command stamp each new
task with `origin`, who minted it: `origin: { by: agent, program, run, unit }` when it runs in a batch run's agent
(the launcher exports `CHAIN_RUN_ID` and `CHAIN_UNIT`), else `origin: { by: operator }`. `run` is the run id and
`unit` the unit the agent is on: the last `unit-start` its session logged, since an agent that continued is past the
unit it was launched for, and `CHAIN_UNIT` before it has logged one; `program` is there only when the run belongs to
a program. A task minted from a seedling carries `origin: { by: operator, via: seedling, note: <path>, session: <id> }`:
`note` is the source idea note path, written home-relative as `~/…` when under the home folder and kept absolute
otherwise; `session` is its launcher's recorded `Session` header, omitted when missing,
blank or `pending` (never the `Launch` id). The minting session reads the current note, copies the decision lines
that bear on each task verbatim from its Decisions section into the task body, and uses them with verified facts
as the source for criteria and specs. The seedling can mint directly in its backlog worktree, or pass its note
through `wt mint`; both preserve this provenance. Editing an existing task preserves its original origin.
Lint requires a nonempty note path for `via: seedling` and a nonempty, non-pending string when session is present;
it does not require the external note to exist on the machine running lint. Note and session are seedling-only
fields on an operator origin. Einstein qualification mints `origin: { by: agent, via: einstein, note: <PROPOSALS.md path, home-relative as ~/…>, run: <Einstein run id> }`;
this agent origin requires the source note and run, and has no batch unit or program. It identifies the
investigation separately from implementation agents’ found work. An agent the drain loop dispatched
(`orbit drain`, [DRAIN.md](DRAIN.md)) mints `origin: { by: agent, via: drain, drain: <drain id> }`: the loop exports
`ORBIT_DRAIN_ID`, the stamp folds the task into that drain's scope once it is on the base, and it has no run, unit
or program (inside a batch run the unit's origin wins). Lint refuses a drain origin without a valid drain id. A task
the operator minted from a Morse mint proposal (MINT's interview opened on it, [MORSE.md](MORSE.md) "Mint proposals")
carries `origin: { by: agent, via: morse, session: <proposing session>, proposal: <proposal id> }`: the interview
passes it in `ORBIT_MINT_ORIGIN`, and the mint command refuses any other shape there; lint requires both ids. Lint refuses another `by`, an agent's origin without a run id or, for a batch origin, a whole-number unit, and a field the
`by` does not take; a task minted before the field has none and still lints clean. `done` in a batch run's agent
also writes `actuals`, what the unit cost, took and came to, from the run log and its program's: `actuals: { run, unit,
model, harness, reason, pr, cost_usd, cycle_minutes, ci_attempts, first_pass, outcome, refusals }`, on one line.
`model` is the agent's launch model; `harness` the one that ran it, the launch line's `provider` (a Codex launch logs
one) else the plan snapshot's `engine.provider`; `reason` the planner's recorded routing reason, the plan snapshot's
`engine.reason`, which no plan schema carries yet, so it stays absent until one does; `pr` the unit's pull
request; `cost_usd` the unit's own cost (its session's cumulative `unit-end` figure less the previous one);
`cycle_minutes` from `unit-start` to `unit-end`, or to the close when the unit has not ended (the ledger's
`cycle_source: unit`; a dispatched session's close records none, and the ledger measures it, below); `ci_attempts` the
`unit-end`'s count of CI runs; `first_pass` false when a CI round failed (more than one attempt, or a `test-failure`
the program logged for the unit) and true when the first round landed (one attempt, or the program's
`unit-accepted` with `ci: success`); `outcome` what the unit came to, `skipped` (the program's `unit-skipped`),
`accepted` (the program's `unit-accepted`, or a `unit-end` naming its merge commit), `routed` (the `unit-end` handed a
task to the operator, or the program's `health` line routed the run's ending at this unit) or `executed` (ended, and
nothing more); `refusals` the program's `coordinator-refused` lines at this unit, and `intake_rejections` its
`intake-decision: rejected` lines for the tasks the unit minted, each a count (0 included) whenever the program's
log is on the closing machine. The gate counts `refusals` only and reports `intake_rejections` beside it. The
four routing fields and their sources come from docs/research/routing-evidence.md, "Routing ledger". A field the
logs cannot give is left out: absent means unknown, never zero, and a block written before a field existed is read as
it is. An agent closes its task before its `unit-end`, so that close knows the run, unit, model and cycle so far; the
program's boundary session fills in the rest when it accepts the unit, with `done <id> --run <run> --unit <n>` (no
`CHAIN_*` needed), which merges into the block of the same run and unit and replaces one of another. A close
outside a batch run records the calling or headless-dispatched session as `{ session, harness, model?, cost_usd?,
usage? }`, with known token counters in `usage`. Cost and usage subtract blocks already recorded for that
session on other tasks visible in this checkout; missing or negative counters remain unknown. An interactive
close of another or unknown headless worker's task writes no new actuals and retains any existing block;
see [dispatched task actuals](../backlog/README.md) for refresh and worktree limits. Claude cost
uses BATCH's transcript price estimate; Codex dollar cost remains absent. Lint requires either a run id and a
whole-number unit, or a session UUID and its harness, and refuses fields of the wrong type or not listed. A task
without actuals still lints clean.

`ops/backlog_cli.mjs ready <id> [--json]` exits 0 when criteria are ready to dispatch, 1 otherwise.
Its verdict is computed from kind, criteria, `backlog.requireSpec` and the `spec` block (docs/TEMPLATES.md, "The typed spec block"),
never stored. JSON gives `{ ok: true, data: { ready, unknown, reasons, warnings } }`; each reason and warning has `code`,
`detail` and an optional `criterion`, and a warning (also on stderr in text) never holds a task back. `spec_missing` is a reason when
`backlog.requireSpec` is true, and a warning otherwise. It checks nonempty criteria, a known
kind, required tags covered by non-blank checks, exact template placeholder defaults, blank checks and integer
expected exits from 0 to 255. A criterion without a check can remain manual if it covers no required tag.
It does not reject shell redirections or arbitrary angle brackets. It does not prove a check's semantic adequacy,
or judge ownership and dependencies; those still belong to review and the hand-out rule. Draft lint and kind
retrofits remain permissive. BATCH and PROGRAM drop not-ready built-in tasks. Custom adapter rows keep their
existing contract and receive a readiness-unknown warning rather than a readiness drop.

`ops/backlog_cli.mjs actuals` reports every currently closed task (DONE or WONTFIX) in a table;
`--json` gives `{ ok: true, data: [...] }`. Each row pairs the task's `actuals` with `points_mint` and
`points_close`, `criteria: { added, removed, reworded }`, `depends_on: { added, removed }`, `days_open` and
`reopen_count`. Criteria match by their IDs: added and removed entries have `id` and `text`, reworded entries
have `id`, `before` and `after`; changing checks, covers or done marks alone is not rewording. Dependencies compare
as sets, so reordering is not a change. The earliest committed task revision reachable from HEAD is mint; the
task at HEAD, when closed, supplies the final points and scope. Both the open and archive paths are read, including
repeated close/reopen moves. Lifecycle transitions follow HEAD's first-parent history: a merge records the state
accepted on that lineage, and independent scope edits on sibling branches cannot invent reopenings. Changes
within a merged branch still contribute to mint and final scope, but intermediate lifecycle transitions only on
that branch do not count. `mint_commit`, `close_commit`, `minted_at` and `closed_at` identify the history: close is
the last first-parent transition into a closed status (the merge commit when a merge closes it), so a later
actuals update does not change its date. `days_open` is elapsed time from
mint to that close, including any intervening closed interval, rounded to two decimal days; `reopen_count` counts
committed closed-to-open transitions. Uncommitted scope changes do not affect the comparison. Current task metadata
(`id`, `title`, `status`, `kind`, `origin`, `actuals`) travels beside it; missing origin or actuals is null.
History and blob queries are shared across the selected tasks for one report invocation, with each blob parsed
once and no persistent cache. The shared walk preserves each task's own path-specific merge simplification and
first-parent lifecycle; adding tasks does not add Git subprocesses. The reader buffers each Git response in memory
(up to 64 MiB). Missing committed history or a shallow clone leaves mint and lifecycle comparisons unknown
(`null`, with `history_complete: false`), rather than treating the visible history as a complete estimate.

`ops/backlog_cli.mjs ledger` prints the **routing ledger** (docs/research/routing-evidence.md, "Routing ledger"):
one row per closed task with an `actuals` block, the task's `kind`, points at mint, `type` and `origin.by` joined
to its actuals (`harness`, `model`, `reason`, `outcome`, `first_pass`, `ci_attempts`, `refusals`, `cycle_minutes`,
`cost_usd`) and to the run log's `unit-end` figures when the run's folder is under this checkout's `.orbit/chain`
(the unit's own `usage`, the four token buckets, and `throttled`, each the session-cumulative figure less the
previous `unit-end`'s); off the machine that ran the unit they are `null`. `cycle_minutes` has two sources, which
`cycle_source` names: `unit`, a BATCH unit's own figure from its actuals (`unit-start` to `unit-end`), and `landed`,
for a close that recorded a `session` and no cycle (an Ops or headless dispatch), the whole minutes from the first
timestamp in that session's transcript on this machine (Claude: the folders closure reads, or a projects folder named
for the task's worktree; Codex: its rollout) to the committer date of the newest first-parent commit that added the
task's archive file, the merge or squash commit of the pull request that closed it. A missing transcript, an archive
move not yet committed or a start after the landing leaves both null. For dispatched actuals with a `session`
and neither recorded `pr` nor `outcome`, that same commit supplies the PR number from a subject beginning
`Merge pull request #<n> from ...` or ending `(#<n>)`, and leaves `outcome` unknown until objective evidence is recorded. `outcome_source` is `landed`
for these derived values, `unit` for recorded values, or null when neither is known. Plain commits without a PR
number and uncommitted archive moves leave PR and outcome null. Recorded BATCH values are never overwritten.
The default command is offline. Missing evidence is null, never zero; a row without a recorded `harness` reads
its model's registry row (chain/harnesses.mjs) and says so (`harness_inferred`). The table groups rows by harness and model; `--json` gives `{ ok: true, data: [...] }`;
`--since YYYY-MM-DD` keeps the runs dated on or after that day (the run id's leading date). The ledger is derived
from the committed task files and this machine's run logs on each call and is never a file of its own: nothing
writes it, and it reads no other project.

`orbit router report` joins the [launch log](ROUTER.md#launch-telemetry-and-report) to cached routing-ledger rows
by task. Its seven-day and all-time rollups expose shares, first-pass, rework and recorded cost per task. The report
states the ledger cache's age; `--fresh` waits for a new walk. Missing usage stays null.

**Objective trial outcomes.** The ledger reads `<state>/dispatch/outcomes.jsonl` (the main checkout's `.orbit`,
or `$ORBIT_STATE_DIR`), recorded by a trial collector independent of the author. See the
[complete schema and procedure](research/dispatched-refusal-evidence.md#recording-and-reading-evidence).
Acceptance requires a successful final-head `ci-ok`, independent reruns of every task acceptance command with its
expected exit, and a completed 14-day linked-defect window. Failed checks or in-window defects refuse a unit once.
Missing or incomplete evidence stays unknown, including merged work with green CI alone. A malformed JSONL file
fails the read; a malformed task snapshot stays unknown. No collector is launched by the ledger.
Later tasks can carry `defects: [{ task, pr, head, observed_at, evidence }]` in frontmatter; lint validates this
explicit causal link, and the ledger reports in-window and late defect task IDs separately in `objective_outcome`.
Every gate report states the limits of tests and missing defect reports.

**The optional operator review seat.** `orbit review <pr> accept|refuse [--reason <text>]` appends
`{ pr, head, merged, seat, session, decision, reason, ts }` to `<state>/dispatch/reviews.jsonl`.
A refusal can be recorded at any time; acceptance needs a merged pull request. Run it from your own terminal:
the command refuses inside an agent session. These annotations appear under `operator_review` in JSON and `REVIEW`
in the ledger table, with separate totals in the gate. They never supply objective acceptance or refusal evidence.
`refusal_source` is `program`, `objective`, or null. Old review logs remain readable without changing gate results.

Add `--ci` (also with `--gate`) to read GitHub through `gh` for rows with a derived PR and no recorded CI fields.
`ci_attempts` counts executed attempts of the PR's `test` workflow (`pull_request` event), across pushes and reruns,
through the first successful `ci-ok`; `first_pass` says whether that was the first executed attempt. Billing or
spending-limit blocks with no executed steps and cancelled attempts do not count. No successful `ci-ok`, missing
history or unavailable GitHub access leaves these fields unknown. Reads are shared per PR, newest first, with
all-attempt jobs fetched together: at most 256 `gh` calls, ten pages of 100 records per collection and 15 seconds
per call. A failed read or exhausted limit prints one warning and keeps incomplete rows unknown (exit 0);
already completed PR evidence remains usable. Omit `--ci` to avoid network reads and keep CI fields as recorded.
The same per-PR read is `orbit chain ci-rounds --pr <n> [--json]` (exit 0 measured, 1 unknown with the reason), which a
BATCH unit's `unit-end` and program acceptance record, so unit and dispatched rows share this definition; a queued PR
not yet merged is measured through now. Recorded unit rows below PR 727 keep the older branch-wide count (every
non-cancelled run on the branch, any workflow); rows from 727 up were recomputed with
`node ops/backlog_ci_reconcile.mjs --since-pr <n> [--write]`, which exits 1 on a mismatch and 2 when GitHub is unavailable.

`ops/backlog_cli.mjs ledger --gate <harness>/<model>` reports the **evaluation gate** of
docs/research/routing-evidence.md ("Evaluation gate", stage 2) over the ledger: the candidate's unit and
accepted-unit counts, first-pass share, refusal rate, median cycle minutes and median `ci_attempts` against the
incumbent's on the same kinds (`--incumbent <harness>/<model>`, else the other harness and model with the most rows
on those kinds), the sample size beside every rate, a per-kind first-pass breakdown, and the verdict:
`insufficient` below the note's minimum sample (five accepted units; the roster review needs twenty) or where a
side is unknown; a recorded objective refusal fails even before the minimum sample, else `pass` or `fail` against its thresholds (no refusal; first-pass share and the `ci_attempts`
median not worse than the incumbent's by one unit in five; the cycle-minutes median within 1.5×). The thresholds
live in the research note and are read from there into `ops/backlog_ledger.mjs`; the gate computes and never
decides, and writes nothing to any roster. Cycle comparisons use `unit` on both sides when both have unit cycles;
otherwise they use `landed` on both sides, because dispatched work has no unit cycle. The check names that source
and never mixes medians from different sources. Unknown refusal counts still make the gate insufficient.

Filter with `--kind feature` (an exact kind) or `--origin agent` / `--origin operator`; `--origin program:<id>`,
`--origin run:<id>`, `--origin unit:<n>`, `--origin drain:<id>`, `--origin via:seedling`, `--origin via:einstein` and `--origin via:drain` match those origin fields. `list --json --origin` uses the same filter for open tasks. Filters combine, and tasks without origin
match no origin filter. `history_complete` is false for uncommitted tasks or shallow repositories; mint, changes,
elapsed days and reopen count then remain null rather than implying a zero estimate or no changes. Final points
can still be shown when a committed closed revision is visible, but close date is unknown in a shallow repository.
The table uses `?` for unknown data. The command writes nothing and needs no run logs on this machine.

**Waiting for an event.** Keep ordinary prerequisites in `depends_on`. To hold a built-in
task for another event, add an optional `waits_for` list to its front matter. For example:

```yaml
status: TODO
waits_for:
  - { kind: pr, repo: example/project, ref: 42 }
  - { kind: date, ref: '2027-01-15' }
```

| Kind | What resolves the wait |
| --- | --- |
| `pr` | GitHub reports the numbered pull request merged. |
| `ci-run` | GitHub reports the numbered Actions run completed successfully. |
| `task` | The task ID in `ref` has status DONE, including in the archive. A future task may be named before it exists. |
| `date` | The UTC calendar date reaches the ISO date in `ref` (YYYY-MM-DD). |
| `operator` | The operator removes this entry after completing the action described by `ref`. |

PR and CI references take a positive number and an optional `repo: owner/name` (default: this
checkout's GitHub repository). Reads use `gh` with the reader's credentials. A missing task, unreadable
GitHub answer or malformed entry keeps the task waiting. Every entry must resolve. For a typed TODO or
BLOCKED task, `list` and `show` report the effective status, the file's `stored_status`, and the
unresolved labels in `pending_waits`. Once clear, the usual dependency, owner and in-flight checks
still apply. Leave `waits_for: []` when clearing the last operator wait on a stored BLOCKED row,
or change its stored status to TODO. Omitting the field preserves the existing status rules.

Lint refuses a dependency-only BLOCKED row created on or after 2026-12-02 and warns for older rows.
Use TODO with `depends_on` for that case. A free-text reason that also names another event can be
converted to a typed wait when its resolution is known.

A criterion may carry
`done: true`, the mark BACKLOG shows as ✓: `ac <id> <AC-id>` sets it and `ac <id> <AC-id> --undo` clears it,
changing nothing else in the file; an unknown task or criterion id is an error, and lint rejects a `done` that is
not a boolean. The command runs in the checkout it is given, so a dispatched agent marks in its own worktree and the
marks travel on the task's branch; BACKLOG reads them there while the task is in flight. `map` prints the blocker map
(docs/OPS-MENU.md, "The blocker map"): a banner per cycle, then a table of every open task other open tasks wait on
by quadrant (major or minor impact, easy or hard to clear), each with its kind, impact (the points waiting on it,
directly or transitively) and whether it can start, then a top-down flow of where each sits in the work. `map
--json` gives the graph facts every view of the map is drawn from, as `{ ok, data: { blockers, edges, cycles } }`:
`blockers` the ranked rows (`id`, `title`, `status`, `owner`, `points`, `kind`, `effort`, `source`, `impact`,
`major`, `quadrant` one of major-easy, major-hard, minor-easy, minor-hard or cycle, `state` ready (TODO, every
dependency done), blocked (BLOCKED or DEFERRED, or an unmet dependency), flight (IN_PROGRESS or IN_REVIEW) or cycle,
`waits_on`, the unmet dependencies, optional `pending_waits` for typed waits, `blocked_reason` and `flight`, the started status in words); `edges` every `[blocker, waiter]` pair between open tasks; `cycles`
each group of tasks that wait on each other in a ring, which none of them can start, so they rank in the cycle
bucket and count toward no other blocker's impact. `map --mermaid` prints the same as a Mermaid flowchart. `delivery-map <id>` prints an initiative's delivery map on demand
(ops/delivery_map.mjs): the member tasks its file names, every id in its `depends_on` and every task file its body
links to, each with the id, title, status, points and `depends_on` read from the member's own file in the backlog
directory or its `archive/` (either level), then a tally by status; `--json` gives `{ ok, data: { id, title, status, members, missing,
counts } }`, each member with `via` (`depends_on`, `link` or both), `archived` and `file`. An unknown initiative exits 2;
a member found in neither folder is listed under `missing` and shown as such. Status is read, never written: a plan
document keeps a link to the initiative's file and this command, not a table of member states, so closing a member
edits only that member's file (backlog/README.md, "delivery-map"). A task's optional `unblock` front-matter field sets its kind and effort; lint
rejects an unknown one. Without it, a resolve_intent stream or a title starting "Decide" is decision/hard, owner the
operator is signoff/easy, BLOCKED with no unmet dependency is external/hard, and anything else is build, easy at 2
points or fewer and hard above.

Its task ids start with a work type code instead of a bare `T`, one table (`TYPES` in `ops/backlog_cli.mjs`) for the
whole repository: `AR` architecture, `DB` data or schema, `BF` bug fix or remediation, `NF` new feature
(greenfield), `EN` enhancement to an existing feature, `CH` chore, tooling or CI, `DO` docs, `RS` research,
decision or spike, and `T` untyped, which every older id is and stays. An id is `<CODE>-` and 12 upper-case
letters or digits, its file `<code>-<12>.md`; every place in Orbit that matches an id (the chain plan check and run
log, the pre-flight's worktree ids, the stranded-task scan, the dispatch branch `feat/bf-<id>-<slug>`, the shell
layer) takes the same pattern. An id never changes, so the optional `type` field holds the code too, can be
corrected later (`type <id> <CODE>`) and wins; a row without it gets its id's prefix. `new --type <CODE>` mints
`<CODE>-…` with the field set, `list` shows the code as a column and `list --type BF,NF` filters on it, and lint
rejects an unknown code in the field or the id. MINT asks for the type before it mints when the project mints with
`backlog_mint.mjs` (`--type <CODE>`; `--types` lists the codes).

Since the kind templates, each open task with criteria must name its `kind`, one of Orbit's task-kind templates
(`templates/kinds/`; docs/TEMPLATES.md), and each
criterion says with `covers` which of the kind's required tags it proves. Lint enforces them: an open task with
criteria must name a known kind, every tag the kind requires must be covered by a criterion with a check, and a
`covers` tag the kind lacks is an error. A task with no criteria yet lints clean. A task written before the templates
is retrofitted with `kind <id> <kind>`, and `kind --untagged` lists the open tasks that need it (docs/TEMPLATES.md,
"How it is enforced"). `orbit update` (also `--check`) reports a read-only `backlog` step for each registered project
using the built-in backlog. It warns with the count of open tasks that fail the kind lint, without stopping the
update or changing the project's files. In that project, run `backlog_cli.mjs kind --untagged`, then
`backlog_cli.mjs kind <id> <kind>` for each task, using the CLI named by `backlog.cli`. Review the appended criteria
and run `backlog_cli.mjs lint` to find any remaining errors, such as a `covers` tag from another kind.
`kind` passes through on the row
and `covers` on each criterion. `ops/backlog_mint.mjs` and `ops/backlog_mint_brief.mjs` are the matching mint
and mintBrief commands, and `ops/backlog_refresh.mjs` the generic refresh command any project on the built-in
backlog can point `commands.refresh` at (`--summary` for `commands.refreshSummary`): it offers closable
(IN_REVIEW, every criterion done) and unblockable (BLOCKED, every dependency DONE) rows, lists the rows it
can't judge by reason, and lands the picked ones as one backlog-only close-out PR from
`chore/refresh-<YYYY-MM-DD>` (docs/OPS-MENU.md, "REFRESH on the built-in backlog"). A project with its own
refresh command keeps it. Orbit's own config uses them:

```json
"backlog": { "dir": "backlog", "cli": "ops/backlog_cli.mjs", "operator": "operator" },
"commands": {
  "mint": "node ops/backlog_mint.mjs", "mintBrief": "node ops/backlog_mint_brief.mjs",
  "refresh": "node ops/backlog_refresh.mjs", "refreshSummary": "node ops/backlog_refresh.mjs --summary"
}
```

Another project points at the installed Orbit instead: `backlog.cli` names a two-line shim in its own tree
(`exec node ~/orbit/ops/backlog_cli.mjs "$@"`, naming the installed copy: the Ops views run the CLI with no
Orbit variables set), and the commands, which run with `ORBIT_OPS` set, are
`node "$ORBIT_OPS/backlog_mint.mjs"`, `node "$ORBIT_OPS/backlog_mint_brief.mjs"` and
`node "$ORBIT_OPS/backlog_refresh.mjs"` (with `--summary` for refreshSummary).

## Commands

Each is a shell command string, run in the project's main checkout with Orbit's arguments appended. A row whose
command is missing says so instead of running. `ORBIT_OPS` names Orbit's `ops/` folder while one runs, so a project's
own picker can source the shared helpers there: `fzf_style.sh` (`ops_fzf`, the Ops picker style) and `progress.sh`
(`ops_phase`, `ops_count`, `ops_spin`, `ops_result`), both readable by bash 3.2 as well as zsh.

| Command | Called with | Prints |
|---|---|---|
| `commands.newWorktree` | `<path> -b <branch> <base>`, or `<path> <existing branch>` (sometimes `--no-track` first); environment `ORBIT_WORKTREE_INSTALL=lean` and `ORBIT_WORKTREE_PURPOSE` on every run | Default `git worktree add`. A project that links env files or git hooks into new worktrees names its own. The install hint: each new worktree's full install is hundreds of thousands of file events (docs/OPS-MENU.md, WORKTREES), so `ORBIT_WORKTREE_INSTALL=lean` asks the command to install only what the worktree needs from its package manager's shared store, and `ORBIT_WORKTREE_PURPOSE` says who cut it: `wt`, `dispatch`, `resume` (a stranded task resumed) or `program` (program planning). Treat a value you do not know as `wt`. Orbit never symlinks `node_modules` into a worktree, and a hint never should either: a shared `node_modules` breaks every worktree when one installs. |
| `commands.mint` | `--root <worktrees> <title>` | Mints a backlog task in its own worktree; prints `{ "id", "branch", "worktree" }` as JSON. Its environment carries the same install hint with `ORBIT_WORKTREE_PURPOSE=mint`, for a mint command that cuts its worktree through the project's newWorktree script (a brainstorm's backlog worktree gets `brainstorm`). |
| `commands.mintBrief` | `<id> <branch> <worktree> <title> [description]` | The minting session's brief. |
| `commands.taskBrief` | backlog rows on stdin; `<id> <claude\|codex> <main> [branch] [worktree] [fresh] [inside]`, or `<id> --branch <main>` | A dispatched task's brief, or the branch name for its new worktree. Default: Orbit's generic `ops/task_brief.mjs`. |
| `commands.batchPlanBrief` | `--workspace <main>`, then `<branch> <worktree>` | Deprecated standalone planner setting. Accepted for compatibility with project integrations; Ops no longer invokes it. |
| `commands.programBrief` | `--workspace <main>`, then `<branch> <worktree> [--program <id>]` | Optional override for the program branch/worktree and planning brief. With `chain.plans`, Ops → PROGRAMS → New program uses Orbit's own `chain/program_brief.mjs` when this command is absent. No project wrapper or extra command setting is required. |
| `commands.refresh` | nothing | The REFRESH row: closes or unblocks stale backlog rows. |
| `commands.refreshSummary` | nothing | REFRESH's pane text. |
| `commands.mergeStatus` | `--pane --width=N --row-file F`, or nothing | The MERGE QUEUE pane, and its advisory `<level> <short>` written to F (docs/OPS-MENU.md, MERGE QUEUE). |
| `commands.land` | `<pr number>`; environment `ORBIT_LAND_PR`, `ORBIT_LAND_HEAD` (the pushed head SHA), `ORBIT_LAND_BASE`, `ORBIT_LAND_BRANCH` and `ORBIT_LAND_REPO` (`owner/name`) | Lands a pull request that a host command (Seedling, `orbit mint`, `orbit pm mint`) published, in place of Orbit's `gh pr merge`, for a project that lands through its own gate (a merge coordinator, a queue it drives). Read only under yolo with `landing.authority: agents`; a lander still takes `ready-to-land`. Exit 0 once the pull request is merged or queued: the landing reads as queued and Ops follows the pull request until it merges. Any other exit leaves the pull request open and the landing shows as NOT LANDED, with the command's last 20 lines of output in its log. Default: Orbit's own `gh pr merge` (queued with `--auto` where the base has required checks). |

## Checking it

```bash
orbit config check            # validates the config of the repository you are in
orbit config get base         # one resolved value
orbit config env              # what the Ops layer sees
```

Programs live at `<chain.plans>/<program>/PROGRAM.md`; no `chain.programs` key is needed.
See [PROGRAM.md](PROGRAM.md) for `orbit chain program check|init|status|next|log|rebase|stop`.


Program found work may include optional `blocks: [{task, ac, evidence}]` and `critical: true` fields.
A blocking claim names a known task and its known acceptance criterion, a non-empty AC command or file:line,
and requires the target's `depends_on` edge to the found task. Lint refuses missing/unknown claim facts and a
non-boolean critical flag. `show` and `list --json` expose both fields (legacy tasks read as `[]` and `false`).
Program boundaries verify claims independently before admission; critical work is routed as ops and deferred.
See [PROGRAM.md (retired)](PROGRAM.md).

## Design map

`designMap.routing` optionally replaces individual kind, type or flow routes from Orbit's default table.
Keys use `kind:<kind>` (lowercase), `type:<TYPE>` (uppercase), or `flow:brainstorm`, `flow:mint`,
`flow:program`, `flow:einstein`. For example:

```json
{
  "designMap": {
    "routing": {
      "kind:feature": { "required": ["security"], "onTag": ["performance"] },
      "type:DB": { "required": ["data-and-storage", "performance"], "onTag": ["concurrency"] }
    }
  }
}
```

Each value replaces the whole route for that key; omitted `required` or `onTag` arrays are empty.
An empty object or two empty arrays clear a route. Other keys retain their defaults. Every domain must be
one of the [design-map taxonomy values](DESIGN-MAP.md); `orbit config check` rejects unknown nested
fields, while runtime loading ignores them with the update warning described above.
Matching routes merge in kind, type, flow order, with duplicates removed. `required` names the default search
domains; `onTag` suggests extra domains when tags or scope name them. Explicit canonical domain tags can add
scope beyond the defaults. This stage names domains in the brief pointer; it adds no mandatory consultation.
See [routing defaults](DESIGN-MAP.md) for the table and optional research/docs behavior.
Filter CLI results with `orbit design-map search <terms> --domain security --domain performance` (either domain),
also with `--map`, `--hybrid`, `--rerank` and `--json`. Filtering follows full-corpus fusion and precedes reranking
and the result limit. Orbit's own config deliberately omits `designMap.routing`: installed copies predating
this key reject it, so projects should update Orbit before setting an override.

`designMap.dir` names a local knowledge map; it defaults to `.orbit/design-map` in the main checkout.
Relative paths resolve from the main checkout; absolute and `~/` paths are accepted.
`designMap.log` optionally names a local JSONL query log for the MCP server; it is off when unset.
Its paths resolve the same way as `dir`. The log records calls, parameters, top-ten candidate ranks and
scores, latency and a server-session ID; see [Design maps](DESIGN-MAP.md).
Rerun `orbit design-map setup` after changing it to refresh both client registrations.
`designMap.sections` is a boolean, **off by default**. Set it to `true` to add up to two complete source
segments alongside the MCP `search` card previews; `get` still reads the full cards on request. The first text
block (the card JSON) is unchanged. Extra text blocks identify each section's map, book, file and inclusive line
range. The server searches each selected map's `segments.json` independently with the identical query, using
local BM25 over whole source text, without a score cutoff. It excludes recognized front/back matter and reads
only that map's `sources/` folder; it ignores the manifest's external `sources` path. With `source: all`, the two
slots interleave the maps by rank. A card domain filter does not filter the independent source index, which has
no domains. Sections retain their complete segment bounds; ones that exceed the response byte budget are
omitted with a reason. Missing/unreadable sources, invalid manifests and no matches leave the cards available
with a one-line reason per affected map. The server retains the source index for its lifetime; restart it after
source edits (selected changed sources are refused until then).

The study measured about **+4,300 input tokens per lookup (+41%)**, not billed cost; actual production segment
sizes vary. With `designMap.log` enabled, each MCP search row includes `sections_chars` (Unicode characters in
the added section text, including its citation header) and `sections_estimated_tokens` (`ceil(sections_chars / 4)`).
Both are zero when no sections are added, including when the setting is off; notices are excluded. Disable by
setting `designMap.sections` to `false` or removing it. CLI search is unchanged.

`designMap.requirePrRecord` is a boolean, **off by default**. Set it to `true` in a project whose CI lints the
pull request body's `## Design map` record. The rule-bypass guard then lints the body of a `gh pr create` or
`gh pr edit` it can read, with the lint CI runs, and refuses a failing record before it is published
([Design maps](DESIGN-MAP.md)). Unset or `false`, the guard reads no body.

`designMap.embed` optionally configures local embeddings:

```json
"designMap": {
  "dir": "knowledge/design-map",
  "embed": {
    "model": "intfloat/e5-base-v2",
    "command": "/path/to/venv/bin/python /path/to/orbit/ops/design_map_embed.py"
  }
}
```

`model` and `command` are optional nonempty strings. `queryPrefix` and `passagePrefix`
are optional strings (empty allowed, NUL forbidden); their whitespace is significant.
They are prepended to query and entry text respectively before sending it to the command.
For `intfloat/e5-base-v2`, their defaults are `"query: "` and `"passage: "`; other models default to empty prefixes.
An explicit prefix, including an empty string, overrides that model default, even with `embed --model`.
Hybrid search derives implicit prefixes from the saved model, preserving existing unprefixed indexes.
A saved prefix mismatch warns and falls back to BM25 until the map is re-embedded. The default model is `intfloat/e5-base-v2`;
the default command is `python3` followed by the quoted absolute path to Orbit's `ops/design_map_embed.py`.
That adapter requires Sentence Transformers and pre-cached model files; it runs on CPU with local-only loading,
no network and no key. Package/model setup is explicit, never automatic. `embed --model`/`--command` override
these values. `search --hybrid` uses the saved model and the configured command (`--command` can override it);
a command identity mismatch requires restoring that command or re-embedding. Commands execute in the project's
main checkout, accept `{model,text}` JSON lines on stdin and emit `{vector}` JSON lines in the same order.
Quote paths containing spaces in a custom command. Normal search remains BM25 and needs no embedding setup.
See [Design maps](DESIGN-MAP.md) for the entry schema and lint, search and rendering commands.

`designMap.rerank` optionally configures the cross-encoder used by `search --hybrid --rerank`:

```json
{
  "designMap": {
    "rerank": {
      "model": "cross-encoder/ms-marco-MiniLM-L-6-v2",
      "command": "/path/to/venv/bin/python /path/to/orbit/ops/design_map_rerank.py",
      "k": 50
    }
  }
}
```

`model` and `command` are nonempty strings without NUL; `k` is a positive integer, default 50.
The default command uses `python3` and the quoted absolute adapter path. Override these with
`--rerank-model`, `--rerank-command` and `--rerank-k`; all require `--rerank`, which requires `--hybrid`.
`jev` is an optional boolean, default `false`: `true` has every reranked design-map search (CLI `--hybrid --rerank`,
MCP `search`) scored by Jev 1.14 through TypeSafe directly with the key in `TYPESAFE_API_KEY` (or the backend `gates.rerank`
names, [GATES.md](GATES.md)), falling back to this
cross-encoder's order whenever Jev cannot answer; the project map is never sent. Only the design-map query and the
window's candidate passages leave the machine. See [Jev reranking](DESIGN-MAP.md) for what is sent,
the fallback and the evidence. Orbit's own config sets it.
Configuration alone does not enable reranking for a plain CLI search. Brief search pointers include
`--rerank` with current embeddings. MCP enables resident reranking from its separate trusted runtime
manifest and ignores project rerank commands; see [the confined runtime setup](DESIGN-MAP.md). The command accepts a JSON line `{model,query,texts}`
and returns `{scores}` with one finite number per text, in input order. Texts are the same entry fields as
embeddings, without embedding-model prefixes. The bundled adapter loads only cached weights on CPU,
with remote code disabled, and supports repeated lines while keeping one model loaded. Custom commands
are trusted operator configuration. Failure (including absent weights, command failure, malformed or
incomplete scores) warns once per reranker instance and preserves the fused order.

## Speech pronunciation

`speech.pronunciationFile` is an optional project-relative JSON path, default
`.orbit/pronunciation.json`. `loadProject` validates its schema and containment
(including symlinks). A missing file uses the neutral listening defaults; malformed
or escaping files report an actionable error naming the key. The file shape is
`{ "version": 1, "entries": [{ "term": "SQL", "say": "ess cue ell" }] }`.
Project terms override identical defaults in `templates/aristotle/pronunciation.json`.
Replacements are literal, once, longest first and at token boundaries; no regex
execution. See [Aristotle voice](ARISTOTLE-VOICE.md) for limits and optional setup.

## Shared backlog state

`orbit backlog-state snapshot|watch|status|rebuild [--json] [--task ID] [--fresh]` exposes disposable,
local observations to any harness. `watch --json` streams complete generations. `status` includes the collector
PID/start identity and generation token, source verification times, watcher errors, parse/read counts and
subscriber count. `rebuild` rereads the sources. The observer performs no model calls or network synchronization.

Task files and Git remain authority. Landed records come from the locally observed `origin/<base>` commit.
Local edits are separate observations, including `completed-unlanded`, `unlanded-new` and `local-deletion`.
Concurrent worktrees keep separate criterion marks. Local completion never satisfies a dependency on the
launch base. Checkout-scoped `orbit backlog` commands retain their existing meaning; dispatch still fetches,
checks readiness and verifies current ownership from source. Use shared snapshots for orientation, never as
permission to launch, merge or remove a worktree.

Snapshots carry schema version, repository identity (canonical Git common directory), generation, observed
base SHA and per-source provenance. `changedAt` records content change, `verifiedAt` records source checks,
and `publishedAt` records publication; a cached response does not advance these timestamps. Parse/read errors
retain last-good records as stale. Unknown data does not become a healthy empty backlog. Remote freshness
continues to depend on existing Git fetches.

The built-in observer targets two-second edit visibility after initial indexing, debounces events for 100 ms,
and reconciles metadata every 30 seconds. Unchanged reconciliation does not read task content or parse YAML.
Filesystem work is bounded to eight outstanding operations; external adapter queries are limited to two.
Custom adapters retain their command contract and have on-demand freshness, without the built-in event target.
`--fresh` requires successful source verification within five seconds, and its client waits up to ten for the reply, since the request queues behind the observer's other work; cold indexing allows 25 seconds.
Overload or unavailable sources cause refusal, with the last snapshot remaining explicitly stale.

The per-user observer runs outside repositories, owns a private local socket and uses SQLite's rollback journal.
It exits after 60 seconds without subscribers or requests. The derived database is under
`~/.cache/orbit/backlog-state/`; it can be rebuilt from task files and Git. Set
`"backlog": { "liveIndex": { "enabled": false }, ... }` to stop indexing this repository and use bounded direct
reads. Node versions before 22.13 use the same fallback and report indexed monitoring unavailable.

### Shared harness observations

`orbit backlog-state snapshot --json --harness` requests the shared harness observations as well as backlog
state. Ops and tab watchers subscribe to the same local observer. Native transcript events are coalesced;
process presence is sampled once every two seconds, with expensive process attribution every ten seconds.
Each observation identifies its harness, model when known, session, PID/start identity, repository/worktrees,
activity, source revision, observation time, capabilities and errors. Process and association verification
have separate timestamps. Source failures retain explicit unavailable state. Monitoring evidence never grants
ownership or permission: consequential action checks still inspect current source records directly.

Claude and Codex readers retain derived touches and byte offsets, buffer incomplete UTF-8/JSON records, and
reset on truncation/replacement. Claude refusals arriving after a tool call remove its pending touches.
Codex root/subagent and shared-daemon attribution continue to use the existing ownership rules. Cursors and
current observations are persisted; complete conversation archives are never copied. Unused cursors are pruned.
Mirror launch records qualify running/exited/unknown presence; its activity remains unknown. Jev entries are
bounded retrieval-request observations from existing configured query logs, with evidence and costs when
recorded. Jev never owns tasks and observation triggers no model call. Tab transitions retain existing cues,
with a bounded shared claim preventing duplicate notifications for one transition.

Local qualification uses `orbit load run --priority side -- node tests/helpers/shared-state-benchmark.mjs`.
Pass `--latency` to measure ten direct-edit deliveries separately. CI asserts deterministic read/parse bounds;
it does not enforce these wall-clock experiments. On the local 35-worktree fixture (50 open and 500 archived
tasks per worktree), the retained 38-query workload used 25.99 CPU seconds. Ten warm index reconciliations used
8.51 CPU seconds in total: 96.7% less CPU per refresh, equivalent to 2.84% of one core at a 30-second cadence,
with zero task-content reads, YAML parses or backlog CLI processes. The baseline was serialized to bound load;
this compares total CPU, not the original burst's core count. After limiting publication to changed sources,
ten direct edits had 1.45-second p95 visibility. These fixture measurements do not establish production SLOs
or explain hosted Actions billing.

## Unattended worktree clean-up

`worktrees.autoClean` is a boolean, default `true`. Set `"worktrees": { "autoClean": false }` to make
`orbit wt clean --unattended` a no-op for this project; manual `wt clean` is unchanged. The unattended command
never ends sessions or closes tabs and removes at most five clean, landed, unoccupied worktrees, oldest first.
See WORKTREES in [OPS-MENU.md](OPS-MENU.md) for its process, launch-lock, creation-age and load checks.
The existing `paths.worktrees` controls the worktree directory independently. `orbit config get worktrees.autoClean`
reads the effective switch; resolved configuration keeps it in `worktreesConfig.autoClean` because `worktrees`
already names the resolved directory.
