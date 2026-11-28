---
id: EN-MVI04PCHPZOI
title: Found-only discoveries wait for the stage-end boundary instead of launching a session per unit end, and a blocks claim freezes its target's lane atomically
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [EN-MVI04P87CVFC]
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A one-lane fixture run whose unit-ends list only `found` work reaches `plan-complete` with one boundary session, at the stage end: each such unit-end logs `boundary-pending` (reason `found`) and a new `discovery-deferred` event (`run_id`, `unit`, `review: stage-end`); `needsSession` (chain/program-runtime.mjs) returns false for them mid-stage; the successor's gate (chain/run.mjs, the `boundary-pending` wait) does not wait on a deferred discovery; and the stage-end session sees every deferred unit-end, reserves its mint slots and logs `boundary-considered` per unit. A named test in tests/program-boundary.test.mjs drives it, red before the change."
    check:
      command: "grep -q 'discovery-deferred' tests/program-boundary.test.mjs && node --test tests/program-boundary.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A session still launches at once, as today, for a unit-end with `routed` or `minted` work or a `blocks` claim, a closed-unmerged or outside-surface pending unit, an abnormal run end, a health episode, a forecast breach and stage end: named cases over `needsSession` and `program next`, one per trigger."
    check:
      command: "grep -q 'needsSession' tests/program-runtime.test.mjs && node --test tests/program-runtime.test.mjs tests/program-boundary.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "In a two-lane fixture, a lane A unit-end with a `blocks` claim on lane B's next planned task logs, under the program state lock and in the same write as `boundary-pending`, a lane `freeze` on lane B; lane B's next gate does not start that task while the freeze holds; the session's `intake-decision` releases it. A one-lane program logs no freeze. A named test in tests/program-boundary.test.mjs, red before the change."
    check:
      command: "grep -q 'blocks claim freezes' tests/program-boundary.test.mjs && node --test tests/program-boundary.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "`discovery-deferred` has its own schema in chain/program-events.mjs; `boundary-deferred` (the worktree-ownership wait) is unchanged; a program log with no `discovery-deferred` events replays and decides exactly as before (the existing tests in tests/program-state.test.mjs and tests/program-boundary.test.mjs pass unchanged)."
    check:
      command: "grep -q \"'discovery-deferred'\" chain/program-events.mjs && node --test tests/program-state.test.mjs tests/program-boundary.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md's event table (section 4.1), the decision table notes (section 5) and section 8.1's boundary rules, and chain/briefs/PROGRAM.md's 'Boundaries and pending units', say that found-only discoveries wait for the stage-end session, which triggers still launch at once, and the blocks freeze."
    check:
      command: "grep -q 'discovery-deferred' docs/PROGRAM.md && grep -q 'discovery-deferred' chain/briefs/PROGRAM.md && node --test tests/program-brief.test.mjs"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-throughput-0-1, unit: 4, model: "claude-fable-5-1[1m]", pr: 548, cost_usd: 16.98, cycle_minutes: 46, ci_attempts: 1, first_pass: true }
---

Change 3 of docs/plans/program-throughput/PLAN.md, its step 2: run the boundary session per stage or per exception,
not per unit end. Depends on EN-MVI04P87CVFC so the saving is measured against the comparison set before and after.

**Why.** `needsSession` (chain/program-runtime.mjs:237) launches a boundary session, the strong model
(`chain.programModel`), for every unit-end that carries found, routed or minted work, and the successor's start gate
(chain/run.mjs:672) waits up to fifteen minutes for its `boundary-considered`. Where discoveries were frequent
(program 2026-10-11-3) that was 33 sessions for 41 accepted units. A found item needs a mint slot and a mint, which
the stage-end session can do in one pass; deciding per unit end is faster than the feedback the decision needs
(RI-S011-AVOID_THRASHING), puts the expensive model on a mechanical step (BAAA-05A-PLANNER_EXECUTOR_SPLIT), and adds a
handoff wait between units (MSAD-07B-MEASURE_TOUCH_TIME_VS_ELAPSED). The brief already holds found items past the cap
to the stage end (`found-held`).

