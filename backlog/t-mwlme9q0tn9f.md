---
id: T-MWLME9Q0TN9F
title: "Morse: a recorded Codex capture probe opens Default-mode questions on that build"
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: agent, via: drain, drain: en-mwk1wquci4xh }
spec:
  inputs:
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/morse/codex-client.mjs }
    - { kind: interface, ref: "capability('codex', 'app-server', 'capture', { version, probes }) (lib/morse/capabilities.mjs)" }
    - { kind: fixture, ref: tests/fixtures/morse-codex-server.mjs }
  outputs:
    - { kind: interface, ref: "the Default-mode user-input gate of a headless Codex app-server dispatch", ac: [AC1] }
    - { kind: doc, ref: docs/MORSE.md, ac: [AC2] }
  effects:
    writes: ["ops/dispatch_headless.mjs", "lib/morse/codex-client.mjs", "docs/MORSE.md", "tests/dispatch-headless.test.mjs", "tests/morse-codex.test.mjs"]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A headless Codex app-server dispatch sets features.default_mode_request_user_input on its thread for a client version with a recorded `capture` probe (codex app-server), as it does for USER_INPUT_BUILDS, and still not for an unprobed build. tests/dispatch-headless.test.mjs drives both over the fixture server with a 0.171.0 FIXTURE_VERSION."
    check:
      command: "node --test tests/dispatch-headless.test.mjs tests/morse-codex.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/MORSE.md's Codex section says a capture probe recorded for a build lets Default mode ask there, and drops the caveat that a probed build still asks with orbit morse ask."
    check:
      command: "grep -q 'capture probe' docs/MORSE.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 3.310442, session: 1c43b0af-b623-407c-9167-228a5ddff49c, usage: { input: 870, cache_creation: 89673, cache_read: 2337326, output: 18479 }, context_pct: 10.2 }
---

`ops/dispatch_headless.mjs` turns on the per-thread user-input feature only for `USER_INPUT_BUILDS` (`userInputBuild`,
lib/morse/codex-client.mjs), a hard-coded list holding 0.169.0. `orbit morse probe codex capture` (EN-MWK1WK3VX0R0) can
now record that another build asks in Default mode with that feature, but dispatch ignores the record, so a qualified
newer build still asks with `orbit morse ask`. The gate should read the recorded capture probe for the enrolled version
(`capability('codex', 'app-server', 'capture', { version, probes })`) alongside the list. Found while building the
Codex probes.

## Tests that prove it

- tests/dispatch-headless.test.mjs: a dispatch on a probed non-listed build sends the feature in thread/start; an
  unprobed one does not, and says why in stderr.log.
