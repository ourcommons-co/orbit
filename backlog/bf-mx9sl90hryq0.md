---
id: BF-MX9SL90HRYQ0
title: Skip launch-agent shellcheck test when shellcheck is absent on macOS runners and harden drain fixture continuation retries
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-05
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: tests/launch-agent.test.mjs skips the shellcheck subtest cleanly when shellcheck is absent on PATH (for example PATH without shellcheck) instead of failing with ENOENT, while still running shellcheck when installed, and tests/drain.test.mjs and tests/drain-prelaunch.test.mjs pass with hardened fixture git/landing retry handling.
    check:
      command: grep -q "NO_SHELLCHECK" tests/launch-agent.test.mjs && node --test tests/launch-agent.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: tests/launch-agent.test.mjs
    - kind: path
      ref: tests/durable-plan-tab.test.mjs
    - kind: path
      ref: tests/fixtures/drain/agent-stub.mjs
    - kind: path
      ref: tests/fixtures/drain/orbit-stub.mjs
    - kind: path
      ref: tests/helpers/drain-fixture.mjs
  outputs:
    - kind: path
      ref: tests/launch-agent.test.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/fixtures/drain/agent-stub.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/launch-agent.test.mjs
      - tests/fixtures/drain/agent-stub.mjs
      - tests/fixtures/drain/git-retry.mjs
      - tests/fixtures/drain/orbit-stub.mjs
      - tests/helpers/drain-fixture.mjs
      - tests/drain.test.mjs
      - tests/drain-prelaunch.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a24409-e4f7-7153-badc-937a97cecc57, usage: { input: 82496, cache_read: 3329280, output: 13758 }, context_pct: 21.1 }
---

Scheduled macOS full-suite runs 47456246126 and 47461043322 failed on main, preventing version.yml from cutting a version tag past 2026.12.04-1:

1. Deterministic failure in tests/launch-agent.test.mjs:22 ("T-MX87Z69GDCJB: launcher and installer avoid pipefail grep early-exit races"): calls spawnExited("shellcheck", ...) unconditionally without checking if shellcheck is installed. GitHub hosted macOS runners do not install shellcheck (error ENOENT). Guard with NO_SHELLCHECK matching tests/durable-plan-tab.test.mjs:30, and add a regression check verifying missing-shellcheck skip behavior.
2. Under 3-core macOS shard load in run 47461043322, tests/drain.test.mjs:235 and tests/drain-prelaunch.test.mjs:283 failed when agent-stub.mjs attempt 2 ended with code 1 instead of landing. Inspect tests/fixtures/drain/agent-stub.mjs and orbit-stub.mjs (git index/ref lock contention or rebase/fetch retry coverage across all git operations in the shared fixture repo under parallel load, plus surfacing final.md on unexpected failed outcomes) and harden so continuation attempts land reliably under load.

## Reproduction and root-cause hypothesis

On parent a4ea834309233140b5af6ef41eaff00f5422dcb8, before fixture fixes:
`node --test --test-name-pattern=BF-MX9SL90HRYQ0 tests/launch-agent.test.mjs`
fails with `shellcheck ... error ENOENT` under a PATH containing sh and git but no shellcheck.
`node --test --test-name-pattern=BF-MX9SL90HRYQ0 tests/drain.test.mjs`
fails on continuation attempt 2: `agent stub failed: git add -A: fatal: Unable to create 'index.lock': File exists`.

Hypothesis: the unconditional ShellCheck spawn causes the deterministic missing-tool failure; incomplete Git lock retries in the shared drain fixture allow a transient index/ref lock to terminate a continuation. Injection of one lock error per worker operation should fail before the fix and land after bounded retries; a permanent non-lock error must still fail and remain visible. The scheduled run lacks final.md evidence, so its exact worker error remains unproven. Localized to tests/launch-agent.test.mjs:23 and tests/fixtures/drain/agent-stub.mjs:31 (must), plus its unguarded rebase and orbit-stub.mjs's fetch-only retry.

Agent decision (2026-12-05, yolo): Share bounded lock-only retries between drain fixture launch and worker Git operations and include worker final messages in assertions. Why: covers the demonstrated race without changing production behavior or hiding permanent errors. Alternatives: increase all test timeouts (rejected: does not retry a failed Git command); retry every failure (rejected: masks genuine fixture defects).

## Fix and validation

The missing-tool guard follows durable-plan-tab's existing NO_SHELLCHECK convention. Its regression subprocess has only sh and git on PATH, then adds a recording ShellCheck stand-in to verify the available-tool path too; it also passes under Node 22.

A shared fixture-only Git helper retries index/ref lock errors up to 20 attempts with bounded increasing backoff. Both launch setup (including worktree creation) and every worker Git operation use it. Landing still fetches/rebases after non-fast-forward pushes, preserves the final push error, and stops on permanent errors. New injected-lock regressions exercise add, commit, fetch, rebase, push and worktree creation; a permission error verifies immediate failure. Both original continuation cases pass. Assertions at the original failures now print each attempt's final.md.

Sibling search: inspected the nearby launcher lint calls and drain Git wrappers. durable-plan-tab already guards ShellCheck; orbit-stub's narrower fetch-only retry is covered by this fix. No additional demonstrated out-of-scope defect was found. The durable lesson is captured in the missing-tool and contention regression tests; no production documentation change is needed.

Local AC1 command passed (11 launch-agent tests). Closure is proposed conditional on final-head CI; AC2 remains unset locally and will be evidenced in the pull request body.
