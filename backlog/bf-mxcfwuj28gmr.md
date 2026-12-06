---
id: BF-MXCFWUJ28GMR
title: "Fix env-isolation R1 hit in BF-MXBURT7H6CX5 Option 3C drain test shim and land PR #297"
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-06
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Cherry-picking BF-MXBURT7H6CX5 (c1505099578647a616fb120c494c05aaabe6ad4d) with the `env-allow` wrapper annotation on `tests/drain.test.mjs:1042` passes `tests/env-isolation.test.mjs`, `tests/router-practical.test.mjs`, `tests/dispatch-headless.test.mjs`, `tests/drain.test.mjs`, and `tests/operator-docs.test.mjs`.
    check:
      command: grep -q 'reconcilePendingAttempt' lib/router/attempts.mjs && grep -q 'drain-pinned-profile' lib/router/attempts.mjs && node --test tests/env-isolation.test.mjs tests/router-practical.test.mjs tests/dispatch-headless.test.mjs tests/drain.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: lib/router/completion.mjs
    - kind: path
      ref: lib/router/attempts.mjs
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: tests/env-isolation.test.mjs
  outputs:
    - kind: path
      ref: lib/router/completion.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/router/attempts.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/dispatch_headless.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC1
    - kind: path
      ref: tests/drain.test.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/router-practical.test.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/dispatch-headless.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - lib/router/completion.mjs
      - lib/router/attempts.mjs
      - ops/dispatch_headless.mjs
      - docs/ROUTER.md
      - tests/drain.test.mjs
      - tests/router-practical.test.mjs
      - tests/dispatch-headless.test.mjs
    changes:
      - run-log
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: small
actuals: { harness: antigravity, session: 493c4c42-52b1-4beb-ac42-1c1ba97d2a02 }
---

Operator decision (2026-12-06): "Yes please create a task to fix the reliability point you raised from 274 and 287 we should add that to tandem swarms, to be done first in the drain"

Source V2 spec: ~/orbit-dev-ideas/2026-12-06-option-3c-pending-ci-recovery-spec.md.

PR #297 (commit c1505099578647a616fb120c494c05aaabe6ad4d for BF-MXBURT7H6CX5) passed 5/6 Ubuntu shards and 248/248 targeted router/dispatch/drain tests, failing only 1 check in Ubuntu shard 2 (run 47682247204, job 146185835240): tests/env-isolation.test.mjs:134 reported `tests/drain.test.mjs:1042: spreads process.env` inside the option3cDrainSetup fake `orbit` wrapper script. Installed Orbit 2026.12.06-1 does not yet contain BF-MXBURT7H6CX5 itself, so drain en-mxaaxv3hw7ev could not auto-retry PR #297 in place.

## Implementation steps
1. Fetch and cherry-pick `c1505099578647a616fb120c494c05aaabe6ad4d` (`git fetch origin pull/297/head && git cherry-pick c1505099578647a616fb120c494c05aaabe6ad4d`).
2. On `tests/drain.test.mjs:1042`, annotate `const env = { ...process.env }; // env-allow: orbit test shim forwards the hermetic environment runDrain gave it` per `tests/env-isolation.test.mjs:10-13`.
3. Run `node --test tests/env-isolation.test.mjs tests/router-practical.test.mjs tests/dispatch-headless.test.mjs tests/drain.test.mjs tests/operator-docs.test.mjs` and confirm 0 failures.
4. Keep `BF-MXBURT7H6CX5` marked `DONE` from the cherry-picked commit and also mark this task `DONE` (`ops/backlog_cli.mjs ac <id> AC1 && ops/backlog_cli.mjs done <id>`), open the replacement PR, close superseded PR #297 with a pointer to the new PR, and queue auto-merge (`gh pr merge <n> --auto --merge --delete-branch`) or leave ready if required.

## Hypothesis 1
`tests/env-isolation.test.mjs:134` scans every tracked and untracked JS/Python file under `tests/` line-by-line via `inheritedEnvHits` (`tests/env-isolation.test.mjs:44-51`) and rejects any line matching `/\.\.\.\s*process\.env\b/` (`line 33`) unless exempted by `(?:\/\/|#)\s*env-allow:\s*\S.+` (`line 27`). Commit `c1505099578647a616fb120c494c05aaabe6ad4d` (cherry-picked as `c629527`) added an embedded `orbit` wrapper script inside `option3cDrainSetup` at `tests/drain.test.mjs:1016-1058` whose line 1042 (`const env = { ...process.env };`) clones the hermetic environment passed by `ops/drain.mjs` (built via `fixtureActivation` -> `hermeticEnv` in `tests/helpers/practical-router.mjs:54`) without the required `// env-allow: <reason>` annotation.

Confirm/refute evidence: run `node --test tests/env-isolation.test.mjs` on cherry-picked commit `c629527` before any edit. Prediction: fails solely at `tests/env-isolation.test.mjs:134` with `['tests/drain.test.mjs:1042: spreads process.env']`; adding `// env-allow: orbit test shim forwards the hermetic environment runDrain gave it` on `tests/drain.test.mjs:1042` makes `tests/env-isolation.test.mjs` pass with 0 failures.

## Root cause
Hypothesis 1 was confirmed on cherry-picked commit `c629527` (from PR #297 commit `c1505099578647a616fb120c494c05aaabe6ad4d`) before any edit:
- Command: `node --test tests/env-isolation.test.mjs`
- Observed failure: `tests/env-isolation.test.mjs:134` failed with `AssertionError` actual `['tests/drain.test.mjs:1042: spreads process.env']`, expected `[]` (matching Ubuntu shard 2 failure in run `47682247204`, job `146185835240`).
- Inside `option3cDrainSetup` (`tests/drain.test.mjs:909-1067`), `ops/drain.mjs` is launched with a hermetic environment built by `fixtureActivation` (`tests/helpers/practical-router.mjs:54`, via `hermeticEnv`). The generated `orbit` wrapper script (`tests/drain.test.mjs:1016-1058`) clones that received environment at line 1042 (`const env = { ...process.env };`) so it can set or delete `ORBIT_ROUTER_DECISION` before invoking `ops/dispatch_headless.mjs launch`. Because line 1042 lacked an `env-allow: <reason>` annotation, `inheritedEnvHits` (`tests/env-isolation.test.mjs:44-51`) flagged it as an unannotated `process.env` spread.

**Fix:**
- Added `// env-allow: orbit test shim forwards the hermetic environment runDrain gave it` on `tests/drain.test.mjs:1042` per `tests/env-isolation.test.mjs:10-13`.
- Verified `node --test tests/env-isolation.test.mjs` passes (6/6) and the full AC1 command (`tests/env-isolation.test.mjs`, `tests/router-practical.test.mjs`, `tests/dispatch-headless.test.mjs`, `tests/drain.test.mjs`, `tests/operator-docs.test.mjs`) passes (269/269).
- Siblings checked: `tests/env-isolation.test.mjs` scans every tracked and untracked JS/Python file under `tests/`, and `tests/chain-env-isolation.test.mjs`, `tests/child-status.test.mjs`, `tests/static-safety.test.mjs`, `tests/no-clock-coordination.test.mjs`, `tests/scan.test.mjs`, `tests/backlog-lint.test.mjs`, and `tests/review-inventory.test.mjs` all passed (156/156); zero other unannotated `process.env` copies exist.
