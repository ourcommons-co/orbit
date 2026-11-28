---
id: BF-MW5YSA0B4M2D
title: "Fix two flaky tests: close-in-place status order and the signalled drain's teardown race"
type: BF
status: DONE
owner: agent
stream: tests
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-07
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: backlog-close-in-place compares the three git status lines as a set, so ids minted in one millisecond in any path order pass; the drain signal test waits for the released agent's exit.json before it ends, so the fixture teardown never races its worktree writes. Both tests pass in repeated runs.
    check:
      command: node --test tests/backlog-close-in-place.test.mjs tests/drain.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 7.096577, session: d55ae3f3-5c2a-40fa-8a84-eacb283fad40, usage: { input: 241, cache_creation: 322783, cache_read: 17021745, output: 55450 }, context_pct: 20.7 }
---

backlog-close-in-place compared git status lines in mint order, but ids minted in one millisecond need not sort that way. The drain signal test ended while the released agent stub was still committing in its worktree, so teardown hit ENOTEMPTY. Both seen on PR #1169's shard 3.
