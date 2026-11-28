---
id: T-MWBJ858KUJXC
title: "Land backlog-only pull requests at once: build their batch without waiting, and run only the backlog checks on it"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [T-MWBJ84XK43LQ]
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A push that creates a `land/**` branch is classified by what it adds to the base, not skipped because the push has no `before`: when every file the batch changes against its merge base with the default branch is under `backlog/` and no suite test names a changed task file (the rule `chain/base-verdict.mjs backlog-only` already applies to pull requests), the run takes the backlog path (lint and scan, no matrix) and `ci-ok` passes on it. Any other batch, an unreadable diff and a batch with one runtime file run the full matrix as today. The test 'a batch branch of task files alone runs the backlog checks, not the matrix' in tests/ci-workflow.test.mjs runs the scope step's script over a repository fixture for each of the four cases."
    check:
      command: "grep -q 'a batch branch of task files alone runs the backlog checks, not the matrix' tests/ci-workflow.test.mjs && node --test tests/ci-workflow.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A backlog-only pull request never waits for a batch to fill. When every ready pull request is backlog-only the lander builds them into one batch on that tick (up to the batch size, reason `backlog-only`); when the runtime pull requests beside them would wait for size or for the maximum wait, the backlog-only ones are built alone first; when a runtime batch is being built anyway they ride in it as today. The lander classifies with the same rule CI uses, read from chain/base-verdict.mjs, never a second copy. The test 'backlog-only pull requests are batched at once and apart from a waiting runtime pull request' in tests/land-path.test.mjs covers the three cases and a task file a suite test names, which is treated as runtime."
    check:
      command: "grep -q 'backlog-only pull requests are batched at once and apart from a waiting runtime pull request' tests/land-path.test.mjs && node --test tests/land-path.test.mjs tests/land-shadow.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/LAND.md, 'Which batch', says that backlog-only pull requests are built at once and what their run costs, and docs/REVIEW.md's account of the backlog-only path names `land/**` batches beside pull requests and pushes. changelog.d/t-mwbj858kujxc.md says what changes for a project that runs the lander."
    check:
      command: "grep -qi 'backlog-only' docs/LAND.md && test -f changelog.d/t-mwbj858kujxc.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence. This pull request changes .github/workflows/test.yml, so its pre-screen falls open to the three Ubuntu shards, and it touches docs/REVIEW.md, so it lands alone."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: .github/workflows/test.yml }
    - { kind: path, ref: chain/base-verdict.mjs }
    - { kind: path, ref: ops/land.mjs, from: T-MWBJ84XK43LQ }
    - { kind: path, ref: ops/land_path.mjs, from: T-MWBJ84XK43LQ }
  outputs:
    - { kind: path, ref: .github/workflows/test.yml, ac: [AC1] }
    - { kind: interface, ref: "ops/land.mjs compose", ac: [AC2] }
    - { kind: doc, ref: docs/LAND.md, ac: [AC3] }
  effects:
    writes: [.github/workflows/test.yml, chain/base-verdict.mjs, ops/land.mjs, ops/land_path.mjs, tests/ci-workflow.test.mjs, tests/land-path.test.mjs, tests/land-shadow.test.mjs, docs/LAND.md, docs/REVIEW.md, changelog.d/t-mwbj858kujxc.md]
    changes: [ci-workflow, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
actuals: { model: claude-sonnet-5-5, harness: claude, cost_usd: 5.316645, session: 95878d22-5b11-475c-92ae-6c7a63146580, usage: { input: 652, cache_creation: 332476, cache_read: 5464458, output: 25816 }, context_pct: 18.7 }
---

A pull request that changes only task files costs about three runner-minutes to check and lands in four minutes when
an agent merges it. Through the lander it waits for a batch and takes a full run: on 2026-11-10 five of the nine pull
requests the lander landed were backlog-only, and they took 35 to 101 minutes.

Operator decision (2026-11-11): "Yes to the first two, and yes to all of the other options. Create a plan to do them all- land the concrete improvements first, and start investigating where you need more information". The first two were fixing the pull request body check and getting macOS off hosted runners (an owned runner, or the schedule only); the other options were splitting landing by change type, using the lander only when there is a queue, fixing the lander's wasted runs, evaluating a third-party batching queue, a cheaper required check, and fewer, larger pull requests.

## Why

Measured over the 495 pull requests merged 2026-10-26 to 2026-11-10:

| Class | Pull requests | Open to merge, median | Any failed run | Estimated CI, each |
|---|---|---|---|---|
| backlog-only | 89 (18%) | 4.2 min | 6% | $0.07 |
| runtime | 273 | | 41% | $0.82 to $0.90 |

- **The lander fast-paths no class.** `compose` (ops/land.mjs:102-110) knows size, the barrier files and the maximum
  wait. Batch #1232 + #1234 was two task files and ran the full matrix (run 42765840776, about 70 runner-minutes).
- **CI cannot tell that a batch is backlog-only.** The scope step diffs a push against `github.event.before`
  (.github/workflows/test.yml:110-114). A push that creates `land/<id>` has an all-zero `before`, so `files` is empty
  and the matrix runs.
- **The risk is low and already accepted.** None of the 91 backlog-only and docs-only merges in the window broke
  `main`. CI's rule is stricter than a path test: a task file that a suite test names is suite input and runs the
  matrix (`suiteNamedTasks`, chain/base-verdict.mjs:45-54; 5 of the 89 did).

## What to build

- **The workflow.** For a push to `land/**` with no `before`, diff the tip against its merge base with the default
  branch, then apply the existing `backlog-only` command. The checkout depth the scope job uses decides how the
  merge base is found; an unreadable one stays `false`, the matrix.
- **The lander.** Classify each ready pull request from `git diff --name-only --no-renames <base>...<head>` with the
  exported rule. In `compose`: all backlog-only, build now; a mix that would wait, build the backlog-only ones now;
  a mix that builds now, one batch.
- **Unchanged.** The landing action is still the one fast-forward of a tested tip, so what lands is the commit CI
  saw. The lander still tests one batch at a time: a backlog-only pull request that arrives while a runtime batch is
  under test waits for its verdict (at most one run, about 27 minutes), because landing it then would move the base
  and waste that run.

## What this does not do

- No lane for documentation or tests. Pull requests of tests and docs behaved like runtime ones in the window (57%
  with a failed run, and one real break of `main` in 108, #915), and a lane saves a full run only if `main` also
  skips it. That question is in T-MW3D1IG4VN7T's replay.
- No grouping of mints into fewer pull requests: grouping backlog-only pull requests opened within an hour would have
  turned 89 into 55 and saved about $2 in 16 days. This task removes the wait that made them expensive.

## Tests that prove it

- tests/ci-workflow.test.mjs runs the scope step's script, as it does today for pull requests and pushes, in a
  temporary repository: a branch of two task files on a base (backlog path), one with a runtime file (matrix), one
  whose task file a test names (matrix), and one whose merge base cannot be read (matrix).
- tests/land-path.test.mjs and tests/land-shadow.test.mjs: `compose` and the tick over ready sets of all
  backlog-only, a mix that waits and a mix that fills, asserting which pull requests are in the pushed batch and its
  reason.
- The failure mode: a pull request that renames a file into `backlog/` is not backlog-only (`--no-renames` lists the
  old path), in the lander as in CI.

## Agent decisions

Agent decision (2026-11-11, yolo): keep backlog-only pull requests in batches and make their batch run cheap, instead of merging them directly on their own check. Why: the landed commit stays the tested commit, lint and scan run on the merged tree (two task files can each pass and still clash on an id or a dependency), the lander keeps its one landing action, and the latency is about five minutes either way. Alternatives: the lander runs `gh pr merge` on a green backlog-only pull request (rejected: a second landing action and an untested merge commit, to save three runner-minutes); agents merge backlog-only pull requests themselves under `landing.authority: lander` (rejected: two rule sets for an agent to choose between, and a merge during a batch run moves the base and wastes it).

Agent decision (2026-11-11, yolo): no documentation or tests lane in this task. Why: the evidence regime is four days old and those classes fail like runtime ones. Alternatives: a docs-only lane now (rejected: two docs-only pull requests in 16 days); a tests-and-docs lane now (rejected: one real break in 108, and no saving unless `main` skips the full run too).
