---
id: T-MX943NZT4B8N
title: Hold the Antigravity PM mint worker on the checked agy release
status: TODO
owner: agent
stream: implement
kind: bugfix
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
type: BF
points: 1
depends_on: []
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: 'The Antigravity PM mint worker (ops/pm_mint.mjs, `orbit pm mint --provider antigravity`) starts agy with AGY_CLI_DISABLE_AUTO_UPDATE=true unless the caller set it, keeping an explicit value such as false; the named test "R1: the Antigravity mint worker holds the checked agy release" in tests/pm-mint.test.mjs fails before the fix and passes after it, and claude and codex workers get no agy variable.'
    check:
      command: 'grep -qF "R1: the Antigravity mint worker holds the checked agy release" tests/pm-mint.test.mjs && node --test --test-name-pattern="R1: the Antigravity mint worker holds the checked agy release" tests/pm-mint.test.mjs'
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/pm_mint.mjs
    - kind: path
      ref: lib/antigravity-adapter.mjs
  outputs:
    - kind: path
      ref: ops/pm_mint.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/pm_mint.mjs
      - tests/pm-mint.test.mjs
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
---

Found during BF-MX92AU0LNC8I, which held the interactive `orbit pm --provider antigravity` launch and the `agy` shell
wrapper on the checked release. The PM's background mint worker is a third launch with the same gap.

`workerInvocation({ provider: 'antigravity' })` in ops/pm_mint.mjs returns `agy -p <prompt> --output-format stream-json
--dangerously-skip-permissions` with no environment of its own, and `runBounded` starts it with `mintWorkerEnv(process.env)`,
which only drops `ORBIT_SESSION_ROLE`. Unless the operator's profile exports `AGY_CLI_DISABLE_AUTO_UPDATE=true`, every
Antigravity mint spawns agy's background updater (docs/PROVIDERS.md, "Holding the release"), which can replace
`~/.local/bin/agy` past `AGY_CHECKED.version` in lib/antigravity-adapter.mjs and take every Gemini profile out until a
requalification.

Fix: give the Antigravity worker `AGY_CLI_DISABLE_AUTO_UPDATE` from `HOLD_RELEASE` (lib/antigravity-adapter.mjs) unless
the caller's environment already sets a non-empty value, the same rule `buildPmLaunch` in ops/pm.mjs follows since
BF-MX92AU0LNC8I. Test: a stub `agy` on PATH logs its environment; an Antigravity mint run without the variable sees
`true`, with `AGY_CLI_DISABLE_AUTO_UPDATE=false` sees `false`; Claude and Codex workers see no agy variable.

Separate, not in scope: this worker runs agy under the operator's own HOME, not a dedicated worker home.
