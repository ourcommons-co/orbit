---
id: BF-MWQAOU2YFPOF
title: "Router plan route: missing --input reports an untrusted path"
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
    text: "An absent orbit plan route --input reports the input path and missing condition, exits 2 and writes neither output nor durable plan state. Named subprocess regressions fail before the fix; existing and dangling symlinks and group/world-writable inputs remain refused."
    check: { command: "node --test tests/router-dispatch-decision.test.mjs tests/durable-plan-cli.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/plan.mjs }
    - { kind: path, ref: lib/durable-plan-store.mjs }
  outputs:
    - { kind: interface, ref: "orbit plan route --input", ac: [AC1] }
  effects:
    writes: [ops/plan.mjs, tests/router-dispatch-decision.test.mjs, tests/durable-plan-cli.test.mjs, docs/DURABLE-PLAN.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: small
actuals: { model: gpt-6-astra, harness: codex, session: 01a1fe62-5794-7e62-ad62-21b314871c53, usage: { input: 73244, cache_read: 1304576, output: 7834 }, context_pct: 34.3 }
---

The routing-input sibling in ops/plan.mjs calls readBoundedJson directly, so an absent orbit plan route --input file reports an untrusted path without naming the missing input. Preserve bounded trust checks and write no output or durable state.


Found while completing BF-MWQ7YYZDWMFX for EN-MWQ2ZKMTWCUI. This is the route-decision input sibling
of the missing Router dispatch and child contracts; it belongs to the initiative's missing-routing-input amendment.

Observed on 2026-11-21: `bin/orbit plan route --step build --binding task:T-MISSING --input missing-route-contract.json`
exits 2 with `orbit plan: invalid: untrusted plan path: expected owned, private, non-symlink storage`.
The input does not exist. `ops/plan.mjs:40` calls `readBoundedJson` before any routing or output mutation.
The generic plan input branch at line 123 has the same pattern; inspect it as a sibling, without expanding
this route-specific task unless its contract requires the same fix.

Hypothesis: the route CLI boundary lacks a missing-file diagnostic while the shared reader intentionally
classifies absent and untrusted paths together. Confirm or refute this with a named child-process regression
against a scratch project and temporary HOME before changing code. Preserve bounded reads, trust refusals,
including dangling symlinks, and routing/launch authority. Consult the routed design map after the hypothesis
and before the fix, record the confirmed cause, run the retained regression after the fix, and search siblings.

Tests that prove it: the smallest missing input as its own named regression, asserting exit status, path,
missing condition, empty stdout, absent output and unchanged durable state; adjacent symlink, dangling-symlink
and group/world-writable negative controls. Use the bugfix template's reproduce-first and design-map procedure.

## Reproduction and cause

Parent: `9039c38dd3736891cfe5713d23fc1b8a65795bb7`. Before changing runtime code,
`node --test --test-name-pattern='plan route .*--input' tests/router-dispatch-decision.test.mjs tests/durable-plan-cli.test.mjs`
exited 1: the two named missing-input subprocess regressions failed because stderr omitted the input path and
reported `orbit plan: invalid: untrusted plan path: expected owned, private, non-symlink storage`.
The existing/dangling symlink, group/world-writable and oversized controls all passed. The subprocesses used
scratch Git worktrees and temporary HOME; stdout stayed empty, decision output absent, and state unchanged.

Root-cause hypothesis (before fix): `ops/plan.mjs:40` calls `readBoundedJson` without classifying an absent
CLI input. In `lib/durable-plan-store.mjs:16-22`, ENOENT becomes null and `trusted` deliberately refuses it
alongside unsafe storage. The absent-file diagnostic failures with passing trust controls confirm this;
a missing-path message from the original boundary or a mutation before refusal would refute it.
Keep the shared reader intact and classify only ENOENT at the route CLI boundary using lstat, so a dangling
symlink remains an existing, untrusted entry. Consult the routed design map before applying that fix.

## Implementation and design consultation

Confirmed cause: the absent file reaches the shared reader's intentional trust refusal. The route boundary now
uses lstat to distinguish ENOENT and raises PlanError invalid (exit 2), quoting the supplied path to escape control
characters. All existing input reads still go through readBoundedJson before any routing or output mutation.

After reproduction and hypothesis, searched the project map for the readBoundedJson decision (no fitting result),
then testing-and-verification, code-design-and-refactoring and reliability-and-operations. Read four fitting entries:
CLAG-02-INTEGRATION_TEST_BUILT_BINARY applies to the real bin/orbit subprocesses with scratch HOME;
WELC-02-TESTS_DETECT_CHANGE to the trust and size controls; SEAG-09-CONSISTENCY_AIDS_TOOLING to the existing
Router lstat boundary pattern; SDAE-07-ERROR_HANDLING_MATRIX to distinct missing/untrusted diagnostics and no writes.
The full queries and verdicts are recorded in the PR body.

Agent decision (2026-11-22, yolo): classify missing files only at the route CLI boundary and retain the bounded reader. Why: the reproduced defect is a route diagnostic and Router siblings already use lstat before bounded reads. Alternatives: change the shared reader (rejected: changes authoritative storage and cache callers); also change generic plan mutations (rejected: outside the route-specific contract).

## Found work

The generic plan mutation branch in ops/plan.mjs also calls readBoundedJson directly and retains the generic
missing-file trust diagnostic. It is outside this initiative's routing-input scope, so recorded here without minting.
Router dispatchFields and childContract already check missing files; the remaining library callers read durable
records or disposable caches with their own absence handling, not user-supplied routing contracts.

Lesson: none; the violated invariant is captured in the retained regressions.
