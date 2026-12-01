---
id: BF-MWM0NUGTONU5
title: Build Einstein Codex MCP config in the routed worker home
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Scheduled Einstein builds and validates Codex MCP config after routing: an operator-only stdio server with env is not disabled through a transport-less worker override, and worker-only servers are inventoried and safely disabled before the turn. A routed-home mismatch test fails before the fix."
    check: { command: "grep -q 'routed Einstein inventories the worker home' tests/einstein.test.mjs && node --test tests/einstein.test.mjs", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/einstein.mjs }
  outputs:
    - { kind: path, ref: ops/einstein.mjs, ac: [AC1] }
  effects:
    writes: [ ops/einstein.mjs, tests/einstein.test.mjs, changelog.d/bf-mwm0nugtonu5.md ]
    changes: [cli-surface]
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22eeb-8459-7501-be6b-c46d4c63d27a, usage: { input: 89158, cache_read: 1500928, output: 6476 }, context_pct: 21.7 }
---

Build and verify MCP configuration against the Codex home selected by the router, rather than reusing operator-home overrides after switching homes.

Found while fixing BF-MWK1WQDT69YX. Socrates reproduced an exact `invalid transport` error when it built a bare disable override under the operator home and then executed under an empty routed worker home. The same ordering remains in these callers:

- ops/einstein.mjs:202-224 inventories and builds `launch.argv` before scheduled `prepareUnattended` may replace CODEX_HOME.
- ops/design_map_repair.mjs:229-257 caches `codexWords(cwd)` from the process home, then routes and executes with a potentially different home. The process-wide cache can also outlive the selected home.

Tests that prove it: scratch operator and worker homes, operator stdio config with an env subtable, empty worker config, and worker-only URL config. Exercise real routing through the launcher, assert inventory and exec share a home and transport remains valid. Add a failed worker-inventory case that refuses before exec. Reproduce a failing case on parent code first; changing the shared helper to seed a stdio command for every name is wrong because a configured URL server rejects it.

Related: BF-MW3DJIGHR527 covers seedling policy probes under a routed home; it does not own these unattended Einstein/repair paths. The shared transport helper is not itself sufficient to fix a launch-home mismatch. No dependency is required: the callers can be corrected independently.


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Design-map repair AC2 is retired. The scheduled Einstein routed-home regression AC1 remains open.

## Investigation

- Parent reproduction (2026-12-01): `node --test --test-name-pattern='routed Einstein' tests/einstein.test.mjs` with unchanged runtime at the parent failed all three new cases. Both empty and URL worker configs exited 2 with `invalid transport`; the failed-worker-inventory case reached exec instead of refusing during inventory.
- Localisation: `ops/einstein.mjs:165` constructs operator-home overrides; lines 201-215 inventory with `childEnv`; lines 218-222 subsequently route and execute under a different CODEX_HOME.
- Root-cause hypothesis before changing runtime: the configured-name list and disable overrides are valid only for the home used to build them; routing after inventory carries an operator-only transport-less disable into the worker. Confirmed if constructing and probing after routing makes both successful cases pass and worker inventory failure refuses before exec; refuted if those tests still fail with identical inventory/exec homes.

## Agent decisions

Agent decision (2026-12-01, yolo): Defer Codex launch construction and MCP validation until unattended routing selects its environment, preserving Router flags and settling a failed preflight. Why: fixes the caller's home invariant without changing shared transport semantics. Alternatives: seed every disabled server with a stdio command (rejected: conflicts with configured URL transports); modify retired design-map repair (rejected: removed from the active task scope).

## Fix and sibling review

- Confirmed cause: the same routed-home regression that previously reported `invalid transport` now passes with both inventories and exec recording the worker home. Codex construction reads only that home's configured names; a worker URL retains its URL without a conflicting stdio command. Failed worker inventory now refuses before exec and releases the live lock.
- Router model/effort arguments remain after Einstein's sandbox configuration. Failed preflight finishes the routed launch so its lifecycle is not left open.
- Siblings searched: `ops/socrates.mjs` already builds and inventories after `prepareUnattended`; `ops/brainstorm.mjs` has the separately owned routed-home boundary covered by BF-MW3DJIGHR527. `ops/refresh_propose.mjs` routes Claude only. Retired design-map repair remains historical, not active found work. No new initiative work minted.
- Validation: three new routed-home regression cases pass after the fix. Full affected-file verification and AC1 check recorded below; AC3 remains conditional on final-head ci-ok, without a local full-suite run.
- Local verification complete: AC1's exact grep + `node --test tests/einstein.test.mjs` passed (29 tests). The other 11 files selected by `bin/orbit test affected` passed (234 tests); `git diff --check` passed. Closure is proposed conditional on final-head CI; AC3's local done mark remains unset.
