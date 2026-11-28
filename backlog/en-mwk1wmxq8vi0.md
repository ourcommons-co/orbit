---
id: EN-MWK1WMXQ8VI0
title: "orbit status says when this machine's Router activation for the project expires"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "With `router.mode: automatic`, `orbit status` prints a router line with the activation's expiry, a warning inside three days, and `expired` or `none` with the command that renews it (`orbit router activate ... --days <n>`); `--json` carries it under `router`; an unreadable activation is `unavailable`, never current; with the mode fixed or absent there is no line. The test 'status says when the router activation expires' in tests/orbit-status.test.mjs covers the six cases."
    check:
      command: "grep -q 'status says when the router activation expires' tests/orbit-status.test.mjs && node --test tests/orbit-status.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md's activation section says where the expiry shows, and that the grant length is the operator's choice up to the limit."
    check:
      command: "grep -q 'orbit status' docs/ROUTER.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/activation.mjs }
    - { kind: path, ref: lib/status.mjs }
    - { kind: path, ref: ops/status.mjs }
  outputs:
    - { kind: interface, ref: "orbit status", ac: [AC1] }
    - { kind: doc, ref: "docs/ROUTER.md", ac: [AC2] }
  effects:
    writes: ["lib/status.mjs", "ops/status.mjs", "lib/router/activation.mjs", "ops/router.mjs", "docs/ROUTER.md", "tests/orbit-status.test.mjs", "changelog.d/en-mwk1wmxq8vi0.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a1e7ef-0ecc-7dc2-8869-081ab677a393, usage: { input: 84118, cache_read: 2089856, output: 12933 }, context_pct: 39.8 }
---

A Router activation is a machine-local, expiring operator exception (lib/router/activation.mjs:45-54: seven days by default, up to thirty). When it lapses, automatic quietly runs fixed, and nothing tells the operator. `orbit status` has no router line today.

Agent decision (2026-11-17, yolo): show the expiry and the renewing command; add no command that renews every project at once. Why: the expiry is a deliberate control and the operator can already grant a longer one. Alternatives: `activate --renew --all` across every activated project (rejected: it turns the expiry into a formality); leave it to docs (rejected: a silent fall back to fixed is the failure this fixes).

Agent decision (2026-11-17, yolo): expose the existing activation duration limit through `activate --days` and include the settings path in the renewal hint. Why: the CLI did not expose the module's duration argument, so the specified hint would otherwise fail. Alternatives: print an unsupported flag (rejected: renewal would fail); omit the duration flag (rejected: the criterion requires operator-chosen grant length).
