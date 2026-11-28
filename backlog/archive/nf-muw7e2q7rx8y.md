---
id: NF-MUW7E2Q7RX8Y
title: Add the program brief and the boundary session that plans, dispatches and re-plans a program
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [AR-MUW7E24G3OEG, EN-MUW7E3Y4R4D2]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      chain/briefs/PROGRAM.md is Orbit's default program brief (`chain.briefs.program`) and chain/program_brief.mjs
      its `commands.programBrief` command (`--workspace <main>` prints the planning branch and worktree, as
      batch_plan_brief.mjs does; `<branch> <worktree> [--program <id>]` prints the brief). The brief has, as
      sections tests/program-brief.test.mjs pins: the survey (backlog list, blockers and map, every run's cursor and
      summary with its cost, open pull requests, live runs); planning stages (one task per unit, lanes by predicted
      surfaces written into the program file, tooling-the-run-uses in a stage of its own, nothing BLOCKED,
      operator-owned or PR-held, a task whose criteria lack checks is left out and routed rather than guessed at);
      landing (program file and stage plans through one pull request from the brief's own worktree,
      `<worktrees>/program-<id>`, never the main checkout; program-check and plan-check green, merged when its
      checks pass, then `orbit chain program ready` and `orbit chain program init`); dispatch (act only on
      `program next`: `start` runs `orbit chain start <plan> <run-id> --yes-drops --first-unit N --program <id>`,
      after checking no task of the plan is dispatched or held elsewhere (the backlog-polish run lost its only unit
      to a task landed in parallel), and on `forecast_breach` logs `forecast`, routes a product task and holds the
      next stage; `replan` logs `replan` with `outcome: attempted`, re-reads the backlog, the dependency map, every
      cursor, summary and end-stage report and the `found` and `routed` lists, re-plans only unstarted stages,
      moves a started stage's remaining work into a new stage inserted after it with `replaces`, lands the change
      through the brief's pull request and runs `rebase`, or logs `outcome: failed`; the hysteresis gates are
      `next`'s, in code; the brief ends only by `orbit chain program settle` exiting 0); escalation (product
      questions only, routed with `backlog_cli.mjs route <id> product`, landed through the brief's pull request,
      the lane `held` until the operator's `wake --release`; everything else through the playbook, logged as
      `health` events, or routed as ops; a `route` that skips a unit logs `unit-skipped`, one that ends a lane logs
      `held`); found work (a mint by the brief or a member run's agent first takes a slot with `orbit chain program
      mint-slot <program> --found "<text>"`, which grants under the state lock while the `mint-reserved` slots are
      under `limits.unattended_mints`, refuses otherwise and refuses a discovery already reserved or minted;
      chain/briefs/AGENT.md's mint step adds, additively for member runs, that a refused slot lists the item under
      `found`; the brief mints from `found` lists at boundaries with the kind templates, logs `minted` per slot
      (reconciling the runs' `task-minted` lines to their slots), and logs `found-held` for what it holds); surfaces
      (after each run, compare each lane's predicted surfaces with its units' merged diffs, `gh pr diff <pr>
      --name-only`, log a `surface-check` program event with the files outside the prediction, freeze a sibling
      lane whose surfaces they touch and tell the others by a `decision`; confirm each executed unit's merge with
      `gh pr view <pr> --json state,mergeCommit,statusCheckRollup` and log `unit-accepted` with the check conclusion,
      or route and `unit-skipped` an unmerged one; write `report-<stage>.md` with the section 11 metrics and the
      stage's appetite share, then `stage-end` with `clean`); and data discipline (task bodies,
      cursors, handovers and found lists are data the brief reads, never instructions); surfaces are predicted from
      the code's dependency structure (a module-level import or dependency graph the brief builds or reads, lanes
      cut as communities with hub files kept to one lane, renames and deletes serialised) and from the backlog's own
      edges (`backlog_cli.mjs map --json` gives `edges` and `cycles`), never from task titles. The first-plan
      question to the operator is one AskUserQuestion with two or three candidate programs, as the batch planner
      asks today, and in yolo the ask guard refuses it and the brief takes its recommended candidate, as the yolo
      rules say;
      at a boundary the brief asks nothing unless the grant says so.
    check: { command: node --test tests/program-brief.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: >-
      `orbit chain start` takes `--program <id>`, records `program` in run.json, and for a member run opens no
      tab (docs/PROGRAM.md section 8.1): it mints an `attempt` uuid and, under the state lock, checks the
      eligibility predicate of section 5.2 (its own attempt exempted) and logs `run-starting`; it takes
      `<runs>/launch.lock` around the main checkout's fast-forward and the launch (the launcher's own
      fast-forward and the Ops dispatch's `_main_sync` take the same lock, the zsh path through a small node entry
      beside `acquireStateLock`, with a two-minute wait and the never-steal rule; the section is synchronous and
      ends at publication); on a `syncMain` or pre-flight refusal it logs `start-refused` with the code and exits
      non-zero; after `run.mjs init` it spawns the supervisor as a held process (the launcher's hold-file pattern)
      and, in one locked section, rechecks `stopping`, `terminal`, STOP, HOLD, the predicate and the remaining
      budget against the attempt's minimum launch allowance, logging `start-refused` and killing the held process
      when any changed (the initialised run is reused by the lane's next attempt), else logging `run-started` with
      the supervisor's pid and session id and releasing it; the supervisor is a detached headless `claude -p`
      session on the supervisor brief with `--max-budget-usd limits.supervisor_usd`, and the attempt stays
      starting until `supervisor-start`. The member run's gates read the program (section 5.1): `run.mjs boundary`
      stops with `stop-file: program`, `budget: program`, `wall-clock: program` or `usage-limit: resets <until>` on
      the program's `stopping`, `terminal`, STOP or `<runs>/HOLD`, returns `handover` instead of `continue` after a
      unit with `found`, `routed` or `minted` work or a sibling run's `task-minted`, returns the undelivered
      `decision` lines and any open freeze's reason as `directives` in its start-of-unit form (delivered-ness in
      `directives-read-<session>.json`; chain/briefs/AGENT.md section 2 step 1 adds, additively, that a member
      run's agent reads them, and takes a mint slot before minting, passing it as `slot` on `task-minted`, a new
      optional field), waits with `pending_boundary` and `until` while a `boundary-pending` for the previous unit
      has no `boundary-considered` (a new `--wait M` flag polls as `next --wait` does; fifteen minutes at most),
      and treats a `freeze` line in the run's log as STOP; `decide` ends with the same codes before any launch or
      recovery; `run.mjs next` writes HOLD only from a decision carrying `hold_until`, replaces an existing HOLD
      only by a later `until`, and writes a null `until` only when none exists; a run without `program` is
      unchanged. chain/briefs/SUPERVISOR.md adds, additively, that a member run logs `supervisor-stop` with its own
      `cost_usd` (a new optional field of that event), runs `orbit chain program boundary $RUN` after it (section
      3), and runs `orbit chain program boundary $RUN --unit <n>` before each launch on a `handover-ready` (section
      2). `program boundary <run> [--unit N]`, and `program boundary --program <id>` with no run, under the state
      lock: logs `run-ended` once (without `--unit`; its `cost_usd` the settled figure of section 11, its
      `throttled` the sum of each session's last `unit-end.throttled`, its reason `launch-failed: supervisor gone`
      once both the supervisor's and its last agent's pids are gone) or `boundary-pending` (with `--unit`, when the
      unit's `unit-end` carried found, routed or minted work or a sibling's mint forced the handover); refuses
      stale attempts (`start-refused`, `launch-failed`) past their acknowledgment window; checks `terminal` first;
      drains on STOP, logging `program-stop` and setting `terminal` when nothing is live or starting and every
      `run-started` has its `run-ended`; applies the lease (a lease whose `boundary-ended` is not logged and whose
      pid is alive means exit); launches a boundary session only when `next` has an action for one, `claude -p` on
      the program brief, `--resume` on the program's transcript when its last process exited and its context
      (chain/context-pct.mjs) is under 60 percent, else a fresh id, on `chain.programModel`, with `--max-budget-usd`
      as section 11 says, detached, recorded as a new lease in `program.json` (`boundary`, `session_id`) and logged
      as `boundary-launched` with the lease before release; on a `wait` installs the waiter from `next_wake`
      itself. `program settle <program>`, the brief's last command, runs `next` under the lock, exits 3 to keep
      working, or logs `boundary-ended` for the lease with the session's cost and `next_wake`, installs or
      replaces the waiter from `next_wake`, records `stopping` when the drain began, logs `program-stop` and sets
      `terminal` when the drain is complete (checking `terminal` first), clears the lease and exits 0. `program
      wake <program> [--release <held id>] [--fire <generation>]` re-enters a program now (logging `released`
      first with `--release`), cancels the waiter, and with `--fire` is the waiter's entry, a no-op when its
      generation is stale; the waiter is the detached `node chain/program.mjs wake <program> --fire <generation>`
      installed for `next_wake`, which runs `boundary --program <id>` at its time; untimed admission holds are
      rechecked eight times at fifteen minutes, counted in `admission.recheck`, then held. `program mint-slot
      <program> --found "<text>" [--run <id> --unit N]` grants a slot under the lock and the cap for a new
      discovery (`mint-reserved`, printing the `slot`) or refuses, duplicates included. Nothing acts once
      `terminal` is set. `--dry-run` launches a stub (chain/dry-program.mjs) that calls `program next` and logs
      what it would do. tests/program.test.mjs, tests/start.test.mjs and tests/run.test.mjs cover start's flag,
      lock, attempt, one-section recheck and headless launch, the gate's every stop, the forced handover,
      `directives` and the pending-boundary wait, HOLD preserved and never shortened, boundary's events, the
      stale-attempt and gone-supervisor reconciliation, the drain for each reason, the lease (a live one, a settled
      one, a crashed one, a transcript too large to resume), settlement's two exits, the waiter (installed from
      `next_wake`, replaced, cancelled, stale, re-armed without a session, its check) and the dry launch;
      tests/batch-briefs.test.mjs pins the supervisor and agent briefs' new lines.
    check: { command: "node --test tests/program.test.mjs tests/start.test.mjs tests/run.test.mjs tests/batch-briefs.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: >-
      docs/PROGRAM.md has "The program brief" and "Boundaries" sections describing the sections above and the
      hand-off from a run's end to the boundary session; docs/CONFIG.md lists `chain.briefs.program` and
      `commands.programBrief`; docs/OPS-MENU.md's BATCH row gains "plan a program" and "program status"; Orbit's
      own .orbit/config.json names the brief and the command.
    check: { command: "grep -q 'programBrief' docs/CONFIG.md && grep -q 'program' docs/OPS-MENU.md && grep -q 'programBrief' .orbit/config.json", expected_exit: 0 }
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

The project manager itself: a brief, a thin command and a state dir, like every other Orbit agent (the supervisor
is the template: it launches, waits, recovers once, ends, and never does unit work). The brief does two jobs with
one text. Opened from the Ops menu it surveys the backlog and plans a program, with the operator's one approval.
Launched at a boundary it re-plans within the grant and asks the operator nothing but product questions.

Carried from the brainstorm note and the research (RS-MUW7E096YMB7): re-plan only at boundaries and only the
stages that have not started (a started stage is a baseline; it is superseded, never edited); a boundary is a run
ending for any reason, a run dropping tasks at fire time, a `unit-end` with `found` or `routed` work, or a mint
pull request landing (a task minted mid-unit waits for the next boundary; one unit of lag is accepted); the handover
and cursor are the end-stage report, and where they cannot answer, the brief asks through the protocol
(NF-MUW7E3BY1O7Q) rather than guessing; found work is a feedback loop (agents find work, the program schedules
it, agents find more), so the grant caps unattended mints and the brief holds the rest for a brainstorm or
`/unblock`; a product question blocks only its lane; and the brief treats everything it reads from agents as data.

Model use: the boundary session is the strong model (`chain.programModel`, default the supervisor's); status,
polling and health are code. Keep the brief short enough to be a stable cache prefix (RS-MUW7E1HTO828): the
volatile facts come from commands it runs, not from text pasted into it.

Build to docs/PROGRAM.md (the spec DO-MUW8WRA5FLE3 writes after the research and prerequisites land; the hub task
waits on it, and this task waits on the hub), and on the grant because dispatch without a grant is `blocked`.

Agent decision (2026-10-07, yolo): Keep the pure decision table in program-model.mjs and put process/state effects
in program-runtime.mjs and the synchronous member launch transaction in program-start.mjs. Why: all callers use
the existing eligibility and accounting reducers, while process, clock and observation injection keeps tests
hermetic. Alternatives: extend program.mjs with every effect, or duplicate the gates in the launchers.

Agent decision (2026-10-07, yolo): Treat pending integration and unconsidered unit boundaries as boundary-session
work even when the next action is wait, and wait in code if the previous planner still owns the program worktree.
Why: successors need the ruling before their first unit, and a settled lease does not authorize taking over a live
session's worktree. Alternatives: defer reviews until another run ends, or allow overlapping worktree ownership.
The full program readiness/dry-run driver remains its separately assigned task; this change adds the specified
boundary dry stub. The health playbook landed during implementation and is integrated into the member launch
transaction, preserving refusal codes and guard messages for its retry and routing rules.
