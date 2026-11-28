---
id: T-MVKWCNE3KLOQ
title: A queue-ejected unit's repair that ends on a usage limit is read as second-crash
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-bf-seedling-chain-1-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When a queue-ejected unit's repair agent (Codex or Claude) has exited and its agent log ends on a usage-limit failure, chain/run.mjs's `decide` ends the run `usage-limit: resets <time|unknown>` with `open_unit`, `hold_until` and `hold_reason` (so the supervisor writes the account hold, chain/run.mjs:1288), as the ordinary crash path does, both before and after a `recovery-launched` for that unit; it never returns `second-crash` for that ending. A named test in tests/run.test.mjs, 'queue-ejection repair usage limits precede second-crash', mirrors 'BF-MV6EFCUNNS40: queue-ejection repair capacity exits precede second-crash' with a usage-limit `turn.failed` log and fails on the code before the fix."
    check:
      command: "grep -q 'queue-ejection repair usage limits precede second-crash' tests/run.test.mjs && node --test tests/run.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A queue-ejected repair that exits with no usage-limit or capacity text in its log still ends `second-crash` on its second failure, and an explicit stop still wins; the existing 'a queue recovery that crashes cannot be recovered twice and an explicit stop still ends the run' and the BF-MV6EFCUNNS40 capacity test pass unchanged, as does tests/usage-limit.test.mjs."
    check:
      command: node --test tests/run.test.mjs tests/usage-limit.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-chain-fixes-0-1, unit: 2, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 810, cost_usd: 5.15, cycle_minutes: 39, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

In chain/run.mjs's `decide`, the queue-ejection branch (`else if (ejected)`, chain/run.mjs:811-818 at 433c6da) handles
a dead repair worker by checking `capacityEnding` and then returning `second-crash` if the repair already ran
(`last.unit === ejected.unit` after the ejection, or a prior `queue-ejected:` recovery). It never reads the agent log
for a usage limit. The ordinary crash path further down (chain/run.mjs:853-857) runs `usageLimitIn` on the same
`agent-<unit>-<session>.log` before `capacityEnding` and before its own second-crash count. So a repair that stops
on the account's quota ends the run as a crash, returns no `hold_until` (so no hold is written), and the playbook treats it as a crash instead of
parking until the reset.

Found by bf-seedling-chain lane 1 unit 1 (BF-MV6EFCUNNS40, #617). That unit added the capacity check to this branch
and reproduced the quota case in a fixture as `second-crash`. Its plan's `mint: none` left the mint to the stage-end
boundary (program 2026-10-23-1, slot 7).

Root-cause hypothesis: the ejection branch was written before usage-limit recognition moved into `decide`, and
#617 extended it for capacity only. Confirm by running the AC1 test before the fix: it returns `second-crash`.

Fix: factor the log reading so both the ejection branch and the crash path check usage limit, then capacity, then
second-crash, in that order. Return the same `hold_until`/`hold_reason` fields the crash branch returns.

Tests that prove it: the AC1 named test beside the BF-MV6EFCUNNS40 test in tests/run.test.mjs, using
`queuedMember`, a `pr-ejected`, a repair `agent-launched` and an agent log whose last line is a usage-limit
`turn.failed` in the shape tests/usage-limit.test.mjs already recognises. Assert for both `recovered` false and
true, and assert `hold_until` is present. Run it once against the parent commit.

Agent decision (2026-10-23, yolo): mint this at the bf-seedling-chain stage end from unit 1's deferred found item, as an agent-owned BF task. Why: the code read confirms the branch skips usageLimitIn, and the plan's mint: none left it to the boundary. Alternatives: record it only in the stage report (rejected: nothing would schedule the fix); fold it into T-MVKKONFKTT2K (rejected: a different branch and a different stop reason).

Cause (confirmed 2026-10-28, unit 2 of run 2026-10-27-1-chain-fixes-0-1): the hypothesis held. At 4089302a the
`else if (ejected)` branch of `decide` called only `capacityEnding`, which returns null for any non-Codex provider and
reads no usage limit for any provider, then fell through to its two `second-crash` returns. The named test fails
there with `actual: 'second-crash'` for a Codex repair whose log ends on a usage-limit `turn.failed`, before any
`recovery-launched`. Fix: one helper, `loggedEnding(unit)`, reads the dead agent's log for a usage limit (with
`hold_until`/`hold_reason`), then a Codex capacity refusal; the ejection branch and the ordinary crash path both
call it, so a repair ending on a spent allowance ends `usage-limit` and `next` writes the HOLD. A repair log with
neither still ends `second-crash`, and an explicit stop still wins (both asserted in the named test).

Agent decision (2026-10-28, yolo): discharge AC2's mention of tests/usage-limit.test.mjs through tests/run.test.mjs, where the usage-limit tests live, and create no new file. Why: tests/usage-limit.test.mjs has never existed in git history, and `node --test` given one present and one missing path (Node 26) runs the present one and exits 0, so AC2's check runs exactly tests/run.test.mjs; the criterion's text is not rewritten (a task file changes only by close, route, mark or mint). Alternatives: create tests/usage-limit.test.mjs to make the prose true (rejected: a file written to satisfy a reference adds no coverage the run.test.mjs usage-limit tests lack, and widens the unit); route the task as premise (rejected: the bug and fix are as described, and the missing file changes nothing that is delivered).
