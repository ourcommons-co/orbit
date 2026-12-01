---
id: BF-MX4OLDAF6YRJ
title: Recover an Aristotle finish after a stale profile proposal without losing its note
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a231a5-b1fd-78e3-b770-8dd5ef1ec48f, usage: { input: 51011, cache_read: 420736, output: 4466 }, context_pct: 13.7 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 77793744, its review and verifier, against the merged contract for NF-MVK74O9GRDIT. See docs/research/router-d5-results.md for the merge SHA and verdict.

ops/aristotle_session.mjs:269,273 freezes proposals.json before persistSession checks expectedProfileHash at ops/aristotle_store.mjs:107. A retry reloads the same stale snapshot and ignores a corrected proposal. Current code retains this ordering after Memory Inbox retirement.

Root-cause hypothesis before implementation: ops/aristotle_session.mjs:269,273 freezes proposals.json before persistSession checks expectedProfileHash at ops/aristotle_store.mjs:107. A retry reloads the same stale snapshot and ignores a corrected proposal. Current code retains this ordering after Memory Inbox retirement. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 stale Aristotle finish accepts a corrected proposal" in tests/aristotle-session.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls. The private verifier refers to the retired inbox: adapt its conflict/retry sequence to the surviving profile/note store, and add the missing explicit-abort check.

## Investigation

Before runtime edits: the hypothesis is confirmed if the real exported finishSession refuses a corrected proposal with the same profile conflict after the winner commits; it is refuted if that retry succeeds. The fixture also checks abort without authoritative writes and an older note-only session preserving the latest profile.

Parent reproduction (f93219030d65b57fa22872f0e795367b749ebfae): `node --test --test-name-pattern 'D5 stale Aristotle finish accepts a corrected proposal' tests/aristotle-session.test.mjs` exits 1 at the corrected retry (test line 395), with `profile conflict` from aristotle_store.mjs:107 via aristotle_session.mjs:280. This confirms that the persisted proposals.json from the refused attempt overrides the corrected profile.md.

Agent decision (2026-12-01, yolo): invalidate the frozen package only on a typed profile-revision conflict, before publishing any answer, and use the loaded current revision for a standalone note. Why: conflict checks occur before the store transaction, so corrected proposals can retry while interrupted transactions retain their immutable recovery package. Alternatives: persist before freezing (rejected: weakens recovery if the host exits between storing and freezing); discard the package on every failure (rejected: could replace bytes after an interrupted transaction already committed).

Confirmed cause and fix: the store's locked revision check fails before any transaction starts, but finishSession had already frozen proposals.json. The store now identifies this rejection with PROFILE_CONFLICT; finishSession releases only that rejected snapshot, preserves source proposals, and stores the profile before publishing an answer. All other failures retain immutable recovery bytes. A standalone note uses the profile and hash from the same current history snapshot, rather than combining a current profile with a launch-time hash. No Memory Inbox behavior is restored.

Validation: the named D5 regression passes after the fix; the AC1 command passes all 32 aristotle-session tests. Added failure injection refuses answer publication after a successful store commit, then verifies retry retains frozen bytes, the original note, and one receipt/index entry. Existing failure-path assertions remain intact.

Sibling search: reviewed all persistSession callers, finishSnapshot/proposals.json references, and finishAristotle's drop-answer path. The only sibling revision mismatch is standalone-note synthesis, covered by AC1 and fixed here. No additional runtime task found. The invariant belongs in the retained regression tests. Suite-green remains pending final-head ci-ok; closure is conditional on CI.
