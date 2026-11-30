---
id: BF-MWYRXBX9E8K6
title: "Router: preserve activation build identity and validate stored authority text"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Activation never silently truncates a probed build identifier: a version longer than 200 characters is preserved exactly if valid or refused with a build-field diagnostic, and invalid controls or a 4200-character version cannot be persisted. The named regression fails before the fix."
    check:
      command: "node --test --test-name-pattern='activation build identity is preserved or refused' tests/router-practical.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Grant read/write validation rejects tabs and oversized authority references with field-specific diagnostics before returning or recording them; valid identifiers and references are unchanged. A named regression covers both read and write and proves no record is added after refusal."
    check:
      command: "node --test --test-name-pattern='stored authority metadata obeys durable text bounds' tests/router-grants.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/activation.mjs }
    - { kind: path, ref: lib/router/grants.mjs }
  outputs:
    - { kind: interface, ref: Exact validated activation build identity, ac: [AC1] }
    - { kind: interface, ref: Validated stored grant authority metadata, ac: [AC2] }
  effects:
    writes: [lib/router/activation.mjs, lib/router/grants.mjs, lib/router/build-identity.mjs, lib/router/requalify.mjs, lib/router/check-upgrades.mjs, tests/router-practical.test.mjs, tests/router-grants.test.mjs, tests/router-cli-upgrades.test.mjs]
    changes: [cli-surface, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a22cd3-528b-7ec0-982e-dffb76e2747d, usage: { input: 79311, cache_read: 1112576, output: 7121 }, context_pct: 36.7 }
---

Sibling audit of BF-MWX8KGJICQJU found activationPreview truncates probed build identity to 200 characters and grant recordProblems accepts control characters or unbounded references. Validate authority metadata before recording or copying it; preserve valid values exactly.

## Evidence and scope

`lib/router/activation.mjs:100` uses `stdout.trim().slice(0, 200)` for the build identity later used for boundary qualification and drift checks. `lib/router/grants.mjs:29` checks only type and nonblank text; `recordProblems('qualifications', { ...qual(OPUS), reference: 'ref\tbad' })` returns an empty problem list, whereas `plainData({ ctx: { qualifications: [record] } })` refuses `ctx.qualifications[0].reference`. Other probe copies in requalify.mjs and check-upgrades.mjs should be audited as callers, without broadening this unit beyond the same build-identity contract.

## How and tests that prove it

Follow templates/kinds/bugfix.md. Reproduce the activation truncation and grant acceptance in the named tests before editing runtime code; record one hypothesis, consult the routed design map, and reuse the existing durable character/size rules at the producers. Include failed-read and refused-write cases, exact preservation of valid values, and checks that refused input leaves persisted authority unchanged. Run affected tests and final-head CI; record any further siblings as found work.

## Investigation

Continuation 2026-12-01: ownership matches this session. Rebased the existing tests and notes onto origin/main at 0ecd90a, then reran both named regressions before runtime edits. Both still fail: activation returns 200 units for 201/4096-unit versions and grants accept the invalid reference. The same root-cause hypothesis below remains confirmed.

Parent commit: 825393d427b264eef5012590e13da2d66d2521ac. Before runtime edits, both named AC commands exited 1. AC1's 201-unit identifier was returned as 200 units; invalid controls were accepted or produced a boundary-mismatch diagnostic instead of a build diagnostic. AC2's tab and oversized-reference cases returned no record problems. Commands: `node --test --test-name-pattern='activation build identity is preserved or refused' tests/router-practical.test.mjs` and `node --test --test-name-pattern='stored authority metadata obeys durable text bounds' tests/router-grants.test.mjs`.

Root-cause hypothesis (before runtime edits): authority producers do not apply the durable text contract. `lib/router/activation.mjs:104` truncates identity before boundary comparison; `lib/router/grants.mjs:29` only checks nonblank strings, which readList and grantRecord trust. Confirmed if retaining full version output and applying `plainData` before comparison, copying or persistence rejects invalid fields and preserves valid values; refuted if validated values still change or invalid records still cross those boundaries.

Design consultation: `docs/DESIGN-MAP.md` retires the routed map; `docs/AGENT-REFERENCE.md` routes Router work to `docs/ROUTER.md`. Consulted its exact-build child boundary and operator grant contracts, plus the linked model-routing design baseline. `lib/durable-plan.mjs:41-49` is the shared 4096 UTF-16-unit and unsafe-character authority.

## Agent decisions

Agent decision (2026-11-30, yolo): validate build identity through one Router helper and apply it to activation, requalification and upgrade observations, removing only the version command's terminal line feeds. Why: all three produce the same exact-build authority and must preserve valid text while refusing unsafe input. Alternatives: keep truncating or sanitize identifiers (rejected: changes authority identity); fix activation alone (rejected: sibling producers can persist the same invalid build).

## Found work

Requalification and upgrade version observations share the same build contract and are covered in this change. T-MX3CXFPEZ2HE — Router: preserve exact validated build identity at authority consumers — tracks the remaining launch/child trim calls and supplemental upgrade evidence reader. These consumers stay outside this producer fix.

T-MX3DOGZNR7F6 — Investigate PTY cleanup process-snapshot timeouts under concurrent tests — captures an unrelated affected-run teardown failure: a /bin/ps ownership snapshot exceeded its 2-second bound. The named test passed alone. Existing T-MX37KFS29K3J already tracks the three PM test failures caused by inherited ORBIT_STATE_DIR; no duplicate is needed. Subsequent test processes unset that variable so PM fixtures cannot read or write the live dispatch state.

## Cause and validation

The regressions confirm that truncation and nonblank-only grant checks were the cause. Activation now removes only terminal LF framing and uses the shared durable text validator before copying, comparing, writing or returning its stored build map. Requalification and upgrade version probes use the same helper. Grant record reads and writes run plainData, and required input text is checked before history-only bound references or withdrawal references can be written. Valid values are unchanged; tests compare persisted activation, grant and history bytes after refusals. This violated invariant is retained in regression tests; no separate skill or documentation procedure is needed.

Both named AC commands pass. The three Router test files pass all 115 tests. Closure is proposed conditional on final-head ci-ok and merge; AC3 remains locally unset, with CI evidence recorded in the pull request rather than an evidence-only commit.

The first 106-file affected run completed 2766 tests: 2758 passed and eight failed (including one failed parent test). Three expiry-status subtests exposed a compatibility regression from validating an absent optional build map; the reader now validates the map only when present. The existing status tests pin that behavior. The remaining failures were the unrelated PTY snapshot timeout and the known PM environment leak described above.

Agent decision (2026-12-01, yolo): retain read compatibility for activation records without an optional builds field, while validating every supplied build map. Why: existing status fixtures and the reader's prior contract accept these records for expiry reporting. Alternatives: require a build map everywhere (rejected: broadens this bugfix into a record-shape migration); skip all read validation (rejected: invalid stored build text would remain authoritative).
