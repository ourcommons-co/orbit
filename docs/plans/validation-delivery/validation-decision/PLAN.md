# Measure the remaining delay and document the proven workflow

Manual work package of [the validation delivery plan](../RUNBOOK.md). Read its dispatch protocol, mandatory Socrates gates, activation checkpoints and evidence rules before working.

Under the operator-approved 2026-10-19 sequencing amendment, finish the measurement report and final combined Socrates S2, then document the measured workflow. The short post-change qualification program is deferred until selected follow-up improvements and a reviewed launch plan; its missing evidence must be explicit in the insufficient-evidence decision. Completing these two tasks is not release qualification. The report can honestly conclude sufficient, trial-needed or insufficient-evidence for its stated question. Manual timing sufficiency does not establish the separate program-stage release gate. Completing the report never releases the affected-tests or VM tasks by itself. If more observation is needed, name it and leave those tasks blocked/deferred; do not extend this delivery effort or manufacture parallel local load. The documentation unit describes the measured current workflow, including remaining uncertainty, rather than requiring a VM.

## Unit workflow

- [ ] Read every scoped task in full and inspect the current implementation and its test helpers.
- [ ] For each bug, record the hypothesis and a controlled failing reproduction before making the fix; a passing rerun is not a fix. For features, add failing cases covering the task criteria before implementation.
- [ ] Implement the scoped change and its documentation; run the targeted criterion commands. Keep each task independently reviewable even when sibling fixes share one unit.
- [ ] Run one full suite for the final revision, using the heavy-work slot once installed (manual Ops dispatch uses side priority; do not falsely claim a program run). Dispatch each task separately and run its own final-revision suite once; paired headings group related reading, not task ownership. Preserve their required environment settings. Changed code after a run needs appropriate revalidation.
- [ ] Review the diff and evidence, mark criteria, and close only tasks actually satisfied. Run the fast checks above, then land through the normal required CI gate.
- [ ] Record actual changed paths, CI attempts, local validation time and unresolved findings. Route a failed reproduction rather than relaxing a test or falsely closing a task.

## Dispatch packages

These are human-supervised packages, not executable chain plans. There is no program, worker, per-question, token or total-time budget in this plan. Only the selected task is claimed. Dispatch the two tasks under a paired heading separately; the parent runbook explicitly disallows assumed dual ownership.

### 1. Decide whether any additional remote CPU is warranted

Tasks: `RS-MVA7HZQGJ4PK`.

Predicted files/surfaces:

- `docs/research/validation-after-optimisation.md`
- `docs/research/validation-after-optimisation.json`
- `backlog/rs-mva7hzqgj4pk.md`
- `backlog/archive/rs-mva7hzqgj4pk.md`

Acceptance:

- Every acceptance criterion of RS-MVA7HZQGJ4PK holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.
- Compare the post-change manual fixture phase with sourced earlier observations, including both PR-to-ci-ok and merge-to-next-work waits. A small sample is labelled insufficient where appropriate; no capacity purchase or local-suite removal follows automatically.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```

### 2. Document the measured workflow and its limits

Tasks: `DO-MV9GSKK9M00L`.

Predicted files/surfaces:

- `docs/**`
- `backlog/do-mv9gskk9m00l.md`
- `backlog/archive/do-mv9gskk9m00l.md`

Acceptance:

- Every acceptance criterion of DO-MV9GSKK9M00L holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```
