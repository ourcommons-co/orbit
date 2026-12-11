# Bugbash

[Documentation index](README.md)

Orbit's bugbash turns systematic bug hunting, open-BF re-triage, cross-provider reproducer verification, and bounded multi-rung fixing into one control-plane workflow from Ops or the shell. The method and evidence behind it live in [the bugbash method write-up](research/bugbash-method.md).

Components:

- `packs/bughunt.md` and `plugin/skills/bughunt/SKILL.md` (hunter pack and portable cross-harness skill; [Pack and skill](#pack-and-skill))
- `ops/bugbash_format.mjs` (pure plan parser, validator, and `validate` CLI; [Plan format](#plan-format))
- `orbit bugbash hunt` (`ops/bugbash.mjs`, `ops/bugbash_brief.mjs`): the hunt over the static, records and open-BF sources ([Hunt](#hunt)), and over the runtime browser and CLI/API sources when it has a target (`ops/bugbash_runtime.mjs`, [Runtime sources](#runtime-sources))
- `orbit bugbash approve` (`ops/bugbash_approve.mjs`): the cross-check, the operator's whole-plan review and the mint of the bugbash initiative ([Approve](#approve))
- the bash: `orbit drain <EN> --provider auto` over the minted initiative, under its bugbash policy and the operator's scoped exception (`orbit router grant bugbash`): more attempts, an escalation ladder, then the operator ([Bash](#bash))
- Ops `BUGBASH` (`ops/bugbash_view.mjs`, `ops/bugbash.zsh`): read-only overview of hunts, waiting plans, and live bashes beside interactive hunt, approve, and drain triggers ([Ops](#ops))

## Workflow end to end

```text
1. Hunt        orbit bugbash hunt [--focus <area>] [--since <ref>] [--target <url>]
                 -> writes FINDINGS.md, reproducers/, evidence/, and PLAN.md in <ideas>/bugbash/<run>/
2. Cross-check orbit bugbash approve <run> [--cross-check]
   & Approve     -> replays reproducers offline under Seatbelt; opposing provider judges failure + expectation
                 -> operator drops/includes items and approves once; mints EN + BF/RS + pending tests in one PR
3. Exception   orbit router grant bugbash --initiative <EN> --max-attempts <n> --ladder <p...> --reference <r> --expires <date>
   & Bash      orbit drain <EN> --provider auto [--check]
                 -> climbs ladder rungs per policy & exception while reproducer stays intact and budget holds
4. Ops         BUGBASH row in Ops WORK menu (next to EINSTEIN and ARISTOTLE)
                 -> read-only status of hunts, waiting plans, and each member's rung n of N / attempts / spend
```

Nothing mutates backlog tasks until whole-plan approval ([Approve](#approve)), and no bug climbs beyond two attempts without an active operator exception ([Bash](#bash)).

## Ops

The **🐛 BUGBASH** row in the Ops **WORK** section (after `ARISTOTLE`, before `DRAIN`; [OPS-MENU.md](OPS-MENU.md#bugbash-hunt-cross-check-approve-and-bash)) gives one read-only view over the entire loop:

- **Hunts:** live hunt lock/status and recent runs (`run`, `sources`, `outcome`, `findings`, and `cost`) from `<state>/bugbash/runs.jsonl`.
- **Plans awaiting approval:** unapproved valid `PLAN.md` files with findings (and recorded `approval.json` files lacking `minted.initiative` and an on-disk `EN` initiative, badged `resume pending mint`), whether cross-check is done or still needed (`--cross-check`), and default included/excluded counts. Malformed or escaping plans appear under `INVALID plans` without hiding valid ones.
- **Bashes:** active and open bugbash `EN` initiatives, drain state, `orbit router grant bugbash` standing, overall bash spend against `budgetUsdPerBash`, and per-member `rung n of N`, `attempts`, `budget used` (with live reserves and unknown-cost flags), and any stop condition (`reproducer-challenged`, `reproducer-altered`, `budget-exhausted`, `cost-unknown-budget-hold`).

Pressing **Enter** on `BUGBASH` only dispatches the existing commands: **Hunt now** (`orbit bugbash hunt`, with optional `--focus`, refusing a second live hunt), **Approve a waiting plan** (resuming an unminted `approval.json`, or cross-checking if needed and opening the `ops_fzf` review picker with `--plan-sha256` verification, falling back to direct `orbit bugbash approve <run>` when `fzf` is absent), or **Drain an approved bugbash initiative** (`orbit drain <EN> --provider auto`). Reading the Ops row and preview writes nothing to the repository or router store.

## Pack and skill

`packs/bughunt.md` pins the ten rules from [the bugbash method write-up](research/bugbash-method.md) and adds five guidance items ([PACKS.md](PACKS.md)). `plugin/skills/bughunt/SKILL.md` loads that pack and walks a hunter through:

1. Keeping hunter boundaries (read-only over the repository, backlog, databases, and credentials; writing only inside the hunt run folder with non-Markdown files restricted to `reproducers/` and `evidence/`; running no state-writing Orbit commands such as `orbit einstein scan`).
2. Hunting the four v1 sources: static repository scan (`static`), records and signals plus open-BF re-triage (`records`, `open-bf`), runtime browser on a local or declared-staging web app (`browser`), and runtime CLI/API probing (`cli-api`).
3. Triaging each finding with an authoritative `expectationSource`, an offline reproducer under `reproducers/` for `kind: bugfix` (or `kind: investigation` when live-only, ambiguous, non-deterministic, or architectural), separate `severity` and `confidence`, root-cause `cluster`, and `dedupe` against open and closed tasks.
4. Writing and validating `PLAN.md`.

`bughunt` is strictly for hunters. Fix workers dispatched to resolve minted bugbash tasks keep `packs/implement-bugfix.md` and `plugin/skills/systematic-debugging/SKILL.md`. `orbit update` and `install.sh` sync `plugin/skills/bughunt/` across `~/.agents/skills/` and existing Codex and Antigravity Router worker homes (`~/.orbit/router/workers/{openai,google,google-sub}/.agents/skills/`, plus `.gemini/config/skills.json`).

## Hunt

```sh
orbit bugbash hunt [--focus <area>] [--since <ref>] [--target <url>] [--provider claude|codex] [--dry-run]
```

Run it in an adopted project, on demand (no schedule in v1). It starts one headless hunter, Claude or Codex, which loads the bughunt skill and pack and writes notes (FINDINGS.md and others), reproducers and a proposed `PLAN.md` in a run folder of its own. The host then validates the plan and records the run. The hunt mints nothing, and the hunter edits nothing outside its run folder. The operator approves a plan as a whole, dropping or editing items, before any task is minted ([Approve](#approve)).

| Flag | Meaning |
| --- | --- |
| `--focus <area>` | An area to hunt first (a path, a subsystem): one line, at most 200 characters. It names the run folder and becomes the ledger's `focus`. |
| `--since <ref>` | Hunt the changes since a git ref first. The ref must name a commit in the main checkout; the inventory lists the files changed from it to `HEAD` (at most 500). The ledger's `focus` reads `since <ref>`, after the area when both are given. |
| `--target <url>` | The runtime target: a URL on `bugbash.app`'s origin, or on a `bugbash.staging` origin the main checkout's config lists. Any other URL is refused with exit 2 and no ledger row. Without it the target is the app when `bugbash.app` is set, else none; staging is never a default ([Runtime sources](#runtime-sources)). |
| `--provider claude\|codex` | The hunter. Default: the project's `einstein.provider`. |
| `--dry-run` | Prints `{ provider, runDir, session, cwd, argv, sources, skipped, focus, runtime }` as JSON and starts nothing: no run folder, no ledger row, no lock, no records gather, no app and no proxy. `runtime` is `{ target, servers, appWorktree }`: the target (`{ kind, url }` or `null`), the runtime MCP servers the launch adds and the app's worktree. |

The hunt reuses Einstein's launcher and caps ([EINSTEIN.md](EINSTEIN.md)): `einstein.budgetUsd` for Claude, `einstein.agentMinutes` for Codex, `orbit chain headroom` before the run. It refuses to start while another hunt is live in the same project (`<state>/bugbash/live.lock`). While it holds that lock it publishes `<state>/bugbash/live.json` (`id`, `pid`, `started`, `provider`, `focus`, `sources`, `runDir`, `phase`, `phaseAt`), which the Ops page reads, and removes it before releasing the lock. A hunt that crashed leaves both behind: the Ops page shows a stale live record, and the next hunt refuses with the dead holder's run, pid and lock path. Neither removes the lock: inspect it and remove it yourself.

### Sources

A hunt implements all five v1 sources. `static`, `records` and `open-bf` are below; `browser` and `cli-api` need a target and are in [Runtime sources](#runtime-sources). A source the run cannot hunt is dropped from its sources and listed as skipped with the reason, in the inventory, the brief and the ledger row; the brief tells the hunter to record it in `## Coverage`.

- **`static`:** the repository at `HEAD`, read-only, starting from `--since` or `--focus`.
- **`records`:** the host runs Einstein's scanners itself (`gather` and `scan` in `ops/einstein_scan.mjs`: merged pull requests with their `## CI attempts`, drain attempts, gate decisions, land records and plans). It writes the result to `<runDir>/evidence/candidates.json`, which the plan's `recordsSnapshot` must cite. It writes no Einstein state. If the records cannot be gathered (for example `gh pr list` fails), `records` is dropped from the run's sources and listed as skipped with the reason. It is never read as zero findings.
- **`open-bf`:** on Orbit's built-in backlog, the host reads every BF task (another backlog CLI, or none, skips this source with the reason). An open, agent-owned `TODO` BF is a candidate to re-check. These are listed but excluded, with their reason:
  - `DEFERRED` or `BLOCKED` tasks (with the `blocked_reason`);
  - `IN_PROGRESS` or `IN_REVIEW` tasks;
  - operator-owned tasks (`owner` equal to `backlog.operator`);
  - tasks routed to the operator;
  - tasks with a `waits_for`.

  The operator may still include an excluded task at approval. Closed BF tasks (the newest 500) are listed for dedupe. A `TODO` task held by a live session or open pull request is not detected (that needs the hand-out rule's worktree scan); the hunter re-checks it like any other.

The host writes this inventory to `<runDir>/INVENTORY.md`: a summary, plus the whole inventory in one fenced `json` block. The same summary is part of the hunter's brief (`<runDir>/BRIEF.md`).

### Sandbox

The hunter runs in the Einstein/seedling sandbox ([OPS-MENU.md](OPS-MENU.md), "SEEDLING"; the header of `ops/brainstorm.mjs`):

- The main checkout, every worktree and the project directory are read-only.
- Credential files are denied to reads, and credential variables are scrubbed.
- The run folder is the only writable path.
- The shell's network: open for web research, as a seedling's, in a hunt without a runtime target. With one it is
  closed on both providers (`network: false` in `einsteinLaunch`):
  - Claude: the sandbox's network block (`closedSandboxNetwork`) denies every host (`deniedDomains: ["*"]`, which
    Claude Code merges from every settings source, so the operator's own `allowedDomains` or `WebFetch(domain:…)`
    cannot re-open one) under a strict allowlist that never asks, in any permission mode; no `WebFetch(domain:*)`
    pre-approval, `WebFetch` denied; WebSearch kept.
  - Codex: the profile has `network.enabled=false` and web search from the cached index only (`web_search="cached"`,
    no live page fetch). Its preflight refuses the launch unless Codex reports the network restricted, so a config
    that re-opens it, or a report that does not say, stops the hunt before any model turn.

  See [Staging write risk](#staging-write-risk).
- MCP servers are limited to the project's `brainstorm.mcpServers`, Orbit's read-only GitHub door and context7. There is no Socrates server: the cross-check is a separate step ([Approve](#approve)). Claude runs under `--strict-mcp-config`. On Codex, the seedling's preflight (`codexPreflight`) refuses the launch before any model turn if Codex would start a server outside that list, or run under any other policy.

Inside the run folder:

- **Directly in `<runDir>`:** Markdown only. The Markdown-only patterns (`markdownOnlyDenies(runDir, { except })`) cover files directly in the run folder and in every first-level folder except `reproducers/` and `evidence/`. Those other folders are matched by `segmentsBeside`, a set of globs that match any folder name but the two.
- **`<runDir>/reproducers/` and `<runDir>/evidence/`:** any file, written directly in the folder by the sandboxed shell (a here-document, a command's redirected output). On Codex, a file one level deeper is allowed too.
- **Claude's Edit and Write tools:** Markdown directly in the run folder only. They run outside the OS sandbox, and the shell could swap an open folder for a link to elsewhere (BF-MW3DJJAYOZQ9). So `edit-guard` refuses them there and names the shell as the way (`--open`).
- **Claude's Edit deny rules:** Claude Code also gives these rules to its sandbox. They therefore leave the two open folders out, one level deep, and deny every other sub-folder.
- **Claude's permission check:** a hunt never passes Claude `--dangerously-skip-permissions`, even in yolo, so the check stays on. It resolves a folder swapped for a link to a path no allow rule covers.

Seedling and Einstein sandboxes are unchanged: their whole run folder stays Markdown-only. `tests/bugbash-hunt.test.mjs` checks these walls in the real Claude and Codex sandboxes where they can start (macOS). Limits:

- A first-level folder name whose distinguishing character is not a lower-case letter, digit, `-`, `_` or `.` (macOS matches case-insensitively) is not covered by the Markdown-only patterns. Neither is a file name with no dot. Such a file grants nothing the open folders do not.
- On Linux, Claude Code skips write globs, so there only the edit guard and the folder grants hold.

### Plan validation and the ledger

When the hunter exits, the host reads `<runDir>/PLAN.md` with `parsePlan` and `validatePlan`. It also checks that the plan describes this run:

- its `run` and `hunter`;
- only the sources this run hunted, in the front matter and on each finding;
- only open-BF candidates from the inventory;
- every `crossCheck` left `null` for the other provider;
- `recordsSnapshot` citing the host's snapshot, unchanged since the host wrote it (SHA-256).

Each run that gets past the lock appends one row to `<state>/bugbash/runs.jsonl` (`<state>` is `ORBIT_STATE_DIR` or the main checkout's `.orbit`) and prints it on stdout:

```json
{ "id": "2026-12-08-static-records-1a2b3c4d", "started": "…", "sources": ["static", "records", "open-bf"], "skipped": [{ "source": "browser", "reason": "no runtime target: …" }, { "source": "cli-api", "reason": "no runtime target: …" }], "target": null, "focus": null, "provider": "claude", "cost_usd": 0.25, "findings": 1, "outcome": "plan" }
```

`skipped` lists every source the run did not hunt, with its reason; `target` is the runtime target's URL, or `null`.

| Outcome | When | Exit |
| --- | --- | --- |
| `plan` | a valid plan with findings | 0 |
| `none` | a valid plan with `No findings` | 0 |
| `invalid` | `PLAN.md` missing, unparseable, failing validation or not this run's; `reasons` lists every reason, and the outcome line names them, so it never reads as an empty run | 1 |
| `failed` | the hunter exited non-zero, a preflight refused the launch (an unknown MCP server, a replaced Codex policy), the app's `reset` failed or its `start` never answered `readyPath`, or another error; `reason` says which | 1 |
| `capped` | the Claude budget, the Codex time limit, an interrupt, or blocked headroom (where Einstein records `skipped`: the hunt has no `skipped` outcome) | 1 |

`cost_usd` is Claude's reported cost, or `null` (Codex, or unknown). A refusal before the lock (a bad flag or `--since` ref: exit 64; a `--target` outside the app and the staging list: exit 2; another live hunt: exit 1) records no row. Progress and a one-line outcome go to stderr.

## Runtime sources

The two runtime sources drive the project while it runs. Each needs a target, and a hunt has at most one:

- **The local app**, `bugbash.app` in the main checkout's config ([CONFIG.md](CONFIG.md)): a loopback `baseUrl` only.
  It is the default target when set, or named with a `--target` on its origin.
- **A staging origin**, from `bugbash.staging` in the main checkout's config, named each run with `--target`. A
  feature worktree's config cannot add one: the hunt reads the list from the main checkout whatever checkout it runs
  in (`bugbashRuntime`, as `pmAuthority` reads the PM flags). An entry is a bare origin, since the containment admits a
  whole origin.

Any other URL is refused with exit 2. Production is never a target. Without a target, `browser` and `cli-api` are
skipped with the reason `no runtime target`.

### The app's lifecycle

With the app as the target, after the lock, the headroom check and the run folder, the host:

1. Refuses to start when something already answers at `baseUrl` + `readyPath` (a stale app would be hunted, not
   `HEAD`'s).
2. Cuts a detached worktree of `HEAD` at `<worktrees>/bugbash-<run>`, owned by the run. The hunter's sandbox denies
   writes to every worktree.
3. Runs `reset` there, then starts `start` in its own process group (output in `<runDir>/evidence/app.log`). Both get
   the operator's environment minus `ORBIT_*`, `CHAIN_*` and credential variables, plus `PORT` and `BUGBASH_BASE_URL`.
   A fresh worktree has no ignored files (`node_modules`, `.env`): make `reset` the install or seed step.
4. Polls `readyPath` until it answers 2xx or 3xx, for at most `startTimeoutSeconds`. A `reset` that fails, or a start
   that exits or never answers, ends the run `failed` with the reason before the hunter starts.
5. When the run ends (success, failure, SIGTERM, SIGINT or SIGHUP, or the ready timeout), it stops the app's whole
   process group (SIGTERM, then SIGKILL after 5 seconds) and removes the worktree, before it writes the ledger row.
   A SIGKILL of the hunt process itself cannot be caught: then the app outlives it.

### Containment

For each runtime source that is on, the host runs a forward proxy on `127.0.0.1` for the run's life. It forwards
only to the target's origin; anything else gets 403 and a `blocked` line in the source's log:

- a plain request, whose URL's origin must be the target's;
- a `CONNECT` tunnel, admitted only to the target's host and port (Chrome tunnels `ws://` that way too);
- a WebSocket upgrade.

So a redirect, or a page's own script, image or fetch, to another origin is held as well as the start URL. The logs
are `<runDir>/evidence/browser-network.jsonl` and `<runDir>/evidence/probe-network.jsonl`, one JSON line per request
(`at`, `method`, `url`, `decision`, and `status` or `reason`).

### Browser

The browser source is on when there is a target, Chrome or Chromium is found (`ORBIT_BUGBASH_BROWSER`, else the usual
install paths, else `google-chrome` or `chromium` on `PATH`) and Node has its built-in `WebSocket`. Otherwise it is
skipped with the reason. The hunt launch then adds a `bugbash-browser` MCP server to that one hunter's MCP config,
allow list and Codex preflight, never to a dispatch ([PROVIDERS.md](PROVIDERS.md#browser-and-computer-use-in-a-headless-dispatch)):
`node ops/bugbash_runtime.mjs browser-mcp`. Claude and Codex start MCP servers on the host side, outside the
hunter's shell sandbox (as the GitHub door, `ops/github_read_mcp.mjs`), so the server can write the run's evidence.
It starts headless Chrome on first use, with a throwaway profile, every request (loopback included) through the
browser proxy, WebRTC limited to proxied UDP and background networking off. It drives Chrome over the DevTools
protocol, with no package to install.

| Tool | Does |
| --- | --- |
| `navigate` | Opens a URL on the target (a path is taken relative to it). Another origin is refused and logged before anything loads. Answers the page's URL and title and what the proxy blocked while it loaded. |
| `snapshot` | The page's URL, title, visible text, links and form controls, each with a CSS selector. |
| `click`, `type` | Click an element; set an input's value as typing would, optionally submitting its form. |
| `evaluate` | A JavaScript expression's JSON value in the page. |
| `screenshot` | A PNG under `<runDir>/evidence/screenshots/`. |
| `console`, `network` | Console messages and page errors (`<runDir>/evidence/console.jsonl`); the page's requests (`<runDir>/evidence/browser-requests.jsonl`) and the proxy's blocks. |

Every tool that reads or acts on the page first checks the tab's URL. When a script has moved the tab off the target
(to a `file:`, `data:` or `chrome:` URL, which never reaches the proxy), it blanks the tab, logs the move and refuses.

### CLI/API probes

The `cli-api` source is on when there is a target and process containment exists: macOS's `/usr/bin/sandbox-exec`, as
for [replay](#cross-check). Elsewhere it is skipped with the reason. The launch then adds a `bugbash-probe` server
with one tool, `probe { command }`, which runs `/bin/sh -c <command>` from the app's worktree (or the main checkout,
for a staging target):

- under Seatbelt: writes only in the probe's own folder, `<runDir>/evidence/probes/<n>/`;
- every credential file the seedling sandbox denies, unreadable;
- outbound connections only to the probe proxy and, for a loopback target, the target's port: an undeclared endpoint
  is refused by the proxy when the probe uses it, and by the sandbox when it does not;
- a scratch `HOME` and `TMPDIR` in that folder;
- a minimal environment with no inherited `ORBIT_*`, `CHAIN_*` or credential variable, plus `HTTP_PROXY`,
  `HTTPS_PROXY` and `ALL_PROXY` at the probe proxy, `NODE_USE_ENV_PROXY=1` (Node 22.21 and later, and 24.5 and later,
  honour it in `fetch`) and `BUGBASH_TARGET`;
- `einstein.replay`'s timeout and output cap.

Each probe appends `{ n, command, cwd, exit, output }` to `<runDir>/evidence/probes.jsonl` and returns it. The brief
tells the hunter to run every probe through this tool, and to quote the exact command and output in a `cli-api`
finding.

### Runtime findings and approval

[Approve](#approve) replays a reproducer offline, with the network denied and the app stopped. A runtime finding that
reproduces only against the live target is `kind: investigation`, unless the hunter writes an offline reproducer for
it (for example, a test that starts the app in-process).

### Staging write risk

A staging target is a shared environment: the hunter's form submissions and API writes reach other people's data
there. The brief tells it to read before it writes, write only what a defect needs, and never delete or change data
the run did not create. Only the main checkout can list a staging origin, and a run names it each time.

The hunter's own shell cannot reach the target, or any other host: in a runtime hunt its network is closed
([Sandbox](#sandbox)), so the runtime tools, behind their containment proxies, are the only path to the target. Those
servers run on the host side, outside the shell's sandbox, and keep their own contained paths. A hunt without a target
keeps the seedling's open shell network for web research, as Seedling and Einstein do. `tests/bugbash-hunt.test.mjs`
checks, in the real Claude and Codex sandboxes where they start (macOS), that a runtime hunt's shell reaches neither
the target nor an undeclared local listener, directly or through a proxy (Claude's even with user settings that allow
every host), while the probe and browser servers reach the target.

Limit: the project's own `brainstorm.mcpServers` stay in a runtime hunt's launch, run on the host side with their own
network, as in every hunt. Each must refuse writes itself ([CONFIG.md](CONFIG.md)); one that can reach an arbitrary
URL is a path the shell's closure does not hold. So is a reproducer's need for the network: approval replays it
with the network denied ([Cross-check](#cross-check)), so a hunter's reproducer has to run offline anyway.

## Approve

```sh
orbit bugbash approve <run> --cross-check
orbit bugbash approve <run> --check [--json] [edits]
orbit bugbash approve <run> [--approve [--plan-sha256 <hex>]] [edits]
```

`<run>` is a hunt run's id: its folder under the bugbash pool (`<ideas>/bugbash/<run>`) with a valid `PLAN.md`. Edits are
`--drop <id>`, `--include <id>`, `--points <id>=<n>` and `--policy <key>=<yaml value>`, each repeatable. An `<id>` is a
finding id, or the BF task id of a re-triaged finding, or an open BF task the hunt listed as excluded (from the run's
`INVENTORY.md`). This is the operator's one gate between the hunt and the bash. Nothing is minted before the operator
approves the plan as a whole.

### Cross-check

`--cross-check` checks every finding, then records the result. The operator never sees an unchecked plan: `--check`
refuses one.

1. **Replay.** Each reproducer runs through `replayCommand` (`ops/einstein_replay.mjs`) under Seatbelt `sandbox-exec`:
   - the network is denied;
   - writes are confined to a scratch folder in the approval's state;
   - the environment is minimal;
   - `einstein.replay`'s timeout and output cap apply.

   It runs from the main checkout as its working directory, with the reproducer's run-folder path in its command made
   absolute. Without containment (off macOS, or inside another sandbox) the reproducer is recorded
   `not run — <reason>`, never run on the host. A reproducer whose SHA-256 differs from the plan's, a missing one, or a
   command that does not name its file is not run either.
2. **Judgement.** One read-only agent on the provider that did not hunt (Claude for a Codex hunt, and the reverse)
   receives the brief:
   - each finding's expected and actual behaviour;
   - the expectation source;
   - the reproducer;
   - the bounded replay output.

   It runs in the Einstein/seedling sandbox with no Socrates or other host-side MCP server, and writes only
   `<runDir>/crosscheck/CROSSCHECK.md`. It judges two things:
   - **the failure:** `verdict` is `confirm`, `refute` or `unclear`. Does the replay fail for the stated reason?
   - **the expectation:** `expectation` is `supported`, `unsupported` or `unclear`. It must cite the doc, spec, test or
     report that makes the expected behaviour correct. A `supported` without a citation is recorded `unclear`.
3. **Record.** The verdicts are written into `PLAN.md` as each finding's
   `crossCheck: { provider, verdict, expectation, reason, citation }`. The replays go to
   `<state>/bugbash/approve/<run>/crosscheck.json`. A finding the checker leaves out, or one with a malformed verdict,
   is `unclear`.

### Review

`--check` prints what would be minted and writes nothing; `--json` prints it as data. It shows:

- the initiative and its `depends_on`;
- each member with the hunter's view (expected, actual, source) and the checker's (verdict, expectation, citation,
  reason), its replay and its pending test;
- the policy;
- every excluded finding with its reasons.

A finding is excluded by default when any of these holds. The operator can include it anyway, and its reasons travel
into the minted task:

- the cross-check refuted it;
- the cross-check was unclear;
- its expectation is unsupported, or unclear for a bugfix;
- it is a `duplicate-drop`;
- for a bugfix, its reproducer was not replayed, or it passed on `HEAD`.

Open BF tasks the hunt listed but excluded are shown with the hunt's reason. A policy edit must still satisfy the plan
format ([Front matter fields](#front-matter-fields)). An edit naming nothing, or a plan with no member left, approves
nothing.

Approval is the operator's own act, as `orbit router grant` is. In Ops (`BUGBASH → Approve a waiting plan`), choosing a waiting plan resumes an unminted `approval.json` directly or runs `--cross-check` if needed and opens an `ops_fzf` review screen (`space` toggles findings/tasks in place, `p` edits points on new findings, `e` or `__policy__` edits policy fields, `ctrl-y` or `__approve__` verifies readiness and approves with `--plan-sha256 <hex>` under `approve.lock`, `esc` cancels; when `fzf` is absent it falls back to the CLI prompt). On the CLI (`orbit bugbash approve <run>` at a terminal, which repairs cooked TTY flags beforehand and wraps proposals to terminal width while keeping `--check` unchanged), the operator reviews the proposal once, drops or includes findings, edits points and the policy—each edit printing a concise one-line summary with `show | approve | quit`—then types `approve` (or cancels with `quit`, `Ctrl+C`, `Ctrl+D`, or stream EOF). Non-interactively, `--approve [--plan-sha256 <hex>]` verifies `PLAN.md`'s digest under `approve.lock` and validates `bugbashExtras` (accepting re-typed `T-*` tasks whose front matter sets `type: BF` while refusing non-`BF` task IDs) before writing `approval.json`, then records `minted: { at, initiative, tasks, branch, pr }` once `mintFrom()` succeeds. An interrupted approval without `minted.initiative` stays visible in `awaitingApproval` as `resume pending mint` so re-opening it resumes `--approve` with the recorded edits. Both interactive and `--approve` modes refuse inside an agent session: Claude, Codex, Mirror or an Orbit dispatch. `--check` and `--cross-check` are open to anyone.

### Mint

An approval is recorded in `<state>/bugbash/approve/<run>/approval.json`, together with its drafts. It lands as one
pull request through `orbit mint`'s landing transaction (`ops/mint_land.mjs`), so `lint`, `ready` and the project's
`backlog.preflight` run as for any mint. Its confinement is widened to exactly three kinds of change, and any other
path is refused before publication:

- **New task files:**
  - one EN initiative, whose `depends_on` lists every member and whose front matter carries the `bugbash:` policy
    block ([TEMPLATES.md](TEMPLATES.md#the-bugbash-policy-block));
  - a BF (`kind: bugfix`) for each approved bugfix, carrying a typed `spec:` block (`effects.writes`, `outputs` mapping the
    pending reproducer criterion `AC1`, `consequence`, `complexity`, and any `inputs`, `effects.changes`, `capabilities`,
    `autonomy`, `constraints` supplied by the finding; defaulting to `[<pending test>]`, `low`, and `ordinary` when
    omitted);
  - an RS for each investigation.

  Each body carries:
  - expected and actual behaviour, and the expectation source;
  - the reproducer's committed path and command;
  - the cross-check verdict and the replay.
- **The selected open BF tasks:** each re-triaged `backlog/bf-*.md` gets an appended `## Bugbash finding` section.
  When the member has a committed pending reproducer (a `bugfix` finding), the update also appends a regression
  criterion running that pending reproducer (`node --test <test> && ! grep -q bugbash-pending <test>`), setting
  `kind: bugfix` and a `suite-green` criterion when missing, emitting a valid `spec:` block when the task had none (or
  completing an unfilled starter `spec:`, mapping the regression criterion and any pre-existing non-`suite-green`
  criteria in `spec.outputs`), and appending the new `outputs` entry when a complete `spec:` block is already present;
  its `origin`, points, and existing metadata stay unchanged. An investigation finding or an excluded BF included by the
  operator leaves front matter unchanged. The task joins as a member and is not duplicated. It must still be open on the
  base.
- **Pending tests** under the project test root (`bugbash.pendingTest.dir`, default `tests/bugbash`):
  - the reproducer, committed byte for byte as `<run>-<finding>.reproducer.<ext>`;
  - `<run>-<finding>.test.mjs`, a `node:test` file that runs the reproducer from the repository root, marked `todo`
    (or `bugbash.pendingTest.marker: skip`).

  The suite stays green while the bug remains. The BF's regression criterion runs the test with the marker removed,
  so the fix takes the marker out and the test must then pass. Committing the reproducer at mint, before any fix
  attempt, keeps it an independent verifier: a rung that finds it wrong challenges it with evidence and stops, rather
  than rewriting it.

`socrates.specPanelGate` is satisfied by the operator's approval, recorded as `Spec panel gate: operator approval
(...)` in the pull request body, in place of a panel note. `ops/mint_land.mjs` refuses that provenance inside an
agent session too. A failed run, a failed push or pull request among them, resumes when rerun with the same edits:
the same branch, task ids and commit. Different edits are refused while an approval is recorded.

Write a reproducer to run from the repository root (reach the code through `process.cwd()`), as one self-contained
file, and name its `reproducers/` path in its command. That is how both the replay and the pending test run it.

## Bash

```sh
orbit router grant bugbash --initiative <EN> --max-attempts <n> --ladder <profile>... --reference <decision> --expires <date>
orbit drain <EN> --provider auto [--check]
```

The bash is the approved initiative drained under its own policy (the `bugbash:` block, [TEMPLATES.md](TEMPLATES.md#the-bugbash-policy-block)).
It is a scoped exception to two rules every other drain keeps: the two-attempt allowance and "cascades stay off"
([ROUTER.md](ROUTER.md#bounded-recovery), [DRAIN.md](DRAIN.md#retry-is-its-own-rule)). The operator records it, from
their own terminal (it refuses inside an agent session), for one initiative, with the ladder the policy names, at most
`maxAttempts` (2 to 8, and no more than the ladder's rungs) and an expiry at most 30 days out. `orbit router grant show`
prints it `excepted, not passed`: it is permission for an unproven experiment, not evidence that a higher rung rescues.
A later record for the initiative replaces it at once; `orbit router grant withdraw bugbash <id>` ends it.

### The ladder

A member climbs only when every one of these holds, and each is read again before every rung, so a withdrawal reaches
a running or restarted drain at its next rung:

- it is a member (`depends_on`) of an open initiative with a usable `bugbash:` policy, and its criteria name its
  pending reproducer (`node --test <test> && ! grep -q bugbash-pending <test>`). An RS member, or a re-triaged BF
  without a pending reproducer (an investigation finding or an operator-included exclusion), keeps the ordinary two
  attempts;
- it is launched by that initiative's own drain (`orbit drain <EN>`); a standalone dispatch or another drain keeps two;
- the exception is current and its ladder is the policy's, and the policy's `exceptionExpires` has not passed.

Then attempt *n* runs on the next rung of the ladder (the policy's `ladder`, else the project's `bugbash.ladder`,
[CONFIG.md](CONFIG.md)) above the last one run, up to the lower of the two `maxAttempts`. Under `--provider auto` the
rungs cross vendors as the ladder orders them. A rung whose profile the Router does not find eligible now (not
activated, not ready, or not qualified for the task's consequence) is skipped without spending an attempt; the climb
ends when no rung above is eligible. An explicit `--profile` keeps precedence: the ladder's attempts run on the pinned
profile and nothing climbs. The drain schedules every rung, so its note, `STOP`, worker limit and budget apply to each.
Each rung is told its place and given the earlier rungs' diagnostics, branch and pull request; its dispatch note
carries the policy, `packs/implement-bugfix.md` and the systematic-debugging skill
(`plugin/skills/systematic-debugging/SKILL.md`).

### Stops

The climb never escalates past these. The first three hold, as for any recovery; the rest go to the operator:

- a live or uncertain predecessor, a closed or merged pull request, CI pending or unknown;
- a failure that is not a verified implementation failure (infrastructure, requirements or access);
- `reproducer-challenged`: a rung found the reproducer wrong and said so with evidence, recording its final state
  (`orbit dispatch record`) with a `next_action` that starts `reproducer-challenged:`;
- `reproducer-altered`: the test's assertion or the reproducer it runs changed beyond its pending marker;
- `budget-exhausted` or `cost-unknown-budget-hold` (below);
- the top eligible rung failed: the task fails with `bugbash_exhausted` and a failure packet,
  `<state>/drain/<id>/packets/<task>.json`, listing every rung's profile, failure, pull request and cost.

### Reproducer integrity and landing

The independent completion check (`lib/router/completion.mjs`) runs a pending reproducer itself. Its digest is taken
with the pending marker removed, plus the reproducer the test runs, so un-marking it keeps the digest and the check
runs: a test still marked, or un-marked but not executed and passing (todo, skipped, failing), is a verified failure
that may climb; a changed assertion or reproducer is `reproducer-altered`. Landing refuses, through the rule guard's
`gh pr merge` and the lander's batches (`ops/land.mjs`), a head that closes a bugbash member, or touches its pending
test, while that test is still marked, has a changed assertion or reproducer, or is not reached by the project's test
command (its `package.json` `test` script, else `node --test`). The rule guard also runs the test on the head, in the
worktree at that head, and requires it executed and passing; the lander takes the head's green `ci-ok`, whose run
includes every changed test file. Both live in `plugin/lib/bugbash-reproducer.mjs`.

### Budget

Each rung reserves its `rungReserveUsd` in list-price dollars, checked before it launches:

- the bug's spend plus the reserve must fit `budgetUsdPerBug`;
- the bash's spend across every member, with each rung still running counted at its reserve, plus the reserve must fit
  `budgetUsdPerBash`;
- a rung on a paid profile must also fit the machine's paid allowance left (`lib/router/budget.mjs`: the US$25 daily
  target and the US$75 ceiling stay in force, and its launch still reserves there).

A rung's spend is its paid cost, else the list-price `cost_usd` its harness reported (Claude and Antigravity report it,
subscriptions included). A rung that reported none, a Codex rung today, has no rate to price its tokens: the bug's next
rung is held (`cost-unknown-budget-hold`) rather than counting it as $0, and the bash's total counts it at its
reserve. So put an unpriced profile on the top rung. Neither stop escalates; both route to the operator.

### Watching it

`orbit drain <EN> --check` lists each member's current rung, the next rung's profile, attempts left and budget left
(bug and bash), and what would stop it. The drain report's `bugbash.rungs` (`## Bugbash rungs` in REPORT.md) counts,
for each rung: attempts, landings, verified failures eligible to climb, escalations attempted, and verified rescues by
the next rung. Across runs, `orbit chain briefs-report` (and `--json`, or `--since <YYYY-MM-DD>`) reads every drain's
`report.json` `bugbash.rungs`, ignores drains without a `bugbash` key (never counting them as zero rescues), and sums
per-rung attempts, landings, eligible failures, attempted escalations and verified rescues so the operator can judge
whether higher rungs rescue before renewing an exception ([BATCH.md](BATCH.md#9-command-surface)).

## Plan format

`ops/bugbash_format.mjs` exports `parsePlan(markdown)`, `validatePlan(plan, { now })`, and `formatPlan(plan)`, and exposes a CLI validator:

```sh
node ops/bugbash_format.mjs validate <PLAN.md> [--json]
```

`validate` exits `0` when the plan is valid and `1` otherwise, printing every parse or validation failure on stderr (or `{ ok, errors }` JSON with `--json`). `validatePlan` is pure and reads no machine state; `orbit bugbash approve` checks the on-disk reproducer digests when it cross-checks ([Approve](#approve)). Paid `remaining_usd` (`lib/router/budget.mjs`) and current profile eligibility are checked by the bash at each rung ([Bash](#bash)), not at validation.

### Document layout

A `PLAN.md` file begins with YAML front matter (`--- ... ---`), followed by:

- `## Summary` (optional): a one-sitting review table (`id | kind | severity | confidence | cluster | source/task | crossCheck | title | points`) sorted by `severity`, `cluster`, and `confidence`.
- `## Coverage` (required, non-empty): records `HEAD`, observation timestamp, `recordsSnapshot` age, scanned sources, and any skipped or unreadable sources with reasons.
- `## Findings` (required): either one fenced `yaml` code block holding the list of findings (with no surrounding prose) or the exact line `No findings`.
- `## Excluded` (required, non-empty): lists excluded `DEFERRED`, `BLOCKED`, operator-owned, active `IN_PROGRESS`/`IN_REVIEW`, and non-reproducing `TODO` open BFs, `duplicate-drop` items, and cross-check-excluded findings with reasons (or `None.`), optionally as a fenced `yaml` list.

### Front matter fields

| Field | Contract |
| --- | --- |
| `run` | Non-empty run identifier string without path separators or `..`. |
| `focus` | Non-empty `--focus` or `--since` scope string, or `null`. |
| `sources` | Non-empty list of distinct slugs from `static`, `records`, `browser`, `cli-api`, `open-bf`. |
| `hunter` | Harness that ran the hunt: `claude` or `codex`. |
| `recordsSnapshot` | `{ path, scanned_at }` (`path` non-empty, `scanned_at` valid ISO-8601 date or timestamp) for the host-provided `candidates.json`, or `null` when `records` was skipped (refused if `sources` includes `records`). |
| `policy.maxAttempts` | Integer with `1 <= maxAttempts <= min(8, policy.ladder.length)` (8 is `BUGBASH_MAX_ATTEMPTS`, `lib/router/modes.mjs`). `1` is a non-climbing bash that needs no exception; a climbing bash (2 or more) also needs `orbit router grant bugbash`, whose `--max-attempts` takes 2 to 8 ([Bash](#bash)). |
| `policy.ladder` | Non-empty ordered list of at most 8 distinct Router profile ids (a repeated id is refused: each rung is one profile); every id must exist in `PROFILES` and be absent from `RETIRED_PROFILES` in `lib/router/profiles.mjs` ([ROUTER.md](ROUTER.md)). |
| `policy.rungReserveUsd` | Mapping from every id in `policy.ladder` to a positive finite list-price dollar reservation. |
| `policy.budgetUsdPerBug` | Positive finite list-price dollars; must be at least the largest `rungReserveUsd` entry and at most `policy.budgetUsdPerBash`. |
| `policy.budgetUsdPerBash` | Positive finite list-price dollars. A rung on paid auth must also fit the machine's paid `remaining_usd` in `lib/router/budget.mjs`, checked by the bash before it launches ([Bash](#bash)). |
| `policy.exceptionExpires` | Valid ISO-8601 date or timestamp in the future (defaults to 7 days from approval, capped at 30 days). |

### Finding fields

| Field | Contract |
| --- | --- |
| `id` | Unique non-empty finding id across `findings` (for example, `F1`). |
| `title` | Non-empty defect title. |
| `source` | One of `static`, `records`, `browser`, `cli-api`, `open-bf`. |
| `task` | Existing backlog `BF` id string when `source` is `open-bf`; `null` otherwise. |
| `kind` | `bugfix` or `investigation`. |
| `expected` | Non-empty description of expected behaviour. |
| `actual` | Non-empty description of observed actual behaviour. |
| `expectationSource` | Required non-empty authoritative citation for `kind: bugfix`; non-empty string (such as `"ambiguous — <reason>"`) or `null` for `kind: investigation`. |
| `reproducer` | `{ path, command, sha256 }` where `path` is a relative path under `reproducers/` without `..`, `command` is a non-empty command, and `sha256` is a 64-character lowercase hex digest. Required for `kind: bugfix`; `null` or object for `kind: investigation`. |
| `crossCheck` | `null` before cross-check, or `{ provider, verdict, expectation, reason }` where `provider` is `claude` or `codex` and differs from `hunter`, `verdict` is `confirm`, `refute`, or `unclear`, `expectation` is `supported`, `unsupported`, or `unclear`, and `reason` is non-empty. |
| `severity` | Technical defect class: `critical`, `high`, `medium`, or `low` (kept separate from impact and urgency). |
| `confidence` | Verification strength: `high`, `medium`, or `low`. |
| `points` | Positive integer size estimate. |
| `cluster` | Non-empty kebab-case slug grouping findings by suspected root cause. |
| `dedupe` | `{ matches, verdict }` where `matches` is a list of inspected task or finding ids (may be empty) and `verdict` is `new`, `existing-open-bf`, `duplicate-drop`, or `regression-of-archived`. |
| `spec` | Optional typed spec block ([TEMPLATES.md](TEMPLATES.md#the-typed-spec-block)): for `kind: bugfix`, `effects.writes` (1 to 11 narrow relative paths or globs, no bare `*` or `**`), optional `consequence` (`low` \| `high`), `complexity` (`small` \| `ordinary` \| `complex` \| `consequential`), `inputs`, `effects.changes`, `capabilities`, `autonomy`, `constraints`, and `outputs` (without `ac`, which approval assigns). Omitted fields default at approval (`[<pending test>]`, `low`, `ordinary`, and mapped `outputs`). |

### Example PLAN.md

````markdown
---
run: 2026-12-08-static-a1b2c3d4
focus: ops/example.mjs
sources:
  - static
  - records
hunter: claude
recordsSnapshot:
  path: .orbit/einstein/candidates.json
  scanned_at: 2026-12-08T00:00:00.000Z
policy:
  maxAttempts: 4
  ladder:
    - hydrogen-sub-xhigh
    - opus-high
    - neon-sub-xhigh
    - astra-high
  rungReserveUsd:
    hydrogen-sub-xhigh: 10
    opus-high: 10
    neon-sub-xhigh: 10
    astra-high: 10
  budgetUsdPerBug: 30
  budgetUsdPerBash: 60
  exceptionExpires: 2026-12-15T00:00:00.000Z
---

# Bugbash plan: 2026-12-08-static-a1b2c3d4

## Coverage

Scanned `static` and `records` at `HEAD` abc1234 (snapshot age 5m). Skipped `browser` and `cli-api` (no runtime target configured).

## Findings

```yaml
- id: F1
  title: Null config throws unhandled TypeError
  source: static
  task: null
  kind: bugfix
  expected: Explicit error naming the missing config path
  actual: Throws TypeError reading properties of null
  expectationSource: docs/CONFIG.md#validation
  reproducer:
    path: reproducers/null-config.test.mjs
    command: node --test reproducers/null-config.test.mjs
    sha256: 0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
  crossCheck: null
  severity: high
  confidence: high
  points: 2
  cluster: config-null-guard
  dedupe:
    matches: []
    verdict: new
  spec:
    inputs:
      - { kind: path, ref: plugin/lib/config.mjs }
    effects:
      writes:
        - plugin/lib/config.mjs
        - tests/config.test.mjs
      changes:
        - config-schema
    capabilities:
      required:
        - node-tests
      tier_hint: standard
    consequence: low
    complexity: ordinary
```

## Excluded

None.
````

## Live proof

One completed live hunt with both runtime sources, against the hermetic fixture project in
`tests/fixtures/bugbash-runtime-app/`: a node http notes app and its CLI, with no packages and no network, whose
`README.md` states the expected behaviour.

- run: 2026-12-08-static-records-15709413
- date: 2026-12-08 (dev branch of T-MXAB58WCQHLK, before merge)
- provider: claude (`einstein.budgetUsd` 4; cost $1.38; 4 minutes 19 seconds)
- sources hunted: `static`, `browser`, `cli-api`. Skipped with their reasons in the ledger: `open-bf` (no backlog
  configured) and `records` (`gh pr list` failed: the scratch repository has no remote).
- target: `http://127.0.0.1:4310/`, the app Orbit started from `HEAD` in its own worktree (`reset`, then `start`,
  ready on `/health`)
- findings: 6 (ledger outcome `plan`). The browser source found stored XSS on the notes page, with a screenshot under
  `evidence/screenshots/`. The cli-api probes, 4 of them, found an empty note accepted with 201 against the README's
  400, `cli.mjs count` off by one, `cli.mjs add` with no text exiting 0, and a malformed `Host` header crashing the
  server. The static read found a JSON `null` body crashing it too. All 6 are `kind: investigation`, since they
  reproduce only against the live app (see [Runtime findings and approval](#runtime-findings-and-approval)).
- `validatePlan`: valid. The host's `judgePlan` passed it, and `node ops/bugbash_format.mjs validate` on the run's
  `PLAN.md` reports `valid ... (6 findings)`.
- containment: the browser proxy logged 18 blocked requests, all Chrome's own background traffic to Google hosts. The
  hunter made no off-target request. After the run the app's worktree was gone and nothing listened on port 4310.

The proof ran the branch from a plain copy of it outside `.claude/worktrees`. An earlier attempt from this session's
own worktree left an invalid plan: the hunter's reads of `ORBIT_HOME` under another session's worktree were refused.
An installed copy never meets that.

### Reproducing the proof

```sh
mkdir -p /tmp/notes && cp tests/fixtures/bugbash-runtime-app/*.* /tmp/notes/ && cd /tmp/notes
git init -q -b main && printf '.orbit/\n' > .gitignore && git add -A && git commit -qm notes
mkdir .orbit && cat > .orbit/config.json <<'JSON'
{ "orbit": 1, "name": "notes", "branches": { "base": "main", "protected": ["main"] },
  "paths": { "ideas": "/tmp/notes-ideas", "worktrees": "/tmp/notes-wt" },
  "bugbash": { "app": { "start": "node server.mjs", "reset": "node server.mjs --reset",
    "baseUrl": "http://127.0.0.1:4310", "readyPath": "/health", "startTimeoutSeconds": 20 } } }
JSON
orbit bugbash hunt --dry-run   # sources include browser and cli-api; runtime.servers lists both servers
orbit bugbash hunt
```

### Using it on your own project

1. In the main checkout's `.orbit/config.json`, set `bugbash.app`. Use a loopback `baseUrl` your app can be told to
   listen on (it gets `PORT` and `BUGBASH_BASE_URL`), a `readyPath` that answers once it serves, and a `reset` that
   installs dependencies and seeds data, since the app runs in a fresh worktree of `HEAD` without ignored files. Run
   `orbit config check`.
2. Make sure nothing else listens on that port: a hunt refuses to start when something already answers there.
3. Run `orbit bugbash hunt --dry-run`. Check that `sources` has `browser` and `cli-api`, or read `skipped` for why
   not (Chrome missing: set `ORBIT_BUGBASH_BROWSER`; probes need macOS). Then run `orbit bugbash hunt`, optionally
   with `--focus` or `--since`.
4. For a staging environment, list its origin in `bugbash.staging` on the main checkout, never production, and run
   `orbit bugbash hunt --target https://staging.example.com/`. Read [Staging write risk](#staging-write-risk) first.
5. Review the run folder's `PLAN.md` and `evidence/` (screenshots, `console.jsonl`, the network logs and
   `probes.jsonl`), then approve it ([Approve](#approve)).
