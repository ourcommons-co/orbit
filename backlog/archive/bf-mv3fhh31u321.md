---
id: BF-MV3FHH31U321
title: Watch PR checks once a minute in backlog refresh
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Ops → REFRESH, landing its close-out (ops/backlog_refresh.mjs), waits on the pull request's checks with `gh pr checks <pr> --watch --interval 60 --fail-fast`, not the 10-second default. tests/backlog-refresh.test.mjs asserts the exact call, including `--interval 60`, and fails on the code before the fix."
    check:
      command: "node --test tests/backlog-refresh.test.mjs && grep -qF \"'--watch', '--interval', '60'\" ops/backlog_refresh.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

ops/backlog_refresh.mjs:210 waits for its close-out pull request with `gh pr checks <pr> --watch --fail-fast` and no
`--interval`, so gh polls every 10 seconds. The repository rule is once a minute (AGENTS.md, "Making a change" step
5): every session on the account draws on one GitHub API pool. tests/backlog-refresh.test.mjs:211 pins the current
call and changes with the fix.

Source: found work 1 of the 2026-10-10 triage brainstorm (originally batches/program-plumbing/CURSOR.md:33).
Verified still true on main at 3a997f8.
