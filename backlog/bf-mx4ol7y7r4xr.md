---
id: BF-MX4OL7Y7R4XR
title: Treat omitted effort in a running BATCH snapshot as its native default
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: agent
  via: drain
  drain: en-mx4lohg465om
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: A running snapshot with provider/model and no reasoning_effort rejects an explicit high-effort lock with
      lock-snapshot-conflict. Without a lock, if only high is qualified, refuse with replan-required instead
      of selecting high. A qualified native-default tuple still reuses the snapshot with no predictor spend.
    check:
      command: grep -qF 'D5 running snapshot pins native default effort' tests/router-locks.test.mjs && node --test
        tests/router-locks.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: doc
      ref: docs/research/router-d5-results.md
    - kind: path
      ref: lib/router/locks.mjs
  outputs:
    - kind: path
      ref: lib/router/locks.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/locks.mjs
      - tests/router-locks.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet dc916bb7, its review and verifier, against the merged contract for EN-MVZTVY7P16U3. See docs/research/router-d5-results.md for the merge SHA and verdict.

lib/router/locks.mjs:13,42 omits missing reasoning_effort and skips its comparison; meetsLock then treats effort as a wildcard, allowing high to replace a running native-default tuple.

Root-cause hypothesis before implementation: lib/router/locks.mjs:13,42 omits missing reasoning_effort and skips its comparison; meetsLock then treats effort as a wildcard, allowing high to replace a running native-default tuple. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 running snapshot pins native default effort" in tests/router-locks.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.
