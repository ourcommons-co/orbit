---
id: CH-MV9F0FMRN54S
title: "macOS runs on main pushes and merge groups only; the Ubuntu shards are the pull request's ci-ok, with zsh installed so the static-safety zsh check still runs there"
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [ CH-MV9F0FMK9U1X ]
blocked_reason: null
created: 2026-10-15
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-15-modernised-validation-architecture.md", session: "e9be1203-9873-4b26-9484-dd461a2365ed" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In .github/workflows/test.yml the macOS entry leaves the test matrix and becomes its own test-macos job with the full functional suite, once-per-OS acceptance checks and isolated performance budgets. It runs on every non-backlog-only push to main, INCLUDING tree-equal pushes, and every merge_group, never pull_request. Tree equality skips already-proven Ubuntu work, not macOS work absent from the PR. Ubuntu setup installs zsh beside shellcheck so the static-safety parse check runs. tests/ci-workflow.test.mjs proves those event/scope combinations and preserves every platform's checks."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "ci-ok requires exactly the selected validation path, plus macOS where required: on a normal PR, scope and Ubuntu succeed, while backlog, tree-equal and macOS are skipped; a backlog-only PR or push uses successful backlog lint and skips test/tree-equal/macOS; a non-tree-equal main push or merge_group requires Ubuntu and macOS; a non-backlog tree-equal main push requires tree-equal and macOS, with Ubuntu skipped. Unexpected combinations fail. tests/ci-workflow.test.mjs executes the aggregation script for these cases, including failed, cancelled or unexpectedly skipped macOS on a tree-equal push."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md says macOS runs on main pushes and merge groups only, including non-backlog tree-equal pushes. It explains that base-verdict waits for missing platform evidence, that a macOS-only failure becomes base-red, and that a genuine macOS-only break after a green PR restores macOS presubmit for shell/plugin changes. AGENTS.md step 2 names the checks on each event. The pre-change savings estimate is labelled historical and is remeasured. tests/operator-docs.test.mjs remains consistent."
    check:
      command: grep -q 'merge groups only' docs/BATCH.md && grep -q 'base-red' docs/BATCH.md && ! grep -q 'the same on Linux and macOS' AGENTS.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: chain/base-verdict.mjs must not reuse a Linux-only PR's green ci-ok as complete platform evidence while this tree's required post-submit macOS result is pending, failed or unreadable. A tree-equal main run with successful macOS may combine that evidence with the merged head's green Ubuntu evidence; missing evidence stays unknown, running evidence stays pending with the existing bound, and macOS failure is red. Fixtures in tests/base-verdict.test.mjs prove these cases, including the tree fallback and lint-only first-parent walk, so a later lint-only tip cannot bypass unresolved platform evidence. Legacy runs that actually proved both platforms retain their valid tree reuse.
    check:
      command: node --test tests/base-verdict.test.mjs tests/ci-workflow.test.mjs
      expected_exit: 0
---

**Prime directive: increase the speed at which changes merge, without defects, into the codebase.** In Orbit the
pull request gate is what a unit waits on: the agent watches `ci-ok`, fixes up to two rounds, then merges or
queues. The main run is post-submit: nobody waits on it except the next unit's gate, through `base-verdict`, and
a red main becomes a `base-red` stop that the playbook retries. So the gate must be fast and reliable, and the
post-submit run may be slower and fuller: the two stages have different jobs (SEAG-23-CI_DECIDES_WHICH_TESTS_WHEN).

## Why

The unsharded macOS job is about 80% of a matrix run's cost (about USD 0.43 of USD 0.54: macOS is billed at
USD 0.062 a minute against USD 0.006 for Linux, GitHub's billing page, read 2026-10-15) and every pull request
push pays it, about 30 runs a day at 1.17 attempts per pull request. It is also the scarce runner: plans below
Enterprise allow five concurrent macOS jobs. On record, every red main run in acceptance-evidence.md's window
(eight) was a macOS flake after a pull request that was green on both systems; no macOS-only genuine failure is
recorded. The gate is paying the most for the signal that has so far only ever been noise.

## End state

