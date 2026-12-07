---
id: EN-MX5G8FBIK237
title: Give verified sessions persistent project-local names and lookup
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - EN-MX5G8EIRSW77
blocked_reason: null
created: 2026-12-02
origin:
  by: agent
  via: drain
  drain: en-mx5em9pgiuc7
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: In a scratch project two linked worktrees see one stable name for a native conversation. Concurrent binds and crash/retry keep one committed name per scoped native key. Two distinct sessions retain different names even after exit. Exercise list, show and self including --json for bound, pending, missing and conflicting evidence, and reject a bare name from another project.
    check:
      command: node --test tests/session-names.test.mjs
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: Document orbit session show, list and self, project scope, the spoken form, collision handling and resolution after exit.
    check:
      command: grep -qF 'orbit session show' docs/PROVIDERS.md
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
      ref: plugin/lib/state.mjs
    - kind: path
      ref: bin/orbit
    - kind: path
      ref: lib/operator-help.mjs
    - kind: interface
      ref: Exact provider evidence reader
      from: EN-MX5G8EIRSW77
  outputs:
    - kind: interface
      ref: Project session bindings and exact lookup
      ac:
        - AC1
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC2
  effects:
    writes:
      - lib/session-names.mjs
      - bin/orbit
      - lib/operator-help.mjs
      - tests/session-names.test.mjs
      - docs/PROVIDERS.md
      - changelog.d/en-mx5g8fbik237.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: complex
unblock:
  kind: build
  effort: hard
---

Use the accepted decisions in the research note and the native evidence reader. For the proposed design, add an atomic, private binding store under shared project state using the locking and atomic write primitives in plugin/lib/state.mjs. Keep used names reserved. An explicit resume reuses a verified native key. A fresh handover binds a new one. Self requires positive evidence of the caller. Conflicting claims, including two pending launches discovering the same conversation, must settle on one canonical binding without recycling a name already published. The existing sessions roll-up (bin/orbit:192) keeps its historical meaning.

Drive the proposed session subcommands as child processes in a temporary adopted repository. Force a two-word collision and exhaustion of a small test vocabulary, repeat a simultaneous bind to one native key, and interrupt a reservation before binding. Check output, persisted uniqueness, scoped lookup and refusal to identify a caller via cwd alone. Cover CLI help and the adopter changelog.

Operator decision (2026-12-07): Q1 (Unit of identity) — Name the native provider conversation; verified resume keeps its name, while a fresh handover, retry, or `/clear` that allocates a new UUID gets a new name.
Operator decision (2026-12-07): Q2 (Persistence & spoken syntax) — Persist the project-local binding index without reusing retired names, using `adjective-noun` (`quiet-fern`, overflow `quiet-fern-2`) and mirroring `--name` onto eligible fresh Claude launches unless the operator passed an explicit name.
