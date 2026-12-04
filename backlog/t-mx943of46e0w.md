---
id: T-MX943OF46E0W
title: Keep orbit update from running agy update past the checked release
status: DONE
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
    done: true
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.191044, session: eecea8bb-72b1-4f3f-9ecd-986298410217, usage: { input: 48, cache_creation: 71770, cache_read: 1741758, output: 13417 }, context_pct: 8.8 }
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

## Root cause

Hypothesis (stated before the fix): `upgradeTools` in lib/tools.mjs sets `localOnlySelfUpdate` for every installed
self-update tool whose upstream is `local-only`, so `needsUpgrade` is true for agy on every run and the loop calls
`agy update` with no regard for `AGY_CHECKED.version`. Confirmed if a stub agy at `AGY_CHECKED.version` records an
`update` call from `toolsStep`; refuted if it records none (then the mover is elsewhere).

Reproduction: `node --test --test-name-pattern="R1" tests/tools.test.mjs` on the parent commit (25bb6e6) failed
"R1: orbit update holds agy on the checked release" with `toolsStep (automatic: true) must not run agy update`,
actual 1, expected 0. The stub logged one `update` call, from lib/tools.mjs `localOnlySelfUpdate` (line 746) through
the self-update branch (`args = det.updateArgs || ['update']`). The `--check` preview likewise said "would check/update
agy". Hypothesis confirmed.

Fix: `heldRelease` in lib/tools.mjs. When the installed agy is `AGY_CHECKED.version` and agy was not named
(`orbit tools upgrade agy`), the upgrade and its `--check` preview report a note instead of running `agy update`. An
agy off the checked release still updates, as the Gemini profiles are already out until requalified.

## Agent decisions

Agent decision (2026-12-05, yolo): the hold is keyed on agy being named (`filterIds` includes `agy`) and lives in lib/tools.mjs as `heldRelease`, reading `AGY_CHECKED` from lib/antigravity-adapter.mjs; the `--check` preview reports the same note. Why: it keeps the single source of the checked release, needs no new flag or tools.json schema, and the task names `orbit tools upgrade agy` as the way to move on purpose. Alternatives: a `hold` field in tools.json (rejected: a second copy of the version that drifts from AGY_CHECKED on each requalification, and a schema change to the validator); a new `--move-held` flag on `orbit tools upgrade` (rejected: a new CLI surface when naming the tool already says the operator means it).

Siblings: no other path runs `agy update` (searched lib/, ops/, bin/, chain/, plugin/, install.sh); install.sh only registers the agy plugin. None to mint.
