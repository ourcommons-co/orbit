# Affected tests Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace units' local full suites with affected tests and required PR ci-ok evidence.
**Architecture:** A read-only ops command selects tests from the current checkout's coverage map and changed test paths. Git's merge base with origin/<base>, the index, working files and untracked files define the change set. Briefs retain required CI as the suite gate.
**Tech Stack:** Existing Node.js built-ins, git and Bash dispatcher; no new dependencies.
**Spec:** backlog/archive/en-mv9gskjywb8l.md (operator released 2026-10-20).

## Global Constraints

- Work only in this dispatched dev worktree; no installed-copy edits or overrides.
- No import-graph walker, no template changes, targeted tests outside the load slot.
- Preserve Linux/macOS gating and the >1.35 attempts-per-PR reversal rule over ten accepted units.
- This dispatched task still runs one final `npm test` through the side slot.

## Review Focus

- Base advancing independently must not select upstream-only changes.
- Include staged, unstaged and untracked files, including from nested directories/worktrees.
- Renames/deletions must select old runtime dependents without printing deleted tests.
- Malformed maps or missing base refs must fail visibly, never produce false empty success.
- CI-dependent closure must neither claim evidence before CI nor require an extra publication for an evidence mark.

### Task 1: Affected-test command

**Files:** ops/test_affected.mjs, bin/orbit, tests/ops-test-affected.test.mjs, tests/fixtures/review-coverage.json, docs/REVIEW.md, lib/operator-help.mjs.
**Interfaces:** `selectAffected(changed, coverage, previous)` returns `{ tests, unmapped }`; `affectedTests({cwd, base})` adds worktree/ref/map handling. CLI emits newline paths or a JSON array; diagnostics stay on stderr.

- [ ] Write scratch-repository and pure-selection tests for each AC1 rule, plus the first four review cases; observe failure.
- [ ] Implement selection using the inventory's runtime roots and the map's own keys; default base from checkout config, otherwise main; accept branch or origin/ref.
- [ ] Wire dispatcher/help and inventory. Run `node --test tests/ops-test-affected.test.mjs`, stage new runtime file, run inventory and shellcheck.

### Task 2: Briefs, closure and docs

**Files:** chain/briefs/AGENT.md, chain/briefs/BACKLOG-UNIT.md, ops/task_brief.mjs, chain/briefs/SUPERVISOR.md, chain/briefs/PROGRAM.md, AGENTS.md, docs/BATCH.md, tests/batch-briefs.test.mjs, tests/ops-tooling.test.mjs, tests/backlog-cli.test.mjs, tests/templates.test.mjs, tests/operator-docs.test.mjs, docs/research/overlap-local-suite.md.
**Interfaces:** Consume CLI path list. Local commands skip an empty list. PR body carries final-head ci-ok run ID and result; suite-green check.command remains unchanged.

- [ ] Replace presence pins for local full runs with affected-loop and CI evidence pins; observe failure.
- [ ] Update briefs, repository policy and three-stage docs; keep historical study explicitly historical and its test valid after task archival.
- [ ] Stage proposed closure for CI with suite-green locally unmarked; record final evidence in PR body without an evidence-only push.
- [ ] Run AC2/AC3, affected tests, help/inventory checks; mark passing criteria.

### Task 3: Verify and land

- [ ] Review branch independently; fix important findings with regression tests.
- [ ] Run final full suite once via side slot, mark AC4 and close task; no runtime edits after green.
- [ ] Commit explicit paths, push, create PR, queue permitted merge, watch ci-ok, record final run ID in PR body.
