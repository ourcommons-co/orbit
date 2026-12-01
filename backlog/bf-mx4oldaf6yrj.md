---
id: BF-MX4OLDAF6YRJ
title: Recover an Aristotle finish after a stale profile proposal without losing its note
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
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
    text: "Two sessions begin at one profile revision. After the first finishes, the second refuses a stale
      profile without overwriting the winner, retains its note, and can finish once after reload and a
      corrected proposal. A note-only session preserves the latest profile. Exercise abort through
      finishSession with finish false: it performs no authoritative writes and leaves proposals available.
      Keep Memory Inbox retired."
    check:
      command: grep -qF 'D5 stale Aristotle finish accepts a corrected proposal' tests/aristotle-session.test.mjs &&
        node --test tests/aristotle-session.test.mjs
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
      ref: ops/aristotle_session.mjs
  outputs:
    - kind: path
      ref: ops/aristotle_session.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/aristotle_session.mjs
      - ops/aristotle_store.mjs
      - tests/aristotle-session.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 77793744, its review and verifier, against the merged contract for NF-MVK74O9GRDIT. See docs/research/router-d5-results.md for the merge SHA and verdict.

ops/aristotle_session.mjs:269,273 freezes proposals.json before persistSession checks expectedProfileHash at ops/aristotle_store.mjs:107. A retry reloads the same stale snapshot and ignores a corrected proposal. Current code retains this ordering after Memory Inbox retirement.

Root-cause hypothesis before implementation: ops/aristotle_session.mjs:269,273 freezes proposals.json before persistSession checks expectedProfileHash at ops/aristotle_store.mjs:107. A retry reloads the same stale snapshot and ignores a corrected proposal. Current code retains this ordering after Memory Inbox retirement. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 stale Aristotle finish accepts a corrected proposal" in tests/aristotle-session.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls. The private verifier refers to the retired inbox: adapt its conflict/retry sequence to the surviving profile/note store, and add the missing explicit-abort check.
