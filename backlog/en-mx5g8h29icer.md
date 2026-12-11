---
id: EN-MX5G8H29ICER
title: Show session identity at interactive launch and register hand-started sessions
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - EN-MX5G8FBIK237
blocked_reason: null
created: 2026-12-02
origin:
  by: agent
  via: drain
  drain: en-mx5em9pgiuc7
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Exercise managed interactive Claude (including --bg), Codex, Mirror and Antigravity, plus explicit orbit session register verification for hand-started sessions across provider stores: Claude transcript store, Codex rollout store, a raw receiptless Mirror conversation in Mirror's native store without .orbit/mirror/.../record.json, and an explicit unsupported-evidence diagnostic when hand-started Antigravity lacks local stream/run evidence. Self and peer lookup agree on the name. Verify resume, changed-ID clear, native rename, preserved explicit Claude names and two hand-started conversations sharing a folder. Missing evidence leaves self unknown."
    check:
      command: node --test tests/session-interactive-registration.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: Document orbit session register, supported native evidence, which launches show a spoken name and how to look up an unmanaged conversation from another worktree.
    check:
      command: grep -qF 'orbit session register' docs/PROVIDERS.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: doc
      ref: docs/research/session-identity.md
    - kind: path
      ref: lib/session-native-evidence.mjs
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: ops/dispatch_bg.mjs
    - kind: path
      ref: codex/hooks/session-start.mjs
    - kind: path
      ref: ops/mirror_dispatch.mjs
    - kind: path
      ref: plugin/antigravity/orbit/hooks/session-start.mjs
    - kind: interface
      ref: Project session bindings and exact lookup
      from: EN-MX5G8FBIK237
  outputs:
    - kind: interface
      ref: Interactive session naming and explicit registration
      ac:
        - AC1
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC2
  effects:
    writes:
      - ops/agents.zsh
      - ops/dispatch_bg.mjs
      - ops/mirror_dispatch.mjs
      - plugin/hooks/*.mjs
      - codex/hooks/session-start.mjs
      - plugin/antigravity/orbit/hooks/session-start.mjs
      - lib/session-names.mjs
      - lib/session-native-evidence.mjs
      - bin/orbit
      - lib/operator-help.mjs
      - tests/session-interactive-registration.test.mjs
      - docs/PROVIDERS.md
    changes:
      - cli-surface
      - plugin-hook
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: standard
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 10.763529, session: b091f69a-1696-4715-b627-adaddf008eb4, usage: { input: 270, cache_creation: 310628, cache_read: 30037223, output: 113499 }, context_pct: 32.3 }
---

Use the approved display and unmanaged registration policies. Associate background jobs by the job actually returned (`ops/dispatch_bg.mjs:31–43,80–85`). A daemon may lack the launcher's environment. Claude and Codex have distinct startup contexts. Specify per-provider hand-started `orbit session register` verification: Claude verifies against the Claude transcript store (`projects/<folder>/<uuid>.jsonl`), Codex verifies against the Codex rollout store (`sessions/.../rollout-...-<uuid>.jsonl`), Mirror checks the native conversation store (`~/.mirror/cli.db`) by extending `readNativeSessionEvidence` in `lib/session-native-evidence.mjs` so `.orbit/mirror/.../record.json` is not required for unmanaged receiptless Mirror conversations, and hand-started Antigravity returns an explicit `unsupported-evidence` diagnostic when local stream/run evidence (`runDir` with `run.json` and `events.jsonl`) is absent. Accept an explicit verified native lookup without representing it as proof of the caller's identity. Registration never needs to take a worktree lock. Keep operator-selected display names, provider permissions and resume restrictions. (`changelog.d/en-mx5g8h29icer.md` is still written under `ALLOWED_SCOPE_EXTRAS` in `lib/task-readiness.mjs:43` so `spec.effects.writes` stays within `MAX_WRITE_PATHS = 12`, and `spec.consequence: high` floors Router routing to `consequential` for `plugin/hooks/*.mjs`.)

Run the shell launch and **proposed** registration command against temporary project and provider homes, with two simultaneous job records and a reused daemon. Feed actual hook input shapes from the existing Codex and Antigravity fixtures. Test absent hooks, a hookless Mirror launch, a raw receiptless Mirror conversation without `.orbit/mirror/.../record.json`, and an unstreamed hand-started Antigravity `unsupported-evidence` diagnostic. Check the recorded binding and operator's command output, including when the native evidence belongs to another store.

Operator decision (2026-12-07): Q1 (Unit of identity) — Name the native provider conversation; verified resume keeps its name, while a fresh handover, retry, or `/clear` that allocates a new UUID gets a new name.
Operator decision (2026-12-07): Q2 (Persistence & spoken syntax) — Persist the project-local binding index without reusing retired names, using `adjective-noun` (`quiet-fern`, overflow `quiet-fern-2`) and mirroring `--name` onto eligible fresh Claude launches unless the operator passed an explicit name.
Operator decision (2026-12-07): Q3 (Hand-started sessions) — Keep hand-started registration explicit via `orbit session register` rather than auto-publishing raw launches on directory entry.

## Agent decisions

Agent decision (2026-12-08, yolo): A fresh foreground Claude launch's native display name is `<spoken-name>` followed by its `T-` task label (`quiet-fern T-ABC...-title`), and an operator's `-n`/`--name` (including the `--bg` dispatch's own name) is kept unchanged. Why: carries out Q2's `--name` mirroring while keeping the task id that agent view and /resume showed before. Alternatives: spoken name alone (rejected: drops the task id the existing naming exists to show); task label alone, as before (rejected: contradicts Q2's approved `--name` mirroring).
Agent decision (2026-12-08, yolo): The wrapper preallocates `--session-id` for every eligible fresh foreground Claude launch (reusing the router's when routed) and binds at exit through `orbit session finish`, with the startup hook as the in-session display path. Why: a launch whose hooks never ran still binds its exact conversation, and binding never depends on a Stop hook. Alternatives: bind from a new Stop hook after each turn (rejected: another per-turn hook on every session for a one-time join); rely on the SessionStart hook only (rejected: absent hooks would leave the name pending forever).
Agent decision (2026-12-08, yolo): `claude --bg` binds only through the job its own launch printed (`dispatch_bg.mjs --session-launch-ref`), and no launch reference is exported to a background session. Why: Claude's daemon may predate the shell, so an exported reference can be stale or absent; the returned job is the one exact join. Alternatives: export ORBIT_SESSION_LAUNCH_REF to the daemon (rejected: a reused daemon carries an older shell's reference); match the newest job in the worktree (rejected: two simultaneous jobs make that ambiguous).
Agent decision (2026-12-08, yolo): A managed Mirror dispatch's name binds receiptless (Mirror's native store plus the hosted provider), not through `.orbit/mirror/.../record.json`. Why: a later dispatch in the same worktree rewrites record.json, which would turn an old binding into a record-mismatch conflict. Alternatives: bind with recordFile (rejected: that later conflict); skip naming Mirror tabs (rejected: AC1 covers a hookless Mirror launch).
Agent decision (2026-12-08, yolo): `ORBIT_NO_SESSION_NAME=1` is the adopter opt-out for launch naming; `plugin/hooks/hooks.json` gains the `session-name.mjs` SessionStart entry and `tests/fixtures/review-coverage.json` maps it, beyond `spec.effects.writes`. Why: a new hook must be registered to run, and the pre-screen needs its test mapping; neither path is protected. Alternatives: fold the hook into an existing SessionStart hook such as operations-list.mjs (rejected: mixes unrelated duties in one hook); leave the hook unmapped (rejected: every PR touching it falls open to the full shards).
Agent decision (2026-12-08, yolo): Did not re-run the Socrates frontier panel (R-spg1) during execution. Why: the skill gates drafting a spec or plan before minting or draining; this task's spec was minted and operator-decided, and the panel spends three paid reviewer runs. Alternatives: run `orbit socrates panel` on a design note now (rejected: no new spec to mint, and paid); route to the operator (rejected: not an operator decision under yolo).
Agent decision (2026-12-08, yolo): The router launch-site fixtures (`tests/helpers/router-site.mjs`, one launch in `tests/router-request.test.mjs`) set `ORBIT_NO_SESSION_NAME=1`, and the stranded-resume test reads the brief as the last argument. Why: those tests pin the router's exact argv, which session naming now extends with `--session-id` and `-n`; naming has its own test file. Alternatives: rewrite every exact-argv assertion to skip the naming flags (rejected: spreads naming knowledge across router tests); add naming flags after the prompt (rejected: the prompt must stay the last positional argument).
Agent decision (2026-12-08, yolo): A hookless managed Codex launch (no Orbit SessionStart hook in `$CODEX_HOME/hooks.json`) carries its name at the start of the operator's prompt; a launch with no prompt shows it only at launch. Why: the prompt is the only channel Codex reads without a hook, and inventing a prompt would start an unrequested turn. Alternatives: always pass a name-only prompt (rejected: starts a turn the operator did not ask for); pass it through `-c` developer instructions (rejected: unqualified Codex config key that a pinned version may refuse).
Agent decision (2026-12-08, yolo): On a startup hook, a stored binding whose native evidence is missing is withheld (nothing shown), and one the store contradicts is shown as in conflict. Why: matches resumeSession's verification, and a stale name never reads as current. Alternatives: show missing-evidence bindings with a warning (rejected: a resumed session would still read the name as its own); always show the stored name (rejected: the seat's finding).
Agent decision (2026-12-08, yolo): A receiptless Mirror binding stores no hosted provider, and `orbit session register --host` counts only with `--record-file`. Why: cli.db records cwd and model, never the route. Alternatives: keep the caller's --host as an unverified hint (rejected: it would read as verified evidence); refuse --host without --record-file (rejected: needlessly breaks a harmless flag).
