---
id: BF-MXB9X8FQSM1M
title: Publish BF-MWXCEF9Z925D relocated Codex login fix PR after repository push token update
type: BF
status: DONE
owner: operator
stream: needs_operator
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
    text: The three relocated Codex login tests in tests/ops-brainstorm.test.mjs pass and backlog/bf-mwxcef9z925d.md is staged DONE for personal security review.
    check:
      command: "[ \"$(grep -cE 'relocated Codex login is denied to a Claude seedling|credential-protected Claude reviewer denies the relocated Codex login' tests/ops-brainstorm.test.mjs)\" -ge 3 ] && node --test --test-name-pattern='relocated Codex login|Claude reviewer denies the relocated' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 600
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
      ref: ops/brainstorm.mjs
    - kind: path
      ref: ops/socrates.mjs
  outputs:
    - kind: path
      ref: ops/brainstorm.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/socrates.mjs
      ac:
        - AC1
    - kind: path
      ref: tests/ops-brainstorm.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - backlog/bf-mwxcef9z925d.md
      - ops/brainstorm.mjs
      - ops/socrates.mjs
      - tests/ops-brainstorm.test.mjs
      - docs/research/seedling-sandbox.md
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: ordinary
actuals: { harness: antigravity, session: 76227a08-f99c-4053-9a07-2189ef4181f7 }
route: { class: ops, detail: "access: the operator reviews BF-MWXCEF9Z925D personally before merging" }
---

BF-MWXCEF9Z925D was implemented, verified (AC1 4/4 including real Claude 2.1.332 sandbox, 36 affected files 1055/1055, scan 13/13), staged DONE, and routed ops on local branch feat/bf-mwxcef9z925d-deny-relocated-codex-logins-in-claude-se (commits ecbe5ef9816039667ec218c8cb54a734b426e91a and 5e5629ad9cd3ad503694fe864cf1126c9f69e238) before ORBIT_ANTIGRAVITY_GITHUB_TOKEN had push permission.

## Instructions
1. Never cd into or run git -C against BF-MWXCEF9Z925D's worktree. In your own task worktree, cherry-pick the two local commits from the shared git object store:
   `git cherry-pick ecbe5ef9816039667ec218c8cb54a734b426e91a 5e5629ad9cd3ad503694fe864cf1126c9f69e238`
2. Run the AC1 check (`[ "$(grep -cE 'relocated Codex login is denied to a Claude seedling|credential-protected Claude reviewer denies the relocated Codex login' tests/ops-brainstorm.test.mjs)" -ge 3 ] && node --test --test-name-pattern='relocated Codex login|Claude reviewer denies the relocated' tests/ops-brainstorm.test.mjs`) and `node ops/backlog_cli.mjs lint`.
3. Ensure `backlog/bf-mwxcef9z925d.md` stays `status: DONE` and stage closure of this publication task (`node ops/backlog_cli.mjs done <THIS-TASK-ID>`), then route it to ops (`node ops/backlog_cli.mjs route <THIS-TASK-ID> ops --detail "access: the operator reviews BF-MWXCEF9Z925D personally before merging"`) and commit.
4. Push your branch (`git push -u origin HEAD`) and open the PR to `main` (`gh pr create ...`). **IMPORTANT (Security Hold):** Do NOT queue `gh pr merge --auto`! Leave the PR open for the interactive PM session's personal security audit and merge.

## Cause and publication notes

- **Underlying defect and fix:** Cherry-picked `BF-MWXCEF9Z925D` commits `ecbe5ef9816039667ec218c8cb54a734b426e91a` (as `5d5df64`) and `5e5629ad9cd3ad503694fe864cf1126c9f69e238` (as `6f54d71`) onto this branch cut from `origin/main` (`4503de2`). Full reproduce-first evidence on parent `c04a6aa`, file:line localization in `ops/brainstorm.mjs` and `ops/socrates.mjs`, confirmed root cause, fix details, and sibling search are recorded in `backlog/bf-mwxcef9z925d.md` (`status: DONE`).
- **Publication cause:** Previous attempt was blocked by HTTP 403 on `git push` before the repository token had push permission; this task republishes the exact verified fix on a fresh branch after the token update.
- **Security hold:** `backlog/bf-mwxcef9z925d.md` remains `status: DONE`, `BF-MXB9X8FQSM1M` is staged `DONE` and routed `ops` for personal security review, and `gh pr merge --auto` is intentionally not queued.
