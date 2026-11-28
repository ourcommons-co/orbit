---
id: BF-MW33DDAQJSC8
title: "Router: orbit router request --dispatch misreports a missing file"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on:
  - T-MWKFJK3FB731
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`orbit router request <task> --role implement --out <file> --dispatch <missing file>` exits 2, writes nothing and names the missing file, where it said `untrusted plan path` before the fix; a symlinked or group-writable `--dispatch` file is still refused as untrusted."
    check: { command: "node --test tests/router-request.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/router.mjs }
    - { kind: path, ref: lib/durable-plan-store.mjs }
  outputs:
    - { kind: interface, ref: "orbit router request --dispatch", ac: [AC1] }
  effects:
    writes: [ops/router.mjs, lib/durable-plan-store.mjs, tests/router-request.test.mjs, tests/durable-plan-store.test.mjs, docs/ROUTER.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: small
actuals: { model: gpt-6-astra, harness: codex, session: 01a1fd77-6762-7782-b253-a554e9cb9f7a, usage: { input: 75133, cache_read: 1266304, output: 8897 }, context_pct: 35.5 }
---

docs/ROUTER.md's "Using the Router", step 2, passes `--dispatch dispatch.json`. T-MW1M6DF4ALAQ's walk ran it with the file absent and
got exit 2 and `orbit router: untrusted plan path: expected owned, private, non-symlink storage`, which sends the reader looking at
file permissions. The file was simply not there. The same call succeeds once the file exists.

Root-cause hypothesis: `dispatchFields` in ops/router.mjs calls `readBoundedJson` (lib/durable-plan-store.mjs), which reports a
missing path with its trust refusal. Confirm that first: the fix may belong in either place, and `orbit plan`'s own callers must keep
refusing an untrusted path as they do.

Tests that prove it: `orbit router request` as a child process over a scratch project (tests/router-request.test.mjs).

## Practical-routing amendment (2026-11-09)

Missing or unreadable routing input must name the input and missing condition. Keep bounded file trust checks and make unavailable characterization choose the documented capable default.

See docs/plans/model-routing.md. No comparative research or shadow waiting quota gates activation. Technical compatibility, launch authority and normal acceptance remain required. Existing completion marks describe earlier scope; this amendment needs its own evidence.

## Reconciliation, 2026-11-17

Read against main before building: the fix looks shipped at ops/router.mjs:102 (`--dispatch: missing file`). No matching regression test was found in tests/router-request.test.mjs; that test is what remains.

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on T-MWKFJK3FB731 for ordering only (both write ops/router.mjs and tests/router-request.test.mjs). It needs none of that task's behaviour.

## Investigation, 2026-11-21

Parent: 0dfddade (includes dependency PR #1414, inspected before changes). The missing-file diagnostic already
shipped in 7cab2d63: `ops/router.mjs:106` catches ENOENT from lstat before calling the bounded reader.
The historical cause was `lib/durable-plan-store.mjs:19-21`: an absent stat and an untrusted file both reach
the same refusal. Keep the Router's existing diagnostic and cover it with a child-process regression.

Root-cause hypothesis for the remaining AC1 failure: `readBoundedJson` defaults to `privateMode: false`, and
both its pathname trust check and opened-descriptor check skip all permission checks in that mode. Thus a
group-writable dispatch is accepted. Confirmation: the parent exits 0 for modes 0620 and 0602 while the
same child-process test refuses symlinks and names missing dispatch.json. Refutation would be exit 2 for
the writable cases before any implementation change.

Reproduction command: `node --test --test-name-pattern='router request: (a missing|an untrusted) --dispatch' tests/router-request.test.mjs`.
The missing and symlink cases pass on the parent; group/world-writable cases fail with `0 !== 2`.

The hypothesis was confirmed. The shared reader now rejects permission bits 0022 for public input at both
lstat and fstat, while private state still rejects 0077. The opened-descriptor regression also failed before
the change (`Missing expected exception`) and passes afterwards, including descriptor cleanup on refusal.
The Router's existing ENOENT check is unchanged. `node --test tests/router-request.test.mjs` passes all 30
tests; the combined Router/store run passes all 54; the affected selection passes all 462 tests.
AC2 remains conditional on final-head ci-ok; no local full-suite claim or suite-green mark is made.

Agent decision (2026-11-21, yolo): enforce non-writable public inputs in the existing bounded reader and retain the shipped Router missing-file diagnostic. Why: AC1's writable cases failed on the parent and both pathname and descriptor checks must agree. Alternatives: add tests only (rejected: writable inputs still violate AC1); require private 0600 dispatch files (rejected: unnecessarily rejects ordinary readable 0644 inputs).

Sibling search: all `readBoundedJson` callers in ops/ and lib/ were inspected. Private plan records keep their
strict checks; public plan and child inputs share the repaired permission checks. The child --input missing-file
diagnostic still has the original symptom, recorded separately as BF-MWQ7YYZDWMFX in this initiative.

Design map consulted after the hypothesis and before the implementation: project query found no fitting entry;
PP-09-FIND_BUGS_ONCE applied to regression cases, SEAG-09-CODE_IS_A_LIABILITY to reuse of the existing bounded
reader, SDAE-07-ERROR_HANDLING_MATRIX to distinct missing and untrusted input assertions. Full queries are in the PR.

Lesson: none; the invariant is captured in tests.
