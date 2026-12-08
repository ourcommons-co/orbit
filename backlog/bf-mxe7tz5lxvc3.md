---
id: BF-MXE7TZ5LXVC3
title: Fix Bugbash live.json phase tracking, plan/approve spec seams, and router seat found-work contract lookup
type: BF
status: TODO
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-08
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "orbit bugbash hunt writes <state>/bugbash/live.json with id, pid, started, provider, focus, sources, runDir, phase, and phaseAt under non-stealing acquireStateLock across hunt phases, removes live.json in finally before releasing live.lock, and when a dead PID leaves live.json and live.lock behind, bugbash_view.mjs reports stale: true (bugbash_view.mjs live exits 1) and ops/bugbash.mjs reports the stale holder pid and lock path on state lock busy without auto-deleting or stealing live.lock."
    check:
      command: node --test --test-name-pattern "live.json lifecycle and stale crash reporting" tests/bugbash-hunt.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: validatePlan in ops/bugbash_format.mjs imports BUGBASH_MAX_ATTEMPTS (8) from lib/router/modes.mjs, rejects repeated profile IDs in policy.ladder, policy.ladder.length > 8, and policy.maxAttempts > 8 while accepting 1 <= policy.maxAttempts <= Math.min(8, policy.ladder.length) (including a 1-rung / 1-attempt non-climbing plan), and docs/BUGBASH.md documents those plan bounds alongside orbit router grant bugbash's 2..8 climbing grant rule.
    check:
      command: node --test --test-name-pattern "validatePlan enforces distinct ladder rungs and BUGBASH_MAX_ATTEMPTS" tests/bugbash-format.test.mjs
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: "Approving a re-triaged BF with an existing complete block or single-line flow spec: via setSpecBlock and appendTaskFrontMatter in ops/mint_land.mjs merges the pending reproducer test path (and any finding spec.effects.writes) into spec.effects.writes as well as spec.outputs (throwing cannot() above MAX_WRITE_PATHS = 12 and promoting consequence when warranted); buildBugfixSpec promotes omitted consequence to high on High-tier globs via effectiveConsequence; packs/bughunt.md edits R-bhg5 in place (preserving 5 guidance bullets) to note narrow target spec.effects.writes; and checkWellScoped in lib/task-readiness.mjs detects pending-test-only bugbash write sets via pendingCriterion (across custom bugbash.pendingTest.dir paths) and serializes them against any live worker."
    check:
      command: node --test tests/bugbash-approve.test.mjs tests/bugbash-format.test.mjs tests/drain-hardening.test.mjs tests/packs.test.mjs
      expected_exit: 0
  - id: AC4
    covers: regression-test
    text: "readTaskContract in lib/router/seat.mjs skips status === 'A' head-only backlog/*.md additions (c.status === 'A' && !c.from) when resolving a pull request's base task contract (succeeding on PR #323's modified base task plus two ADDED found-work task files), while still failing closed on malformed modified base task contracts (baseTasks.broken), missing explicit --task IDs, and pure-addition PRs without a base contract."
    check:
      command: node --test --test-name-pattern "found-work backlog additions do not break base task contract lookup" tests/independent-seat.test.mjs
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes; the final PR head ci-ok run supplies pre-screen/shard evidence and the merge commit's push run supplies full-suite evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/bugbash.mjs
    - kind: path
      ref: ops/bugbash_view.mjs
    - kind: path
      ref: ops/bugbash_format.mjs
    - kind: path
      ref: ops/mint_land.mjs
    - kind: path
      ref: lib/task-readiness.mjs
    - kind: path
      ref: lib/router/modes.mjs
    - kind: path
      ref: lib/router/seat.mjs
    - kind: doc
      ref: docs/BUGBASH.md
    - kind: path
      ref: packs/bughunt.md
  outputs:
    - kind: path
      ref: ops/bugbash.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/bugbash_format.mjs
      ac:
        - AC2
        - AC3
    - kind: doc
      ref: docs/BUGBASH.md
      ac:
        - AC2
    - kind: path
      ref: ops/mint_land.mjs
      ac:
        - AC3
    - kind: path
      ref: lib/task-readiness.mjs
      ac:
        - AC3
    - kind: path
      ref: packs/bughunt.md
      ac:
        - AC3
    - kind: path
      ref: lib/router/seat.mjs
      ac:
        - AC4
  effects:
    writes:
      - ops/bugbash.mjs
      - ops/bugbash_format.mjs
      - ops/mint_land.mjs
      - lib/task-readiness.mjs
      - lib/router/seat.mjs
      - packs/bughunt.md
      - docs/BUGBASH.md
      - tests/bugbash-hunt.test.mjs
      - tests/bugbash-format.test.mjs
      - tests/bugbash-approve.test.mjs
      - tests/drain-hardening.test.mjs
      - tests/independent-seat.test.mjs
    changes:
      - run-log
      - backlog-schema
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: complex
---

