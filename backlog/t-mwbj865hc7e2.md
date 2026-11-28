---
id: T-MWBJ865HC7E2
title: Make a lander hold name the failed step and tell the pull requests, and retry a setup failure once
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [T-MWBJ85R4J7EA, CH-MWBIV9JIE0RZ]
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A batch run whose failed jobs all failed at a step before the one that runs the tests is read as a setup failure, not as `unclassified`: `readRed` reports each failed job's first failed step, the lander reruns the failed jobs once with reason `infrastructure`, and if the rerun fails at a setup step again it holds with a reason that names the job and the step (`setup: test (1/3): install Linux encoder confinement runtime`). A failed job whose test step ran and named no file is still `unclassified`, and now carries the step too. The test 'a job that fails before its test step is retried once, then held with the step named' in tests/land-path.test.mjs replays the jobs and log shape of run b-f8cec9258a01 through `readRed`, `redAction` and the tick."
    check:
      command: "grep -q 'a job that fails before its test step is retried once, then held with the step named' tests/land-path.test.mjs && node --test tests/land-path.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A hold is told to the pull requests it holds, once: each member gets one comment with the batch id, the reason with its job and step, the run's URL, and what clears it (the base moving, or the operator's `orbit land unhold`); the label stays on, so the pull request is still queued. Pull requests that become ready during the hold get the same comment once. `orbit land status` prints the hold with the same reason and the count of pull requests waiting behind it. The test 'a hold comments once on every pull request it keeps waiting' in tests/land-path.test.mjs asserts the comments over three ticks and a later arrival."
    check:
      command: "grep -q 'a hold comments once on every pull request it keeps waiting' tests/land-path.test.mjs && node --test tests/land-path.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`orbit land unhold [<batch>] [--with <pr>]` is the operator's way through a hold without merging by hand: it marks the held record `rebuild` so the next tick builds again, and with `--with` the named ready pull request is built alone first, ahead of the queue, so a fix for the cause of the hold can land through the lander. It refuses when no batch is held, when the batch named is not the held one, and when the pull request named is not ready at its pinned head. The test 'unhold releases a held batch and can put one pull request first' in tests/land-path.test.mjs covers each."
    check:
      command: "grep -q 'unhold releases a held batch and can put one pull request first' tests/land-path.test.mjs && node --test tests/land-path.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/LAND.md, 'Red batches', lists the hold reasons with what each means and who clears it, the setup class and its one retry, the comment, and `orbit land unhold`; docs/AGENT-REFERENCE.md's command table names `orbit land unhold` as the operator's. changelog.d/t-mwbj865hc7e2.md names the new command and the comment."
    check:
      command: "grep -q 'orbit land unhold' docs/LAND.md && grep -q 'orbit land unhold' docs/AGENT-REFERENCE.md && test -f changelog.d/t-mwbj865hc7e2.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/land_path.mjs, from: T-MWBJ85R4J7EA }
    - { kind: path, ref: ops/land.mjs, from: T-MWBJ85R4J7EA }
    - { kind: path, ref: docs/LAND.md }
  outputs:
    - { kind: interface, ref: "ops/land_path.mjs readRed", ac: [AC1] }
    - { kind: interface, ref: "ops/land_path.mjs hold", ac: [AC2] }
    - { kind: interface, ref: "orbit land unhold", ac: [AC3] }
    - { kind: doc, ref: docs/LAND.md, ac: [AC4] }
  effects:
    writes: [ops/land.mjs, ops/land_path.mjs, tests/land-path.test.mjs, tests/land-shadow.test.mjs, docs/LAND.md, docs/AGENT-REFERENCE.md, changelog.d/t-mwbj865hc7e2.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: high
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.804325, session: 6027cd55-1b75-42cc-8bf8-11ff70e87a8b, usage: { input: 119, cache_creation: 187516, cache_read: 10819205, output: 56994 }, context_pct: 21.8 }
---

When the lander holds a batch, nobody is told, the reason says nothing about what failed, and nothing can land until
the base moves by some other route. On 2026-11-10 that route was a merge by hand, of the pull request that fixed the
cause.

## What happened (batch b-f8cec9258a01, 2026-11-10)

GitHub moved `ubuntu-latest` to a new image during the day. In the batch's run all three Ubuntu shards failed in
about 30 seconds at the step "install Linux encoder confinement runtime", before any test ran. From the code:

- `readRed` (ops/land_path.mjs:67-76) calls a job `neverRan` only when it has no steps at all. These jobs had steps,
  and no failed test file, so the run was `incomplete`.
