---
id: BF-MWQ7YYZDWMFX
title: "Router child: missing --input contract reports an untrusted path"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-21
origin: { by: agent, via: drain, drain: en-mwq2zkmtwcui }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a routed parent context and an absent --input contract, router child request/run and router request --boundary child report the input path and missing condition, write no output or child state, and preserve refusal of symlinked or group-writable contracts. The regression fails before the fix."
    check: { command: "node --test tests/router-child-request.test.mjs tests/router-request.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/router.mjs }
    - { kind: path, ref: lib/durable-plan-store.mjs }
  outputs:
    - { kind: interface, ref: "orbit router child request/run --input", ac: [AC1] }
    - { kind: interface, ref: "orbit router request --boundary child --input", ac: [AC1] }
  effects:
    writes: [ops/router.mjs, tests/router-child-request.test.mjs, tests/router-request.test.mjs, docs/ROUTER.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: small
actuals: { model: gpt-6-astra, harness: codex, session: 01a1fdbf-0fc1-75f0-824a-1797286971de, usage: { input: 72567, cache_read: 1179904, output: 7842 }, context_pct: 34 }
---

Found while completing BF-MW33DDAQJSC8 for EN-MWQ2ZKMTWCUI. The practical-routing amendment requires missing
routing input to name the input and missing condition. The root dispatch diagnostic was fixed, but the child
contract readers still call `readBoundedJson` directly in `ops/router.mjs` (request child boundary and child
request/run branches). The bounded reader reports a missing file as an untrusted path.

Observed on 2026-11-21 with the dispatched session's routed parent context:
`bin/orbit router child request --input missing-child-contract.json` exits 1 with
`orbit router child: untrusted plan path: expected owned, private, non-symlink storage`.
The input does not exist. No child is launched by this reproduction.

Hypothesis: the missing-path check belongs at the child input boundary, as it does for root --dispatch.
Confirm with a child-process regression before changing implementation. Preserve bounded reads and trust
refusals, including dangling symlinks; do not relax the durable plan store or change child launch authority.

Tests that prove it: named missing-contract cases against scratch projects and temporary parent state, asserting
exit status, diagnostic path and missing condition, and no output/state mutation; negative symlink and
group-writable cases beside them. Use the bugfix template's reproduce-first and design-map procedure.

## Reproduction and root-cause hypothesis

On parent d80c3e5513d2f728757a6ec4cd9729c8e2b650ab, before any implementation change,
`node --test --test-name-pattern='missing --input contract' tests/router-child-request.test.mjs tests/router-request.test.mjs`
fails all three named missing-contract cases. Each reports `untrusted plan path: expected owned, private,
non-symlink storage`; the asserted input path and missing condition are absent. Exit status, empty stdout,
unchanged parent bytes and unchanged fixture paths already pass.

Hypothesis: `ops/router.mjs:174,387` bypass a CLI-level missing-input check, unlike `dispatchFields` at line 106.
`lib/durable-plan-store.mjs:16,20` maps ENOENT to null and classifies a null stat as an untrusted path.
An lstat existence check at the shared child input boundary should name ENOENT before the bounded read;
existing and dangling symlinks must still reach the bounded reader and be refused. Confirmation requires all
three missing cases to pass after that change and the neighboring trust-refusal cases to keep passing.
If either fails, this hypothesis does not support the fix.


## Result

Confirmed: the three missing-contract subprocess cases now pass with `--input: missing file` and the resolved
path. `childContract` applies the CLI existence check once for both child entry points, then delegates all
JSON bounds and trust checks to the unchanged durable reader. All 73 tests in
`node --test tests/router-child-request.test.mjs tests/router-request.test.mjs` pass (exit 0), including
symlink, dangling-symlink and group/world-writable controls for each command. Parent bytes and fixture paths
stay unchanged on refusal. AC2 remains pending final-head ci-ok; its local mark stays unset.

Design map: consulted after reproduction and hypothesis, before the fix. Project query found no fitting
entry. CLAG-02-INTEGRATION_TEST_BUILT_BINARY applies to the subprocess regressions;
CA-S004-BEWARE_ACCIDENTAL_DUPLICATION informs sharing the identical child read while leaving root dispatch
and the durable store separate; SDAE-07-ERROR_HANDLING_MATRIX applies to the missing/trust failure matrix.
Full domains, queries and verdicts are recorded in the PR body.

Agent decision (2026-11-21, yolo): add one child-specific input reader that preserves bounded reads and reports the resolved missing path. Why: both child entry points share the same contract and must change together. Alternatives: change the durable store's missing-path behavior (rejected: broadens a CLI diagnostic fix into the authoritative storage contract); duplicate the check in both branches (rejected: creates two copies of the same child-input contract).

## Found work

BF-MWQAOU2YFPOF — Router plan route: missing --input reports an untrusted path.
Confirmed exit 2 and the generic trust diagnostic in `ops/plan.mjs:40`; minted under this drain for the
initiative's missing-routing-input amendment. The generic plan mutation reader also calls the bounded
reader directly; it is noted in that task for inspection, without widening this child-input fix.
Root Router --dispatch already has a missing-file check; no other child input read remains unwrapped.

Lesson: none; the violated invariant is captured in the retained regressions.
