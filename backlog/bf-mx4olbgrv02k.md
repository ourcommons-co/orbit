---
id: BF-MX4OLBGRV02K
title: Choose a Mirror plan default model from its explicit hosted provider
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: agent
  via: drain
  drain: en-mx4lohg465om
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A two-field engine with provider mirror and model_provider reflection validates and launches the
      Reflection model with --api reflection. The corresponding OpenRouter two-field engine keeps its existing
      default; an explicit mismatched model/host or unknown host refuses.
    check:
      command: grep -qF 'D5 Mirror defaults match the selected host' tests/mirror-workers.test.mjs && node --test
        tests/mirror-workers.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: doc
      ref: docs/research/router-d5-results.md
    - kind: path
      ref: chain/plan-check.mjs
  outputs:
    - kind: path
      ref: chain/plan-check.mjs
      ac:
        - AC1
  effects:
    writes:
      - chain/plan-check.mjs
      - chain/harnesses.mjs
      - tests/mirror-workers.test.mjs
      - tests/harnesses.test.mjs
      - changelog.d/bf-mx4olbgrv02k.md
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a231a5-7b4b-7800-9de8-96acdc900997, usage: { input: 68240, cache_read: 2717184, output: 7368 }, context_pct: 18.7 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 98672241, its review and verifier, against the merged contract for EN-MVUIVYPUX0R3. See docs/research/router-d5-results.md for the merge SHA and verdict.

chain/plan-check.mjs:232 resolves an omitted model from the harness-wide OpenRouter default before validating the explicit reflection host at :241.

Root-cause hypothesis before implementation: chain/plan-check.mjs:232 resolves an omitted model from the harness-wide OpenRouter default before validating the explicit reflection host at :241. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 Mirror defaults match the selected host" in tests/mirror-workers.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

## Investigation

Hypothesis before runtime changes: plan-check resolves an omitted Mirror model from the harness-wide OpenRouter default before validating the explicitly selected Reflection host, then repeats that default in the snapshot. A two-field Reflection engine failing with a provider mismatch confirms it; successful validation and a Reflection snapshot would refute it.

Reproduction on parent f93219030d65b57fa22872f0e795367b749ebfae with only the regression added: `node --test --test-name-pattern='D5 Mirror defaults match the selected host' tests/mirror-workers.test.mjs` exited 1. The Reflection engine reported `engine.model_provider: must be "openrouter", the provider reflection/beam-1.0-501b-a23b's model row names`. This confirms the hypothesis at chain/plan-check.mjs:237 and the duplicate snapshot resolution at :336.

Agent decision (2026-12-01, yolo): keep explicit Mirror defaults per hosted provider in the harness registry and reuse the resolved model in the snapshot. Why: preserves existing OpenRouter and other harness defaults while making host choice authoritative. Alternatives: change the global Mirror default to Reflection (rejected: breaks the existing OpenRouter two-field engine); infer the first model row for a host (rejected: makes defaults depend on registry ordering).

The regression passes after the fix, including both fixture launches. Validation and the normalized snapshot now share one resolved model; the harness registry pins both hosted-provider defaults. The registry schema assertion also names the new optional field.

Sibling search: searched `default_model` and `model_provider` through chain/, ops/, and lib/. The duplicate snapshot resolution is part of this fix. Other harness-default reads are display/report fallbacks, not Mirror plan validation/launch selection; Ops/headless selection is already tracked by BF-MX4OL9P7K5YR. No new initiative work identified.

Local verification: AC1's exact grep-and-test command exited 0 (27 tests); the registry file also passed (16 tests). Proposed DONE closure remains conditional on final-head ci-ok and merge. AC2 is deliberately unmarked pending CI evidence.

## Verification blocked (2026-12-02)

The 170-file affected run was stopped after about 40 minutes with host load averages above 330. It reported 3,040 passes, 12 failures and 52 cancellations (including interruption effects). Before interruption, three backlog observer tests failed on fixture-read deadlines (also reproduced in a focused rerun); two mint symlink cases timed out with ETIMEDOUT/SIGTERM, one while fetching its local fixture origin. The complete Mirror worker file passed independently (27 tests), and its second execution in the broad run also passed. These failures do not establish a Mirror regression, but the required local affected-green prerequisite is unmet. Route to Ops for verification on a usable host; keep AC2 pending and the PR open without auto-merge. The earlier proposed closure is withdrawn until verification succeeds. No unrelated runtime fix or new task was minted.

## Resumed (2026-12-04)

PR #135's first run (46656955456, head 4c94493) failed in `scope`, before any test ran: `changelog check: changelog.d/BF-MX4OLBGRV02K.md: name it <task-id>.md, lowercase, directly in the folder`. The fragment is renamed to `changelog.d/bf-mx4olbgrv02k.md` and `node ops/changelog.mjs check --base origin/main` prints `ok`. This is fix round 1; no runtime code changed.

The cause stands as recorded above. Re-checked on this host: with chain/plan-check.mjs and chain/harnesses.mjs at parent f932190 the named regression fails with `engine.model_provider: must be "openrouter", the provider reflection/beam-1.0-501b-a23b's model row names`; with the fix it passes. The fix addresses it because the omitted model is now resolved from the selected host's pinned default before the host is validated, and the snapshot reuses that one resolved model.

Verification on a usable host, against an uncommitted trial merge of origin/main (7bf4b64), aborted afterwards: AC1's command exits 0; the 170 affected files ran 4,544 tests with 4,533 passes and 11 failures while another session pushed the load average past 40. Ten were PTY and worktree deadline failures (ETIMEDOUT in tests/ops-ui.test.mjs, tests/ops-worktrees.test.mjs, tests/router-dispatch-decision.test.mjs); rerun on their own with tests/static-safety.test.mjs, those files pass 533 of 534. The one left is `every discovered sh/bash script passes shellcheck`: local ShellCheck 0.12 reports SC2337 in chain/launch-agent.sh, a file this branch does not touch, already tracked by T-MX87Z69GDCJB (CI's older ShellCheck has no such rule). The ops route is cleared.

Sibling search repeated: the only other `default_model` readers are ops/plan_select.mjs:62 (a display label) and lib/router/report.mjs:145 (a report comparison); neither validates or launches a plan. No found work.

Agent decision (2026-12-04, yolo): keep the pushed branch as it is, neither rebased nor merged with main, and test the merged tree locally instead. Why: the branch is already on origin with PR #135, so the brief's rebase would need a force push, which the yolo rules forbid, and the pull request merges cleanly. Alternatives: rebase and force-push (rejected: force push is never allowed); merge origin/main into the branch (rejected: a branch that is only behind lands as it is, and CI already tests the merge commit).

Agent decision (2026-12-04, yolo): accept the local affected run with the SC2337 failure outstanding. Why: it is on unchanged code, reproduces on main with this machine's ShellCheck, and is tracked by T-MX87Z69GDCJB. Alternatives: fix chain/launch-agent.sh here (rejected: outside this task's writes and owned by T-MX87Z69GDCJB); route the task again (rejected: the failure is not this change's and CI is the suite-green evidence).

Proposed DONE closure, conditional on final-head ci-ok and merge. AC2 stays unmarked pending that evidence.
