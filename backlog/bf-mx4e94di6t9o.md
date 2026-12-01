---
id: BF-MX4E94DI6T9O
title: Return a bounded child concurrency verdict when parent requests race
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Two concurrent subprocess child requests for one parent slot return one selected result and one structured child-concurrency refusal with exactly one reservation, even when the first request holds the parent transaction during discovery. A deterministic regression fails before the fix; a genuinely held or abandoned lock still refuses within a bound without stealing ownership.
    check:
      command: "rg -q 'parent lock contention preserves the child request verdict' tests/router-child-request.test.mjs && node --test tests/router-child-request.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/children.mjs }
    - { kind: path, ref: plugin/lib/state.mjs }
  outputs:
    - { kind: path, ref: lib/router/children.mjs, ac: [AC1] }
    - { kind: path, ref: tests/router-child-request.test.mjs, ac: [AC1] }
  effects:
    writes: [lib/router/children.mjs, ops/router.mjs, tests/router-child-request.test.mjs]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: ordinary
---

Preserve the child-request concurrency contract when concurrent requests contend on the same parent transaction. Found while verifying BF-MWY97XUVF8WX at commit 0497c6e787ff3a7ecdf23b5c9ae5735e2778fce8; its timeout-only Codex change does not alter parent request transactions.

Evidence: tests/router-child-request.test.mjs:30, `two process requests racing for one parent slot reserve only once`, failed in the 37-file affected run and again under `node --test --test-concurrency=1 tests/plan-select.test.mjs tests/router-child-request.test.mjs`. Both fail at line 35 with Unexpected end of JSON input. A direct reproduction using practicalFixture({maxChildren:1}), two childSpec files and concurrent ops/router.mjs child request subprocesses exposed the hidden error: one returns exit 1, empty stdout, and `orbit router child: state lock busy: .../parents/parent-fixture.json.lock; inspect the writer before removing an abandoned lock`; the other returns a selected decision. The existing assertion expects statuses [0,3], a child-concurrency reason, and one reservation.

The CLI input permissions were investigated and are not the cause: the other request succeeds with the same mode. Previous occurrence BF-MWEUQWFZFIEG recorded empty JSON at the same line but passed on retry; it did not identify or fix parent transaction contention. No open duplicate was found.

Reproduce first with an event-controlled delayed transaction and retain stderr/status in the regression so JSON parsing cannot hide a lock refusal. State and verify a root-cause hypothesis before runtime edits. Inspect children.mjs withLock boundaries and state.mjs bounded retry semantics. Do not bypass or remove a live lock, weaken single-reservation guarantees, or fix this by increasing the shared harness version bound. Test both competing valid requests and a genuine unrecoverable lock failure. Add the named regression `parent lock contention preserves the child request verdict`; its absence makes AC1 fail until implemented.
