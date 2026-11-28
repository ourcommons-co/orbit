# Remove scheduling-sensitive fixture failures and observe the new validation path

Manual work package of [the validation delivery plan](../RUNBOOK.md). Read its dispatch protocol, mandatory Socrates gates, activation checkpoints and evidence rules before working.

These six headings cover eight separate task dispatches. Clock siblings and resident lifecycle siblings are grouped for reading only; each task has its own ownership, regression evidence, final suite and PR. The PTY and probe cases are observed recurring failures with unresolved causes, so a bounded investigation can legitimately route them without claiming a fix.

This is the first manual observation phase after the CI configuration and its audit are installed. It is not a program stage and cannot alone satisfy the existing program-stage release gate. Capture the whole phase, including failures and retries; do not cherry-pick its last green runs. The suite changes during this phase, so record each revision and report that limitation. It is operational throughput evidence, not a fixed-revision CPU benchmark. If work is dropped, stopped or unresolved, retain it in the observation record and name the remaining evidence. None of this manual phase counts as the required complete program stage. An eight-dispatch phase cannot establish the ten-accepted-unit retry measure or the twenty-unit audit promotion rule.

## Unit workflow

- [ ] Read every scoped task in full and inspect the current implementation and its test helpers.
- [ ] For each bug, record the hypothesis and a controlled failing reproduction before making the fix; a passing rerun is not a fix. For features, add failing cases covering the task criteria before implementation.
- [ ] Implement the scoped change and its documentation; run the targeted criterion commands. Keep each task independently reviewable even when sibling fixes share one unit.
- [ ] Run one full suite for the final revision, using the heavy-work slot once installed (manual Ops dispatch uses side priority; do not falsely claim a program run). Dispatch each task separately and run its own final-revision suite once; paired headings group related reading, not task ownership. Preserve their required environment settings. Changed code after a run needs appropriate revalidation.
- [ ] Review the diff and evidence, mark criteria, and close only tasks actually satisfied. Run the fast checks above, then land through the normal required CI gate.
- [ ] Record actual changed paths, CI attempts, local validation time and unresolved findings. Route a failed reproduction rather than relaxing a test or falsely closing a task.

## Dispatch packages

These are human-supervised packages, not executable chain plans. There is no program, worker, per-question, token or total-time budget in this plan. Only the selected task is claimed. Dispatch the two tasks under a paired heading separately; the parent runbook explicitly disallows assumed dual ownership.

### 1. Control watcher and loader clocks

Tasks: `BF-MV81BK42XHKS`, `BF-MV87FDAK0OMI`.

Predicted files/surfaces:

- `tests/ops-tooling.test.mjs`
- `tests/ops-chain-watch.test.mjs`
- `tests/ops-worktrees.test.mjs`
- `tests/helpers/**`
- `backlog/bf-mv81bk42xhks.md`
- `backlog/archive/bf-mv81bk42xhks.md`
- `backlog/bf-mv87fdak0omi.md`
- `backlog/archive/bf-mv87fdak0omi.md`

Acceptance:

- Every acceptance criterion of BF-MV81BK42XHKS holds, its checks pass, and the task is closed in this unit's pull request.
- Every acceptance criterion of BF-MV87FDAK0OMI holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.
- Exact age, refresh generation, cached bytes and stale/missing-output rejection remain asserted; no widened wildcard or timeout replaces the regression.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```

### 2. Prove MINT title readiness and refresh ordering

Tasks: `BF-MV83B3E803VN`.

Predicted files/surfaces:

- `tests/ops-ui.test.mjs`
- `tests/helpers/**`
- `ops/agents.zsh`
- `ops/**`
- `backlog/bf-mv83b3e803vn.md`
- `backlog/archive/bf-mv83b3e803vn.md`

Acceptance:

- Every acceptance criterion of BF-MV83B3E803VN holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```

### 3. Separate provider semantics from timeout coverage

Tasks: `BF-MV87G0PX1TNK`.

Predicted files/surfaces:

- `tests/ops-tokens.test.mjs`
- `tests/helpers/**`
- `ops/tokens.mjs`
- `backlog/bf-mv87g0px1tnk.md`
- `backlog/archive/bf-mv87g0px1tnk.md`

Acceptance:

- Every acceptance criterion of BF-MV87G0PX1TNK holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```

### 4. Observe resident startup and child termination

Tasks: `BF-MV885G6B9X8L`, `BF-MV8969RUQ0T0`.

Predicted files/surfaces:

- `tests/design-map.test.mjs`
- `tests/design-map-mcp.test.mjs`
- `tests/helpers/**`
- `backlog/bf-mv885g6b9x8l.md`
- `backlog/archive/bf-mv885g6b9x8l.md`
- `backlog/bf-mv8969ruq0t0.md`
- `backlog/archive/bf-mv8969ruq0t0.md`

Acceptance:

- Every acceptance criterion of BF-MV885G6B9X8L holds, its checks pass, and the task is closed in this unit's pull request.
- Every acceptance criterion of BF-MV8969RUQ0T0 holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.
- A deliberately surviving scratch child still fails bounded cleanup verification and is cleaned up by teardown; missing startup acknowledgement is not silently accepted.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```

### 5. Reproduce and fix recurring BACKLOG viewer delivery failure

Tasks: `T-MV73DGN4B35J`.

Predicted files/surfaces:

- `tests/ops-ui.test.mjs`
- `tests/helpers/**`
- `ops/agents.zsh`
- `ops/open_file.mjs`
- `backlog/t-mv73dgn4b35j.md`
- `backlog/archive/t-mv73dgn4b35j.md`

Acceptance:

- Every acceptance criterion of T-MV73DGN4B35J holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.
- Retain quoted-path delivery, the surviving view, normal escape and no dispatch pick; the existing ten-pass evidence is not a substitute for the still-missing controlled reproduction.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```

### 6. Isolate program change-probe cost from scheduling noise

Tasks: `T-MV9BHCOQA6VR`.

Predicted files/surfaces:

- `tests/ops-program-watch.test.mjs`
- `tests/ops-chain-watch.test.mjs`
- `tests/helpers/**`
- `ops/program_watch.mjs`
- `ops/chain_watch.mjs`
- `backlog/t-mv9bhcoqa6vr.md`
- `backlog/archive/t-mv9bhcoqa6vr.md`

Acceptance:

- Every acceptance criterion of T-MV9BHCOQA6VR holds, its checks pass, and the task is closed in this unit's pull request.
- The pull request is merged with all required checks green.
- Preserve the 50 ms own-cost bound, reload-only-on-change and stamp-only writes; do not subtract unrelated best-case startup samples and call the result controlled evidence.

Fast checks (in addition to the task-specific checks and one full suite):

```sh
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```
