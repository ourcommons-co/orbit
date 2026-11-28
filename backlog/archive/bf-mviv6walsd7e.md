---
id: BF-MVIV6WALSD7E
title: orbit test affected misses tests/headroom.test.mjs for a model row added to chain/harnesses.mjs
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change to chain/harnesses.mjs selects tests/headroom.test.mjs (chain/headroom.mjs imports the registry: `meteredCaveat` prints `modelProviders('codex')`), so a new model row's provider id fails the caveat pin locally instead of first in CI. A named CLI case in tests/ops-test-affected.test.mjs fails before the fix (headroom not selected for a registry-only change) and passes after it."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/headroom.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-0-1, unit: 1, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 623, cycle_minutes: 13, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found while landing the beam-trial preparation (PR #578, CH-MVHREO6SD9QN): adding the `reflection/beam-1.0-501b-a23b`
row to chain/harnesses.mjs `MODELS` changed `modelProviders('codex')` to `['openai', 'openrouter']`, and
tests/headroom.test.mjs:263 (`EN-MVHRENGU7JFE: meteredCaveat names the harness whose model rows name a provider`) pins
the caveat text with `(openai)`. `orbit test affected` on that diff listed backlog-cli, harnesses, operator-docs,
ops-chain-watch, ops-test-affected, plan-check, program-spec and voyager-design, not headroom, so the red surfaced
first on CI run 39705148039 (one Ubuntu shard and macOS), a full CI round for a one-line pin.

Verified at d1597bf: chain/headroom.mjs imports `modelProviders` from chain/harnesses.mjs for `meteredCaveat`, and
tests/headroom.test.mjs imports chain/headroom.mjs. Whether the selector's import walk stops at chain/headroom.mjs or
the extra map lacks the row is for the fix to say; the sibling misses (T-MVI0VH8PMW1S, T-MVI0VHGSIXUN, T-MVIHGGWJV3OV,
T-MVIH59CAZTX8) show the same shape and may share the mechanism.

## Tests that prove it

- A named CLI case in tests/ops-test-affected.test.mjs with only chain/harnesses.mjs changed, asserting
  tests/headroom.test.mjs is selected; run it red before the fix.
- tests/headroom.test.mjs itself keeps the caveat pin, now `(openai, openrouter)`.

## Investigation

Root-cause hypothesis: `ops/test_affected.mjs` selects exact-path coverage rows, without walking imports, and neither map routes `chain/harnesses.mjs` to `tests/headroom.test.mjs`. The registry-only CLI regression should fail with headroom absent; adding that extra row should make it pass while retaining the primary registry test and excluding headroom for unrelated edits.

Agent decision (2026-10-23, yolo): add a dedicated extra-map file for the registry's headroom consumer. Why: the selector already unions worktree maps, so the smallest explicit dependency works from merge without updating the installed reader. Alternatives: implement a transitive import walk (rejected: broadens selector behavior beyond this known dependency); select headroom for every chain change (rejected: runs unrelated tests).

Confirmed: `node --test --test-name-pattern='chain/harnesses.mjs-only model row' tests/ops-test-affected.test.mjs` failed before the fix, selecting only `tests/harnesses.test.mjs` and `tests/operator-docs.test.mjs`. `selectAffected` in `ops/test_affected.mjs` unions exact-path map rows; `chain/headroom.mjs` imports `modelProviders` from the registry and uses it in `meteredCaveat`. The new extra row supplies that missing consumer without changing the reader. The existing headroom caveat assertion already pins `(openai, openrouter)` and stays intact. The other reported selector gaps are covered by the remaining units of this plan.
