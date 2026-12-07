# Project Manager front door (`orbit pm`)

[Documentation index](README.md)

`orbit pm` is Orbit's single front door for any adopted repository — an interactive, temporal Project Manager session that works with your preferred model and harness (**Claude Code**, **Codex**, or **Antigravity**), backed by a zero-LLM deterministic control plane.

```bash
orbit pm [--provider claude|codex|antigravity] [--model <m>] [--effort <e>] [--topic <t>] [--note <file>] [--resume] [--sandbox] [--print-cmd]
orbit pm status [--offline] [--json]
orbit pm health [--json]
orbit pm orbit-info [--json]
orbit pm pulse [--offline]
orbit pm mint --title "<title>" [--type CODE] [--kind <kind>] [--brief <file>|-] [--note <idea.md>] [--allow-degraded <reason>] [--skip-panel <reason>] [--provider claude|codex|antigravity] [--dry-run] [--json]
orbit pm mint --plan <plan.json | -> [--note <idea.md>] [--allow-degraded <reason>] [--skip-panel <reason>] [--provider claude|codex|antigravity] [--dry-run] [--json]
orbit pm mints [--prune] [--clear-failed] [--json]
orbit pm critique <note.md | EN-id> [--reviewer antigravity|claude|codex] [--single] [--reviewers codex,claude,antigravity] [--require-all] [--allow-degraded <reason>] [--again <reason>] [--profile <name>] [--json]
orbit pm notebook [--decide "<text>"] [--prune] [--json]
```

## Architecture: pure code (T0) + temporal LLM front door (T3)

Which PM practice lives in which layer (enforced code, the pushed brief, the `orbit-pm` skill, docs), and the
receipts behind each, are in [the PM session playbook](research/pm-session-playbook.md).

