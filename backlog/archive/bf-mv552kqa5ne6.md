---
id: BF-MV552KQA5NE6
title: Recover a Codex unit that reaches its time cap while its pull request waits for CI
type: BF
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-12
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-ops-surfaces-0-4, unit: 8 }
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When a Codex agent reaches `limits.agent_minutes` (`agent-time-limit` logged) after it has opened its
      unit's pull request and written a handover for the same unit since its launch, `orbit chain run next`
      launches one same-unit recovery from that handover instead of returning `end` with `budget: agent time
      limit`. Without such a handover, or when the unit has already had its one recovery, it still ends with
      `budget: agent time limit` as now (BF-MUZGL5UNO17J's behaviour stays). A test in tests/run.test.mjs drives
      both cases from fixture run logs; the recovery case fails on the code before the fix."
    check:
      command: "node --test tests/run.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "chain/briefs/AGENT.md tells a Codex agent to write that same-unit handover (the form unit 7 of run
      2026-10-11-3-ops-surfaces-0-4 used: `handover-ready` with `next_unit` equal to the unit, the original kept as
      `.prev`) as soon as its pull request is open and its CI is still running with less than a margin of its
      `limits.agent_minutes` left (the brief names the margin), rather than waiting on CI into the cap.
      tests/batch-briefs.test.mjs pins the instruction."
    check:
      command: "node --test tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-15-1-pipeline-0-1, unit: 4, model: gpt-6.1-sol, pr: 370, cycle_minutes: 43, ci_attempts: 1, first_pass: true }
---

Found by program 2026-10-11-3's boundary after runs 2026-10-11-3-ops-surfaces-0-3 and -0-4 ended; minted under mint
slot 15.

Units 6 (NF-MV3G8R1GG03D, PR #218) and 8 (EN-MV3IAFXG0HKL, PR #223) each finished their work, with every criterion
checked and the full suite green locally, then reached the 60-minute `agent_minutes` cap while their pull request's
Linux CI was still running. `run next` (chain/run.mjs, the `agent-time-limit` branch) ends the run with `budget:
agent time limit`, and the program playbook routes the task ops and skips the unit. Both times the boundary instead
waited for CI, merged the pull request and skipped the unit, so the plan lost two `unit-end`s and their metrics, and
each needed a fresh run start.

Unit 7 shows the path that works: its agent wrote a same-unit recovery handover while PR #220 waited for CI, and the
supervisor launched the recovery, which merged it and logged `unit-end`. Unit 6's agent rewrote handover-6.md at 08:33:08Z, 31
seconds before the supervisor stopped on the cap, with no `handover-ready` logged.

Root-cause hypothesis (2026-10-15): chain/run.mjs's unconditional `agent-time-limit` return discards a
current worker's `pr-opened` and `handover-written` evidence. A fixture log with both events after launch
should request recovery but currently returns the budget stop; removing either event must retain that stop.
The premise survives NF-MV6MG0V3W85G: bases without required checks and overlapping/dependent successors
still wait through MERGED (chain/briefs/AGENT.md, section 3 step 6).

Agent decision (2026-10-15, yolo): reuse the existing recover action for one prepared Codex CI handover and name a five-minute proactive handover margin. Why: existing launch history and events bound the exception without changing the deployed run's schema or plan. Alternatives: close as superseded (rejected: retained MERGED waits still reach the cap); recover every time-limited worker (rejected: spends another launch without prepared close-out evidence).

Confirmed: `node --test --test-name-pattern 'BF-MV552KQA5NE6' tests/run.test.mjs tests/batch-briefs.test.mjs`
first failed on the old unconditional budget return and missing brief instruction, then passed with the fix.
The recovery consumes only a current-session, post-launch PR/handover pair and existing handover file; missing,
stale, other-session/unit and non-Codex evidence still ends on budget. Prior launches are counted by the units
they actually started, so a completed predecessor does not consume this unit's recovery. A queued `unit-end`
whose PR is unresolved recovers its own unit during the retained MERGED wait. Both additional edge regressions
were also observed failing before correction and passing after it. STOP and wall-clock gates still win.
Sibling search found no second time-limit decision path: the Codex monitor only logs/enforces the deadline;
the supervisor and BATCH docs now describe the same exception. No found work; Lesson: none.