- A pull request's `ci-ok` is the Ubuntu path: scope, two shards, with zsh installed so the zsh layer is still
  parsed on the gate.
- macOS runs post-submit, on every non-backlog push to main (including tree-equal pushes) and every merge group, as a job of its own.
- A macOS-only failure lands and is caught by the next unit's gate (`base-red`), handled by the playbook as a red
  main is today; the docs name that trade-off and the measure that reverses it.

## Architecture map

```
pull_request   → scope → Ubuntu shard 1, shard 2 (+ zsh, shellcheck)            → ci-ok   presubmit: fast, reliable, cheap
push to main   → scope → Ubuntu shards (unless tree-equal) + test-macos → ci-ok
backlog-only   → scope → backlog lint → ci-ok; platform evidence inherited only from a proven base
merge_group    → as push

red test-macos on main → base-verdict: red → next unit's gate stops base-red → playbook retries the base
                       → the boundary or the operator rolls the culprit back through a pull request (AGENTS.md, "A merged change broke the tools")
```

Orbit's Build Cop (SEAG-23-OPTIMISTIC_SUBMIT_BUILD_COP) is the program boundary session plus the operator, and
the gate's refusal to start a unit on a red base is what stops anyone building on the break.

## Plan

1. **Split macOS into its own job**, conditioned on the event and on the scope outputs from CH-MV9F0FMK9U1X.
   Prime directive: the pull request's wait is set by the slower Ubuntu shard, so wall clock per run barely
   moves; what moves is cost, the five-job macOS cap and the fix-up rounds, which no longer pay for or queue on
   macOS.
2. **Install zsh on the Ubuntu shards.** Prime directive: without defects. tests/static-safety.test.mjs parses
   every zsh file only where zsh exists; without this step a zsh syntax error would merge, reach every machine at
   `orbit update`, and break the shell layer under every session.
3. **`ci-ok` by event**, as AC2 states, exactly one path and the macOS job required on a push. Prime directive:
   the required check keeps an exact meaning, so auto-merge and the ruleset need no change and a skipped macOS
   job on main can never read as green.
4. **Platform-aware base verdict and tests:** implement AC5 before changing the workflow so a Linux-only PR cannot make the next unit start before macOS evidence arrives. Include the tree fallback and lint-only ancestry cases. Then test the ci-ok script run with each combination through the harness tests/ci-workflow.test.mjs already
   uses; the job conditions pinned; tests/static-safety.test.mjs unchanged. Prime directive: without defects. A
   wrong `ci-ok` rule either blocks every merge or passes a skipped macOS job on main; every combination is
   proved before the workflow lands, because the ruleset gives no second chance.
5. **Docs:** the trade-off, the base-red path, and the reversal measure, in docs/BATCH.md; AGENTS.md step 2.
   Prime directive: the boundary session and the operator rule on a red main from docs/PROGRAM.md's playbook;
   the doc tells them a macOS-only red is the expected post-submit path and what reverses the change.
6. **Land after CH-MV9F0FMK9U1X**, one pull request; reversible by deleting the event condition.
   Prime directive: serialised on the same file so neither pull request spends a conflict round.

## Mistakes to avoid

- Dropping macOS altogether. The post-submit run keeps the coverage (SEAG-14-LARGE_TESTS_IN_DEVELOPER_WORKFLOW:
  tests too costly for presubmit run in their own post-submit build, with culprit finding accepted).
- Rerun-until-green on the macOS flakes once they only fail main (SEAG-11-FLAKY_TESTS_COST): each is a tracked
  task; a red main from a known flake is re-run once by the gate's `cancelled` and `unknown` rules, never looped.
- Building on a red main. The gate already refuses; keep it that way (SEAG-23-OPTIMISTIC_SUBMIT_BUILD_COP's
  anti-pattern is piling commits on a known-failing build).
- Letting the zsh parse skip silently on Linux: the step installs zsh, and the test's skip message would be the
  symptom to grep for in a run log.
- Forgetting merge groups: a queue, once enabled, must run the full set including macOS.

## How success is measured

- **Throughput:** macOS minutes billed per month fall by the pull request share (about USD 390 a month at the
  measured rate), from the organisation's Actions usage; macOS job queueing against the five-job cap disappears
  from pull request runs.
