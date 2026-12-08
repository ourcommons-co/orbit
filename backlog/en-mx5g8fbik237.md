---
id: EN-MX5G8FBIK237
title: Give verified sessions persistent project-local names and lookup
type: EN
status: DONE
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
    done: true
    covers: behaviour-test
    text: "In a scratch project two linked worktrees see one stable name for a native conversation. Concurrent binds and crash/retry using recoverable locking keep one committed name per scoped native key, while pending pre-transcript reservations (for fresh Claude preallocations / SessionStart before <uuid>.jsonl has a turn) remain distinct from verified bindings and any losing concurrent reservation settles deterministically after crash/restart without recycling its published name. Two distinct sessions retain different names even after exit. Exercise list, show and self including --json for bound, pending, missing and conflicting evidence, and test two explicit project-scope cases: a foreign-only bare name misses, and an identical bare name allocated in two projects resolves strictly to the selected project's native key."
    check:
      command: node --test tests/session-names.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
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
actuals: { harness: antigravity, session: 6b02ae7c-a1b8-4552-9c49-1c8b98df67dd }
---

Use the accepted decisions in the research note and the native evidence reader. For the **proposed** design, add an atomic, private binding store under shared project state using the recoverable locking (`acquireHeldLock`/`withHeldLock`) and atomic write (`writeAtomic`) primitives in `plugin/lib/state.mjs`. Keep used names reserved and distinguish pending pre-transcript reservations from verified bindings so fresh Claude preallocations and `SessionStart` reserve a spoken name before `<uuid>.jsonl` records a turn. An explicit resume reuses a verified native key. A fresh handover binds a new one. Self requires positive evidence of the caller. Conflicting claims, including two pending launches discovering the same conversation, must settle deterministically on one canonical binding after crash or restart (with a losing concurrent reservation settled without recycling any already-published name). The existing sessions roll-up (`bin/orbit:197`) keeps its historical meaning.

Drive the **proposed** session subcommands as child processes in a temporary adopted repository. Force a two-word collision and exhaustion of a small test vocabulary, repeat a simultaneous bind to one native key, interrupt a recoverable-lock reservation before binding and verify deterministic crash/restart settlement, and exercise pending pre-transcript reservations before `<uuid>.jsonl` has a turn. Check output, persisted uniqueness, refusal to identify a caller via cwd alone, and two explicit project-scope lookup assertions: (a) a foreign-only bare name misses in the selected project, and (b) an identical bare name allocated in two projects resolves strictly to the selected project's native key. Cover CLI help and the adopter changelog.

Operator decision (2026-12-07): Q1 (Unit of identity) — Name the native provider conversation; verified resume keeps its name, while a fresh handover, retry, or `/clear` that allocates a new UUID gets a new name.
Operator decision (2026-12-07): Q2 (Persistence & spoken syntax) — Persist the project-local binding index without reusing retired names, using `adjective-noun` (`quiet-fern`, overflow `quiet-fern-2`) and mirroring `--name` onto eligible fresh Claude launches unless the operator passed an explicit name.

## Agent decisions

Agent decision (2026-12-08, yolo): Store the project-local binding index at `<stateDir>/sessions/bindings.json` (dir 0700, file 0600, lock `bindings.lock`) resolved from `--state`, `--project`, `ORBIT_STATE_DIR`, or the adopted checkout's `<main>/.orbit`, and dispatch `orbit session` directly to `lib/session-names.mjs`. Why: matches Orbit's existing shared project state layout (`dispatch`, `drain`, `land`, `router/seat`) and dual module/CLI entrypoints (`lib/session-rollup.mjs`, `lib/yolo.mjs`) while keeping `spec.effects.writes` exact. Alternatives: store under `~/.local/state/orbit/sessions/<repo-hash>/` (rejected: duplicates durable-plan path machinery instead of sharing `<main>/.orbit` project state); add a separate `ops/session.mjs` wrapper (rejected: expands write surface outside `spec.effects.writes` with no behavioural benefit).
Agent decision (2026-12-08, yolo): Settle competing pending reservations claiming the same provisional native key deterministically by `(reservedAt, launchRef, name)` ascending on commit, marking losing reservations `superseded` while preserving every published name in `usedNames`, and keep `list`, `show` and `self` strictly read-only. Why: ensures crash/restart recovery converges on one canonical name regardless of which worker recovers first, never recycles a published name, and avoids hidden mutations during inspection. Alternatives: let whichever worker commits first overwrite earlier pending claims for the same provisional key (rejected: recovery order after a crash would make the winner non-deterministic); delete losing reservations from the store (rejected: risks recycling or losing provenance for an already-published name).
