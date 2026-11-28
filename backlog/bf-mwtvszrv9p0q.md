---
id: BF-MWTVSZRV9P0Q
title: Reuse full Ubuntu pull-request tree evidence when the workflow places no macOS on PRs or landings
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: agent, via: drain, drain: en-mwszhbcbgl0t }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a tip workflow placing no macOS on pull requests or landings, judgeProof accepts a green pull_request run whose three Ubuntu shards executed successfully and whose tested-tree artifact reconstructs the identical landing tree. Add a named regression in tests/base-verdict.test.mjs that fails before the fix with test-macos: missing execution and passes after it."
    check:
      command: "node --test tests/base-verdict.test.mjs tests/ci-reuse-sha.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Named negative cases refuse pre-screen-only evidence, a missing or skipped Ubuntu shard, a changed tree or workflow blob, inconsistent attempt evidence, and missing, unreadable, malformed or macOS-required placement. The existing exact-SHA and backlog exceptions retain their protections. With ci.reuse false, proof still refuses; main falls open to the full matrix."
    check:
      command: "node --test tests/base-verdict.test.mjs tests/ci-reuse-sha.test.mjs tests/base-verdict-backlog-tip.test.mjs tests/ci-workflow.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "The green-base gate and CI scope agree on the newly accepted full-Ubuntu tree proof; tests cover their shared judgeProof path. Update the current-code claim checks in tests/operator-docs.test.mjs beside ci-push-retest and the skip decision, dating the historical macOS refusal. Add a changelog fragment describing the change and ci.reuse false as the opt-out."
    check:
      command: "node --test tests/base-verdict.test.mjs tests/ci-workflow.test.mjs tests/operator-docs.test.mjs && test -f changelog.d/bf-mwtvszrv9p0q.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes; record final-head ci-ok evidence in the pull request.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: chain/base-verdict.mjs }
    - { kind: path, ref: docs/research/ci-push-skip-decision.md }
  outputs:
    - { kind: path, ref: chain/base-verdict.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: changelog.d/bf-mwtvszrv9p0q.md, ac: [AC3] }
  effects:
    writes: [chain/base-verdict.mjs, ops/land.mjs, docs/REVIEW.md, docs/research/ci-push-skip-decision.md, changelog.d/bf-mwtvszrv9p0q.md, tests/base-verdict.test.mjs, tests/base-verdict-backlog-tip.test.mjs, tests/ci-reuse-sha.test.mjs, tests/ci-workflow.test.mjs, tests/operator-docs.test.mjs]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.341149, session: 9925c015-cc0e-4878-9e85-ccd153cef2ac, usage: { input: 104, cache_creation: 164079, cache_read: 6774007, output: 33665 }, context_pct: 17.8 }
---

Implement the **proposed** class-3 reuse change chosen in
[the main push decision](../docs/research/ci-push-skip-decision.md), T-MWQ5YKXK3JBU. In the measured week,
13 identical trees already passed all Ubuntu shards on pull requests; their push matrices consumed 954 Linux
minutes, with no red run. This task implements the decision; the decision pull request changes no runtime code.

## Root-cause hypothesis

The tree branch of `judgeProof` always passes `REQUIRED_JOBS` (including `test-macos`) to `settledExecutions`,
whereas exact-commit proof uses `macosRequired` and `MAIN_MACOS_JOBS` to follow the judged tip's workflow.
Confirm with a full-Ubuntu-only tested-tree fixture: it must fail before the fix for the missing macOS execution.
Make the tree path placement-aware without loosening tree reconstruction or execution identity checks. A workflow
whose platform placement cannot be established must lose the optimization, retaining the full matrix.

## Cause (confirmed 2026-11-26)

Reproduced on the parent (c2ea9b91): `node --test --test-name-pattern='BF-MWTVSZRV9P0Q' tests/base-verdict.test.mjs`
failed with `AssertionError: test-macos: missing execution` for a green pull_request run with all three Ubuntu shards
and an identical tested tree, under a placement of `MACOS_ON_PR` and `MACOS_ON_LANDING` both `'false'`. The refusal
came from `chain/base-verdict.mjs:172`, `settledExecutions(r, f, REQUIRED_JOBS)`. The tree branch always asked for
`test-macos`, while the exact-commit branch followed the tip's placement through `macosRequired(f)`. That confirmed
the hypothesis. The placement reader also read only `MACOS_ON_LANDING`, so the tree path could not tell whether
pull requests run macOS.

Fix: `macosPlacementOf` now reads `MACOS_ON_PR` beside `MACOS_ON_LANDING`, with the same one-line, one-value rule
(`onPr`, `prState`). The tree branch passes `REQUIRED_JOBS` unless `treeMacosRequired(f)` is false, which holds only
when both flags read `'false'`. A missing, unreadable or malformed flag keeps `test-macos` required, so such evidence
falls back to the full matrix. Tree reconstruction, the workflow blob, artifact identity and attempt and execution
checks are unchanged. The scope command and the green-base reader both reach this branch through
`judgeProof(gatherProof(...))`, so they agree. Siblings: the exact-SHA and `sha-backlog` paths already followed the
placement, and `ops/land.mjs` imports only `isBacklogOnly`, so there is no other copy of the fixed list.

## Scope and backstop

Keep class 4 (pre-screen-only pull requests), class 2 (untested merge trees), and unreadable evidence on the full
Linux push matrix. Do not add sampling, complementary selection, a scheduled Linux suite or a merge queue.
Retain scheduled/requested full macOS runs and version gating, and the full Linux paths on unproven `main`,
`land/**` and merge-group trees. Keep newest-main pending/red precedence in the green-base reader.

## Tests that prove it

- Add the positive regression and negative fixtures beside the tree-proof cases in tests/base-verdict.test.mjs;
  run the reproducer on the parent before fixing it and record the expected macOS refusal.
- Check placement-aware exact-SHA and backlog siblings in tests/ci-reuse-sha.test.mjs and
  tests/base-verdict-backlog-tip.test.mjs, and CI routing in tests/ci-workflow.test.mjs.
- Update paired documentation/code checks rather than deleting historical evidence assertions.

## Agent decisions

Agent decision (2026-11-26, yolo): add the spec block the backlog requires, drawn from the files this task's How and Tests name, so drain EN-MWSZHBCBGL0T can dispatch it. Why: spec_missing was the only reason it was held. Alternatives: turn off backlog.requireSpec (rejected: weakens every task's routing to unblock two); leave it for the operator (rejected: yolo, and the block is derivable from the task's own text).
