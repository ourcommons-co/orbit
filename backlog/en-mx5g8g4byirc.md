---
id: EN-MX5G8G4BYIRC
title: Publish session identity for headless dispatches and BATCH units
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - EN-MX5G8FBIK237
  - EN-MX5G8H29ICER
blocked_reason: null
created: 2026-12-02
origin:
  by: agent
  via: drain
  drain: en-mx5em9pgiuc7
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: Through headless dispatch and BATCH fixtures, each supported harness gets its own reservation in the brief and the monitor binds the exact native result. Assert that a stale parent reference never resolves as self, a late event stays pending until observed, startup without an ID is unresolved and a replacement attempt gets a fresh name.
    check:
      command: node --test tests/session-worker-publication.test.mjs
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: Document orbit session self in the unit and headless workflows, including pending startup, how to find the name from a run and what happens on a fresh attempt.
    check:
      command: grep -qF 'orbit session self' docs/BATCH.md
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
      ref: lib/session-native-evidence.mjs
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: chain/launch-agent.sh
    - kind: path
      ref: chain/codex-agent.mjs
    - kind: path
      ref: chain/mirror-agent.mjs
    - kind: path
      ref: chain/antigravity-agent.mjs
    - kind: interface
      ref: Project session bindings and exact lookup
      from: EN-MX5G8FBIK237
  outputs:
    - kind: interface
      ref: Headless dispatch and BATCH identity publication
      ac:
        - AC1
    - kind: doc
      ref: docs/BATCH.md
      ac:
        - AC2
  effects:
    writes:
      - lib/session-names.mjs
      - lib/session-native-evidence.mjs
      - ops/dispatch_headless.mjs
      - chain/launch-agent.sh
      - chain/*-agent.mjs
      - chain/briefs/AGENT.md
      - tests/session-worker-publication.test.mjs
      - docs/BATCH.md
      - changelog.d/en-mx5g8g4byirc.md
    changes:
      - chain-brief
      - run-log
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: complex
---

Bind Claude's preallocated session and the IDs that Codex, Mirror and Antigravity publish later, using `lib/session-names.mjs` and `lib/session-native-evidence.mjs` across headless dispatch as well as BATCH Codex (`chain/codex-agent.mjs`), BATCH Mirror (`chain/mirror-agent.mjs`), and BATCH Antigravity (`chain/antigravity-agent.mjs`). Reuse the per-launch records in `ops/dispatch_headless.mjs:658-677,752,809,970` and the unit publication in `chain/launch-agent.sh:297–320`, explicitly keeping `chain/launch-agent.sh:306-311`'s ~35s no-ID fail-stop intact. Strip inherited references while preserving the new launch's locator. The agent can see the reserved name in the brief even when host state or launch environment is unavailable. Record verification on the host and keep publication idempotent after duplicate events. Preserve the current run/unit IDs and execution limits.

Drive the existing dispatch and launch-agent entry points under scratch HOME with fixture provider processes. Check the actual brief, visible binding and recorded native ID for each provider in both modes. Interleave two units in one checkout and finish with a duplicate or missing event. Reuse tests/dispatch-headless.test.mjs and tests/launch-agent.test.mjs fixture patterns.

Operator decision (2026-12-07): Q1 (Unit of identity) — Name the native provider conversation; verified resume keeps its name, while a fresh handover, retry, or `/clear` that allocates a new UUID gets a new name.
Operator decision (2026-12-07): Q2 (Persistence & spoken syntax) — Persist the project-local binding index without reusing retired names, using `adjective-noun` (`quiet-fern`, overflow `quiet-fern-2`).