- **Stability:** CI attempts per pull request (delivery baseline, 1.17) fall or hold, since macOS flakes no
  longer fail a gate run; the count of red main runs from the macOS job whose pull request was green is the
  reversal trigger (zero expected; one genuine macOS-only break is the signal to restore macOS on pull requests
  that touch zsh/, plugin/ or sh files).
- **Lead time:** merge-to-next-unit-start after a red main (the base-red path) is already bounded by the
  playbook; it should not occur more often than before. Throughput and stability are the two halves of
  ESF-14-CD_INDICATOR_STRUCTURE; CI attempts per pull request is Orbit's change-failure-rate proxy
  (FDSD-10A-DORA_METRICS_TEAM).

## Decisions

- Agent decision (2026-10-16, yolo): Include the small _wt_times timestamp portability fix required by enabling zsh on Ubuntu. Why: the first hosted attempt exposed BSD-only stat calls in a newly active runtime test; zsh built-in zstat preserves the intended behavior on both platforms. Alternatives: skip the runtime test on Linux (rejected: weakens the new gate); rerun unchanged CI (rejected: deterministic platform incompatibility).

- Agent decision (2026-10-16, yolo): Require explicit successful macOS job evidence alongside Ubuntu and allow first-parent reuse only after successful backlog lint. Why: aggregate ci-ok now proves Ubuntu alone on PRs, and absent evidence must not become green through ancestry. Alternatives: date-based rollout detection (rejected: reruns can execute historical workflows); trusting ci-ok without job evidence (rejected: Linux-only PRs would bypass the post-submit wait).

- Agent decision (2026-10-16): Correct the cross-task coverage gap: tree-equal main pushes still run macOS because PRs will no longer run it. This supersedes any earlier claim that all platforms can be skipped on those pushes. Base-verdict must enforce the missing-platform wait too. Measure the cost and throughput effects, including merge-to-next-unit wait, rather than assuming the earlier full-matrix estimate. Alternatives: skip macOS on tree-equal pushes (rejected: those PRs have no macOS evidence); run macOS but allow Linux-only tree fallback immediately (rejected: the next unit could start on an unproven platform).

- Operator decision (2026-10-15): the question to answer is "what is fastest, what costs the most"; the operator reports burning a large amount of GitHub Actions and has auto-merge on. The answer in What already exists: macOS is about 80% of the per-run cost, 62% of main runs re-test a tree the PR already proved, and a self-hosted Linux runner is both the fastest suite and free of Actions fees.
- Operator decision (2026-10-15): macOS leaves the pull request gate: the macOS job runs on `main` pushes and merge groups only, and the Ubuntu jobs are the required `ci-ok` on a pull request. Options considered: keep macOS per PR (rejected: it is about 80% of the spend and every macOS red on record was a flake after a green PR); macOS per PR only when shell or plugin files change (not chosen; may follow if a macOS-only break lands). Trade-off accepted: a macOS-only break surfaces after the merge as `base-red`.

## Corpus entries relied on

- SEAG-23-PRESUBMIT_FAST_RELIABLE_ONLY: fast, reliable tests gate submission; the rest runs post-submit with rollbacks accepted.
- SEAG-23-OPTIMISTIC_SUBMIT_BUILD_COP: submit after the fast subset, verify the rest asynchronously, with a named owner for breaks.
- SEAG-14-LARGE_TESTS_IN_DEVELOPER_WORKFLOW: costly tests keep their own post-submit build so their signal is not lost.
- SEAG-23-CI_DECIDES_WHICH_TESTS_WHEN: each stage has a documented test set.
- SEAG-23-ROLLBACK_FIRST: a red main is fixed by rolling back the culprit, as AGENTS.md already says.
- SEAG-11-FLAKY_TESTS_COST and ESF-14-CD_INDICATOR_STRUCTURE: the measures above.

Depends on CH-MV9F0FMK9U1X (both edit the `ci-ok` rule and its tests). CH-MV9F0FMXJBYP (the self-hosted Ubuntu
runner) depends on this task.
