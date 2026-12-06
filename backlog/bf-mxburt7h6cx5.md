---
id: BF-MXBURT7H6CX5
title: Settle pending_ci against head-bound newestRuns and support drain pinned-profile Option 3C retries
type: BF
status: TODO
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-06
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "Regression tests in `tests/router-practical.test.mjs`, `tests/dispatch-headless.test.mjs`, and `tests/drain.test.mjs` prove: (a) `reconcilePendingAttempt` settles `pending_ci: true` against `newestRuns` bound to `OPEN` state, PR URL, and `headRefOid === HEAD`, recording `local-code-error` (`source: 'remote-ci'`) on test-job `FAILURE` while ignoring superseded red runs and holding fail-closed on pending checks, `TIMED_OUT`/`CANCELLED`/`STARTUP_FAILURE` infrastructure failures, mismatched head SHAs, or `CLOSED`/`MERGED` PRs (even with an earlier local failure); (b) unpinned drains escalate attempt 2 via `RECOVERY[from]` with CI failure diagnostics in `brief.md`; and (c) `ORBIT_ADMISSION_BY=drain` with `--profile` runs attempt 2 on the pinned profile (`authority: 'drain-pinned-profile'`, hard-capped at 2 attempts) while standalone `--profile` dispatches remain single-attempt."
    check:
      command: grep -q 'reconcilePendingAttempt' lib/router/attempts.mjs && grep -q 'drain-pinned-profile' lib/router/attempts.mjs && node --test tests/router-practical.test.mjs tests/dispatch-headless.test.mjs tests/drain.test.mjs
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: regression-test
    text: "`docs/ROUTER.md` documents `reconcilePendingAttempt` (`remote-ci` head-bound settlement vs infrastructure hold) and `authority: 'drain-pinned-profile'` for `--profile` drains alongside Decision 2A and `T-MWA9SW8PYMAF`, and `tests/operator-docs.test.mjs` passes."
    check:
      command: grep -q 'drain-pinned-profile' docs/ROUTER.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC3
    covers: suite-green
    text: The whole suite passes (PR `ci-ok` gates merge; merge-commit push run verifies the full matrix).
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: lib/router/attempts.mjs
    - kind: path
      ref: lib/router/completion.mjs
    - kind: path
      ref: lib/status.mjs
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: ops/drain.mjs
    - kind: doc
      ref: docs/ROUTER.md
  outputs:
    - kind: path
      ref: lib/router/completion.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/router/attempts.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/dispatch_headless.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/router-practical.test.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/dispatch-headless.test.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/drain.test.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC2
  effects:
    writes:
      - lib/router/completion.mjs
      - lib/router/attempts.mjs
      - ops/dispatch_headless.mjs
      - docs/ROUTER.md
      - tests/router-practical.test.mjs
      - tests/dispatch-headless.test.mjs
      - tests/drain.test.mjs
    changes:
      - run-log
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: complex
---

Operator decision (2026-12-06): "Yes please create a task to fix the reliability point you raised from 274 and 287 we should add that to tandem swarms, to be done first in the drain"

Source V2 spec & Socrates panel synthesis: `~/orbit-dev-ideas/2026-12-06-option-3c-pending-ci-recovery-spec.md`.

## Problem
When attempt 1 exits `0` after queueing `gh pr merge --auto` while GitHub Actions checks are still `IN_PROGRESS` (`.orbit/drain/en-mx9zg5f7a8du/log.jsonl:88` on PR #274; `.orbit/drain/en-mxaaa09sgbtj/log.jsonl:18` on PR #287), `completeWorker` (`ops/dispatch_headless.mjs:805-807`) persists `state: 'stopped', pending_ci: true, failure: null` in `.orbit/router/attempts/<sha256>.json`. Once remote CI finishes red, `ops/drain.mjs:226-236` schedules an Option 3C `ci_failed` retry, which fails because:
1. Nothing reconciles `pending_ci: true` against completed remote PR checks, holding `recoveryDecision` (`lib/router/attempts.mjs:28-29`) and `beginAttempt` (`lines 47-51`).
2. When `orbit drain` runs with an operator-pinned `--profile <id>` (`ORBIT_ADMISSION_BY === 'drain'`, e.g. `--provider antigravity --profile neon-sub-xhigh` on #287), `ops/dispatch_headless.mjs:489-491` sets `route` before `recoveryDecision` (`lines 493-507`) and passes `recovery: undefined` and the same pinned profile into `beginAttempt` (`line 605`), throwing `recovery requires a stopped predecessor and an authorized stronger successor after verified failure`.

## Design (V2)
1. **`lib/router/completion.mjs` (`inspectPullRequestCi`):** Query `gh pr view --json number,state,headRefOid,statusCheckRollup,url` and local `git rev-parse HEAD`. Require `state === 'OPEN'`, `!previousPr || url === previousPr`, and `headRefOid === localHeadSha` (on `CLOSED`/`MERGED` return `terminal_pr: true, pending_ci: false, ci_failed: false`; on SHA mismatch or `gh` failure return `pending_ci: null` fail-closed). Filter `statusCheckRollup` through `newestRuns` (`lib/status.mjs:14-31`) so superseded red runs are ignored; once all `newestRuns` entries are `COMPLETED`, set `ci_failed: true` ONLY when `ci-ok` concluded `FAILURE` alongside at least one test/scope/backlog/prescreen job concluding `FAILURE` without infrastructure-only conclusions (`TIMED_OUT`, `STARTUP_FAILURE`, `ACTION_REQUIRED`, `CANCELLED` without test `FAILURE` keep `failure: null` so infrastructure holds apply instead of burning attempt 2).
2. **`lib/router/attempts.mjs` (`reconcilePendingAttempt` + `drainPinnedRecoveryDecision`):** Reconcile `last?.state === 'stopped' && last.pending_ci === true` under `mutate` (clearing `failure` and marking `terminal_pr` on `CLOSED`/`MERGED` PRs so closed work never burns attempt 2, or settling `pending_ci: false` and `failure: { verified: true, class: 'local-code-error', source: 'remote-ci', head }` + failed-check `diagnostics` on verified test `FAILURE`). Scope same-profile attempt 2 strictly to `env.ORBIT_ADMISSION_BY === 'drain'` with `--profile` (`authority: 'drain-pinned-profile'`, `drainPinned: true` in `beginAttempt`, keeping the 2-attempt ceiling, `G5` gate, branch/acceptance/grant/PR checks, unpinned cross-vendor `RECOVERY[from]` escalation, and standalone `--profile` single-attempt behavior from `T-MWA9SW8PYMAF` intact).
3. **`ops/dispatch_headless.mjs` & `docs/ROUTER.md`:** Call `reconcilePendingAttempt` before recovery evaluation when `last?.pending_ci === true`; wire `drainPinnedRecoveryDecision` in the `--profile` branch with actionable `route refused: recovery-held: <detail>` messages; append the bounded recovery header + serialized `decision.recovery.diagnostics` to `brief.md` when absent; and document `reconcilePendingAttempt` and `authority: 'drain-pinned-profile'` in `docs/ROUTER.md`.
