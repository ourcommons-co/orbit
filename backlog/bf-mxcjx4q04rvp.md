---
id: BF-MXCJX4Q04RVP
title: "Fix R4 literal pause in independent-seat load-slot test on PR #301"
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
    text: "With `tests/independent-seat.test.mjs` present from PR #301 and its load-slot holder timeout raised to >= 30000 ms (`HANG_MS`), `tests/no-clock-coordination.test.mjs` and `tests/independent-seat.test.mjs` both pass."
    check:
      command: test -f tests/independent-seat.test.mjs && node --test tests/no-clock-coordination.test.mjs tests/independent-seat.test.mjs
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
      ref: tests/no-clock-coordination.test.mjs
  outputs:
    - kind: path
      ref: tests/independent-seat.test.mjs
      ac:
        - AC1
  effects:
    writes:
      - tests/independent-seat.test.mjs
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: small
---

PR #301 (commit 041bc4451fca1b82df71b11fab48de84f5872198 for T-MW30UALEB0FT) passed 5/6 Ubuntu shards and 1,138/1,139 tests in Ubuntu shard 5, failing only R4 in tests/no-clock-coordination.test.mjs:340 (`tests/independent-seat.test.mjs:891: literal pause of 15000 ms (setTimeout(() => {}, 15000))`, run 47719516635, job 146303735036). Per tests/no-clock-coordination.test.mjs:45, a killed load-slot holder process must use >= HANG_MS (30000 ms, e.g. 60000) rather than 15000.

## Implementation steps
1. Fetch and merge PR #301 into your branch (`git fetch origin feat/t-mw30ualeb0ft-independent-seat-a-hidden-one-pass-revie && git merge --no-edit origin/feat/t-mw30ualeb0ft-independent-seat-a-hidden-one-pass-revie`) so HEAD is a fast-forward descendant of PR #301.
2. Reproduction check: confirm `node --test tests/no-clock-coordination.test.mjs` fails naming `tests/independent-seat.test.mjs:891` before editing.
3. In `tests/independent-seat.test.mjs:891`, change `setTimeout(() => {}, 15000)` to `setTimeout(() => {}, 60000)` (>= HANG_MS, killed by SIGTERM on line 902).
4. Verify `node --test tests/no-clock-coordination.test.mjs tests/independent-seat.test.mjs tests/env-isolation.test.mjs` passes 0.
5. Mark AC1 and close this task (`ops/backlog_cli.mjs ac <id> AC1 && ops/backlog_cli.mjs done <id>`), commit, and fast-forward push directly to PR #301 (`git push origin HEAD:feat/t-mw30ualeb0ft-independent-seat-a-hidden-one-pass-revie`) so PR #301 turns green in place and auto-merges both T-MW30UALEB0FT and this task cleanly. Ensure `gh pr merge 301 --auto --merge --delete-branch` remains queued and update PR #301 body `## CI attempts`. Do not open a duplicate PR if PR #301 is still OPEN.
