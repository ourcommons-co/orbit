# Prevent overlapping local full suites

Manual work package of [the validation delivery plan](../RUNBOOK.md). Read its dispatch protocol, mandatory Socrates gates, activation checkpoints and evidence rules before working.

This is the one-unit bootstrap stage. No side full suites may run while its own unprotected validation is executing. Do not install from the unit worktree. The manual activation checkpoint keeps dependent CI work from starting until the operator updates the installed copy and verifies the new briefs use the slot; independent reading and critique may continue.

## Unit workflow

- [ ] Read every scoped task in full and inspect the current implementation and its test helpers.
- [ ] For each bug, record the hypothesis and a controlled failing reproduction before making the fix; a passing rerun is not a fix. For features, add failing cases covering the task criteria before implementation.
- [ ] Implement the scoped change and its documentation; run the targeted criterion commands. Keep each task independently reviewable even when sibling fixes share one unit.
- [ ] Run one full suite for the final revision, using the heavy-work slot once installed (manual Ops dispatch uses side priority; do not falsely claim a program run). Dispatch each task separately and run its own final-revision suite once; paired headings group related reading, not task ownership. Preserve their required environment settings. Changed code after a run needs appropriate revalidation.
- [ ] Review the diff and evidence, mark criteria, and close only tasks actually satisfied. Run the fast checks above, then land through the normal required CI gate.
- [ ] Record actual changed paths, CI attempts, local validation time and unresolved findings. Route a failed reproduction rather than relaxing a test or falsely closing a task.

## Dispatch packages

These are human-supervised packages, not executable chain plans. There is no program, worker, per-question, token or total-time budget in this plan. Only the selected task is claimed. Dispatch the two tasks under a paired heading separately; the parent runbook explicitly disallows assumed dual ownership.

### 1. Install a machine-wide heavy-work slot

Tasks: `EN-MV9FDO59O055`.

Predicted files/surfaces:

- `ops/load.mjs`
- `chain/briefs/**`
- `ops/task_brief.mjs`
- `lib/operator-help.mjs`
- `docs/**`
- `tests/**`
- `backlog/en-mv9fdo59o055.md`
- `backlog/archive/en-mv9fdo59o055.md`

Acceptance:

- Every acceptance criterion of EN-MV9FDO59O055 holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.
- Prove mutual exclusion, program priority, bounded wait, child exit passthrough and dead-holder reclamation with scratch processes.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```
