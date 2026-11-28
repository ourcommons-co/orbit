---
id: BF-MWQ3AWA6HXDX
title: "Router requalify: the Claude probe runs signed out under its scratch HOME on macOS"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A native Claude probe whose client reads its login from $HOME/Library/Keychains is signed in when the operator's HOME has a keychain folder, and a failed client run's own result text (for example "Not logged in") reaches the evidence instead of "1 !== 0"; the link is made once, never from the same HOME, and removing the scratch HOME leaves the operator's keychain in place.
    check:
      command: node --test --test-name-pattern "keychain" tests/router-practical.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/probes/native.mjs }
    - { kind: path, ref: lib/router/requalify.mjs }
  outputs:
    - { kind: interface, ref: "orbit router requalify: the claude/native probe signs in on macOS", ac: [AC1] }
  effects:
    writes: [lib/router/probes/native.mjs, tests/router-practical.test.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.309408, session: b45025e9-e3ef-4a5e-b48a-676321e4ecdd, usage: { input: 131, cache_creation: 119599, cache_read: 7867561, output: 38929 }, context_pct: 15.3 }
---

`orbit router requalify --settings <file>` always fails the claude/native probe on macOS. `nativeProbe`
(lib/router/probes/native.mjs) launches the real `claude` with the practical fixture's environment, whose HOME is a
scratch folder, and passes only CLAUDE_CONFIG_DIR from the operator. On macOS the client finds its subscription login
in the keychain under `$HOME/Library/Keychains`, so it starts signed out and exits 1 before any Agent call.

Seen 2026-11-21 during the Router renewal (rollout-2026-11-21), Claude Code 2.1.311: the operator's run wrote
`~/.orbit/router/requalify-3GzHJx/claude.json` with `"reason":"native Claude qualification failed\n\n1 !== 0\n"` and no
`guard.jsonl` (the guard never ran). The same flags under an empty scratch HOME with CLAUDE_CONFIG_DIR=~/.claude
returned `"result":"Not logged in · Please run /login"`, exit 1; under the operator's HOME they exit 0. Because the
Claude probe runs first and requalify stops at the first failure, the Codex probe (the one boundary actually blocking
activation, codex-cli 0.170.0) never ran.

Fix: link only `$HOME/Library/Keychains` into the scratch HOME before the launch (the approach in
RS-MVZTE3LGFNRJ's capped-LSP research), and put the client's own result text or stderr in the failure reason. The
operator's second run with the link alone still read "Not logged in": with an explicit `CLAUDE_CONFIG_DIR` the macOS
client looks up a differently named keychain entry (checked: scratch HOME + link + CLAUDE_CONFIG_DIR=~/.claude exits 1
"Not logged in"; the same without CLAUDE_CONFIG_DIR exits 0). So with the keychain linked the probe passes
CLAUDE_CONFIG_DIR only when the operator's own environment sets one.
