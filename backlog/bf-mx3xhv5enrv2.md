---
id: BF-MX3XHV5ENRV2
title: Treat WONTFIX members as satisfied dependencies when handing out or draining an initiative closure
type: BF
status: TODO
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-30
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Given two otherwise identical TODO rows with a WONTFIX dependency, default hand-out frees the row tagged initiative-closure and holds the untagged row at unmet_dependencies (including ordinary EN/docs rows). A missing dependency holds either row.
    check:
      command: "node --input-type=module -e 'import assert from \"node:assert/strict\"; import { handOut } from \"./ops/hand_out.mjs\"; const ordinary = { id: \"EN-TEST00000001\", type: \"EN\", kind: \"docs\", status: \"TODO\", owner: \"agent\", depends_on: [\"BF-TEST00000002\"] }; const closure = { ...ordinary, tags: [\"initiative-closure\"] }; const judge = (row, status) => handOut(row, { statusOf: () => status }); assert.equal(judge(closure, \"WONTFIX\").free, true); assert.deepEqual(judge(ordinary, \"WONTFIX\").reasons.map(r => r.code), [\"unmet_dependencies\"]); for (const row of [ordinary, closure]) { assert.equal(judge(row, \"DONE\").free, true); assert.equal(judge(row, null).free, false); }'"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: In a drain containing a nested closure and its one open member, with a WONTFIX member outside scope, the closure waits only on the open member, then launches once after that member lands. An ordinary task with the same dependencies stays blocked on WONTFIX with zero attempts.
    check:
      command: grep -Fq 'nested closure waits only for its open member' tests/drain-scope.test.mjs && node --test --test-name-pattern='nested closure waits only for its open member' tests/drain-scope.test.mjs
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    covers: regression-test
    text: Built-in backlog actionable/blocker projections, Ops Ready/Blocked, BATCH pre-flight and Router task hand-out agree on tagged closure vs untagged ordinary rows with a WONTFIX dependency, while a project adapter refusal stays authoritative.
    check:
      command: for f in tests/ops-backlog.test.mjs tests/ready.test.mjs tests/router-request.test.mjs; do grep -Fq 'WONTFIX closure parity' "$f" || exit 1; done && node --test --test-name-pattern='WONTFIX closure parity' tests/ops-backlog.test.mjs tests/ready.test.mjs tests/router-request.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC4
    text: EN-MWEN53FDRT8P, EN-MWBIJKL3KCMK, and EN-MW4MLMJ02FTB carry the initiative-closure tag (if still open), backlog/README.md and docs/DRAIN.md document the opt-in tag and ordinary DONE rule, and a changelog fragment notes the change.
    check:
      command: for f in backlog/README.md docs/DRAIN.md; do grep -Fq 'initiative-closure' "$f" || exit 1; done && grep -rFq 'initiative-closure' changelog.d/
      expected_exit: 0
      timeout_s: 60
  - id: AC5
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/hand_out.mjs
    - kind: path
      ref: lib/backlog-source.mjs
    - kind: path
      ref: ops/drain.mjs
    - kind: fixture
      ref: tests/helpers/drain-fixture.mjs
    - kind: doc
      ref: docs/DRAIN.md
  outputs:
    - kind: interface
      ref: ops/hand_out.mjs handOut
      ac:
        - AC1
    - kind: interface
      ref: orbit drain <id> and --check --json
      ac:
        - AC2
    - kind: interface
      ref: orbit backlog/chain/router WONTFIX closure parity
      ac:
        - AC3
    - kind: doc
      ref: docs/DRAIN.md
      ac:
        - AC4
  effects:
    writes:
      - lib/backlog-source.mjs
      - ops/hand_out.mjs
      - ops/drain.mjs
      - ops/backlog_cli.mjs
      - ops/backlog_view.mjs
      - ops/backlog_map.mjs
      - chain/backlog_records.mjs
      - chain/ready.mjs
      - lib/router/request.mjs
      - lib/router/eligibility.mjs
      - tests/drain-scope.test.mjs
      - tests/ready.test.mjs
      - tests/ops-backlog.test.mjs
      - tests/router-request.test.mjs
      - backlog/en-mwen53fdrt8p.md
      - backlog/en-mwbijkl3kcmk.md
      - backlog/en-mw4mlmj02ftb.md
      - backlog/README.md
      - docs/DRAIN.md
      - changelog.d/*.md
    changes:
      - cli-surface
      - ops-view
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

Wave 2 (EN-MX3WQCEDLU5Q, 2026-12-01) includes the closure EN-MWEN53FDRT8P and its three remaining TODO members. A fourth member, BF-MWEN52QGNT8O, was closed WONTFIX with the operator reason in its file. The closure AC1 explicitly accepts DONE or WONTFIX, yet at 1e1dde574e83 ops/hand_out.mjs:41 and ops/drain.mjs:229 check statusOf(d) !== "DONE" and hold EN-MWEN53FDRT8P at unmet_dependencies solely on BF-MWEN52QGNT8O WONTFIX.

Agent decision (2026-12-01, yolo): Use an explicit task tag `initiative-closure` to declare that every depends_on edge represents a member whose terminal outcome (DONE or WONTFIX) the closure accepts. Why: an explicit tag survives row projection, can be removed in one edit, and lets ordinary implementation tasks keep strict DONE prerequisite guarantees. Alternatives: infer closure from EN/docs (rejected: ordinary enhancements and docs can share that shape); accept WONTFIX on every edge (rejected: an implementation could launch without a prerequisite it needed).

Apply `initiative-closure` to EN-MWEN53FDRT8P, EN-MWBIJKL3KCMK, and EN-MW4MLMJ02FTB (whose AC1 uses the same DONE-or-WONTFIX contract). Use one row-aware dependency predicate across ops/hand_out.mjs, ops/drain.mjs, lib/backlog-source.mjs, ops/backlog_cli.mjs, ops/backlog_view.mjs, ops/backlog_map.mjs, chain/backlog_records.mjs, chain/ready.mjs, lib/router/request.mjs, and lib/router/eligibility.mjs. Preserve WONTFIX status, missing-ID reasons, other hand-out holds, and adapter overrides.
