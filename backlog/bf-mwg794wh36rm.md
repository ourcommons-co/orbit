---
id: BF-MWG794WH36RM
title: "Make shared harness cache reuse verification independent of host scheduling"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled regression reproduces the shared harness requests reuse one collection and isolate repository observations failure, fails on the parent and passes after the cause is fixed. Preserve cache reuse and cross-repository isolation assertions; distinguish cache expiry from wrong ownership before changing behavior."
    check:
      command: "grep -qF 'shared harness requests: a request after the two-second sample window is a refresh, not a reuse failure' tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "An expired cache or failed collection must refresh or report unavailable explicitly, never reuse stale ownership as fresh. A named failure case covers this alongside successful reuse."
    check:
      command: "grep -qF 'shared harness requests: a failed collection is reported unavailable, never as a fresh sample' tests/backlog-state.test.mjs && node --test tests/backlog-state.test.mjs"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_observer.mjs }
    - { kind: path, ref: lib/harness-observations.mjs }
    - { kind: path, ref: tests/backlog-state.test.mjs }
  outputs:
    - { kind: path, ref: tests/backlog-state.test.mjs, ac: [AC1, AC3] }
    - { kind: path, ref: ops/backlog_observer.mjs, ac: [AC3] }
  effects:
    writes: [tests/backlog-state.test.mjs, ops/backlog_observer.mjs, changelog.d/bf-mwg794wh36rm.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23489-7f9f-7423-9c0d-d77a8782b58c, usage: { input: 72532, cache_read: 2361344, output: 8718 }, context_pct: 35.4 }
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still wanted. The failing assertion is now at about line 232 of tests/backlog-state.test.mjs (not line 148), in the
test 'shared harness requests reuse one collection and isolate repository observations'.

The cause, read from the code, matches the hypothesis below. ops/backlog_observer.mjs line 262 collects again when
the last sample is 2000 ms old or more, and the test makes each request from a separate short-lived process. Under
load the second request arrives after the window, the observer rightly collects again, and the test's "one
collection" count reads two. So the reuse rule is not broken; the test depends on the host's speed.

Both checks used to pass with nothing done: they were the same command, the whole file. Each now greps for a
named test first, so both fail today:

- AC1, 'shared harness requests: a request after the two-second sample window is a refresh, not a reuse failure'.
  Decide reuse or expiry from the reply itself (the same `observedAt` means the sample was reused), wait until the
  first sample's window has passed by polling the clock against that `observedAt`, then make the second request and
  assert one more collection, with the cross-repository isolation assertions kept. A lower bound on elapsed time is
  allowed by tests/no-clock-coordination.test.mjs; a fixed pause is not.
- AC3, 'shared harness requests: a failed collection is reported unavailable, never as a fresh sample'. After the
  window, make a source the collection reads unreadable, and assert the reply's state is not fresh and names the
  error. The observer keeps the old observations in a reply marked unavailable (about lines 116-119): if the test
  shows a stale sample served as fresh, fix it there, and only then is the changelog fragment needed.

The observer's files and this test file are written by several open tasks (BF-MWAO0VWN2PXJ, BF-MWAOFV7Z8OAT,
BF-MWESTRQOJVVM, BF-MWG7D4XQ1M07, BF-MWG7D566WWFH, EN-MWX9MMLK1GIH): no prerequisite among them; whichever lands
later merges `origin/main` first.

Found while running the 29-file affected selection for BF-MWEN52EPWI92 at 6de185ad on 2026-11-14. The named shared-harness test failed in 2766 ms at tests/backlog-state.test.mjs:148: the second request reported 2 collections instead of the expected 1. An isolated diagnostic run of that test and the observer watch test passed shared-harness in 4246 ms, unchanged; the watch test still failed and is already tracked by BF-MWESTRQOJVVM.

Reproduce with `node --test --test-name-pattern='shared harness requests' tests/backlog-state.test.mjs`, then introduce controlled scheduling to reproduce the failing interleaving. Inspect the asserted collection/discovery counts and the observer cache freshness boundary; wall-clock time between separate CLI clients may permit a legitimate refresh. That is a hypothesis, not a confirmed cause. Do not weaken ownership isolation assertions or just widen a cache TTL. Keep the watch-update defect in BF-MWESTRQOJVVM.

## Tests that prove it

- Keep the smallest controlled failing interleaving as a named regression beside the affected test. Record its failure against the parent runtime before fixing.
- Add the explicit failure case in AC3; verify that diagnostics and teardown survive an absent publication or failed source.

## Investigation

Hypothesis (parent 88d0e597): the assertion at tests/backlog-state.test.mjs:538 assumes two clients share a sample. The observer starts the two-second reuse window when collection finishes (ops/backlog_observer.mjs:139,299). An expired request should advance observedAt and the collection count by one while keeping the same repository's ownership. An extra collection with the original timestamp or ownership from the other repository would refute this explanation.

On that parent, `node --test --test-name-pattern='shared harness requests' tests/backlog-state.test.mjs` passed as written. Polling until the first reply's two-second window had elapsed before starting the second client made the same command exit 1 at the original collection-count assertion: `2 !== 1`. The two observedAt values were 2,216 ms apart and both observations named the same worktree. This confirms a legitimate refresh.

The reuse case holds the observer clock fixed across clients, including the request for the other repository. The two expiry cases use the real clock and wait from receipt, because observedAt precedes completion of collection. A failed refresh after removing the process fixture returned unavailable, the missing source path, and the original observations and timestamp. All three named cases pass. A sibling search found the ten-second discovery count in the same test, now covered by the controlled reuse case.

A diagnostic run suppressed just the unavailable reply on the observer socket. The test failed with `missing failed harness collection reply`, and both the fixture observer PID and its temporary home were gone after teardown.

Agent decision (2026-12-02, yolo): keep this fix in the tests and task record. Why: the observer refreshed on expiry and labelled the retained sample unavailable on failure. Alternatives: extend the cache lifetime (rejected: changes monitoring freshness and leaves the scheduling race); change the observer's error response (rejected: the existing reply identifies the failure and preserves provenance).
