---
id: CH-MV9F0FMK9U1X
title: "A main run skips the matrix when the merge commit's tree equals the pull request head's tree, and base-verdict reads that run as tree-equal, not as a matrix run"
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on:
  - EN-MV9FDO59O055
blocked_reason: null
created: 2026-10-15
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-15-modernised-validation-architecture.md", session: "e9be1203-9873-4b26-9484-dd461a2365ed" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The scope job of .github/workflows/test.yml, on a push to main whose commit has a second parent, whose tree equals that second parent's tree (`git rev-parse HEAD^{tree}` equals `git rev-parse HEAD^2^{tree}`) and whose change is not backlog-only, outputs `tree_equal=true`; a one-step Ubuntu job named `tree-equal` runs on that output and prints both tree ids; the `test` matrix is skipped when `backlog_only` or `tree_equal` is true; `ci-ok` succeeds on exactly one of three paths (backlog, tree-equal, test) and fails on any other combination. A pull_request or merge_group event never sets `tree_equal`, nor does a push whose commit has no second parent or whose change is backlog-only. tests/ci-workflow.test.mjs drives the scope script through its scratch-repository harness with a merge whose branch was ahead of the base only (tree-equal), a merge after the base moved (not equal), a backlog-only merge (lint path) and a pull request, and pins the job wiring."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`hasMatrix` in chain/base-verdict.mjs treats a run whose successful jobs include `tree-equal` as no matrix run, exactly as it treats a successful `backlog` job, so the verdict on such a tip comes from the tree rule (the merged pull request head with a green matrix run on the same tree, `via: \"tree\"`, consulted before the lint-only walk in the completed-success branch of `judgeAt`) and otherwise is `unknown`, never from the tree-equal run's own `ci-ok` and never from the first-parent walk (a tree-equal run says the diff is empty against the merged head, not against the first parent, so the parent's evidence does not transfer). Fixtures in tests/base-verdict.test.mjs: a tree-equal run on the tip with a green matrix run on the merged head is green via tree; a tree-equal run whose jobs cannot be read is unknown; a tree-equal run on the tip whose merged head has only a lint-only run, or a cancelled run, is unknown with a detail naming the merged head; a lint-only run on the tip still walks back as today."
    check:
      command: node --test tests/base-verdict.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md names the `tree-equal` job in 'The base verdict' beside the lint-only rule (a tree-equal run on main is not evidence that the matrix ran on that tip) and in 'CI concurrency budget' (a tree-equal merge runs no matrix on main, and why that loses nothing: the ruleset required `ci-ok` on the pull request, whose run tested exactly this tree). The comment block at the top of chain/base-verdict.mjs names the rule."
    check:
      command: grep -q 'tree-equal' docs/BATCH.md && grep -q 'tree-equal' chain/base-verdict.mjs
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

**Prime directive: increase the speed at which changes merge, without defects, into the codebase.** Every step
below is judged against it, in light of how Orbit runs in practice: one lane, a unit agent that polls
`orbit chain base-verdict` before every unit and starts only on a green tip, and a pull request that cannot merge
until the ruleset's required `ci-ok` passes.

## Why

