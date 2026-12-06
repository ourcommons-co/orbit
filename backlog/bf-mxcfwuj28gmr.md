---
id: BF-MXCFWUJ28GMR
title: "Fix env-isolation R1 hit in BF-MXBURT7H6CX5 Option 3C drain test shim and land PR #297"
type: BF
status: TODO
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
---

Operator decision (2026-12-06): "Yes please create a task to fix the reliability point you raised from 274 and 287 we should add that to tandem swarms, to be done first in the drain"

Source V2 spec: ~/orbit-dev-ideas/2026-12-06-option-3c-pending-ci-recovery-spec.md.

PR #297 (commit c1505099578647a616fb120c494c05aaabe6ad4d for BF-MXBURT7H6CX5) passed 5/6 Ubuntu shards and 248/248 targeted router/dispatch/drain tests, failing only 1 check in Ubuntu shard 2 (run 47682247204, job 146185835240): tests/env-isolation.test.mjs:134 reported `tests/drain.test.mjs:1042: spreads process.env` inside the option3cDrainSetup fake `orbit` wrapper script. Installed Orbit 2026.12.06-1 does not yet contain BF-MXBURT7H6CX5 itself, so drain en-mxaaxv3hw7ev could not auto-retry PR #297 in place.

## Implementation steps
1. Fetch and cherry-pick `c1505099578647a616fb120c494c05aaabe6ad4d` (`git fetch origin pull/297/head && git cherry-pick c1505099578647a616fb120c494c05aaabe6ad4d`).
2. On `tests/drain.test.mjs:1042`, annotate `const env = { ...process.env }; // env-allow: orbit test shim forwards the hermetic environment runDrain gave it` per `tests/env-isolation.test.mjs:10-13`.
3. Run `node --test tests/env-isolation.test.mjs tests/router-practical.test.mjs tests/dispatch-headless.test.mjs tests/drain.test.mjs tests/operator-docs.test.mjs` and confirm 0 failures.
4. Keep `BF-MXBURT7H6CX5` marked `DONE` from the cherry-picked commit and also mark this task `DONE` (`ops/backlog_cli.mjs ac <id> AC1 && ops/backlog_cli.mjs done <id>`), open the replacement PR, close superseded PR #297 with a pointer to the new PR, and queue auto-merge (`gh pr merge <n> --auto --merge --delete-branch`) or leave ready if required.
