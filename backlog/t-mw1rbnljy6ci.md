---
id: T-MW1RBNLJY6CI
title: Fast-forward main checkouts automatically from one opt-in maintenance tick
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
tags: [concurrency]
points: 3
depends_on: [T-MW1RBLR9J0B1, T-MW1RBMY14U4T]
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-ideation-does-pull-staging-and-refresh-stale-bac.md", session: 19175240-325d-4e48-a448-87d9d9a507e1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "With the machine opted in, a tick fast-forwards a clean, behind checkout under launch.lock and refuses, changing nothing and recording why, when it is dirty, has local commits, is off base, is frozen or the freeze state is unreadable. Not opted in, it does nothing; a repeat tick is a no-op."
    check:
      command: "node --test tests/maintain-tick.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md describes `orbit maintain`, how to opt in and out, and that a project's post-merge hook runs on an automatic pull; changelog.d/t-mw1rbnljy6ci.md supplies the [Unreleased] line through the required fragment workflow."
    check:
      command: "grep -q 'orbit maintain' docs/OPS-MENU.md && grep -q 'post-merge' docs/OPS-MENU.md && grep -q 'orbit maintain' changelog.d/t-mw1rbnljy6ci.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes; the final PR head's required ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.720961, session: 249a2818-0a46-437f-b2f9-a9fcf60c31a1, usage: { input: 124, cache_creation: 164302, cache_read: 7752945, output: 42773 }, context_pct: 17.6 }
---

Retirement triage (2026-11-06; docs/research/drain-vs-program.md): Keep as written: opt-in maintenance and locked fast-forwards are independent of programs; the program tick is a historical precedent only.

Add one idempotent `orbit maintain --tick` (precedent: `program chain --tick`, docs/PROGRAM.md), scheduled through `installSchedule` (ops/einstein_schedule.mjs, which needs a shorter cadence than daily), off until the machine opts in and refused from a dev copy. In this task it fast-forwards each opted-in project's main checkout through the same locked path as T-MW1RBLR9J0B1, with all of PULL's refusals, and honours freezes. Why: about 149 presses in 11 days, 137 of which pulled commits, and dispatch only syncs when it dispatches. There is one ticker for the machine, not a daemon per job.

Socrates: a fast-forward runs a project's own post-merge hook, and the reflog does not undo a hook's effects. Dispatch's sync already runs those hooks, so this adds no new kind of risk, but the docs say so. A refused tick changes nothing and shows in Ops history; repeated refusal reaches the long-block notice.

Tests that prove it: tests/maintain-tick.test.mjs as a child process on scratch repositories with a temporary HOME: behind and clean; dirty; local commits; not on base; frozen; unreadable freeze; not opted in; a second tick is a no-op.

Decisions from the brainstorm note that bear on this task:

- Agent decision (2026-11-04, yolo): PULL becomes automatic under its existing refusals plus launch.lock. Why: 137 of about 149 presses pulled commits, and a fast-forward of a clean checkout is what dispatch already does unasked; a project's own post-merge hook does run and is not undone by the reflog (Socrates). The operator has seen this in the design table; not separately answered. Alternatives: keep the press and only fix the lock (rejected: leaves about 13 presses a day); pull only at dispatch, as today (rejected: the checkout stays stale between dispatches).
- Operator decision (2026-11-04): Freeze power splits by who set it, because a faulty block must not kill everything and the block must be risk-appropriate. An agent's freeze, or any block state that cannot be read, stops automatic PULL, UPDATE and REFRESH only: the operator's press still works, and it ends when its holder dies or it expires. The operator's freeze also stops PULL and dispatch for that project, with a reason, an expiry and a typed override. Any block that outlasts a limit notifies the operator. Considered: automation-only for everyone (a dispatch's own sync would move a checkout under test), any freeze stops new work (needs proof of genuineness that is hard when agents run as the operator's user).

Agent decision (2026-11-09, yolo): Use the required changelog fragment and align AC2 with it, as T-MW1RBMY14U4T did. Why: AGENTS.md and CI refuse a direct edit to [Unreleased]; `orbit changelog compile` folds the fragment in. Alternatives: edit CHANGELOG.md directly (rejected: CI refuses it); run `orbit changelog compile` in this pull request (rejected: folds every other task's fragment into this change).
Agent decision (2026-11-09, yolo): Opt-in is per project under one machine tick (`orbit maintain on` in a project; the first installs the tick, the last `off` removes it), every 15 minutes (a new `quarter-hourly` cadence in `installSchedule`). Why: "each opted-in project" with "one ticker for the machine"; 15 minutes keeps a checkout current between dispatches at about 13 pulls a day. Alternatives: a project config key (rejected: a config schema change for a machine-local choice); hourly (rejected: leaves the checkout stale for up to an hour after a merge).
Agent decision (2026-11-09, yolo): The tick runs Ops PULL's own `_ops_pull --automatic` per project and records only pulls, new refusals and a refusal past the long-block limit in the Ops activity log. Why: the task asks for the same locked path with all of PULL's refusals, and a 15-minute tick that logged every up-to-date or repeated refusal would fill Ops history. Alternatives: reimplement the pull in node through `syncMain` (rejected: a second copy of PULL's refusals to keep in step); log every tick (rejected: about 96 records a day per project).
