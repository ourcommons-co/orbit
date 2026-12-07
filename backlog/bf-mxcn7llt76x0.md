---
id: BF-MXCN7LLT76X0
title: "Configure fixture git author identity in tests/drain-seat-hold.test.mjs on PR #304"
type: BF
status: DONE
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
    done: true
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
actuals: { harness: antigravity, session: 0470bd12-823f-4e1b-aee1-9cdf99cabbdd }
---

PR #304 (commit 32bec56adb1722e46b64f2f4320273cca7428d6c for T-MXAAXVHL1WFT) passed 5/6 Ubuntu shards, failing only 5 subtests in Ubuntu shard 4 (run 47732780049, job 146345831184) at `tests/drain-seat-hold.test.mjs:39-43` with `git commit: Author identity unknown / fatal: empty ident name (for <runner@...>) not allowed` because `git(cwd, ...args)` did not pass `-c user.name=... -c user.email=...` (on macOS GECOS full name is set, hiding the missing fixture author config).

## Implementation steps
1. Fetch and merge PR #304 into your branch (`git fetch origin feat/t-mxaaxvhl1wft-hold-a-drain-s-high-tier-pull-request-un && git merge --no-edit origin/feat/t-mxaaxvhl1wft-hold-a-drain-s-high-tier-pull-request-un`) so HEAD is a fast-forward descendant of PR #304.
2. Reproduce the failure on commit `32bec56` by running `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null HOME=/nonexistent node --test tests/drain-seat-hold.test.mjs` (or blanking `GIT_AUTHOR_NAME` / `HOME`) and observing `Author identity unknown`.
3. In `tests/drain-seat-hold.test.mjs:39-43`, pass explicit fixture author identity and hermetic env to `git()` (e.g. `['-C', cwd, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', '-c', 'commit.gpgsign=false', ...args]` with `hermeticEnv()`, and also check `tests/static-safety.test.mjs`, `tests/env-isolation.test.mjs`, `tests/no-clock-coordination.test.mjs`).
4. Verify `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null node --test tests/drain-seat-hold.test.mjs tests/static-safety.test.mjs tests/env-isolation.test.mjs tests/no-clock-coordination.test.mjs` exits 0.
5. Mark AC1 and close this task (`ops/backlog_cli.mjs ac <id> AC1 && ops/backlog_cli.mjs done <id>`), commit, and fast-forward push directly to PR #304 (`git push origin HEAD:feat/t-mxaaxvhl1wft-hold-a-drain-s-high-tier-pull-request-un`) so PR #304 turns green in place and auto-merges both T-MXAAXVHL1WFT and this task cleanly. Ensure `gh pr merge 304 --auto --merge --delete-branch` remains queued and update PR #304 body `## CI attempts`.

## Root cause and reproduction

- **Reproduction (before fix)**:
  - On merge commit `29717f09a927774f75c1d207ef1e655730a1b18b` (merging `origin/feat/t-mxaaxvhl1wft-hold-a-drain-s-high-tier-pull-request-un` `32bec56adb1722e46b64f2f4320273cca7428d6c` into `main` `5de5c34`), running `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null GIT_AUTHOR_NAME= GIT_COMMITTER_NAME= HOME=/nonexistent node --test tests/drain-seat-hold.test.mjs` exited 1 with the exact same 5/10 failures seen on CI run `47732780049` (job `146345831184`, Ubuntu shard 4):
    - `tests/drain-seat-hold.test.mjs:211` (`guardFixture` -> line 108 `git(main, 'commit', '-q', '-m', 'init')`)
    - `tests/drain-seat-hold.test.mjs:277` (`guardFixture` -> line 108 `git(main, 'commit', '-q', '-m', 'init')`)
    - `tests/drain-seat-hold.test.mjs:323` (`guardFixture` -> line 108 `git(main, 'commit', '-q', '-m', 'init')`)
    - `tests/drain-seat-hold.test.mjs:354` (`guardFixture` -> line 108 `git(main, 'commit', '-q', '-m', 'init')`)
    - `tests/drain-seat-hold.test.mjs:543` (line 571 `git(wt, 'commit', '-q', '-m', 'touch high-tier guard')`)
  - Each failed at `tests/drain-seat-hold.test.mjs:41:10` with `AssertionError [ERR_ASSERTION]: git commit ...: fatal: empty ident name (...) not allowed` (`128 !== 0`; on Ubuntu CI where no global config or GECOS name exists, git exits 128 with `Author identity unknown`).
