---
id: EN-MX5G8HRRBMBK
title: Identify independently observable subagents and preserve their parent link
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - EN-MX5G8FBIK237
  - EN-MX5G8G4BYIRC
blocked_reason: null
created: 2026-12-02
origin:
  by: agent
  via: drain
  drain: en-mx5em9pgiuc7
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "Two simultaneous children of one parent get distinct names once disambiguated, while two concurrent same-type Claude SubagentStart events (whose payload lacks prompt and agent_transcript_path) remain pending/unreconciled at start—never assigning one sibling's name or receipt to the other—until SubagentStop or transcript lineage disambiguates them. Equal Claude child tokens under two parents remain distinct. Resolve a Codex child by its thread and verified parent, and a managed child by its own receipt. Replayed events preserve identity. For an opaque helper or inherited parent variable alone, return unknown self without creating a child binding."
    check:
      command: node --test tests/session-child-binding.test.mjs
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: Document lookup by a parent-scoped child ID, the child view of self and the unsupported-evidence result per provider.
    check:
      command: grep -qF 'parent-scoped child ID' docs/PROVIDERS.md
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
      ref: lib/router/children.mjs
    - kind: path
      ref: lib/router/delegation-guard.mjs
    - kind: path
      ref: lib/router/managed-child.mjs
    - kind: path
      ref: lib/session-native-evidence.mjs
    - kind: path
      ref: plugin/lib/claude-paths.mjs
    - kind: path
      ref: ops/agent_holds.mjs
    - kind: interface
      ref: Project session bindings and exact lookup
      from: EN-MX5G8FBIK237
  outputs:
    - kind: interface
      ref: Child session binding with verified lineage
      ac:
        - AC1
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC2
  effects:
    writes:
      - lib/session-names.mjs
      - lib/router/children.mjs
      - lib/router/delegation-guard.mjs
      - lib/router/managed-child.mjs
      - lib/session-native-evidence.mjs
      - tests/session-child-binding.test.mjs
      - docs/PROVIDERS.md
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Join Claude's native lifecycle events (`lib/router/children.mjs:601-607,711-723` via `lib/router/delegation-guard.mjs`), the Codex parent-thread metadata in `lib/session-native-evidence.mjs` and the managed child's own launch result (`lib/router/managed-child.mjs:149–160`). Because Claude's `SubagentStart` payload lacks prompt and `agent_transcript_path` (`lib/router/children.mjs:713-715,726`), two concurrent same-type Claude `SubagentStart` events remain pending/unreconciled at start—never assigning one sibling's name or receipt to the other—until `SubagentStop` or transcript lineage disambiguates them. Use a parent link only when verified. Show the name to a child through a qualified hook or brief; otherwise expose the evidenced parent-side lookup and return unknown for self. Keep child identity independent of workspace ownership and permission to launch another child. (`changelog.d/en-mx5g8hrrbmbk.md` is still written under `ALLOWED_SCOPE_EXTRAS` in `lib/task-readiness.mjs:43`, and `spec.consequence: high` covers `lib/router/**`.)

Use scratch parent records with realistic `SubagentStart`/`SubagentStop` payloads (including concurrent same-type Claude `SubagentStart` followed by `SubagentStop`/transcript disambiguation) and two Codex sibling rollouts. Check self and exact peer lookup after duplicate events and after a child exits. Exercise child creation only through fixtures. Mirror and Antigravity helpers without stable child evidence should create no independent binding.

Operator decision (2026-12-07): Q4 (Subagents) — Give independently evidenced children their own name plus a verified parent link; opaque helpers with no independent native ID remain `unknown` rather than sharing the parent's name.
