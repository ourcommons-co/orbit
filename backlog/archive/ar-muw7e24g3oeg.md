---
id: AR-MUW7E24G3OEG
title: Add the program file format, its state dir and orbit chain program status and next
type: AR
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: [DO-MUW8WRA5FLE3]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      `orbit chain program check <program>` (chain/program-check.mjs) validates a program file,
      `<chain.plans>/<program>/PROGRAM.md`: strict YAML front matter (an unknown key is an error) with
      `program_version: 1`, `program` (slug), `title`, `limits` (`lanes` 1 to 8, `budget_usd` above 0,
      `wall_clock_hours` above 0 at most 240, `replan_cycles_per_stage` 0 to 10, `unattended_mints` 0 to 50,
      `ask_usd_per_question` above 0, `replan_cooldown_units` 0 to 50, `supervisor_usd` above 0, `boundary_usd`
      above 0), and `stages`: a non-empty ordered list of `{ id, title, replaces?, lanes: [{ plan, surfaces }] }`
      where `replaces` names an earlier stage whose remaining work this inserted stage holds (the two share one
      logical stage's cycle counter), `plan` is a repo path to a landed batch plan that passes plan-check and
      `surfaces` a non-empty list in docs/PROGRAM.md section 3's grammar (`<dir>/**` modules and literal hub file
      paths over canonical repository-relative POSIX paths, nothing else; `containedPath` reused). Errors, each
      tested: a stage id used twice; a plan named twice; `replaces` naming an unknown or later stage; more lanes in
      a stage than `limits.lanes`; two lanes of one stage whose surfaces overlap by the grammar's rule (a module
      containing the other's directory or file, or the same hub: decided on the paths, not on the files that
      exist); a surface outside the grammar or not canonical (`./bin/**`); a lane whose plan's `scope.paths` fall
      outside its surfaces; a plan task whose open dependency is neither in the same plan (BF-MUW7DNER6ZD4's rule)
      nor in an earlier stage's plan. The body is free Markdown. docs/PROGRAM.md section 3 holds the worked example (two stages over the
      fixture plans, `plans/fixture-program/PROGRAM.md`), validated by tests/program-check.test.mjs against
      tests/fixtures/project, which gains a second two-unit plan for the second stage.
    check: { command: node --test tests/program-check.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: >-
      chain/program.mjs (`orbit chain program init|status|next|log|rebase|stop`) keeps a program's state in
      `<main checkout>/.orbit/programs/<program-id>/` (CHAIN_PROGRAMS_DIR overrides it), every write under one
      `withLock` on `<state dir>/lock` in a short synchronous section: `program.json` with the validated
      snapshot, `program_sha256`, `grant_sha256`, the program's current `session_id`, the lease (`boundary`), the
      `waiter`, `stopping` and `terminal` (docs/PROGRAM.md section 4; no stored lane limit: it is derived);
      `log.jsonl` written only through `program log` and checked against the program event contract of
      docs/PROGRAM.md section 4.1 (every event that table lists with its fields; the same common fields as the run
      log; the validator gains the field types the table needs, `object`, `uuid`, `enum`, `positive-int`,
      `map(string→int)`, `map(string→string)` and a conditional requirement, as cases of a `typeOk` chain/run.mjs
      can share); `STOP`; and `report-<stage>.md` for the boundary session to write. `init` takes the project lock
      `<programs dir>/lock` and refuses while another program's state dir is not terminal. `stop <program>` writes
      STOP, logs `held` (`program`, `stopping`, `effective: now`), and logs `program-stop` (`operator`) with
      `terminal` only when no member run is live or starting and every `run-started` has its `run-ended`. `next`,
      computed from the snapshot, the program log, the run dirs (readLog, runIsLive, usageTotals and the summaries
      of chain/run.mjs), the supervisors' and agents' pids and the headroom readings (chain/headroom.mjs,
      injectable), applies docs/PROGRAM.md section 5's nineteen rows in that order with the re-plan gating and the
      eligibility predicate of sections 5 and 5.2, writes nothing but `admission` events (`status` writes
      nothing), carries `next_wake` (the earliest outstanding deadline of any kind, whatever row won) on every
      answer, and answers as the table says: `blocked`; `end` (terminal; a complete drain for `stop-file`,
      `budget` on settled spend alone, `wall-clock`; `program-complete`); `wait` with `stopping` while the drain
      waits for live runs or missing `run-ended` lines; `question-timeout` until a `decision` names the question
      (a `late` answer closes nothing); `wait` with `hold_until`, with `held` (a program hold effective now, or a
      hold effective after an earlier stage at `stage-start`), with `pending` (before any start), with `codes`
      (`budget` among them), with `runs` and `check_at`, with `until`, or with `held` lanes; the playbook's
      response for an episode whose response is not yet taken (chain/playbook.mjs, NF-MUW7E4JRXVQT); `replan` with
      `found-work-cap` for an unreconciled discovery, `tasks-left` once every unit is accepted, skipped or
      superseded and a task is neither DONE, routed, skipped, superseded nor transferred, or `run-fault`, each
      through the gates (`cycles-exhausted` on the logical stage's attempt count, failed and overridden attempts
      included; deferral that never blocks execution and is overridden with `no-producer` or `fault`);
      `stage-start` before a stage's first admission; `start` (stage, lane, plan, run id
      `<program>-<stage>-<lane>-<n>`, `first_unit` as the smallest open unit, `forecast_breach`) for the first
      startable lane in index order that admission admits over the occupied lanes and the remaining budget, tried
      before the live-run `wait`; `stage-end` once every unit is accepted, skipped or superseded and no task is
      left. The current stage is the first with no `stage-end`. `status` also reports the dispositions, the
      budget's three figures, the forecast, the holds, `next_wake` and the metrics of section 11. `rebase
      <program> --attempt <uuid>` re-snapshots a changed PROGRAM.md for the stages not yet started and the stages
      inserted with `replaces`, logs `unit-superseded` for the open units they take over and `task-transferred`
      for the tasks accepted units left unfinished, refuses a change to a started stage, an unstarted stage renamed
      without `replaces`, a logical stage at its attempt cap, and a limit widened beyond the recorded grant,
      carries every counter over, logs `replan` with reason `rebase`, `outcome: landed`, `supersedes`,
      `inputs_sha256`, `grant_sha256`, `program_sha256` and the `cycles` it counted, and is a no-op for a file
      already landed. tests/program.test.mjs drives each row, each eligibility clause, `next_wake` and each rebase
      refusal over fixture run dirs with hand-written logs, as docs/PROGRAM.md section 12 lists.
    check: { command: node --test tests/program.test.mjs, expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: >-
      docs/PROGRAM.md is written in the shape of docs/BATCH.md: what a project supplies, vocabulary (program,
      stage, lane, boundary), the program file format, program state, the decision table for `next`, the program
      event contract and the command surface; docs/CONFIG.md names `chain.programs` is not needed (programs live
      under `chain.plans`) and lists the new commands in the chain row; bin/orbit routes `orbit chain program`;
      README.md's BATCH line mentions programs; the new runtime files have rows in tests/fixtures/review-coverage.json
      and docs/REVIEW.md.
    check: { command: "test -f docs/PROGRAM.md && grep -q 'program' bin/orbit && grep -q 'PROGRAM.md' docs/CONFIG.md", expected_exit: 0 }
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

The program layer, agreed in the brainstorm note "batch-planner-needs-IQ" (2026-10-06): not a resident agent and not
a standalone one, but the same shape as a run one level up. A committed program file of stages, each stage one or
more lanes that may run concurrently because their code surfaces do not overlap; a state dir with an event log;
`status` and `next` computed from the run dirs by code; and a brief (NF-MUW7E2Q7RX8Y) a session re-enters at
boundaries. Oversight is code; the model runs only at boundaries. This task is the format, the state and the
computed decisions. It builds nothing that needs a model.

Design decisions carried from the note, to keep:

- Design for parallel lanes partitioned by code surface from day one; ship with one lane. The format allows
  several lanes per stage and the check enforces disjoint surfaces; Orbit's own program grant (EN-MUW7E3Y4R4D2)
  pins `limits.lanes` to 1 until the surface map has proved itself against actual pull-request diffs.
- A stage is the unit of cross-plan dependency: a plan task may depend on a task in an earlier stage's plan or on
  an earlier unit of its own plan (BF-MUW7DNER6ZD4); anything else is a check error, so `next` never has to reason
  about dependencies at fire time.
- Flow control through existing primitives only. `next` says `start` and the brief runs `orbit chain start
  <plan> <run-id> --yes-drops --first-unit N`; stopping a lane is STOP in its run dir; pausing is STOP and a later
  `start --first-unit`. `next` never edits a live run and never touches a plan: a re-plan lands a new PROGRAM.md
  (and new stage plans) through a pull request, then `rebase` re-snapshots the unstarted stages. A started stage is
  frozen, as a run's plan is frozen in `plan_snapshot`.
- Hysteresis is structural: `next` returns `replan` only on the events listed in AC2, never on a schedule, and
  `limits.replan_cycles_per_stage` bounds how often a stage may be rebased before `next` reports `replan` with
  `cycles-exhausted` for the brief to route to the operator.
- Idle cost is zero: nothing polls. The supervisor's end (its brief's section 3) is the boundary; NF-MUW7E2Q7RX8Y
  wires the hand-off from a run's end to `program next`.
- One program per project (the state dir is under the main checkout); several projects run several programs.
- Surfaces are the predictor the note asks for: the planning session predicts them by reading the tasks and the
  code; a later unit of work compares them with each unit's merged diff (`gh pr diff`) and logs the mismatch, so
  the predictor improves. This task only records them and checks disjointness; the comparison belongs with the
  brief.

This task builds to docs/PROGRAM.md, the specification DO-MUW8WRA5FLE3 writes once the four research tasks and the
three prerequisites (BF-MUW7DNER6ZD4, EN-MUW7DO14XE9G, EN-MUW7DON3DVAS) have landed; the spec's sections name what
this task consumes, and where the spec and this body differ the spec wins. Keep Orbit general: nothing here names a project, a plan or an operator; the
example program in the docs uses the fixture project. Reuse chain/run.mjs's readLog, validateEvent pattern and
plugin/lib/state.mjs's locked writes rather than copying them.

Agent decision (2026-10-07, yolo): Keep the pure program reducers and event contract in
`chain/program-model.mjs` and `chain/program-events.mjs`, with filesystem and CLI operations in
`chain/program.mjs`. Why: one decision function can serve status, next, start rechecks and the later dry
runner, with injected observations and no model or filesystem effects. Alternatives: one large driver module.

Agent decision (2026-10-07, yolo): Use a landed adjacent operator grant until EN-MUW7E3Y4R4D2 adds the
project grant resolver; expose an injectable resolver and the playbook's `respond` interface. Unknown
faults use the specification's `playbook-unknown` route until NF-MUW7E4JRXVQT lands. Why: those tasks
depend on this one, and this change must remain usable without inventing their grants or retry policy.
Alternatives: duplicate the downstream tasks in this change, or allow ungranted execution.

Agent decision (2026-10-07, yolo): Record plan hashes in the snapshot, approved grant limits in state,
and observed unit identities on replan events. Why: started plan bodies stay frozen, narrowing a limit
does not erase existing authority, and equal timestamps across independent logs do not lose cooldown
progress. Alternatives: compare front matter only, compare only the latest limits, or rely on timestamps.