Of the 359 merges to `main` in the ten days to 2026-10-15, 224 (62%) produced a merge commit whose tree equals
the pull request head's tree. The pull request's required `ci-ok` run tested exactly that tree. test.yml still
runs the full matrix on `main` for every push, so 62% of main runs verify nothing new, and each costs about USD
0.54 (two Ubuntu shards plus macOS on a private repository; GitHub's billing page, read 2026-10-15) and 8 to 13
minutes of the account's runner and API pools. chain/base-verdict.mjs already judges such a tip green without
waiting (`via: "tree"`); the workflow does not know what the judge knows.

## End state

At this task's landing the PR still tests both platforms. CH-MV9F0FMRN54S must later narrow the skip to already-proven Linux work and run macOS on tree-equal main pushes. Tree equality never substitutes for a platform check that the PR did not run. The historical full-matrix savings below apply only before that split; measure savings again afterwards.

- A push to main whose merge commit's tree equals its second parent's tree runs `scope`, a one-step `tree-equal`
  job and `ci-ok`; the matrix does not run.
- base-verdict reads a `tree-equal` run as carrying no evidence of its own and finds the evidence where it is: the
  merged head's green matrix run on the same tree.
- Nothing the pull request gate proves is weakened and nothing a main run proved before is lost: the matrix still
  runs on main whenever the tree differs from what the pull request tested.

## Architecture map

```
push to main ──► scope ──► classifies the push, in this order:
                            backlog-only  ──► backlog job (lint + scan)  ─┐
                            tree-equal    ──► tree-equal job (prints trees) ├──► ci-ok (required: exactly one path succeeded)
                            otherwise     ──► test matrix (2 Ubuntu shards, macOS) ─┘

readers of a main run:  orbit chain base-verdict  (the unit gate, polled once a minute; the pre-flight adapter)
                        reads the newest run on the tip and its successful job names:
                          matrix present  → green
                          backlog only    → walk back to the first parent (the diff was backlog-only)
                          tree-equal      → the merged head's run on the same tree (the diff was empty)  ← new
```

In practice the unit gate already resolves a tree-equal tip in seconds through the tree rule, so the next unit
is not waiting on the main run today; the saving is the run itself (minutes, dollars and pool slots that other
runs, the pull request runs the lane is waiting on, then get).

## Plan

1. **Scope rule.** After the backlog-only test, compare `HEAD^{tree}` with `HEAD^2^{tree}` for a push with a
   second parent; output `tree_equal`. Prime directive: no new wait is added to any path; the rule is exact and
   local (two tree ids, `fetch-depth: 0` is already there).
2. **The `tree-equal` job and the third `ci-ok` path.** A one-step job prints both tree ids so the run's log says
   why the matrix did not run; `ci-ok` accepts backlog, tree-equal or test, exactly one. Prime directive: the
   required check keeps its meaning (one named path succeeded, every other combination fails), so auto-merge and
   the ruleset need no change.
3. **base-verdict reads it truthfully.** `hasMatrix` treats `tree-equal` like `backlog`; the completed-success
   branch of `judgeAt` consults the tree rule before the lint-only walk; a tree-equal tip whose merged head has no
   green matrix run is `unknown`, not a walk to the first parent. Prime directive: speed without defects means
   the judge must never call a tip green on a run that tested nothing; a false green here would start a unit on
   an unproven base and ship the defect two merges later.
4. **Tests over fixtures, presence pins only for text.** The scope script runs on scratch repositories through
   the harness tests/ci-workflow.test.mjs already has; `judge` runs over hand-built facts; the ci-ok script runs
   with each result combination. Prime directive: the rule lives in code with behavioural tests, so the next
   change to the workflow cannot silently widen the skip.
5. **Docs.** docs/BATCH.md 'The base verdict' and 'CI concurrency budget' say the rule and why it is safe.
   Prime directive: the agent brief sends every unit to docs/BATCH.md for the verdict table, so the doc is how the next
   agent knows not to wait for a push run the rule skipped.
6. **Land small and reversible.** One pull request; the switch is one scope output, removable by deleting one
   line, so the change can be backed out at no cost if the measure below moves the wrong way. Prime directive: a
   one-file change lands in one CI round under the ruleset, and a reversal costs the same.

## Mistakes to avoid

- Treating a passing presubmit as proof that head is green when the base moved (SEAG-23-MID_AIR_COLLISIONS): the
  skip applies only when the trees are identical; a moved base keeps the matrix.
- Reading presence as truth: counting a tree-equal run's `ci-ok` as a matrix run in base-verdict. The run proves
  nothing; the merged head's run proves the tree.
- Letting the lint path lose: a tree-equal, backlog-only merge must still run the backlog lint, so backlog-only is
  tested first.
- A squash or direct push has no second parent: it runs the matrix.
- A green `ci-ok` on an unexpected skip: the workflow's own comment already forbids it; the third path is explicit.

## How success is measured

- **Throughput of the pipeline:** the share of pushes to main that run the matrix falls from 100% to about 38%
  (from `gh run list --branch main --event push --json databaseId,conclusion` and each run's job names), about 16
  fewer matrix runs a day and about USD 260 a month, read from the organisation's Actions usage.
- **Stability unchanged:** no `base-red` or `base-pending` stop at a unit gate attributable to a tree-equal tip,
  and no red main run whose tree equals a green pull request head (that would mean the rule is wrong). Both from
  the program's run logs and `gh run list`.
- **Lead time per unit:** time from merge to the next unit's start after a tree-equal merge stays at the seconds
  it is today (delivery baseline, time between units), with a shorter queue for the pull request runs the lane
  does wait on. These are the throughput and stability halves of ESF-14-CD_INDICATOR_STRUCTURE and the lead-time
  and change-failure-rate pair of FDSD-10A-DORA_METRICS_TEAM, as the delivery baseline already records them.

## Decisions

- Agent decision (2026-10-16, yolo): Pass scope's computed tree IDs to the one-step log job and stop evidence gathering at tree-equal runs. Why: avoid a second checkout and unrelated first-parent API reads while preserving merged-head proof. Alternatives: check out again in the tree-equal job (rejected: adds setup and violates the one-step criterion); retain first-parent gathering (rejected: ancestor read failures can hide valid merged-head evidence).

- Agent decision (2026-10-16): Order this after EN-MV9FDO59O055. Retain the existing full-matrix skip only while the PR proves that full matrix. The next task explicitly keeps post-submit macOS on tree-equal main pushes and makes base-verdict wait for its evidence. The 2026-10-15 cost estimates and unmeasured self-hosted speed claims are historical hypotheses, not a purchasing decision. Alternatives: keep the CI skip first (rejected: the revised priority is relief of local contention); skip every platform after the later split (rejected: the PR would no longer prove macOS).

- Operator decision (2026-10-15): the question to answer is "what is fastest, what costs the most"; the operator reports burning a large amount of GitHub Actions and has auto-merge on. The answer in What already exists: macOS is about 80% of the per-run cost, 62% of main runs re-test a tree the PR already proved, and a self-hosted Linux runner is both the fastest suite and free of Actions fees.
- Agent decision (2026-10-15, yolo): the `main` run skips the matrix when the merge commit's tree equals the pull request head's tree, as a scope-job rule, minted without a trade-off question. Why: the ruleset required `ci-ok` on exactly that tree, and chain/base-verdict.mjs already judges it green by the tree rule; 62% of main runs over ten days. Alternatives: skip by comparing against the PR merge ref's tree through the API (rejected: needs a token and the tree test is local and exact); leave main runs alone (rejected: USD 260 a month of re-tests).

## Corpus entries relied on

- SEAG-23-MID_AIR_COLLISIONS: presubmit verifies a snapshot that may be stale by submission; the skip is limited to the case where it is not stale.
- SEAG-23-PRESUBMIT_FAST_RELIABLE_ONLY: measure presubmit duration and route what adds no signal out of the gate.
- POSD-10-DEFINE_ERRORS_OUT_OF_EXISTENCE: the postcondition (this tree is tested) is already met, so the operation is a no-op rather than a wait.
- TF-28-MAKE_IRREVERSIBLE_DESIGN_REVERSIBLE: one switch point, cheap to back out.
- ESF-14-CD_INDICATOR_STRUCTURE and FDSD-10A-DORA_METRICS_TEAM: the measures above.

CH-MV9F0FMRN54S (macOS on main and merge groups only) depends on this task: both edit the `ci-ok` rule and its tests.
