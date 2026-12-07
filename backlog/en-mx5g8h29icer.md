---
id: EN-MX5G8H29ICER
title: Show session identity at interactive launch and register hand-started sessions
type: EN
status: TODO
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
    covers: behaviour-test
    text: "Exercise managed interactive Claude (including --bg), Codex, Mirror and Antigravity, plus explicit orbit session register verification for hand-started sessions across provider stores: Claude transcript store, Codex rollout store, a raw receiptless Mirror conversation in Mirror's native store without .orbit/mirror/.../record.json, and an explicit unsupported-evidence diagnostic when hand-started Antigravity lacks local stream/run evidence. Self and peer lookup agree on the name. Verify resume, changed-ID clear, native rename, preserved explicit Claude names and two hand-started conversations sharing a folder. Missing evidence leaves self unknown."
    check:
      command: node --test tests/session-interactive-registration.test.mjs
      expected_exit: 0
  - id: AC2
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
---

Use the approved display and unmanaged registration policies. Associate background jobs by the job actually returned (`ops/dispatch_bg.mjs:31–43,80–85`). A daemon may lack the launcher's environment. Claude and Codex have distinct startup contexts. Specify per-provider hand-started `orbit session register` verification: Claude verifies against the Claude transcript store (`projects/<folder>/<uuid>.jsonl`), Codex verifies against the Codex rollout store (`sessions/.../rollout-...-<uuid>.jsonl`), Mirror checks the native conversation store (`~/.mirror/cli.db`) by extending `readNativeSessionEvidence` in `lib/session-native-evidence.mjs` so `.orbit/mirror/.../record.json` is not required for unmanaged receiptless Mirror conversations, and hand-started Antigravity returns an explicit `unsupported-evidence` diagnostic when local stream/run evidence (`runDir` with `run.json` and `events.jsonl`) is absent. Accept an explicit verified native lookup without representing it as proof of the caller's identity. Registration never needs to take a worktree lock. Keep operator-selected display names, provider permissions and resume restrictions. (`changelog.d/en-mx5g8h29icer.md` is still written under `ALLOWED_SCOPE_EXTRAS` in `lib/task-readiness.mjs:43` so `spec.effects.writes` stays within `MAX_WRITE_PATHS = 12`, and `spec.consequence: high` floors Router routing to `consequential` for `plugin/hooks/*.mjs`.)

Run the shell launch and **proposed** registration command against temporary project and provider homes, with two simultaneous job records and a reused daemon. Feed actual hook input shapes from the existing Codex and Antigravity fixtures. Test absent hooks, a hookless Mirror launch, a raw receiptless Mirror conversation without `.orbit/mirror/.../record.json`, and an unstreamed hand-started Antigravity `unsupported-evidence` diagnostic. Check the recorded binding and operator's command output, including when the native evidence belongs to another store.

Operator decision (2026-12-07): Q1 (Unit of identity) — Name the native provider conversation; verified resume keeps its name, while a fresh handover, retry, or `/clear` that allocates a new UUID gets a new name.
Operator decision (2026-12-07): Q2 (Persistence & spoken syntax) — Persist the project-local binding index without reusing retired names, using `adjective-noun` (`quiet-fern`, overflow `quiet-fern-2`) and mirroring `--name` onto eligible fresh Claude launches unless the operator passed an explicit name.
Operator decision (2026-12-07): Q3 (Hand-started sessions) — Keep hand-started registration explicit via `orbit session register` rather than auto-publishing raw launches on directory entry.