- **Root-cause hypothesis**: In `tests/drain-seat-hold.test.mjs:39-43`, the local `git(cwd, ...args)` helper calls `spawnExited('git', ['-C', cwd, ...args], { encoding: 'utf8' })` without a hermetic environment (`hermeticEnv(...)`) and without passing explicit fixture author config (`-c user.name=... -c user.email=... -c commit.gpgsign=false`). Every commit made through `git()` (`guardFixture` lines 108, 116, 120 and `AC6 (drain loop)` line 571) therefore inherits host/launcher git configuration or OS GECOS identity on macOS, hiding the missing fixture identity locally while failing with exit 128 on Ubuntu runners where neither global gitconfig nor GECOS full name is set. Furthermore, `tests/static-safety.test.mjs:572` (`missingFixtureIdentityHits`) did not flag the file because `tests/drain-seat-hold.test.mjs` also imports `./helpers/backlog-fixture.mjs`, which configures `GIT_CONFIG_GLOBAL` for `p.git` only.
- **Fix and confirming evidence**:
  - Added named regression test `BF-MXCN7LLT76X0: fixture git helper commits with explicit hermetic author identity regardless of host gitconfig` in `tests/drain-seat-hold.test.mjs`; ran it against the unfixed `git()` helper under `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null` and confirmed it failed (`AssertionError`: inherited launcher identity instead of `'Fixture <fixture@example.com> | Fixture <fixture@example.com>'`).
  - Updated `tests/drain-seat-hold.test.mjs` to build `GIT_ENV = hermeticEnv({ GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' })` and pass `['-C', cwd, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', '-c', 'commit.gpgsign=false', ...args]` with `{ env: GIT_ENV, encoding: 'utf8' }`.
  - Verified post-fix:
    - Exact AC1 check (`test -f tests/drain-seat-hold.test.mjs && GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null node --test tests/drain-seat-hold.test.mjs tests/static-safety.test.mjs tests/env-isolation.test.mjs tests/no-clock-coordination.test.mjs`) exited 0 (81/81 passed).
    - Strict blanked-env repro (`GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null GIT_AUTHOR_NAME= GIT_COMMITTER_NAME= HOME=/nonexistent node --test tests/drain-seat-hold.test.mjs`) exited 0 (11/11 passed).
    - Hygiene checks (`node ops/backlog_cli.mjs lint --strict && node --test tests/scan.test.mjs tests/backlog-lint.test.mjs tests/acceptance-evidence.test.mjs tests/rule-guard.test.mjs`) exited 0 (182/182 passed).
- **Sibling check and found work**: Scanned all files under `tests/` for local `git` helpers or direct `git commit` invocations lacking `env` or author identity. Zero unfixed sibling test bugs were found (`tests/rule-guard.test.mjs:15` never commits; `tests/backlog-cli.test.mjs` passes `p.env`; `tests/chain-isolation.test.mjs`, `tests/for-you-preview.test.mjs`, `tests/mirror-adapter.test.mjs`, `tests/router-d5.test.mjs`, and `tests/worktree-claim.test.mjs` configure `user.email` locally; `tests/drain.test.mjs:940` runs inside a worker stub inheriting `p.env`). Minted `BF-MXCNMHTBAGXL` (`backlog/bf-mxcnmhtbagxl.md`) as found work to close the transitive-import loophole in `tests/static-safety.test.mjs:572` (`missingFixtureIdentityHits`).
