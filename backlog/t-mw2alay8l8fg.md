---
id: T-MW2ALAY8L8FG
title: Keep pull requests landing when GitHub cannot acquire a hosted macOS runner
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: agent, program: 2026-11-04-1, run: 2026-11-04-1-ci-capacity-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "On a pull_request event, with every Ubuntu shard green and test-macos ended because no hosted runner was acquired, the ci-ok decision follows the behaviour chosen in this task and its reason is visible in the job's output. The same result with a test-macos that started and failed still fails ci-ok, and a push to main still requires macOS success. The test 'ci-ok on a macOS runner that was never acquired' in tests/ci-workflow.test.mjs covers all three, and fails on the code before the fix."
    check:
      command: "grep -q 'ci-ok on a macOS runner that was never acquired' tests/ci-workflow.test.mjs && node --test tests/ci-workflow.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.696013, session: 05bbb8ee-30a5-486e-ab68-d91ed4a76832, usage: { input: 38, cache_creation: 152921, cache_read: 2660563, output: 47019 }, context_pct: 18.5 }
---

GitHub never acquired a hosted macOS runner for `test-macos` on either attempt of run 41853763953: each was cancelled at
15 minutes with "The job was not acquired by Runner of type hosted", beside macOS arm64 capacity notices. All three Ubuntu
shards had passed on that head, no test failed, and `ci-ok` failed anyway, because `.github/workflows/test.yml` requires
`MACOS_RESULT` to be `success` while `MACOS_ON_PR` is true. So a capacity shortage at GitHub stops every Orbit landing that
runs the full suite, and it held a program's stage (BF-MVWZRR37RAYF, PR #1100). Backlog-only pull requests skip the job and
still land.

Options:

1. Recommended: on a pull request only, treat a never-acquired macOS job as not run, pass `ci-ok` on the Ubuntu shards with
   a visible warning, and rely on the macOS run on the merge commit's push. It must distinguish never-acquired from any
   other cancellation or failure, which may need the jobs API, since `needs.test-macos.result` says only `cancelled`.
2. Set `MACOS_ON_PR` to false, the workflow's existing rollback for the trial. Simple, and gives up macOS evidence on every
   pull request, also when runners are plentiful.
3. Retry acquisition or fall back to `CI_MACOS_RUNNER`. It needs a runner this repository may not have.

The first relaxes a required gate, so state the risk in the pull request: a macOS-only failure would reach main and be found
on the push run, where it blocks the next unit's green-base gate until reverted. Check also what that base-verdict gate does
when the push run's own macOS job is never acquired; this task does not change the main-push rule.

Agent decision (2026-11-05, yolo): mint as an agent task with options and a recommendation, not routed as product. Why: its capacity failure is a defect, the choice is reversible by the workflow's one flag, and the pull request states the gate change for review. Alternatives: route as product now (rejected: nothing is blocked on the choice until it is dispatched, and a route would stop an agent preparing it); apply option 2 at this boundary (rejected: outside a boundary's work, and repository CI policy is not a health recovery).

Agent decision (2026-11-05, yolo): take option 1, reading the job's record and its annotation from `ci-ok`. Why: it keeps macOS evidence whenever runners exist, stops only the capacity case, and `MACOS_ON_PR` still rolls the trial back. Alternatives: option 2, `MACOS_ON_PR` false (rejected: gives up macOS evidence on every pull request, also when runners are plentiful); option 3, retry or fall back to `CI_MACOS_RUNNER` (rejected: needs a runner this repository may not have).

## Root cause

Reproduced with `node --test --test-name-pattern='ci-ok on a macOS runner that was never acquired' tests/ci-workflow.test.mjs` on the parent commit: the workflow's own script, given run 41853763953's inputs, exits 1 where 0 is wanted.

Hypothesis: `.github/workflows/test.yml` accepts only `success` for macOS on a pull request, and `needs.test-macos.result` cannot tell GitHub giving up on a runner from a real stop. Confirmed: attempt 2's `ci-ok` log reads `scope=success ... test=success macos=abandoned event=pull_request`, then exit 1.

This corrects the summary above: the result was `abandoned`, not `cancelled`, while the jobs API said `cancelled` for the same job. A fix keyed on `cancelled` alone would have passed its tests and never fired. A superseded job (run 41984862338) also has no steps, with `runner_id` null, so only the annotation tells the two apart: "The job was not acquired by Runner of type hosted even after multiple attempts".

The fix passes `ci-ok` on `abandoned` or `cancelled` only with a green Ubuntu matrix, a `test-macos` record with no runner and no steps, and that annotation at failure level, on a pull request. The real script passes on both attempts of the real run and refuses three real cancelled runs (41984862338, 41979927455, 41978607269).

## What the base verdict does

A main push whose own macOS is never acquired: `ci-ok` fails, the run concludes `failure`, and `judge` says `red`, so the next unit stops with base-red until someone re-runs the failed jobs. This task leaves that rule alone; T-MW3F8W3OTY8C takes it. A pull request that passed without macOS has no `test-macos` success, so `judgeProof` refuses reuse and its merge commit's push runs the full matrix and macOS.
