---
id: BF-MXCNMHTBAGXL
title: Catch unconfigured local git helpers in missingFixtureIdentityHits
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-07
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "`missingFixtureIdentityHits` in `tests/static-safety.test.mjs` reports a test file that defines a local `git` wrapper calling `spawnExited`/`spawnSync`/`execFileSync` without `env` and invokes that wrapper with `'commit'` when the file itself sets no git author identity (`user.email`, `GIT_AUTHOR_EMAIL`/`GIT_COMMITTER_EMAIL`, or `email =`) and carries no `identity-allow:` comment — even when the file transitively imports a helper such as `tests/helpers/backlog-fixture.mjs` that defines `email =` for a separate fixture. A named test case mentioning `local git helper` in `tests/static-safety.test.mjs` proves that such a file is flagged while non-committing local wrappers (e.g. `tests/rule-guard.test.mjs`), files setting `user.email` locally (e.g. `tests/chain-isolation.test.mjs`), wrappers passing `env`, and `identity-allow:` exemptions remain allowed, and `tests/static-safety.test.mjs` passes on the whole repository."
    check:
      command: grep -q 'local git helper' tests/static-safety.test.mjs && node --test tests/static-safety.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: tests/static-safety.test.mjs
    - kind: path
      ref: tests/helpers/hermetic-git.mjs
  outputs:
    - kind: path
      ref: tests/static-safety.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/static-safety.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
---

Found during `BF-MXCN7LLT76X0` (PR #304 CI run `47732780049`, Ubuntu shard 4).

## Why the existing guard missed PR #304

`tests/static-safety.test.mjs:572-592` (`missingFixtureIdentityHits`) guards R2's fixture author identity invariant so macOS GECOS / host gitconfig does not hide a missing fixture identity until Ubuntu CI runs. On PR #304 (`32bec56`), `tests/drain-seat-hold.test.mjs:39-43` defined its own local `git(cwd, ...args)` wrapper via `spawnExited('git', ['-C', cwd, ...args], { encoding: 'utf8' })` (no `env`, no `-c user.email=...`) and committed through it at lines 108, 116, 120, and 571, yet `missingFixtureIdentityHits` passed locally on macOS because `tests/drain-seat-hold.test.mjs` also imported `./helpers/backlog-fixture.mjs` (which writes `email =` into `p.env.GIT_CONFIG_GLOBAL` for `p.git` only), and `hasIdentity()` accepted transitive helper identity for the entire file.

## Scope and edge cases from repository code

- Flag a test file under `tests/` (unless exempted by `identity-allow: <reason>`) that has no local author identity (`user.email`, `GIT_AUTHOR_EMAIL`/`GIT_COMMITTER_EMAIL`, `email =`) and defines a local `git` helper (`spawnExited`/`spawnSync`/`execFileSync` with `'git'` and no `env` option) that is invoked with `'commit'`, even if an imported helper contains `email =`.
- Keep allowed:
  - Non-committing local wrappers (`tests/rule-guard.test.mjs:15`, which only runs `worktree` / `rev-parse` while `'git commit'` appears in command-string assertions).
  - Files configuring `user.email` locally inside the file (`tests/chain-isolation.test.mjs`, `tests/for-you-preview.test.mjs`, `tests/mirror-adapter.test.mjs`, `tests/router-d5.test.mjs`, `tests/worktree-claim.test.mjs`).
  - Wrappers passing an explicit `env` (e.g. `tests/backlog-cli.test.mjs`).
  - Embedded child worker scripts inheriting a parent fixture `p.env` (check `tests/drain.test.mjs:940`: either ignore embedded string literals or annotate/supply explicit identity if appropriate).
- Add regression tests in `tests/static-safety.test.mjs` covering both the reported false negative (imported helper with `email =` + local unconfigured `git` helper committing) and the negative/allowed cases above.
