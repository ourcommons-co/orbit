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
blocked_reason: null
created: 2026-12-02
origin:
  by: agent
  via: drain
  drain: en-mx5em9pgiuc7
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: Two simultaneous children of one parent have distinct names, and equal Claude child tokens under two parents remain distinct. Resolve a Codex child by its thread and verified parent, and a managed child by its own receipt. Replayed events preserve identity. For an opaque helper or inherited parent variable alone, return unknown self without creating a child binding.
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
      ref: lib/router/managed-child.mjs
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
      - lib/router/managed-child.mjs
      - lib/session-native-evidence.mjs
      - tests/session-child-binding.test.mjs
      - docs/PROVIDERS.md
      - changelog.d/en-mx5g8hrrbmbk.md
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Join Claude's native lifecycle events (lib/router/children.mjs:591–602), the Codex parent-thread metadata in tests/ops-tooling-agent-holds.test.mjs:464 and the managed child's own launch result (lib/router/managed-child.mjs:149–160). Use a parent link only when verified. Show the name to a child through a qualified hook or brief; otherwise expose the evidenced parent-side lookup and return unknown for self. Keep child identity independent of workspace ownership and permission to launch another child.

Use scratch parent records with realistic SubagentStart/Stop payloads and two Codex sibling rollouts. Check self and exact peer lookup after duplicate events and after a child exits. Exercise child creation only through fixtures. Mirror and Antigravity helpers without stable child evidence should create no independent binding.

Operator decision (2026-12-07): Q4 (Subagents) — Give independently evidenced children their own name plus a verified parent link; opaque helpers with no independent native ID remain `unknown` rather than sharing the parent's name.
