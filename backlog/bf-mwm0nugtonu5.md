---
id: BF-MWM0NUGTONU5
title: Build Einstein and design-map repair Codex MCP config in the routed worker home
type: BF
status: TODO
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
    covers: regression-test
    text: "Scheduled Einstein builds and validates Codex MCP config after routing: an operator-only stdio server with env is not disabled through a transport-less worker override, and worker-only servers are inventoried and safely disabled before the turn. A routed-home mismatch test fails before the fix."
    check: { command: "grep -q 'routed Einstein inventories the worker home' tests/einstein.test.mjs && node --test tests/einstein.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: regression-test
    text: "Design-map repair builds Codex disable overrides from the actual routed home, including successive turns routed to different homes; a worker URL server retains its transport and an inventory failure refuses the turn."
    check: { command: "grep -q 'routed repair inventories the worker home' tests/design-map-repair.test.mjs && node --test tests/design-map-repair.test.mjs", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/einstein.mjs }
    - { kind: path, ref: ops/design_map_repair.mjs }
  outputs:
    - { kind: path, ref: ops/einstein.mjs, ac: [AC1] }
    - { kind: path, ref: ops/design_map_repair.mjs, ac: [AC2] }
  effects:
    writes: [ops/einstein.mjs, ops/design_map_repair.mjs, tests/einstein.test.mjs, tests/design-map-repair.test.mjs, changelog.d/bf-mwm0nugtonu5.md]
    changes: [cli-surface]
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: low
  complexity: ordinary
---

Build and verify MCP configuration against the Codex home selected by the router, rather than reusing operator-home overrides after switching homes.

Found while fixing BF-MWK1WQDT69YX. Socrates reproduced an exact `invalid transport` error when it built a bare disable override under the operator home and then executed under an empty routed worker home. The same ordering remains in these callers:

- ops/einstein.mjs:202-224 inventories and builds `launch.argv` before scheduled `prepareUnattended` may replace CODEX_HOME.
- ops/design_map_repair.mjs:229-257 caches `codexWords(cwd)` from the process home, then routes and executes with a potentially different home. The process-wide cache can also outlive the selected home.

Tests that prove it: scratch operator and worker homes, operator stdio config with an env subtable, empty worker config, and worker-only URL config. Exercise real routing through the launcher, assert inventory and exec share a home and transport remains valid. Add a failed worker-inventory case that refuses before exec. Reproduce a failing case on parent code first; changing the shared helper to seed a stdio command for every name is wrong because a configured URL server rejects it.

Related: BF-MW3DJIGHR527 covers seedling policy probes under a routed home; it does not own these unattended Einstein/repair paths. The shared transport helper is not itself sufficient to fix a launch-home mismatch. No dependency is required: the callers can be corrected independently.
