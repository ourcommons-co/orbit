---
id: BF-MXB81JPA1ZLM
title: Fix Linux EPIPE crash-probe signal reporting in project-guards and land BF-MWUB8O0GFVBJ
type: BF
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-06
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: offlineDenials in lib/router/project-guards.mjs prefers hook.signal over hook.error (e.g. Linux stdin EPIPE on SIGKILL) after timeout handling, tests/fixed-codex-project-guards.test.mjs passes, and backlog/bf-mwub8o0gfvbj.md is closed DONE alongside this task.
    check:
      command: node --test tests/fixed-codex-project-guards.test.mjs
      expected_exit: 0
      timeout_s: 300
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
      ref: lib/router/project-guards.mjs
  outputs:
    - kind: path
      ref: lib/router/project-guards.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/fixed-codex-project-guards.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - backlog/bf-mwub8o0gfvbj.md
      - chain/codex-agent.mjs
      - changelog.d/bf-mwub8o0gfvbj.md
      - docs/ROUTER-ADOPTING.md
      - lib/durable-plan-codex-capability.mjs
      - lib/router/attempts.mjs
      - lib/router/launch-site.mjs
      - lib/router/project-guards.mjs
      - ops/agents.zsh
      - ops/dispatch_headless.mjs
      - ops/drain.mjs
      - tests/fixed-codex-project-guards.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { harness: antigravity, session: 45e14a83-d4ef-4cd0-a279-c1745a43e559 }
---

PR #274 (BF-MWUB8O0GFVBJ, branch feat/bf-mwub8o0gfvbj-verify-project-command-controls-before-e, commits a8cb7f183b9b67f3e75b8eb172e13429dc1574a4 and e3c74e7fe51fc9c1d345feeba1e60defd2b40dba) implemented all 8 criteria for unrouted writable Codex start project-guard verification and passed 5 of 6 Ubuntu CI shards, failing 1 subtest on Linux (tests/fixed-codex-project-guards.test.mjs:333): when a declared hook self-kills with SIGKILL (kill -9 $$) before reading stdin, Linux spawnSync sets both hook.signal === "SIGKILL" and hook.error.code === "EPIPE" (broken stdin pipe), so offlineDenials in lib/router/project-guards.mjs formatted "EPIPE, not exit 2" instead of "signal SIGKILL, not exit 2".

## Instructions
1. Never cd into or run git -C against PR #274's worktree. In your own task worktree, fetch and cherry-pick the two commits from PR #274:
   `git fetch origin feat/bf-mwub8o0gfvbj-verify-project-command-controls-before-e && git cherry-pick a8cb7f183b9b67f3e75b8eb172e13429dc1574a4 e3c74e7fe51fc9c1d345feeba1e60defd2b40dba`
2. In `lib/router/project-guards.mjs` (`offlineDenials`), check `hook.signal` before `hook.error` when formatting `got` (`const got = hook.signal ? \`signal ${hook.signal}\` : hook.error ? hook.error.code ?? hook.error.message : hook.status === 0 ? 'allowed it' : \`exited ${hook.status}\`;`) so a signal-killed hook whose stdin write hit EPIPE on Linux still reports `signal SIGKILL`.
3. Keep `tests/fixed-codex-project-guards.test.mjs` green and add an explicit unit check proving `signal SIGKILL` is reported even when `spawnSync` returns both `signal: "SIGKILL"` and `error: { code: "EPIPE" }` (or via the offline denial hook probe). Run `node --test tests/fixed-codex-project-guards.test.mjs` and the `orbit test affected` files.
4. Ensure `backlog/bf-mwub8o0gfvbj.md` stays `status: DONE` (from the cherry-pick) and close this remediation task too (`node ops/backlog_cli.mjs done <THIS-TASK-ID>`). Push, open the PR, queue auto-merge (`gh pr merge <N> --auto --merge --delete-branch`), and close superseded PR #274 (`gh pr close 274 --comment "Superseded by #<N> with Linux EPIPE/SIGKILL crash-probe fix."`).

## Root cause (2026-12-06)