Operator decision (2026-12-08): Mint one cohesive control-plane BF task resolving the four actionable cross-PR Bugbash integration-review seams (IR-8122B167E126, IR-1EE2E336E428, IR-FA52F5525976, IR-2A64BCBF46A4) alongside the lib/router/seat.mjs found-work contract-unreadable failure surfaced on PR #323. Why: T-MXAB5A9S9HAV's post-drain opus-high integration review across ca125f2..98296b7 and PR #323's seat review record verified five concrete cross-file seams before dogfooding Ops -> WORK -> BUGBASH, and AGENTS.md favors one cohesive 3-point PR over burning separate High-tier CI cycles. Alternatives: split the five small seam fixes across three separate BF pull requests (rejected: triples High-tier CI and independent-seat review overhead contrary to AGENTS.md); defer the seam fixes until after dogfooding Bugbash hunts and approvals (rejected: crashed hunts would lock HUNT LIVE without stale diagnostics, re-triaged BFs would fail checkScopeEscape, and High-tier PRs minting found work would keep halting drains on contract-unreadable).

Agent decision (2026-12-08, yolo): preserve non-stealing acquireStateLock with Einstein-style live.json phase tracking, import BUGBASH_MAX_ATTEMPTS from lib/router/modes.mjs while preserving 1-attempt non-climbing plans, widen setSpecBlock for flow specs, serialize pendingCriterion-only write sets against any live worker, and skip strictly status === 'A' && !c.from additions in readTaskContract. Why: the 3-seat Socrates panel caught a two-starter TOCTOU lock-stealing hazard if live.lock were auto-deleted before acquireStateLock, flow-spec rejection in setSpecBlock, custom bugbash.pendingTest.dir paths and target-specified worker collisions on pending-only tasks, the 5-bullet pin on packs/bughunt.md in tests/packs.test.mjs:78, and silent swallowing of malformed modified base contracts if readTaskContract filtered by baseTasks.byId membership. Alternatives: auto-delete live.lock whenever readLive().stale is true before acquireStateLock (rejected: creates a two-starter TOCTOU race that can steal an active concurrent starter's lock); filter changed backlog IDs by baseTasks.byId.has(id) in readTaskContract (rejected: silently drops modified base tasks whose YAML is broken at baseSha instead of failing closed via baseTasks.broken).

## Exact Implementation Scope
1. **Non-stealing `live.json` lifecycle matching Einstein (`ops/bugbash.mjs`, `tests/bugbash-hunt.test.mjs`):**
   - Keep non-stealing `acquireStateLock(join(state, 'live.lock'), { retries: 0 })` (`plugin/lib/state.mjs:2`) without auto-deleting `live.lock` prior to acquisition.
   - When `acquireStateLock` throws `state lock busy:`, inspect `readLive(state, { pool })` from `./bugbash_view.mjs`: if `stale === true`, include the dead holder `pid`, `id`, and `${join(state, 'live.lock')}` path in the thrown error message so the operator sees that the prior hunt crashed.
   - Immediately after acquiring `live.lock`, publish `<state>/bugbash/live.json` via `writeAtomic` (`{ id, pid: process.pid, started: row.started, provider: row.provider, focus: focus ?? null, sources: inventory.sources, runDir, phase: 'starting', phaseAt: row.started }`), update `phase` / `phaseAt` across `'checking headroom'`, `'gathering records'`, `'starting runtime'`, `'hunting'`, and `'validating PLAN.md'`, and remove `live.json` (`rmSync(liveFile, { force: true })`) in `finally` before `release?.()`.
2. **Authoritative ladder policy bounds (`ops/bugbash_format.mjs`, `docs/BUGBASH.md`, `tests/bugbash-format.test.mjs`):**
   - Import `BUGBASH_MAX_ATTEMPTS` (`8`) from `../lib/router/modes.mjs`.
   - In `validatePolicy` (`ops/bugbash_format.mjs:233-251`), reject `policy.ladder.length > BUGBASH_MAX_ATTEMPTS`, reject duplicate profile IDs in `policy.ladder` (`new Set(ladder).size !== ladder.length`), and enforce `1 <= policy.maxAttempts <= Math.min(BUGBASH_MAX_ATTEMPTS, policy.ladder.length)` (keeping `maxAttempts: 1` valid for non-climbing bashes per `lib/router/attempts.mjs:106` and `tests/bugbash-approve.test.mjs:203`). Document those plan bounds alongside `orbit router grant bugbash`'s `2..8` climbing grant requirement in `docs/BUGBASH.md`.
3. **Flow-safe `setSpecBlock` and complete-spec re-triaged `BF` updates (`ops/mint_land.mjs`, `tests/bugbash-approve.test.mjs`):**
   - In `setSpecBlock` (`ops/mint_land.mjs:232-235`), accept non-empty single-line flow `spec: { ... }` (`sRest.startsWith('{') && sRest.endsWith('}')` matching `appendSpecOutput` at `:209-212`) in addition to `null | ~ | {}`.
   - In `appendTaskFrontMatter` (`ops/mint_land.mjs:277-290`), when `fm.spec` is a complete (non-starter) object, merge `fm.spec.effects?.writes ?? []`, any `update.spec?.effects?.writes ?? []`, and `pendingPath` (unless already matched by `matchesGlob`), deduplicating in order and throwing `cannot()` if `writes.length > MAX_WRITE_PATHS` (`12`); merge `newOutput` into `outputs`; promote `consequence` to `'high'` when `fm.spec.consequence === 'high'`, `update.spec?.consequence === 'high'`, or `effectiveConsequence` promotes the merged `writes`; and persist via `setSpecBlock(lines, wantSpec, cannot)`.
4. **Auto-promoted `consequence`, configurable pending-only serialization, and `R-bhg5` (`ops/bugbash_format.mjs`, `lib/task-readiness.mjs`, `packs/bughunt.md`, `tests/drain-hardening.test.mjs`):**
   - In `buildBugfixSpec` (`ops/bugbash_format.mjs:518,533`), when `rawConsequence` is omitted, compute `consequence` via `effectiveConsequence({ spec: { consequence: 'low', effects: { writes } } }).consequence`.
   - In `checkWellScoped` (`lib/task-readiness.mjs:166-183`), extract pending reproducer test paths referenced by `row?.acceptance_criteria` (`!/bugbash-pending/` check pattern matching `pendingCriterion`, independent of custom `bugbash.pendingTest.dir`). When `writes.length > 0 && writes.every((w) => pendingTests.includes(w))` and `(liveCount > 0 || liveWrites.length > 0)` (or any live worker's write set is itself pending-test-only), emit `write_overlap` so target-unspecified bugbash fixes run alone without colliding with target-specified or target-unspecified workers.
   - Edit `R-bhg5` **in place** in `packs/bughunt.md:24` (keeping exactly 5 bullets in `## Guidance` per `tests/packs.test.mjs:78`) to remind hunters to list narrow target source/test paths in `spec.effects.writes`.
5. **Head-only addition exclusion in `readTaskContract` (`lib/router/seat.mjs:641-675`, `tests/independent-seat.test.mjs`):**
   - In `readTaskContract` (`lib/router/seat.mjs:643-650`), skip `changedFiles` entries where `c.status === 'A' && !c.from` (pure head-only additions under `${bDir}/`), while preserving all checks on modified/renamed/copied/deleted base files (`c.status !== 'A' || Boolean(c.from)`), `headRef`, `explicitTasks`, and `baseTasks.broken`.
