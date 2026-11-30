# Project Manager front door (`orbit pm`)

[Documentation index](README.md)

`orbit pm` is Orbit's single front door for any adopted repository — an interactive, temporal Project Manager session that works with your preferred model and harness (**Claude Code**, **Codex**, or **Antigravity**), backed by a zero-LLM deterministic control plane.

```bash
orbit pm [--provider claude|codex|antigravity] [--model <m>] [--effort <e>] [--topic <t>] [--note <file>] [--resume] [--sandbox] [--print-cmd]
orbit pm status [--offline] [--json]
orbit pm health [--json]
orbit pm orbit-info [--json]
orbit pm pulse [--offline]
orbit pm mint --title "<title>" [--type CODE] [--kind <kind>] [--brief <file>|-] [--note <idea.md>] [--provider claude|codex|antigravity] [--dry-run] [--json]
orbit pm mint --plan <plan.json> [--provider claude|codex|antigravity] [--dry-run] [--json]
orbit pm mints [--prune] [--json]
orbit pm critique <note.md | EN-id> [--reviewer claude|codex] [--json]
orbit pm notebook [--decide "<text>"] [--prune] [--json]
```

## Architecture: pure code (T0) + temporal LLM front door (T3)

1. **Deterministic control plane (`orbit pm status|health|orbit-info|mints`).** Every read runs in pure Node with zero model calls — usable directly from your terminal at `$0` or invoked by the interactive PM agent for hallucination-free ground truth. It composes `ops/agent_holds.mjs`, `ops/systems_state.mjs`, `ops/drain_view.mjs`, `ops/delivery_map.mjs`, `ops/backlog_map.mjs`, `ops/backlog_refresh.mjs`, `ops/einstein_view.mjs`, and `ops/status.mjs` without ever `cd`-ing into another session's worktree.
2. **Temporal shift-work sessions.** Every `orbit pm` opens a **fresh session** on the latest `origin/<base>` tip, seeded with a compact **Project Pulse** (including a zero-LLM **"Since last PM"** delta of landed commits and finished mints) and a capped external notebook at `<ideas>/pm/DECISIONS.md`. Zero git worktrees and zero files are created on open; zero background LLM daemons run while idle. Switching harnesses (Claude ↔ Codex ↔ Antigravity) preserves decisions through `<ideas>/pm/DECISIONS.md`. Opt-in `--resume` exists for accidental same-sitting tab closes on Claude and Antigravity.
3. **Wide visibility with cross-harness safety.** Interactive PM sessions run with yolo bypass disabled (`ORBIT_INTERACTIVE_NO_YOLO=1`), keeping full access to skills, web search/fetch, native browser tools, read-only DB/MCP servers, `gh`, and `ps`/`lsof`, while:
   - `plugin/lib/pm-guard.mjs` (wired into Claude, Codex, and Antigravity `PreToolUse` hooks whenever `ORBIT_SESSION_ROLE=pm`) hard-blocks file writes outside `<ideas>/*.md`, direct reads of credential/secret files (`~/.ssh`, `~/.aws`, `~/.netrc`, `.env*`, auth files, Keychains), and direct `git commit`/`push`/`worktree add`/`gh pr create|merge`.
   - Mutating shell commands (`orbit pm mint`, `orbit wt clean`, `orbit backlog refresh`, `orbit einstein run`, `orbit drain`) and arbitrary shell commands stay outside the read-only allowlist and prompt for native operator confirmation.
   - Pass `--sandbox` if you explicitly want the legacy strict OS-sandboxed seedling launcher (`ops/brainstorm.mjs`).

## Six core workflows

1. **Ideate & research:** Explore inline using full repo/web/browser/DB visibility; save maturing notes in `<ideas>/<YYYY-MM-DD>-<slug>.md` (`Status: exploring|ready|minted|parked`) and record durable choices in `<ideas>/pm/DECISIONS.md`.
2. **Design drains:** Decompose an `EN-` initiative + child tasks, mint the whole batch in one PR with `orbit pm mint --plan <plan.json>`, check PDDL order/write-sets/Monte-Carlo projections via `orbit drain <EN-id> --check --json`, and critique the pre-drain bundle via `orbit pm critique <EN-id>`.
3. **Orbit deployment Q&A:** Inspect live config, checkout role, version, controls, drain grant, and `$ORBIT_HOME/docs/` via `orbit pm orbit-info --json`.
4. **Status briefings:** Run `orbit pm status --json` for ranked Needs You items, in-flight initiatives, blockers/unblockers, open PRs/CI, tip drift, and ranked next-dispatch candidates.
5. **Async background task minting:** `orbit pm mint` returns a `jobId` immediately (<100 ms) so your conversation continues uninterrupted. A bounded detached worker (10 min wall clock, `$2` Claude cap, max 3 concurrent, duplicate-slug refusal) drafts, lints, and opens a PR via `ops/mint_land.mjs` (or one cohesive PR for `--plan`), removes its disposable worktree immediately, and delivers a completion notice at your next turn boundary across Claude, Codex, and Antigravity. Completed receipts older than 14 days prune automatically.
6. **Internal Orbit maintenance & health:** Run read-only checks (`orbit pm health`, `orbit wt clean -n`, `orbit backlog refresh --summary`, `orbit einstein scan`) freely; confirm before mutating runs (`orbit wt clean`, `orbit backlog refresh`, `orbit einstein run`, `orbit drain`). `orbit pm health` checks systems state, Einstein pool/backpressure, Claude auto-memory (`MEMORY.md` 25 KiB cap & broken repo-path refs), cross-harness skills/personal-rules sync drift, `packs/*.md` budgets, worktrees, and stale >30d idea notes.