Hypothesis, stated before changing `lib/router/project-guards.mjs`: when `offlineDenials` feeds a hook its PreToolUse payload over `spawnSync(..., { input })` and the hook self-kills with a signal (`kill -9 $$`) before reading stdin, `spawnSync` returns both `hook.signal === 'SIGKILL'` and `hook.error.code === 'EPIPE'` (broken stdin pipe); because `lib/router/project-guards.mjs:290` checks `hook.error` before `hook.signal` when formatting `got`, it reports `EPIPE, not exit 2` instead of `signal SIGKILL, not exit 2`. It would be confirmed if a hook self-killing with `SIGKILL` while stdin write hits `EPIPE` fails on the unfixed code with `: EPIPE, not exit 2` and passes with `: signal SIGKILL, not exit 2` once `hook.signal` is checked before `hook.error` (after line 287's `ETIMEDOUT` check). It would be refuted if `hook.signal` were null or unset when `EPIPE` occurs, or if checking `hook.signal` before `hook.error` still reported `EPIPE`.

Evidence that localises it:
- PR #274 Ubuntu CI run `47520978712`, job `145677110527` (`test (ubuntu-latest, 5)`): `tests/fixed-codex-project-guards.test.mjs:333` failed with `actual: '.codex/hooks/production-guard.sh did not refuse git push --force origin main: EPIPE, not exit 2'` not matching `/signal SIGKILL/`.
- `lib/router/project-guards.mjs:286-291`: line 287 handles `hook.error?.code === 'ETIMEDOUT'`, then line 290 formats `got` with `hook.error` taking precedence over `hook.signal`.
- Local reproduction against the unfixed cherry-picked parent commit (`725bf04`): `node --test --test-name-pattern='offline denial crash probe reports signal SIGKILL' tests/fixed-codex-project-guards.test.mjs` failed with `AssertionError [ERR_ASSERTION]: actual: ': EPIPE, not exit 2', expected: ': signal SIGKILL, not exit 2'`.

Confirmed and fixed: `lib/router/project-guards.mjs` (`offlineDenials`) now checks `hook.signal` before `hook.error` when formatting `got`, after the `hook.error?.code === 'ETIMEDOUT'` timeout check, and exports `offlineDenials` with an injectable `probe = spawnSync` option (matching `codexIdentity` and `verifyCodexStart`). The regression test (`tests/fixed-codex-project-guards.test.mjs`) verifies both the direct unit cases (`SIGKILL` + `EPIPE` reports `signal SIGKILL, not exit 2`; `SIGKILL` + `ETIMEDOUT` still throws `ETIMEDOUT`; `ENOENT` and plain errors with `signal: null` still report `hook.error`) and the real `spawnSync` pipe-overflow `SIGKILL` reproduction. Re-running `node --test tests/fixed-codex-project-guards.test.mjs` passes (10/10).

Siblings searched across `lib/`, `ops/`, `chain/`, and `plugin/`:
- `lib/child-reason.mjs:6`: already ignores `EPIPE` when `r.status != null || r.signal != null`.
- `lib/router/project-guards.mjs:294-302` (`execpolicy` probe): passes no stdin `input` and treats `policy.error || policy.signal` identically as `'it crashed'` after `ETIMEDOUT`.
- `lib/router/probes/native.mjs:98`, `lib/tools.mjs:53`, `ops/backlog_cli.mjs:382`, `ops/backlog_refresh.mjs:320`, `ops/seedling_split_review.mjs:159`: pass `input` to `spawnSync` but do not format `error` ahead of `signal`.
- `plugin/scripts/handoff-save.mjs:30-35,42`: confirmed sibling — passes `input: text` to clipboard helpers and checks `if (r.error)` before `r.signal`/`r.status`, reproducing `pbcopy could not run: EPIPE` when a clipboard tool dies by `SIGKILL` before draining stdin. Minted as found work: `BF-MXB9AXUQJPM5`.

Agent decision (2026-12-06, yolo): Export `offlineDenials` with an optional `probe = spawnSync` parameter in `lib/router/project-guards.mjs` alongside a real `spawnSync` pipe-overflow test in `tests/fixed-codex-project-guards.test.mjs`. Why: it matches `codexIdentity` and `verifyCodexStart`'s existing `probe = spawnSync` seam, tests the exact `SIGKILL+EPIPE`, `SIGKILL+ETIMEDOUT`, and `ENOENT` branches deterministically on every OS without kernel pipe-buffer dependence, and still proves end-to-end `spawnSync` behavior. Alternatives: rely only on overflowing the stdin pipe buffer in a real subprocess (rejected: depends on OS pipe buffer size and does not isolate `ETIMEDOUT`/`ENOENT` branches); extract a separate formatting helper solely for tests (rejected: adds an extra public helper instead of testing `offlineDenials` directly).


