---
id: BF-MXB81JPA1ZLM
title: Fix Linux EPIPE crash-probe signal reporting in project-guards and land BF-MWUB8O0GFVBJ
type: BF
status: TODO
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
---

PR #274 (BF-MWUB8O0GFVBJ, branch feat/bf-mwub8o0gfvbj-verify-project-command-controls-before-e, commits a8cb7f183b9b67f3e75b8eb172e13429dc1574a4 and e3c74e7fe51fc9c1d345feeba1e60defd2b40dba) implemented all 8 criteria for unrouted writable Codex start project-guard verification and passed 5 of 6 Ubuntu CI shards, failing 1 subtest on Linux (tests/fixed-codex-project-guards.test.mjs:333): when a declared hook self-kills with SIGKILL (kill -9 $$) before reading stdin, Linux spawnSync sets both hook.signal === "SIGKILL" and hook.error.code === "EPIPE" (broken stdin pipe), so offlineDenials in lib/router/project-guards.mjs formatted "EPIPE, not exit 2" instead of "signal SIGKILL, not exit 2".

## Instructions
1. Never cd into or run git -C against PR #274's worktree. In your own task worktree, fetch and cherry-pick the two commits from PR #274:
   `git fetch origin feat/bf-mwub8o0gfvbj-verify-project-command-controls-before-e && git cherry-pick a8cb7f183b9b67f3e75b8eb172e13429dc1574a4 e3c74e7fe51fc9c1d345feeba1e60defd2b40dba`
2. In `lib/router/project-guards.mjs` (`offlineDenials`), check `hook.signal` before `hook.error` when formatting `got` (`const got = hook.signal ? \`signal ${hook.signal}\` : hook.error ? hook.error.code ?? hook.error.message : hook.status === 0 ? 'allowed it' : \`exited ${hook.status}\`;`) so a signal-killed hook whose stdin write hit EPIPE on Linux still reports `signal SIGKILL`.
3. Keep `tests/fixed-codex-project-guards.test.mjs` green and add an explicit unit check proving `signal SIGKILL` is reported even when `spawnSync` returns both `signal: "SIGKILL"` and `error: { code: "EPIPE" }` (or via the offline denial hook probe). Run `node --test tests/fixed-codex-project-guards.test.mjs` and the `orbit test affected` files.
4. Ensure `backlog/bf-mwub8o0gfvbj.md` stays `status: DONE` (from the cherry-pick) and close this remediation task too (`node ops/backlog_cli.mjs done <THIS-TASK-ID>`). Push, open the PR, queue auto-merge (`gh pr merge <N> --auto --merge --delete-branch`), and close superseded PR #274 (`gh pr close 274 --comment "Superseded by #<N> with Linux EPIPE/SIGKILL crash-probe fix."`).
