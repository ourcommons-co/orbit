---
id: BF-MXCN7LLT76X0
title: "Configure fixture git author identity in tests/drain-seat-hold.test.mjs on PR #304"
type: BF
status: TODO
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: With `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_SYSTEM=/dev/null`, `tests/drain-seat-hold.test.mjs`, `tests/static-safety.test.mjs`, `tests/env-isolation.test.mjs`, and `tests/no-clock-coordination.test.mjs` all pass.
    check:
      command: test -f tests/drain-seat-hold.test.mjs && GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null node --test tests/drain-seat-hold.test.mjs tests/static-safety.test.mjs tests/env-isolation.test.mjs tests/no-clock-coordination.test.mjs
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: tests/helpers/hermetic-git.mjs
  outputs:
    - kind: path
      ref: tests/drain-seat-hold.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/drain-seat-hold.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
---

PR #304 (commit 32bec56adb1722e46b64f2f4320273cca7428d6c for T-MXAAXVHL1WFT) passed 5/6 Ubuntu shards, failing only 5 subtests in Ubuntu shard 4 (run 47732780049, job 146345831184) at `tests/drain-seat-hold.test.mjs:39-43` with `git commit: Author identity unknown / fatal: empty ident name (for <runner@...>) not allowed` because `git(cwd, ...args)` did not pass `-c user.name=... -c user.email=...` (on macOS GECOS full name is set, hiding the missing fixture author config).

## Implementation steps
1. Fetch and merge PR #304 into your branch (`git fetch origin feat/t-mxaaxvhl1wft-hold-a-drain-s-high-tier-pull-request-un && git merge --no-edit origin/feat/t-mxaaxvhl1wft-hold-a-drain-s-high-tier-pull-request-un`) so HEAD is a fast-forward descendant of PR #304.
2. Reproduce the failure on commit `32bec56` by running `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null HOME=/nonexistent node --test tests/drain-seat-hold.test.mjs` (or blanking `GIT_AUTHOR_NAME` / `HOME`) and observing `Author identity unknown`.
3. In `tests/drain-seat-hold.test.mjs:39-43`, pass explicit fixture author identity and hermetic env to `git()` (e.g. `['-C', cwd, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', '-c', 'commit.gpgsign=false', ...args]` with `hermeticEnv()`, and also check `tests/static-safety.test.mjs`, `tests/env-isolation.test.mjs`, `tests/no-clock-coordination.test.mjs`).
4. Verify `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null node --test tests/drain-seat-hold.test.mjs tests/static-safety.test.mjs tests/env-isolation.test.mjs tests/no-clock-coordination.test.mjs` exits 0.
5. Mark AC1 and close this task (`ops/backlog_cli.mjs ac <id> AC1 && ops/backlog_cli.mjs done <id>`), commit, and fast-forward push directly to PR #304 (`git push origin HEAD:feat/t-mxaaxvhl1wft-hold-a-drain-s-high-tier-pull-request-un`) so PR #304 turns green in place and auto-merges both T-MXAAXVHL1WFT and this task cleanly. Ensure `gh pr merge 304 --auto --merge --delete-branch` remains queued and update PR #304 body `## CI attempts`.
