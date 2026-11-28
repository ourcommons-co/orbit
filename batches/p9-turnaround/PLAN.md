---
plan_version: 1
batch: p9-turnaround
title: "Unit turnaround: the turnaround reading, the close-out in one shell, the unit start in one shell, the 30-second merge poll, then the boundary inside the launch"
engine:
  provider: codex
  model: "gpt-6.1-sol"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p9-turnaround/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p9-turnaround-unit-{unit}"
  branch: "feat/p9-turnaround-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 10
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 60
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: turnaround-reading
    title: "The turnaround reading: chain/turnaround.mjs, its test, the baseline fixture and the report line"
    scope:
      tasks: [EN-MVHE446NTQ2U]
    acceptance:
      - "Every acceptance criterion of EN-MVHE446NTQ2U holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVHE446NTQ2U is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-1 (batches/2026-10-21-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The pull request body says whether `node chain/turnaround.mjs 2026-10-20-2-ci-levers-0-1` reproduced the committed baseline fixture from the run root's own logs, and if not, why. The fixture's values are the task's table."
      - "`orbit chain program report` and `program status` are unchanged: the reading is a script the stage-end session runs by path from its worktree, so it reads within this stage; the chain/briefs/PROGRAM.md line is read by the next program's boundary sessions."
      - "The new runtime file has its docs/REVIEW.md inventory row and its tests/fixtures/review-coverage.json entry, so `orbit test affected` selects tests/turnaround.test.mjs for it."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/turnaround.test.mjs tests/program-brief.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: close-out-one-shell
    title: "Agent brief: draft the handover during the CI wait and close the unit out in one shell after the merge"
    scope:
      tasks: [CH-MVHE44B5PLFQ]
    acceptance:
      - "Every acceptance criterion of CH-MVHE44B5PLFQ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "CH-MVHE44B5PLFQ is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-1 (batches/2026-10-21-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "This unit's own close-out follows the agent brief as it read it at launch, the old order: its cycle is the last on the old close-out, and units 3 to 5 are the first on the new one. The brief change keeps every command tests/batch-briefs.test.mjs pins, keeps the boundary decision (`context-pct`, `boundary --pct`) between `unit-end` and the handover so `continue` and `stop` still reach a Claude agent and a last unit, and the queued-handover and Codex cap paths keep their own order."
      - "Only chain/briefs/AGENT.md and tests/batch-briefs.test.mjs change (the backlog and cursor aside): nothing under chain/ but the brief, so the installed copy's runtime is untouched."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/batch-briefs.test.mjs tests/yolo-briefs.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: unit-start-one-shell
    title: "Agent brief: start a unit in one shell after the ack, from the gate to unit-start"
    scope:
      tasks: [CH-MVHE44FJD8NV]
    acceptance:
      - "Every acceptance criterion of CH-MVHE44FJD8NV holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "CH-MVHE44FJD8NV is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-1 (batches/2026-10-21-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "Every rule of AGENT.md section 2 steps 1 to 3 still holds as written (the gate's directives read before the unit starts, dropped tasks named in the cursor, the readiness command on the built-in backlog, a resumed successor's worktree reused); the one shell orders the commands, it removes none, and it reads the gate's JSON answer (`stop`, `wait`, `pending`, `red` are successes, not failures) before it creates a worktree or logs `unit-start`. Units 4 and 5 are the first on the new start; this unit's own start was on the old one."
      - "Only chain/briefs/AGENT.md and tests/batch-briefs.test.mjs change (the backlog and cursor aside): nothing under chain/ but the brief."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/batch-briefs.test.mjs tests/yolo-briefs.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: merge-poll-30s
    title: "Agent brief: a member unit polls its pull request's merge state every 30 seconds"
    scope:
      tasks: [CH-MVHE44JZ54HR]
    acceptance:
      - "Every acceptance criterion of CH-MVHE44JZ54HR holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "CH-MVHE44JZ54HR is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-1 (batches/2026-10-21-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The `gh pr checks <pr> --watch --interval 60 --fail-fast` line and its once-a-minute reason stay in the agent brief for standalone runs and bases without required checks, so the planning and mint briefs' pinned interval is untouched; the 30-second poll is the member exception, with the pool arithmetic on the GraphQL pool (`gh api rate_limit`, `.resources.graphql`), its 500-point floor and the wait for the pool's reset on a rate-limit error beside it. Unit 5 is the first on the new poll."
      - "Only chain/briefs/AGENT.md and tests/batch-briefs.test.mjs change (the backlog and cursor aside): nothing under chain/ but the brief."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/batch-briefs.test.mjs tests/yolo-briefs.test.mjs"
      - "node ops/backlog_cli.mjs lint"
  - id: boundary-in-launch
    title: "The launch of a member run's successor performs the program boundary for the ended unit itself"
    scope:
      tasks: [EN-MVHE44OFXYJS]
    acceptance:
      - "Every acceptance criterion of EN-MVHE44OFXYJS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "EN-MVHE44OFXYJS is closed in the unit's pull request."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-21-1 (batches/2026-10-21-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The launch still refuses on STOP (exit 3) and on a HOLD (exit 4), still logs `agent-launched` before releasing the agent, and never starts while the ended agent's pid is alive: `next` answers `wait` until it is gone. A supervisor on the old brief that runs the boundary first gets a no-op second call."
      - "The pull request body says that this change runs from the installed copy and is observed by the next program after the operator's `orbit update`, not by this stage: the stage report reads this unit's own cycle on the old launch."
      - "`.github/**` and tests/helpers/ci-shard.mjs are untouched; a change there would show as `surface-check.outside`."
    checks:
      - "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/batch-briefs.test.mjs tests/run.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p9-turnaround

The one stage of program 2026-10-21-1 (batches/2026-10-21-1/PROGRAM.md), planned by RS-MVHCE7UMTBQU. Five units,
one task each, on Codex `gpt-6.1-sol` with `agent_minutes` 60, one after another, the same engine and limits as
program 2026-10-20-2 so the turnaround reading compares like with like. No unit runs the local full suite
(EN-MV9GSKJYWB8L): each runs `orbit test affected` and the listed files, the plan's checks below and its task's
non-suite checks; the pull request's `ci-ok` run on the final head is its suite-green evidence. The checks add
tests/batch-briefs.test.mjs to the fast guards, since three units edit the agent brief and the fifth the supervisor
brief, and tests/turnaround.test.mjs and tests/run.test.mjs for the two code units. Handover stays at 60%, the
standing grant's cap.

**Order**, by what each change reaches during the stage (PROGRAM.md, "What each unit reaches"):

1. EN-MVHE446NTQ2U, the turnaround reading. First, so its fixture is the baseline every later cycle is read
   against, and so the stage-end session can run it by path from its worktree after merging the base.
2. CH-MVHE44B5PLFQ, the close-out in one shell with the handover drafted during the CI wait: the largest brief
   saving (phase A's close-out turns and phase B's handover turns). Read by units 3 to 5.
3. CH-MVHE44FJD8NV, the unit start in one shell (phase D's turns). Read by units 4 and 5.
4. CH-MVHE44JZ54HR, the 30-second merge poll (phase A's poll latency), the smallest brief change. Read by unit 5.
5. EN-MVHE44OFXYJS, the boundary inside the launch (phase B's supervisor turn): chain code, observed by the next
   program after `orbit update`. Last, because nothing in this stage can observe it, and BACKLOG-UNIT.md's trap
   puts a change to the run's own tooling last.

**Strictly one unit at a time.** No unit has `scope.paths`, so the queued-handover gate falls back to the lane's
surfaces, and every pull request touches `backlog/` (shared) and the brief or chain files inside them: each
successor waits for its predecessor's merge. Units 2 to 4 edit the same file (chain/briefs/AGENT.md) and the same
test; a second unit in flight would conflict and confound the reading.

**Attribution is per phase, not per transition.** A brief change lands when the unit's pull request merges; the
next launch fast-forwards the main checkout and the next agent reads the new brief. A transition row from unit n
to unit n+1 mixes two agents: phases A and the agent's part of B are unit n's close-out, on the brief n read at its
launch; phases C and D are unit n+1's start, on the brief n+1 read. So unit 2's close-out is first seen in phase
A and B of the transitions 3 to 4 and 4 to 5 and in unit 5's last row; unit 3's start in phase D of 3 to 4 and
4 to 5; unit 4's poll in phase A of unit 5's last row only, which has no successor and so no C or D. The report
reads every phase as one observation against the baseline's phase mean, never as a measured effect.

**What each unit records.** Its pull request body's "CI attempts" list (the first attempt's `ci-ok` run id and
every later publication by cause). The turnaround phases come from the run log, the program log and GitHub,
gathered by the stage-end session with unit 1's command, so no unit spends time or a commit on them. Unit 1 also
says whether its command reproduced the baseline; unit 5 says its change is observed by the next program.

**Known flakes on CI** (standing decision 1). If a unit's CI attempt fails only on BF-MVFC51PRDC2J's or
BF-MVHBIAXJUL0X's recorded assertion, and the unit's diff leaves that file alone, the agent reruns the failed jobs
once (`gh run rerun <run> --failed`), lists the rerun under "CI attempts" as a flaky retry, and writes the run, the
job and the path the assertion printed in the pull request body. The stage-end session appends those notes to the
task in its own pull request, so the note costs no publication in the unit's. The rerun is not one of the two CI
fix rounds, since no code changed. Any other red, on CI or in a targeted test, follows the agent brief.