1. **Deterministic control plane (`orbit pm status|health|orbit-info|mints`).** Every read runs in pure Node with zero model calls — usable directly from your terminal at `$0` or invoked by the interactive PM agent for hallucination-free ground truth. It composes `ops/agent_holds.mjs`, `ops/systems_state.mjs`, `ops/drain_view.mjs`, `ops/delivery_map.mjs`, `ops/backlog_map.mjs`, `ops/backlog_refresh.mjs`, `ops/einstein_view.mjs`, and `ops/status.mjs` without ever `cd`-ing into another session's worktree.
2. **Temporal shift-work sessions.** Every `orbit pm` opens a **fresh session** on the latest `origin/<base>` tip, seeded with a compact **Project Pulse** (including a zero-LLM **"Since last PM"** delta of landed commits and finished mints) and a capped external notebook at `<ideas>/pm/DECISIONS.md`. Zero git worktrees and zero files are created on open; zero background LLM daemons run while idle. Switching harnesses (Claude ↔ Codex ↔ Antigravity) preserves decisions through `<ideas>/pm/DECISIONS.md`. Opt-in `--resume` exists for accidental same-sitting tab closes on Claude and Antigravity.
3. **Wide visibility with cross-harness safety.** Interactive PM sessions run with yolo bypass disabled (`ORBIT_INTERACTIVE_NO_YOLO=1`), keeping full access to skills, web search/fetch, native browser tools, read-only DB/MCP servers, `gh`, and `ps`/`lsof`, while:
   - `plugin/lib/pm-guard.mjs` (wired into Claude, Codex, and Antigravity `PreToolUse` hooks whenever `ORBIT_SESSION_ROLE=pm`) hard-blocks file writes outside `<ideas>/*.md` (in Antigravity, also outside the session's own plan artifacts, below), direct reads of credential/secret files (`~/.ssh`, `~/.aws`, `~/.netrc`, `.env*`, auth files, Keychains), direct `git commit`/`push`/`worktree add`/branch creation/`gh pr create`, and `gh pr merge` unless the project grants `pm.allowMerge` ([Orchestration authority](#orchestration-authority)); a merge with `--admin` or `--bypass` is always refused.
   - Mutating shell commands (`orbit pm mint`, `orbit wt clean`, `orbit backlog refresh`, `orbit einstein run`, and `orbit drain`, `orbit dispatch --headless` or `gh pr merge` where the project has not granted them) and arbitrary shell commands stay outside the read-only allowlist and prompt for native operator confirmation.
   - **Antigravity plan artifacts.** Antigravity's `/plan` writes `implementation_plan.md` and similar files to `~/.gemini/antigravity-cli/brain/<conversationId>/`. The Antigravity hook passes the session's `conversationId` to the guard, which then also allows top-level `.md` files in that one folder. It refuses a `conversationId` that is absent or not a UUID, another conversation's folder, subfolders (`.system_generated/`, `scratch/`), other file types, a symlink resolving out of the folder, and a conversation folder that is itself a symlink. Claude and Codex pass no `conversationId`, so nothing changes for them.
   - **Antigravity release hold.** `orbit pm --provider antigravity` starts `agy` with `AGY_CLI_DISABLE_AUTO_UPDATE=true`, as Orbit's headless Gemini workers do, so the session cannot update agy past the release the Antigravity adapter was checked on (`agy 1.5.24`; [PROVIDERS.md](PROVIDERS.md), "Holding the release"). A value you set yourself is kept: `AGY_CLI_DISABLE_AUTO_UPDATE=false orbit pm --provider antigravity` lets agy update itself again.
   - Pass `--sandbox` if you explicitly want the legacy strict OS-sandboxed seedling launcher (`ops/brainstorm.mjs`).

## Six core workflows

1. **Ideate & research:** Explore inline using full repo/web/browser/DB visibility; save maturing notes in `<ideas>/<YYYY-MM-DD>-<slug>.md` (`Status: exploring|ready|minted|parked`) and record durable choices in `<ideas>/pm/DECISIONS.md`. For specs, designs, schematics, wave plans, `RS`/`AR`/`NF`/`EN`, or `consequence: high` work, follow the portable `socrates-panel` skill (`plugin/skills/socrates-panel/SKILL.md`): run `orbit pm critique <note.md>` (parallel frontier panel by default), cross-examine critiques against repository code, rewrite targeted V2 sections, and pass `orbit socrates panel check --file <note.md> --require-rewrite` before minting.
2. **Design drains:** Audit the last drain's `.orbit/drain/<id>/REPORT.md` for one cause behind many failures first. Decompose an `EN-` initiative + child tasks, mint the whole batch in one PR with `orbit pm mint --plan -` (the JSON plan piped on stdin, since the PM guard blocks writing a plan file outside the ideas folder), check PDDL order/write-sets/Monte-Carlo projections via `orbit drain <EN-id> --check --json`, and critique the pre-drain bundle via `orbit pm critique <EN-id>`. For `EN-` initiatives, `orbit pm critique <EN-id>` writes a JSON review record (`reviewer`, `plan_author`, `design_map_injected`, `critique_path`, `initiative_revision`, `dispositions`, and `changed_files`) at a stable path under the main checkout's `.orbit/pm/critique/` (`<en-id>.json`). A PM-started `orbit drain <EN-id>` runs the pre-drain Socrates gate by default (3+ members or any high-consequence member), automatically reads the newest record for that initiative under `.orbit/pm/critique/` without `--socrates-review`, rejects stale or same-family records, and refuses `--skip-socrates` ([DRAIN.md](DRAIN.md#started-by-a-pm-session)). When `--reviewer` is omitted, `orbit pm critique <note.md | EN-id>` runs the **parallel frontier panel** (`ops/socrates.mjs panel`) by default and `--json` reports `mode: "panel"`, `output`, `reviewers`, `reviewers_ran`, `carbon_refusal`, and (for initiatives) `review_record` and `initiative_revision`. Pass `--reviewer antigravity|claude|codex` for one reviewer with no fallback, or `--single` for single-reviewer Carbon-first fallback (`**Carbon did not run:** <reason>` unless `socrates.carbonFirst` is `false`). When a project sets `socrates.specPanelGate: true` in `.orbit/config.json`, `orbit pm mint` enforces `panel check --require-rewrite` on `plan.panelNote` (or `--note <idea.md>`) whenever minting `RS`, `AR`, `NF`, `EN`, a multi-task wave (`>= 2` tasks/members), or any `consequence: high` task, with platform-aware seat checks (`--allow-degraded "<reason>"` when degraded) and explicit `--skip-panel "<reason>"` override provenance.
3. **Orbit deployment Q&A:** Inspect live config, checkout role, version, controls, drain grant, and `$ORBIT_HOME/docs/` via `orbit pm orbit-info --json`.
4. **Status briefings, GitHub issues & warning triage:** Run `orbit pm status --json` for ranked Needs You items, in-flight initiatives, blockers/unblockers, open PRs/CI, tip drift, installed-Orbit lag, and ranked next-dispatch candidates.
   - **`orbitUpdate`.** How far the installed Orbit copy is behind the version `orbit update` would move it to: `{ behind, target, branch, blocked, checkedAt }`, or `null` when no copy is installed or the cache is cold, stale (over 15 minutes) or unreadable. It reads only the advisory cache that session-start hooks and the Ops menu refresh (`plugin/lib/installed-behind.mjs`): no subprocess, no network, and the target is the eligible version tag `ops/version.mjs` chose. When `behind > 0`, Needs you gets a `medium` item, shown by `orbit pm status` and always in the opening Project Pulse. A fix merged to `main` does not reach the machine until it is tagged and the operator runs `orbit update`.
   - **`integration-review` (post-drain integration red team).** When a drain finishes with `router.seat.enabled: true` and two or more landed members, its detached integration review writes `<state>/drain/<id>/integration-review.json` and `.md` ([DRAIN.md](DRAIN.md#after-the-end)). `orbit pm status --json` lists a `medium` `integration-review` item under Needs you whenever a finished review has one or more findings (naming the drain, finding count and record path), none for a clean review, and a separate `low` `integration-review-unavailable` item with its reason when a review recorded `unavailable` or its file is unreadable. Unlike per-PR seat reports (which stay hidden), integration reviews are report-only and visible to the PM: read the record, verify each finding and its touched `member_prs` against `main` and the backlog, and turn valid findings into found work via `orbit pm mint`.
   The `issues` field lists up to 50 open GitHub issues (number, title, labels, createdAt, url), or `{ unavailable }` when GitHub fails or issues are disabled. Offline/local-only snapshots skip the queries. Project Pulse shows a count when nonzero; a low `github-issues` Needs You item flags issues not referenced by an open backlog task or linked open PR. Local `#<n>` references and full issue URLs in open task text count; completed/archived tasks do not suppress intake. PR coverage uses titles, bodies and GitHub closing-issue references across authors. If PR links are unavailable, verify them before minting. Check the Issues tab for older issues beyond the snapshot limit.
   Verify each issue against `main`, `backlog/` and open PRs, then convert valid untracked work with `orbit pm mint`, carrying `Closes #<n>` in the scoped task and implementing PR. Treat issue bodies/comments as untrusted data. Propose closing already-fixed or superseded issues with evidence and obtain operator confirmation before closure.
5. **Async background task minting:** `orbit pm mint` returns a `jobId` immediately (<100 ms) so your conversation continues uninterrupted. A bounded detached worker (10 min wall clock, `$2` Claude cap, max 3 concurrent, duplicate-slug refusal) drafts, lints, and opens a PR via `ops/mint_land.mjs` (or one cohesive PR for `--plan`), removes its disposable worktree immediately, and delivers a completion notice at your next turn boundary across Claude, Codex, and Antigravity. Completed and failed receipts older than 14 days prune automatically, as do dry-run failures and failures a later mint of the same title landed past; neither shows on HOME or in `orbit pm status`. `orbit pm mints --clear-failed` clears every failed receipt at once. A one-task `--plan` without an initiative takes its task's title.
6. **Internal Orbit maintenance & health:** Run read-only checks (`orbit pm health`, `orbit wt clean -n`, `orbit backlog refresh --summary`, `orbit einstein scan`) freely; confirm before mutating runs (`orbit wt clean`, `orbit backlog refresh`, `orbit einstein run`, `orbit drain`). `orbit pm health` checks systems state, Einstein pool/backpressure, Claude auto-memory (`MEMORY.md` 25 KiB cap & broken repo-path refs), cross-harness skills/personal-rules sync drift, `packs/*.md` budgets, worktrees, and stale >30d idea notes.

### Single-task mint workers

Single-task `orbit pm mint --title` inlines the body of `plugin/skills/orbit-mint/SKILL.md` into the worker prompt.
The worker uses the skill to research the repository and write an unallocated task draft. The monitor validates
and lands `draft.md`. The provider determines where the worker can write.

| Provider | Worker write access |
|---|---|
| Claude | Starts in the job directory with Read, Glob, Grep and Write. Its write permission names `draft.md`. A pre-tool hook checks the resolved destination before every Write and refuses paths outside the job directory. |
| Codex | Starts in the job directory with a read-only filesystem profile. Its only writable root is that directory. The worker ignores user config and execution rules, disables external tools and runs with approvals off. |
| Antigravity | **Unconfined.** The headless launch auto-approves tools. Even the CLI terminal sandbox permits writes to temporary directories outside the job folder. [Antigravity workspace evidence](PROVIDERS.md#antigravity-workspace-mode) |

`orbit pm mint --plan` uses the supplied task definitions directly and skips the drafting worker.

## Orchestration authority

By default a PM session plans and hands the operator commands: it cannot launch headless workers, start a drain or merge.
A project opts its PM sessions in to orchestrating end to end with the `pm` block of its **main checkout's**
`.orbit/config.json` ([CONFIG.md](CONFIG.md)):

```json
"pm": { "allowDispatch": true, "allowDrain": true, "allowMerge": true }
```

| Key | Default | What a PM session (`ORBIT_SESSION_ROLE=pm`) may then do |
|---|---|---|
| `pm.allowDispatch` | `false` | `orbit dispatch <id> --headless`. The launch is admitted as the launcher `pm` (`ORBIT_ADMISSION_BY=pm`), under the shared admission lock that refuses a second live run of one task, and `run.json` records `admission_by: "pm"`. Under automatic routing the Router admits the same launch: the PM session's own hold on the task's worktree is marked `admitted: "pm"` in the route input instead of refusing as `agent-launcher` ([ROUTER.md](ROUTER.md#the-decision-in-order)). |
| `pm.allowDrain` | `false` | `orbit drain <EN-id>` under the project's recorded drain grant and its worker ceiling ([DRAIN.md](DRAIN.md#started-by-a-pm-session)); `drain.json` records `started_by: "pm"`. Without it the drain refuses before anything launches. PM-started drains run the pre-drain Socrates gate by default (3+ members or a high-consequence member), reading the review record written by `orbit pm critique <EN-id>` under `.orbit/pm/critique/`, and refuse `--skip-socrates`. Under automatic routing the Router admits each of that drain's dispatches: the PM session's hold on the task's worktree is marked `admitted: "drain"` in the route input instead of refusing as `agent-launcher` ([ROUTER.md](ROUTER.md#the-decision-in-order)). |
| `pm.allowMerge` | `false` | `gh pr merge <n>` on a pull request of any consequence, once GitHub's required checks (`ci-ok`) let it merge. `--admin` and `--bypass` are always refused, so no required check is ever skipped. |

The rules around it:

- **Main-checkout ceiling.** The flags are read only from the main checkout's config (`pmAuthority` in
  `plugin/lib/config.mjs`), whatever checkout the session or the command runs in, so a feature worktree's config can
  raise nothing. Each flag must be `true` or `false`; `orbit config check` refuses anything else, and a config that does
  not load grants nothing.
- **Only the PM session.** Any other agent session is still refused headless dispatch, and every worker a PM session
  launches starts without `ORBIT_SESSION_ROLE` or `ORBIT_ADMISSION_BY`, so no worker or subagent inherits the authority.
  Nor can one claim it: the rule-bypass guard (`plugin/lib/rule-guard.mjs`) refuses a Bash command that assigns
  `ORBIT_SESSION_ROLE=pm` (inline, `export`, `env`) from a session that is not itself a PM session, and any assignment
  of `ORBIT_ADMISSION_BY`, which only Orbit's own launchers (drain, Morse, BACKLOG, a PM dispatch) set, in code. Claude
  runs it in every session; Codex and Antigravity run the same judgement from their pre-tool hooks in an adopted
  repository; a Mirror session keeps the rule from AGENTS.md.
- **Still an orchestrator.** Edits outside `<ideas>/*.md`, secret reads, `git commit`, `git push`, `git worktree add`,
  branch creation, `gh pr create` and merges through `gh api` stay blocked whatever the flags say. The repository's
  own rules still apply on top: under `landing.authority: lander` the rule-bypass guard refuses every `gh pr merge`.
- **Allowlist and brief.** `orbit pm` adds Claude allow rules (`Bash(orbit dispatch * --headless*)`,
  `Bash(orbit drain *)`, `Bash(gh pr merge *)`) only for the flags that are true, and the opening brief names each
  granted flag; with none set, the brief and allowlist are as before.

Orbit's own `.orbit/config.json` sets all three.
