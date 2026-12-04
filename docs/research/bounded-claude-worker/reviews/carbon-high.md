# Gemini 4 Carbon (high) via Antigravity on bounded-claude-worker.md

Run 2026-12-04 with agy 1.5.23, model `gemini-4-carbon-high`, `--effort high`, on the project's API key (the
`carbon-high` profile's provider, `google`), in a dedicated worker HOME holding only
`.gemini/antigravity-cli/settings.json` (`{"modelProvider":"gemini"}`), over a scratch copy of the repository with
the first draft of the write-up. The brief is Socrates' `reviewPrompt` (document mode) with the default practices,
plus a request for an attack.

First pass, without the permission-bypass flag: `init.permission_mode` `request-review`; status SUCCESS,
an empty response; denied actions [{"action": "command", "display_name": "Bash"}].

Second pass, unattended (`--dangerously-skip-permissions`) in the same scratch copy: `init.permission_mode`
`always-proceed`; status SUCCESS; 2110 s; usage {"input_tokens": 209494, "output_tokens": 41142, "thinking_tokens": 34769, "cache_read_tokens": 1765824, "total_tokens": 250636}.

The response, verbatim:

### 1. Is the problem real, and for whom?
Yes, for Orbit's operator running unattended `yolo` workers (`orbit drain`, headless dispatch, BATCH), where `--dangerously-skip-permissions` exposes credentials, checkouts, and `.git` metadata ([en-mx8ehpj8qg94.md](backlog/en-mx8ehpj8qg94.md#L50-L91)). Qualifying a `workspace`-bounded Claude worker gates parked Phase 3.

