---
id: T-MX943OF46E0W
title: Keep orbit update from running agy update past the checked release
status: TODO
owner: agent
stream: implement
kind: bugfix
blocked_reason: null
created: 2026-12-04
origin: { by: operator }
type: BF
points: 2
depends_on: []
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: 'orbit update''s tools step (toolsStep and upgradeTools in lib/tools.mjs) no longer runs `agy update` when the installed agy is AGY_CHECKED.version; it reports a note naming the held release and how to move on purpose (agy update, then requalify), and `orbit tools upgrade agy` named explicitly still updates. The named test "R1: orbit update holds agy on the checked release" in tests/tools.test.mjs fails before the fix and passes after it.'
    check:
      command: 'grep -qF "R1: orbit update holds agy on the checked release" tests/tools.test.mjs && node --test --test-name-pattern="R1: orbit update holds agy on the checked release" tests/tools.test.mjs'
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
      ref: lib/tools.mjs
    - kind: path
      ref: tools.json
    - kind: path
      ref: lib/antigravity-adapter.mjs
  outputs:
    - kind: path
      ref: lib/tools.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/tools.mjs
      - tests/tools.test.mjs
      - docs/PROVIDERS.md
      - changelog.d/t-mx943of46e0w.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Found during BF-MX92AU0LNC8I. The Antigravity adapter refuses every agy release but `AGY_CHECKED.version`
(lib/antigravity-adapter.mjs), and Orbit's launches pass `AGY_CLI_DISABLE_AUTO_UPDATE=true` to hold it. But `orbit
update` itself moves agy: tools.json lists agy as `{ kind: 'self-update', command: 'agy', args: ['update'] }` with
`upstream: { kind: 'local-only' }`, and `upgradeTools` in lib/tools.mjs (`localOnlySelfUpdate`, about line 746) treats
every installed local-only self-update tool as needing an upgrade, so each `orbit update` (through `toolsStep`, called
from lib/adopt.mjs) runs `agy update`. CH-MX8HHOUV3L73 records that `orbit update` moved agy from 1.5.20 to 1.5.23 and
left every Gemini profile not ready until a requalification; on 2026-12-04 agy reached 1.5.24 the same day (the
binary is dated 08:45Z, and that day's activation recorded 1.5.24). The worker home's agy logs for that day show the
hold working, and the operator's own agy logs show no background updater run then, so the tools step is the likely
mover.

Fix: when the installed agy equals `AGY_CHECKED.version`, the automatic and default tools step skips `agy update`
and reports a note (held at the checked release; to move on purpose run `agy update` and requalify, docs/PROVIDERS.md
"Holding the release"). An explicit `orbit tools upgrade agy` still updates. An installed agy that is not the
checked release may still update, since Gemini profiles are already out until requalified. Add a changelog fragment
naming the change and the opt-out. Test: the tools.test.mjs sandbox with a stub agy at AGY_CHECKED.version; the
default upgrade records no `update` call and a note; naming agy explicitly records the call.
