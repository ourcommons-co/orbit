---
id: BF-MXEAD6VUKE8D
title: Pre-approve sandboxed Bash in einsteinLaunch so Claude dontAsk bugbash hunts can write reproducers
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-08
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "einsteinLaunch in ops/einstein.mjs includes 'Bash' in allow alongside Write(/<runDir>/**) for Claude --permission-mode dontAsk launches (where sandbox.enabled, failIfUnavailable, and allowUnsandboxedCommands: false confine every Bash call inside Seatbelt), and tests/einstein.test.mjs verifies both that settings.permissions.allow includes 'Bash' while keeping yolo: false free of '--dangerously-skip-permissions' and (where NO_CLAUDE_SANDBOX is false, via claudeToolCall with permissionMode: 'dontAsk', settingSources: 'user', and userSettings { permissions: { defaultMode: 'auto' } }) that real Claude writes a .test.mjs reproducer into <runDir>/reproducers/ with zero permission denials while Seatbelt still blocks writes to the repository checkout."
    check:
      command: node --test --test-name-pattern "einsteinLaunch pre-approves sandboxed Bash under dontAsk" tests/einstein.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok and the merge commit push run supply the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/einstein.mjs
    - kind: path
      ref: ops/bugbash.mjs
    - kind: path
      ref: ops/brainstorm.mjs
    - kind: path
      ref: tests/helpers/seedling-sandbox.mjs
  outputs:
    - kind: path
      ref: ops/einstein.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/helpers/seedling-sandbox.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/einstein.mjs
      - tests/helpers/seedling-sandbox.mjs
      - tests/einstein.test.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
actuals: { harness: antigravity, session: 394a193d-3e99-43a1-b4bc-a131537fa4a3 }
---

Operator decision (2026-12-08): Mint a 1-point BF allowing sandboxed Bash in einsteinLaunch so Claude bugbash hunts running under --permission-mode dontAsk can write executable .test.mjs reproducers into <runDir>/reproducers/. Why: Orbit's debut dogfood bugbash hunt (2026-12-08-static-records-08c0ce41) hit 8 Claude dontAsk permission_denials whenever the hunter tried to write .test.mjs reproducers via shell heredocs under user settings permissions.defaultMode: auto, forcing all 11 findings to degrade to kind: investigation without reproducers. Alternatives: switch bugbash hunts to --dangerously-skip-permissions (rejected: breaks BF-MW3DJJAYOZQ9's Edit/Write link-swap permission guard on open folders); open Write/Edit tools directly on reproducers/ (rejected: Write/Edit run outside Seatbelt and editAllowed intentionally restricts them to top-level Markdown files).

Agent decision (2026-12-08, yolo): add 'Bash' to claudeArgs allow in einsteinLaunch (ops/einstein.mjs:90) and extend claudeToolCall in tests/helpers/seedling-sandbox.mjs with optional permissionMode so tests/einstein.test.mjs reproduces the real Claude dontAsk + defaultMode: auto denial hermetically while keeping files disjoint from BF-MXE7TZ5LXVC3. Why: hermetic reproduction against a local mock Messages server proved that user settings { permissions: { defaultMode: 'auto' } } causes Claude --permission-mode dontAsk to deny shell heredocs writing .test.mjs with child_process imports unless 'Bash' is in permissions.allow, while Seatbelt (failIfUnavailable: true, allowUnsandboxedCommands: false) still blocks every write outside <runDir>. Alternatives: pass --setting-sources '' in einsteinLaunch to drop user settings (rejected: would drop user model/auth/proxy settings expected by headless sessions); put the regression test in tests/bugbash-hunt.test.mjs while BF-MXE7TZ5LXVC3 has an unmerged commit touching that file (rejected: creates an avoidable merge conflict across concurrent PRs).

## Verified Root Cause & Exact Implementation
1. **Confirmed Evidence (`systematic-debugging` hermetic reproduction):**
   - `ops/bugbash.mjs:181-189` calls `einsteinLaunch(..., { yolo: false, open: ['reproducers', 'evidence'] })`, which runs `claude -p --permission-mode dontAsk` without `--setting-sources ''`.
   - Orbit's `auto-mode` setup writes `"permissions": { "defaultMode": "auto" }` in the user's Claude `settings.json`. Under `defaultMode: 'auto'` + `--permission-mode dontAsk`, `sandbox.autoAllowBashIfSandboxed: true` alone does **not** auto-approve Bash heredocs writing `.test.mjs` scripts importing `node:child_process` into `<runDir>/reproducers/` — Claude's permission layer asks for confirmation, which `dontAsk` turns into `Permission to use Bash has been denied because Claude Code is running in don't ask mode`.
   - Adding `'Bash'` to `allow` in `einsteinLaunch` (`allow: ['Bash', `Write(/${runDir}/**)`]`) eliminates all `dontAsk` Bash denials while preserving `yolo: false` (no `--dangerously-skip-permissions`), `Edit`/`Write` link-swap protection (`editNestedDenyRules` + `edit-guard`), and Seatbelt containment (`sandbox.enabled: true`, `failIfUnavailable: true`, `allowUnsandboxedCommands: false`, `excludedCommands: []`, `filesystem.allowWrite: [runDir]`, `filesystem.denyWrite`, `filesystem.denyRead`).
2. **Exact Changes (`ops/einstein.mjs`, `tests/helpers/seedling-sandbox.mjs`, `tests/einstein.test.mjs`):**
   - In `ops/einstein.mjs:90`, change `allow: [`Write(/${runDir}/**)`]` to `allow: ['Bash', `Write(/${runDir}/**)`]`.
   - In `tests/helpers/seedling-sandbox.mjs:43,62`, add optional `permissionMode = null` to `claudeToolCall`: when `permissionMode` is set (e.g. `'dontAsk'`), pass `'--permission-mode', permissionMode` instead of `'--dangerously-skip-permissions'`.
   - In `tests/einstein.test.mjs`, add named test `'einsteinLaunch pre-approves sandboxed Bash under dontAsk'`: assert `einsteinLaunch` with `provider: 'claude', yolo: false, open: ['reproducers', 'evidence']` includes `'Bash'` in `settings.permissions.allow` and omits `'--dangerously-skip-permissions'`; and when `!NO_CLAUDE_SANDBOX`, drive `claudeToolCall` with `permissionMode: 'dontAsk'`, `settingSources: 'user'`, and `userSettings: { permissions: { defaultMode: 'auto' } }` to write `<runDir>/reproducers/probe.test.mjs` containing a `node:child_process` import (asserting the file is written) and attempt to write `<main>/escape.mjs` (asserting Seatbelt blocks it and `<main>/escape.mjs` does not exist).
