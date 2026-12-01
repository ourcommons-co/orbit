---
id: BF-MX4OL7Y7R4XR
title: Treat omitted effort in a running BATCH snapshot as its native default
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a231a5-425a-7291-b4e7-c8fa424b93f3, usage: { input: 41680, cache_read: 217728, output: 2781 }, context_pct: 11.5 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet dc916bb7, its review and verifier, against the merged contract for EN-MVZTVY7P16U3. See docs/research/router-d5-results.md for the merge SHA and verdict.

lib/router/locks.mjs:13,42 omits missing reasoning_effort and skips its comparison; meetsLock then treats effort as a wildcard, allowing high to replace a running native-default tuple.

Root-cause hypothesis before implementation: lib/router/locks.mjs:13,42 omits missing reasoning_effort and skips its comparison; meetsLock then treats effort as a wildcard, allowing high to replace a running native-default tuple. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 running snapshot pins native default effort" in tests/router-locks.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

Hypothesis confirmation criterion (before runtime edits): through exported `route`, the omitted-effort snapshot selects high for both an explicit high lock and a high-only qualification set; a qualified native default remains selectable. Refusals on both high cases would refute the hypothesis.

Reproduction before runtime changes: `node --test --test-name-pattern='D5 running snapshot pins native default effort' tests/router-locks.test.mjs` against parent runtime failed: both conflict and highOnly returned selected instead of refused; native-default control passed. The test runs exported route in a subprocess with a temporary HOME and fixture repository, and an unreachable predictor; no providers are called.

Confirmed cause: lib/router/locks.mjs:14 filtered out omitted reasoning_effort, resolveLock skipped the undefined field, and meetsLock treated it as unconstrained. Preserve snapshot effort as null (the existing native-default tuple representation) and exclude null from explicit effort-value validation. This makes explicit high conflict and high-only eligibility require replanning without affecting partial operator locks.

Agent decision (2026-12-01, yolo): represent omitted snapshot effort as null using the existing tuple convention. Why: this pins native default with the smallest change to snapshot normalization. Alternatives: invent a default-effort string (rejected: it would diverge from qualification tuples); special-case snapshot matching in the controller (rejected: it would duplicate lock semantics).

Sibling search: controller sameConfig, eligibility configKey, launch inference normalization and chain plan-check snapshot serialization already distinguish native default via null or intentionally omit reasoning_effort. No additional defect found; no found work minted.

Closure is proposed conditional on final-head ci-ok; AC2 remains locally unset and CI evidence belongs in the PR body.

Affected-test diagnosis: the first run completed 1,376 tests with 12 failures. Fixed the regression's child environment to use hermeticEnv. Seven integration failures used omitted-effort snapshots while expecting explicitly qualified profiles; their fixtures now name beam-low/opus-high effort, preserving every existing refusal assertion. Other failures showed dispatch timeouts and a child-process race under concurrent load; rerun their named cases to separate contention from defects.

Agent decision (2026-12-02, yolo): update the two integration fixtures to snapshot the explicit effort their assertions require. Why: otherwise they depend on the wildcard bug and cannot reach the existing build-failure checks. Alternatives: weaken the failure assertions (rejected: this would lose existing coverage); qualify native default instead (rejected: the tests explicitly exercise beam-low and opus-high profiles).

Focused validation after fixture updates: AC1 (6 tests), environment isolation plus lock tests (12 tests), taskless BATCH continuation, all five automatic Mirror cases (including four existing build refusals), and fixed/shadow Mirror cases pass. Parent-runtime comparison via a temporary Node load hook reproduced all three persistent unrelated failures with locks.mjs from f93219030d65b57fa22872f0e795367b749ebfae: child-request race returns empty JSON; two headless dispatch tests exceed the 5-second Router bound. These are found work outside the initiative and are recorded without minting. Final affected rerun remains in progress; AC2 awaits CI.