- `redAction` (:84-87) retries `neverRan` once as `infrastructure` and holds `incomplete` at once as `unclassified`,
  with no retry.
- `hold` (:238-244) saves the record, deletes the batch branch and writes a log line. It comments on no pull
  request. The held record then blocks every later batch while the base stays where it was (`landTick`, :389-390).
- The fix, #1245 (pin the runner image), was itself a pull request waiting behind the hold. It could not land
  through the lander. It was merged directly, which moved the base and cleared the hold about an hour later.

Three pull requests in the batch waited with a green check and no message.

## What to build

- **Read the step.** `gh run view --json jobs` already returns each job's steps with their conclusions; `judgeRed`
  reads it (:300). The test step is the one that runs the suite in each shard; a first failed step before it is
  setup. Keep `neverRan` as it is.
- **One retry for setup, then a named hold.** A second failure at a setup step is not transient: hold, and say which
  step.
- **Tell them.** A comment per held pull request, once per hold (the record can carry who was told), and the same for
  later arrivals. The existing `comment` helper is what `handBack` uses.
- **`orbit land unhold`.** Dispatch and the lander's switches are the operator's, so this is an operator command: an
  agent whose pull request fixes the cause says so in its pull request and stops.

After CH-MWBIV9JIE0RZ a batch run has no macOS job, so "every failed job" here is the Ubuntu shards; with the Darwin
subset switched back on, a macOS job that fails in setup is the same class.

## Tests that prove it

- tests/land-path.test.mjs: `readRed` over recorded job lists (a setup failure in all shards, in one shard, a test
  failure with a named file, a test step that named nothing, a job with no steps); `redAction` for the first and the
  second setup failure; the tick over a held batch for the comments and for `unhold`, with and without `--with`.
- The failure modes: a setup failure in one shard beside a real test failure in another is judged on the test
  failure, not retried as setup; a comment that fails to post does not stop the hold from being recorded, and is
  tried again on the next tick; `unhold --with` a pull request that then fails holds again and does not loop.

## Agent decisions

Agent decision (2026-11-11, yolo): an operator command to release a hold, not an automatic probe. Why: a hold exists because the lander cannot tell whose fault a failure is, and the one who can is told by the new comment and status line. Alternatives: test each newly ready pull request alone during a hold (rejected: one full run per arrival against a cause that may be the base or the runners); let an agent mark its pull request as the fix (rejected: it lets any agent jump the queue and land through a hold on its own word).

Agent decision (2026-11-11, yolo): this task follows T-MWBJ85R4J7EA and CH-MWBIV9JIE0RZ. Why: all three change `readRed`, `redAction` or `landTick` and the same test file. Alternatives: run it in parallel with the landing changes (rejected: conflicts in ops/land_path.mjs, a file every one of them rewrites); land it first (rejected: the wasted runs and the wait cost more pull requests more time than the one hold did).

Agent decision (2026-11-12, yolo): the test step is found by its name (`Ubuntu functional shard`, `Darwin subset`, `macOS functional suite`, or a step named for tests, a suite or a shard), and a job with no such step has no setup class. Why: `gh run view --json jobs` names steps but not their role, and an adopter's workflow that matches nothing stays exactly as cautious as before (unclassified, now with the step). Alternatives: a `landing.testStep` config key (rejected: a new config contract and validation for one heuristic, outside this task's writes); treat any failed step with no test file named as setup (rejected: a lint or evidence step after the tests would be retried as transient).

Agent decision (2026-11-12, yolo): the hold reason names the job verbatim, so Orbit's reads `setup: test (ubuntu-latest, 1): install Linux encoder confinement runtime (and 2 more jobs)` rather than the criterion's illustrative `test (1/3)`. Why: the job's own name is what the run page shows and what a reader searches for. Alternatives: reformat shard names to `1/3` (rejected: a parser of matrix names that only fits Orbit's workflow); list every job (rejected: three shards failing at one step make a long reason with nothing new).

Agent decision (2026-11-12, yolo): `orbit land unhold` rewrites the held record itself, and the lander's own writes to a held record re-read it first and never write over a release. Why: the criterion asks the command to mark the record `rebuild`, and the lander may be ticking at the same time. Alternatives: an UNHOLD request file the next tick consumes (rejected: the record would not say `rebuild` until a lander ran); a lock shared with the tick (rejected: the tick takes no lock today, and a stuck tick would block the operator).