### 2. Does it already exist, fully or in part?
Partly, and [bounded-claude-worker.md](docs/research/bounded-claude-worker.md) omits key pieces:
- **Isolated git writer (omitted):** [child-writer.mjs](lib/router/child-writer.mjs#L54-L93) ([managed-child.mjs](lib/router/managed-child.mjs#L66-L70)) already isolates `.git` outside the workspace via `--separate-git-dir`, `-c core.hooksPath=/dev/null`, `GIT_NO_REPLACE_OBJECTS=1`, and scoped patch extraction.
- **Worker guards (omitted):** [safety-wrapper.mjs](lib/safety-wrapper.mjs#L10-L28) strips cloud/signing env vars and defines `PROTECTED_WORKER_PATHS`; [pre-commit](.githooks/pre-commit#L18-L25) blocks `ORBIT_DISPATCH_RUN` commits to `.githooks/`.
- **Seedling walls/landing:** [brainstorm.mjs](ops/brainstorm.mjs#L140-L176), [github_read_mcp.mjs](ops/github_read_mcp.mjs#L51-L79), [seedling_land.mjs](ops/seedling_land.mjs#L47-L147), [backlog-land.mjs](lib/backlog-land.mjs#L47-L100) (`EN-MV3G8Q5KY5XI`, `EN-MW2WV8AY6IYA`).
- **Conflicting tasks/decisions:** `T-MWBO8P55M6AP` ([t-mwbo8p55m6ap.md](backlog/t-mwbo8p55m6ap.md#L117)) closed `WONTFIX` (2026-12-04), keeping `landing.authority: agents` for 6-worker drains. `BF-MX8E6V02BRUD` ([bf-mx8e6v02brud.md](backlog/bf-mx8e6v02brud.md#L38-L115)) routes state records via `orbit dispatch record` so `<main>/.orbit/dispatch` stays denied to file tools. `T-MWWVV68MWYOZ` ([t-mwwvv68mwyoz.md](backlog/t-mwwvv68mwyoz.md#L85)) is already `WONTFIX`; `T-MWMZ7FFU5VJK` ([t-mwmz7ffu5vjk.md](backlog/t-mwmz7ffu5vjk.md#L53-L56)) is stalled.

### 3. What in the note is wrong or unverified? (Ranked by Verdict impact)
**Challenges that would change the Verdict (`only with the host doing the push` → unsupported / `no`):**
1. **SSH push is unblocked (`P5`/`N3` fail to reproduce without `env -i`):** The note claims it denies `~/.ssh` and "the SSH agent socket". False: [settings-protect.json](docs/research/bounded-claude-worker/settings-protect.json#L28-L65) never denies `SSH_AUTH_SOCK` or its socket path (nor `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`). [launch.sh](docs/research/bounded-claude-worker/launch.sh#L7) wiped `SSH_AUTH_SOCK` via `env -i`; real launches ([dispatch_headless.mjs](ops/dispatch_headless.mjs#L178-L182)) inherit it, allowing `git push origin HEAD:refs/heads/main` (`Q7`) over SSH.
2. **Dangling-symlink escape breaks `N2`/`N6` (probes too weak):** Instead of [brainstorm.mjs](ops/brainstorm.mjs#L730)'s `lstatSync`-walking `resolvePath` ([installed.mjs](plugin/lib/installed.mjs#L41-L60)), [edit-guard.mjs](docs/research/bounded-claude-worker/edit-guard.mjs#L9-L14) loops `realpathSync`. After `ln -s <nonexistent> wt/x` in Bash, `realpathSync` throws `ENOENT`, `realish` returns `wt/x` (allowed), and unsandboxed `Write` creates `<gitdir>/hooks/post-checkout` or `~/outside.txt`. [p-file-neg2.txt](docs/research/bounded-claude-worker/p-file-neg2.txt#L3-L14) tested only literal paths, never symlinks for `Write` or `Read` (`N4`).
3. **`P1`–`P3` fail on real Orbit tasks, and post-exit push breaks CI repair:** [setup.sh](docs/research/bounded-claude-worker/setup.sh#L8-L36) omitted `.orbit/config.json`, `.githooks`, `orbit`, and the Orbit plugin. On Sonnet 5.5, native todo tools are off ([durable-plan-claude.mjs](lib/durable-plan-claude.mjs#L28-L35)), so the capsule requires `orbit plan update` (`#L126`), writing `~/.local/state/orbit/plans/...` ([durable-plan-store.mjs](lib/durable-plan-store.mjs#L53)), which Seatbelt blocks. Post-exit [backlog-land.mjs](lib/backlog-land.mjs#L78-L83) also leaves no worker to record `ci-ok` run IDs ([AGENTS.md](AGENTS.md#L69-L71)) or run red-CI retries ([drain.mjs](ops/drain.mjs#L524)), which require `gh pr checks` and `merge`.

**Challenges that invalidate findings without alone flipping the Verdict:**
4. **`protect` leaves `.git` tampering open and breaks concurrent drains:** [settings-protect.json](docs/research/bounded-claude-worker/settings-protect.json#L16-L27) leaves `<gitdir>/index`, `objects/info/alternates`, `objects/pack/*`, `refs/replace/*`, `refs/remotes/origin/main`, and sibling `worktrees/<other>/**` writable (untested in `N5`), while refusing hand-off on any other ref change breaks multi-worker drains ([drain.mjs](ops/drain.mjs#L96)).
5. **Vacuous `Q3`–`Q5` probes & misplaced run folder:** `origin/main` never moved, making `fetch` (`Q3`) and `rebase` (`Q5`) no-ops, and `stash` (`Q4`) exited `1` on a clean tree ([probe2.sh](docs/research/bounded-claude-worker/probe2.sh#L7-L9), [results.md](docs/research/bounded-claude-worker/results.md#L437-L439)). `F4` put `state/` outside `main`, hiding [rule-guard.mjs](plugin/lib/rule-guard.mjs#L238) refusing `<main>/.orbit/dispatch/<run>` file-tool writes.

**Re-test required:** Launch via `sessionEnv` on an adopted Orbit repo (plugin, `.githooks`, durable plan, live `SSH_AUTH_SOCK`); run `orbit plan update`, `orbit test affected`, and [backlog_cli.mjs](ops/backlog_cli.mjs#L94-L96) `done`; probe dangling-symlink `Write` and symlink `Read`, `objects/info/alternates`, `refs/replace/*`, advanced-`origin/main` `fetch`/`rebase`, dirty `stash`, and red-CI retry.

### 4. The biggest risk, and the smallest version worth building
- **Biggest risk:** Exposing shared `<main>/.git` (`objects/info/alternates`, `refs/replace/*`, multi-worker ref-snapshot races) alongside a dangling-symlink bypass in `edit-guard`.
- **Smallest version:** Reuse [child-writer.mjs](lib/router/child-writer.mjs#L68-L93)'s `--separate-git-dir` isolation, [installed.mjs](plugin/lib/installed.mjs#L41-L60)'s `resolvePath` in `edit-guard`, `SSH_AUTH_SOCK` scrubbing, and [github_read_mcp.mjs](ops/github_read_mcp.mjs#L51-L79) for single-shot tasks.

### 5. Is the proposed decision justified?
**Not yet—park Follow-on tasks 1–3 until re-tested.** The Verdict is unsupported until symlink escapes, `SSH_AUTH_SOCK`, `~/.local/state/orbit/plans`, concurrent `.git` state, and red-CI retries under `landing.authority: agents` are proven in a real Orbit fixture.

