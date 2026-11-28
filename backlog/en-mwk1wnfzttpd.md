---
id: EN-MWK1WNFZTTPD
title: "orbit status and orbit update say what state Morse is in for the project"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - EN-MWK1WISW1QQ3
  - EN-MWK1WMXQ8VI0
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "With `morse.enabled`, `orbit status` prints a Morse line (host live or not, stage, grant and expiry, waiting questions, and any capability the stage needs that is unprobed for the installed client version, with the probe to run); `--json` carries it under `morse`; without the key there is no line. The test 'status says what state Morse is in' in tests/orbit-status.test.mjs covers it."
    check:
      command: "grep -q 'status says what state Morse is in' tests/orbit-status.test.mjs && node --test tests/orbit-status.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit update` ends by naming, for a project with `morse.enabled`, a running host that predates the update (restart it) and qualifications that no longer match the installed clients; it changes no Morse state. The test 'update reports a stale Morse host and lapsed qualifications' in tests/update.test.mjs covers it."
    check:
      command: "grep -q 'update reports a stale Morse host and lapsed qualifications' tests/update.test.mjs && node --test tests/update.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/MORSE.md's 'Turning it on' says where the state shows, and a changelog fragment says what the next `orbit update` reports."
    check:
      command: "grep -q 'orbit status' docs/MORSE.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/status.mjs }
    - { kind: path, ref: ops/status.mjs }
    - { kind: path, ref: ops/update.mjs }
    - { kind: path, ref: lib/morse/host.mjs }
    - { kind: path, ref: lib/morse/capabilities.mjs }
  outputs:
    - { kind: interface, ref: "orbit status", ac: [AC1] }
    - { kind: interface, ref: "orbit update", ac: [AC2] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC3] }
  effects:
    writes: ["lib/status.mjs", "ops/status.mjs", "ops/update.mjs", "docs/MORSE.md", "changelog.d/*.md", "tests/orbit-status.test.mjs", "tests/update.test.mjs"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.000976, session: c8009139-ec08-4dfa-b0ea-8f8838583dbb, usage: { input: 126, cache_creation: 171519, cache_read: 8225900, output: 49157 }, context_pct: 18.5 }
---

Qualifications are keyed to the exact client version, so a Claude or Codex self-update silently turns answering, pause and transfers off. `orbit update` and adopt do nothing for Morse, and nothing tells an adopter the host must be restarted to run new code. Runs after the Router's status line: both edit lib/status.mjs.

## Agent decisions

- Agent decision (2026-11-18, yolo): the capabilities a stage needs are `answer` from the answer stage on and `pause` too at transfer (`STAGE_NEEDS` in lib/status.mjs), checked only on the launch modes a probe drives and Codex's app-server only with `morse.codex: app-server`. Why: those are the documented capabilities a client update silently turns off, and each has a probe to name. Alternatives: every documented capability of every mode (rejected: lists rows the project never uses, such as Codex app-server under `exec`); a new map in lib/morse/capabilities.mjs (rejected: outside this task's declared writes, and only the status views read it).
- Agent decision (2026-11-18, yolo): a host "predates the update" when it is live, started before the update began, and the update moved the checkout (a `set pull` step). Why: a host only runs old code when the code under it changed. Alternatives: every live host (rejected: an update that moved nothing would ask for a needless restart); recording the code version in each host generation (rejected: changes the journal's host event, outside this task's writes).
- Agent decision (2026-11-18, yolo): `clientVersion` gains `cache: false`, which reads but never writes its version cache, and both commands use it. Why: `orbit status` writes nothing (docs/OPS-MENU.md) and the update must change no Morse state. Alternatives: let status write the cache (rejected: breaks status's no-cache rule and its fixture digest); spawn `--version` in ops/status.mjs (rejected: duplicates the binary resolution and timeouts).
