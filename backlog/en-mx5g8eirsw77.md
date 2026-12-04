---
id: EN-MX5G8EIRSW77
title: Resolve exact native session evidence across provider stores
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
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
    text: Given a provider, native ID, store and project evidence, return the verified identity and its source. A fixture for each of Claude, Codex, Mirror and Antigravity distinguishes a root, an explicitly evidenced child and unknown lineage where applicable. Malformed IDs, unreadable or mismatching records and ambiguous store matches produce explicit unresolved results.
    check:
      command: node --test tests/session-native-evidence.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: Describe how to read exact native session evidence and when the provider cannot establish a binding.
    check:
      command: grep -qF 'exact native session evidence' docs/PROVIDERS.md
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
      ref: plugin/lib/claude-paths.mjs
    - kind: path
      ref: chain/codex.mjs
    - kind: path
      ref: ops/mirror_dispatch.mjs
    - kind: path
      ref: lib/antigravity-adapter.mjs
  outputs:
    - kind: interface
      ref: Exact provider evidence reader
      ac:
        - AC1
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC2
  effects:
    writes:
      - lib/session-native-evidence.mjs
      - tests/session-native-evidence.test.mjs
      - docs/PROVIDERS.md
      - changelog.d/en-mx5g8eirsw77.md
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
unblock:
  kind: build
  effort: hard
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23468-db4a-7790-9b58-5a1ca073d5c3, usage: { input: 60291, cache_read: 1196032, output: 11345 }, context_pct: 34.7 }
---

Implement a read-only adapter over the existing evidence. Claude's project-folder resolver is in plugin/lib/claude-paths.mjs:29–62. Codex filename lookup in chain/codex.mjs:64–82 needs the rollout metadata checked as in lib/router/managed-child.mjs:49–57. Mirror already cross-checks the native store in ops/mirror_dispatch.mjs:337–349. Antigravity reports its ID in the selected worker's stream (lib/antigravity-adapter.mjs:383–390). Limit the result to identity, evidence scope and lineage when available. Preserve the existing transcript command's exit codes and newest-copy semantics. Naming policy and persistent state are outside this task.

Exercise the exported reader with temporary provider homes, a worktree-only Claude transcript, a worker-home Codex rollout, matching and conflicting Mirror store rows, and Antigravity launch evidence. Include two threads sharing a cwd and the same native token in different namespaces. Assert the returned tuple or unresolved reason. Keep launchers out of these tests.

## Agent decisions

Agent decision (2026-12-02, yolo): Require an explicit store and recorded workspace for each lookup. Why: the same token can belong to different worker homes. Alternatives: search every home and use the first match (rejected: discovery order would select the identity); choose the latest copy (rejected: modification time only establishes activity).
