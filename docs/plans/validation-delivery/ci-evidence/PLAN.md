# Remove duplicate CI work and preserve platform evidence

Manual work package of [the validation delivery plan](../RUNBOOK.md). Read its dispatch protocol, mandatory Socrates gates, activation checkpoints and evidence rules before working.

The four units are sequential because they share the workflow or base-verdict and have semantic dependencies. Backlog evidence reuse follows the macOS split; the EN-MV9AVSEKQUN6 amendment adds that dependency and platform-aware criteria, and must land before dispatch. Its additional acceptance above preserves the newly required platform proof. Keep ci-ok as the required check. Do not alter rulesets or activate new infrastructure.

After this phase, a manual checkpoint requires a quiet installed-copy update so subsequent agents use the new base-verdict. The workflow itself runs the merged version on GitHub. Do not clear the checkpoint based on the PR verdict alone if main macOS evidence is unresolved.

## Unit workflow

- [ ] Read every scoped task in full and inspect the current implementation and its test helpers.
- [ ] For each bug, record the hypothesis and a controlled failing reproduction before making the fix; a passing rerun is not a fix. For features, add failing cases covering the task criteria before implementation.
- [ ] Implement the scoped change and its documentation; run the targeted criterion commands. Keep each task independently reviewable even when sibling fixes share one unit.
- [ ] Run one full suite for the final revision, using the heavy-work slot once installed (manual Ops dispatch uses side priority; do not falsely claim a program run). Dispatch each task separately and run its own final-revision suite once; paired headings group related reading, not task ownership. Preserve their required environment settings. Changed code after a run needs appropriate revalidation.
- [ ] Review the diff and evidence, mark criteria, and close only tasks actually satisfied. Run the fast checks above, then land through the normal required CI gate.
- [ ] Record actual changed paths, CI attempts, local validation time and unresolved findings. Route a failed reproduction rather than relaxing a test or falsely closing a task.

## Dispatch packages

These are human-supervised packages, not executable chain plans. There is no program, worker, per-question, token or total-time budget in this plan. Only the selected task is claimed. Dispatch the two tasks under a paired heading separately; the parent runbook explicitly disallows assumed dual ownership.

### 1. Reuse evidence for an identical tested tree

Tasks: `CH-MV9F0FMK9U1X`.

Predicted files/surfaces:

- `.github/workflows/test.yml`
- `chain/base-verdict.mjs`
- `docs/BATCH.md`
- `tests/base-verdict.test.mjs`
- `tests/ci-workflow.test.mjs`
- `backlog/ch-mv9f0fmk9u1x.md`
- `backlog/archive/ch-mv9f0fmk9u1x.md`

Acceptance:

- Every acceptance criterion of CH-MV9F0FMK9U1X holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```

### 2. Split macOS validation with platform-aware base verdicts

Tasks: `CH-MV9F0FMRN54S`.

Predicted files/surfaces:

- `.github/workflows/test.yml`
- `chain/base-verdict.mjs`
- `AGENTS.md`
- `docs/BATCH.md`
- `tests/base-verdict.test.mjs`
- `tests/ci-workflow.test.mjs`
- `tests/operator-docs.test.mjs`
- `tests/static-safety.test.mjs`
- `backlog/ch-mv9f0fmrn54s.md`
- `backlog/archive/ch-mv9f0fmrn54s.md`

Acceptance:

- Every acceptance criterion of CH-MV9F0FMRN54S holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.
- Missing, pending, failed and unreadable macOS evidence cannot become green through either exact-tree reuse or a lint-only ancestor walk.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```

### 3. Reuse code evidence across backlog-only tree differences

Tasks: `EN-MV9AVSEKQUN6`.

Predicted files/surfaces:

- `chain/base-verdict.mjs`
- `docs/BATCH.md`
- `tests/base-verdict.test.mjs`
- `backlog/en-mv9avsekqun6.md`
- `backlog/archive/en-mv9avsekqun6.md`

Acceptance:

- Every acceptance criterion of EN-MV9AVSEKQUN6 holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.
- The green-head matrix requirement means all required platform evidence, not merely a Linux-only PR ci-ok. Pending, red or unreadable required macOS stays non-green; tests cover these cases after the platform split. Current-tip backlog lint must pass before this shortcut returns green, using the stricter option already permitted in the task body.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```

### 4. Record revision-bound criterion evidence in CI

Tasks: `NF-MV9GSKK3617S`.

Predicted files/surfaces:

- `ops/acceptance_evidence.mjs`
- `.github/workflows/test.yml`
- `docs/**`
- `tests/acceptance-evidence.test.mjs`
- `tests/ci-workflow.test.mjs`
- `tests/fixtures/review-coverage.json`
- `backlog/nf-mv9gskk3617s.md`
- `backlog/archive/nf-mv9gskk3617s.md`

Acceptance:

- Every acceptance criterion of NF-MV9GSKK3617S holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.
- Meet the amended audit AC5: handle supported env-prefixed full suites without duplicate execution; preserve effective environment, revision and aggregate-shard proof; report uncovered evidence explicitly; never use broad substring exemptions. Land the task amendment before dispatch.
- Record PRs that receive no audit (including lint-only paths) as coverage gaps, not as successful audited units.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```