**What still launches at once,** and why: a `blocks` claim (its target must be judged before it runs: docs/PROGRAM.md
"Verified blockers"); `routed` work (the operator is waiting); a `minted` task (a landed PR changed the backlog under
the plan); closed-unmerged or outside-surface pending units; abnormal run ends; health episodes; forecast breaches;
stage end. `limits.unattended_mints` and the duplicate-discovery refusal are unchanged: slots are reserved later, not
more often.

**The blocks freeze is atomic.** The successor gate checks only the preceding unit's pending boundary in its own run,
so with two lanes a claim's target in the other lane could start while the claim awaits judgment (Socrates critique
finding 3). The freeze is written in the same locked write as `boundary-pending` (JCIP-02-CHECK_THEN_ACT_ATOMIC).

**A new event, not a reused one.** `boundary-deferred` already has a required schema for worktree-ownership waits
(chain/program-events.mjs:33), so the deferral is `discovery-deferred` (critique finding 4). Compatibility: an older
runtime never writes it and launches sessions as today; a log without it replays as today; a program initialised
under the old runtime stays on it until the operator's `orbit update`, which never runs under a live program
(DDIA-05B-WORKFLOW_CODE_CHANGES_NEW_VERSION; LLMF-10A-REPLAY_REQUIRES_VERSIONED_CONTEXT).

**Risk.** A discovery that would break a later unit of the same stage is now read at the stage end. The `blocks`
exception covers it when the agent says so; a silent one costs the later unit a failure the playbook handles.
EN-MVI04P87CVFC's boundary cost per accepted unit says whether the change paid.

## Tests that prove it

- tests/program-boundary.test.mjs: the one-lane found-only run (AC1), and the two-lane blocks freeze (AC3), each on
  the existing fixture builders and `event()` helper, red before the change.
- tests/program-runtime.test.mjs: one named `needsSession` case per immediate trigger (AC2).
- Replay: the existing program-state and program-boundary suites unchanged (AC4); a malformed `discovery-deferred`
  refused by the event writer, as other events are.

## Agent decisions

Agent decision (2026-10-22, yolo): raised the brief's content pin from 16000 to 16400 in tests/program-brief.test.mjs, with docs/DESIGN-MAP.md's cap sentence, after writing AC5's brief lines as one conditional statement and compacting them; the planning entry measured 15973 before and 16398 after (boundary entry 15867 to 16292). Why: the unit 3 boundary ruled it (decision 42: minimal wording first, then the least round amount that fits, at most 16500), unit 4's plan acceptance carries no compaction-only rule, and the raise is one constant. Alternatives: route the task as product with the measured size (rejected: decision 42 says the unit 2 fallback does not apply to unit 4, and it stalls units 4 and 5); drop the brief lines and point only to docs (rejected: AC5's check greps the brief, and this program's boundaries must learn what the new runtime does).
Agent decision (2026-10-22, yolo): the blocks-claim freeze is a program `held` event with scope lane and a new reason `claim` (`task`: the claiming task), written by `program boundary <run> --unit N` before `boundary-pending` in the same locked section; the existing hold predicate makes the lane ineligible, the lane's live run stops at its next unit gate with `stop-file: lane frozen by blocks claim <task>` (freeze semantics, the playbook's continue), and the `intake-decision` naming the task or a `released` releases it. Why: the hold predicate and row 15 already block a held lane, the `held` schema already carries stage, lane and task, and a run-log `freeze` needs the registered program session and a live run to write into, which the mechanical path has neither of. Alternatives: a run-log `freeze` on lane B's run (rejected: the writer requires the program session id, and lane B may have no run yet); a `wait` at lane B's gate instead of a stop (rejected: the agent brief has no instruction for an unbounded wait, and a freeze is documented as STOP at the next unit gate).
Agent decision (2026-10-22, yolo): `discovery-deferred` is logged for every found-only unit-end at any boundary, a run's last unit at the run's end included, not only on the `--unit` path. Why: AC1 asks for one session per stage, and a run's final unit-end arrives through the run-end call, which logs no `boundary-pending`. Alternatives: defer only on the `--unit` path (rejected: a plan-complete run's last found-only unit would still launch a session); also log `boundary-pending` at the run's end (rejected: its meaning is the successor's wait, and there is no successor).
