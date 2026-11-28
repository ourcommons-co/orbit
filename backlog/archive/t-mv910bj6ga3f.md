---
id: T-MV910BJ6GA3F
title: Run orbit update once stage survive of program 2026-10-15-1 lands, then release the program hold that waits for it
type: T
status: DONE
owner: operator
stream: needs_operator
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria: []
route: { class: ops, detail: "Operator update point for program 2026-10-15-1: run orbit update on each machine once stage survive has landed, then orbit chain program wake 2026-10-15-1 --release c5cde4d3-370a-4194-85ea-74d5af2e95d4. The program hold of that id, effective after stage survive, waits for it." }
---

Program 2026-10-15-1 (batches/2026-10-15-1/PROGRAM.md) runs from the installed copy, so the fixes its stage
`survive` lands (the headless supervisor and boundary briefs, `program stop` on a dead lease) reach the later
stages only after `orbit update`, which only the operator runs. The operator asked on 2026-10-15 for this break
to be hardwired, so the program log carries a `held` event, id c5cde4d3-370a-4194-85ea-74d5af2e95d4, scope
`program`, reason `route`, effective after stage `survive`, naming this task: `program next` answers `wait` with
that hold instead of `stage-start` for stage `pipeline` until a `released` names it (docs/PROGRAM.md, decision row
10). Nothing in stage `survive` is held; its lane runs to its end.

## Steps for the operator

1. Wait for stage `survive` to end: `batches/2026-10-15-1/report-survive.md` lands, and Ops → PROGRAMS (or
   `orbit chain program status 2026-10-15-1`) shows the program held with no `next_wake`.
2. On each machine, `orbit update` from the installed copy (AGENTS.md, Making a change, step 6). The shell layer
   changes at once; the next headless supervisor and boundary session are new processes, so they read the new
   briefs. Done when `orbit update --check` exits 0 (it exits 2 while it still has a `would` row).
3. `orbit chain program wake 2026-10-15-1 --release c5cde4d3-370a-4194-85ea-74d5af2e95d4`. The wake logs
   `released`, re-enters the program and starts stage `pipeline`. Done when
   `grep '"event":"released"' <main checkout>/.orbit/programs/2026-10-15-1/log.jsonl | grep -q c5cde4d3-370a-4194-85ea-74d5af2e95d4`
   succeeds and `orbit chain program status 2026-10-15-1` shows stage `pipeline` started.
4. Do not run `orbit update` while stage `pipeline` is in flight: pipelining changes the run loop under it. The
   next update point is after the program ends.

Then close this task (`node ops/backlog_cli.mjs done T-MV910BJ6GA3F`) through a backlog-only pull request.

## Decisions

Agent decision (2026-10-15, yolo): the break is a program `held` with reason `route` and this operator task, released by `wake --release`, rather than any other stop. Why: that is the documented pattern for an operator step a program waits on (docs/PROGRAM.md section 8.2: the operator re-enters a held program after clearing a routed task with `wake --release`), it holds only the stage after `survive`, and it spends no boundary budget while waiting. Alternatives: reason `forecast` (rejected: it would misname the cause and the stage-end report would read it as an appetite breach); `orbit chain program stop` at stage end and a new program for the rest (rejected: stop is terminal, so stages pipeline and accept-widen would need re-planning and a fresh program id).

Agent decision (2026-10-15, yolo): an operator task with its steps and verification commands in the body and no acceptance criteria. Why: the backlog lint requires a kind once a task carries criteria, and the six kinds (bugfix, docs, feature, hook, ops-view, refactor) are templates for agent-executed work; an operator's machine step fits none, and forcing one would promise tags its checks cannot cover. Alternatives: kind `docs` with the two checks as criteria (rejected: the docs template's required tags name documentation files, not an update run); kind `hook` (rejected: nothing here is a hook, and the lint would hold the task to that template).
