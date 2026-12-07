---
id: T-MXDBB1M0W7U4
title: Count Codex, Antigravity and Mirror tokens in the drain --budget-tokens limit
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-07
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A drain attempt whose run folder's evidence.json carries `tokens` (the key ops/dispatch_headless.mjs writes for Codex, Antigravity and Mirror) counts toward `tokensOf()` in ops/drain.mjs, so `limitsReached()` reports `budget-tokens` once those tokens reach `--budget-tokens`. A Claude attempt's `usage` still counts. Neither key, or a malformed value, adds 0. tests/reconcile-actuals.test.mjs carries the case with the `tokens` key, written as dispatch writes it for Codex, and it fails on the code before the fix."
    check:
      command: node --test tests/reconcile-actuals.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "The DRAIN view's per-attempt token total (`tokensOfAttempt` in ops/drain_view.mjs) reads the same `tokens` key for Codex, Antigravity and Mirror attempts, through the same reader as ops/drain.mjs, so the view and the budget limit agree. tests/drain-view.test.mjs carries a Codex attempt whose evidence.json has `tokens` and asserts its tokens are shown."
    check:
      command: node --test tests/drain-view.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: chain/codex.mjs
    - kind: path
      ref: chain/antigravity.mjs
  outputs:
    - kind: path
      ref: ops/drain.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/drain_view.mjs
      ac:
        - AC2
  effects:
    writes:
      - ops/drain.mjs
      - ops/drain_view.mjs
      - tests/reconcile-actuals.test.mjs
      - tests/drain-view.test.mjs
    changes:
      - run-log
  capabilities:
    required:
      - node-tests
    tier_hint: cheap
  consequence: low
  complexity: small
---

Found during T-MXAB57HOVOLK's Socrates panel (the Antigravity seat, verified against the code on 2026-12-08).

**What is wrong.** `orbit drain --budget-tokens <n>` never trips for Codex, Antigravity or Mirror runs. `tokensOf()` in
`ops/drain.mjs` (about line 982) sums `evidence.json`'s `usage` object only. Its own comment says it covers
"subscription/Codex runs whose cost_usd is null". But `ops/dispatch_headless.mjs` writes those runs' counts under
`tokens`:

- **Codex:** `[run.provider === 'codex' ? 'tokens' : 'usage']`, about line 965.
- **Antigravity:** `...(tokens ? { tokens } : {})`, about line 776.
- **Mirror:** `...(usage ? { tokens: usage.tokens } : {})`, about line 714.

Only Claude writes `usage`. All four carry the same four buckets (`input`, `cache_creation`, `cache_read`,
`output`; see `codexTokens` in `chain/codex.mjs`). So a drain that relies on the token axis for unpriced providers
records 0 tokens and runs past its limit.

**Why the test missed it.** The existing case in `tests/reconcile-actuals.test.mjs` ("triple-axis drain budget caps…")
gives a Codex attempt an evidence file with `usage`, a shape dispatch never writes for Codex.

**Sibling.** `tokensOfAttempt` in `ops/drain_view.mjs` (about line 412) has the same `usage`-only read, so the DRAIN view
under-reports the same attempts. Fix both through one reader that takes `usage ?? tokens`.

**Root-cause hypothesis to confirm first:** the evidence readers were written against Claude's evidence shape before
Codex, Antigravity and Mirror evidence moved to a `tokens` key. The fix changes only the readers, never what dispatch
writes, since other readers (closure actuals, `orbit router report`) may depend on that.

**Checks at mint.** `lint --run-checks` reported that AC1 "already passes". That is expected: its check runs an existing
test file, and the failing `tokens` case is written with the fix, so run that new case against the parent commit
first. AC2's check timed out under lint's short timeout. `tests/drain-view.test.mjs` is a slow file; run it directly.
