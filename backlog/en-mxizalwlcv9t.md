---
id: EN-MXIZALWLCV9T
title: Give Orbit a cloud mode for cloud Claude Code sessions
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "In a cloud session (CLAUDE_CODE_REMOTE=true), bin/orbit refuses each Mac-only command with its reason and exit 3; the plugin's cloud-project-hooks hook runs an adopted repository's own PreToolUse hook from a parent directory and blocks with exit 2 when it blocks, and does nothing outside the cloud or inside a single repository; cloud setup fetches the base branch and runs cloud.setup, recording a failure with its log; the cloud-session hook gives the cloud note and starts setup once per container; the REST fallback returns gh pr list's shape with ci-ok runs."
    check:
      command: node --test tests/cloud.test.mjs
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: docs/CLOUD.md says what works, what orbit refuses and why, and the four setup steps; docs/CONFIG.md lists cloud.setup; docs/README.md indexes CLOUD.md.
    check:
      command: "grep -q 'orbit cloud setup-script' docs/CLOUD.md && grep -q 'cloud.setup' docs/CONFIG.md && grep -q 'CLOUD.md' docs/README.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: bin/orbit }
    - { kind: path, ref: plugin/hooks/hooks.json }
    - { kind: path, ref: ops/status.mjs }
  outputs:
    - { kind: path, ref: plugin/lib/cloud.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/lib/cloud-hooks.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/lib/cloud-setup.mjs, ac: [AC1] }
    - { kind: path, ref: docs/CLOUD.md, ac: [AC2] }
  effects:
    writes: [bin/orbit, plugin/lib/cloud.mjs, plugin/lib/cloud-hooks.mjs, plugin/lib/cloud-setup.mjs, plugin/hooks/cloud-project-hooks.mjs, plugin/hooks/cloud-session.mjs, plugin/hooks/hooks.json, plugin/hooks/operations-list.mjs, plugin/hooks/launch-checkout-guard.sh, plugin/lib/config.mjs, ops/cloud.mjs, ops/status.mjs, lib/gh-rest.mjs, lib/operator-help.mjs, docs/CLOUD.md, docs/CONFIG.md, docs/README.md, tests/cloud.test.mjs]
    changes: [cli-surface, plugin-hook, config-schema]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Cloud Claude Code sessions (CLAUDE_CODE_REMOTE=true) run in an ephemeral Linux container: no installed copy, Keychain, launchd or headless claude -p; pushes only to the session branch; GitHub GraphQL refused; project threads start above the clones and run none of a repository's own hooks. Add a cloud mode: refuse Mac-only orbit commands with the reason, bridge adopted repositories' own PreToolUse hooks in project threads, run a per-repository cloud.setup at session start, fall back to REST for orbit status, and add orbit cloud doctor|setup|setup-script with docs/CLOUD.md.
