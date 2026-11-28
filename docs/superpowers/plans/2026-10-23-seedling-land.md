# Seedling host landing implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan. The dispatched task and yolo rules authorize inline execution and landing.

**Goal:** Land minted backlog changes from the tab's host shell after the sandboxed seedling exits.

**Architecture:** A separate host CLI validates the backlog worktree before staging, then obtains consent or uses the main checkout's yolo switch. The launcher appends it after the agent and any Einstein import, preserving the agent's exit status.

**Tech Stack:** Node.js, git, GitHub CLI, zsh, node:test.

**Spec:** `backlog/archive/nf-mv8uwcmr8zo6.md`.

## Global constraints

- Work in the dispatched dev worktree; leave all four frozen files untouched.
- No sandbox permission changes, hook bypasses, force pushes, or writes to main.
- Run targeted and affected tests locally; final PR `ci-ok` supplies suite-green evidence.
- Non-yolo consent authorizes commit/push/PR only, never merge.

## Review focus

- Staged, untracked, renamed and committed changes outside the backlog must prevent landing without altering files or index.
- A retry after commit/push/PR failure must retain work and reuse the branch's open PR.
- Missing checks or GitHub errors must not be treated as a passing suite.
- Quoted paths and note/title text must survive shell and commit/PR boundaries literally.
- A nonzero agent exit must survive successful or failed host steps, including Einstein's import.

### Task 1: Host landing command

**Files:** Create `ops/seedling_land.mjs`, `tests/seedling-land.test.mjs`; update `tests/fixtures/review-coverage.json`.

**Interfaces:** CLI `--main M --worktree W --base B --note N`; consumes `autonomy(main).yolo`, main's built-in backlog config, existing backlog parsing/lint, git and gh. Exits 0 for no changes, declined consent or successful landing/proposal; nonzero with a reason on refusal/failure.

- [x] Write scratch-repository child-process tests for no-op, every refusal, default-no/yes, commit content/hooks, push/PR, repeat sessions, merged PR, required-check auto-merge, allowed merge methods, watch success/failure and missing/error checks.
- [x] Run `node --test tests/seedling-land.test.mjs`; expect failures because the host CLI is absent.
- [x] Implement validation, summaries, consent, commit/push/PR reuse and yolo landing. Use argument arrays and stdin bodies; never evaluate task text.
- [x] Run the targeted file; expect all tests passing. Register the runtime file in review coverage.

### Task 2: Launcher and operator documentation

**Files:** Modify `ops/brainstorm.mjs`, `tests/ops-brainstorm.test.mjs`, `ops/agents.zsh`, `docs/OPS-MENU.md`.

**Interfaces:** Append Task 1's CLI only with a backlog worktree; preserve `$?` immediately after the agent through host work.

- [x] Add launcher tests for both providers, absent/present backlog, quoted arguments, host placement and preserved exit status; run and observe failures.
- [x] Append the host step after any qualification import, preserving the agent status. Update opening and SEEDLING ending text.
- [x] Run both targeted test files, `orbit test affected` and each selected file, AC3 and AC4 checks; expect exit 0.
- [ ] Mark local AC1–AC4, propose task closure with suite-green pending, review, commit explicit paths, push and open PR under yolo.
- [ ] Queue merge under yolo, watch CI, record every ordinary PR run and final-head evidence in the PR body. Do not create an evidence-only commit.
