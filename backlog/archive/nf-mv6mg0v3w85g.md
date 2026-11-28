---
id: NF-MV6MG0V3W85G
title: Hand over once the unit's pull request is queued, so the lane runs the next unit through the landing wait
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A member run's agent may log `unit-end` with `pr` and `merge_sha: null` once its pull request is queued (auto-merge enabled on a base with required checks, or checks green and the merge requested), carrying the pull request's changed files (`gh pr diff <pr> --name-only`) in a new `unit-end` field named in the contract (chain/run.mjs:101-103, docs/BATCH.md's event table), then hand over. `orbit chain run next` launches the successor on the current base when the successor's planned paths (the plan unit's `scope.paths`, else the lane's surfaces) do not overlap those files by the surfaces overlap rule (docs/PROGRAM.md, Surfaces; `containedPath` in plugin/lib/config.mjs), and answers `wait` naming the queued pull request and the overlapping path when they do, until the run log records the merge or the program log records `unit-accepted`. A successor whose task `depends_on` a task the queued unit closed waits the same way. A logged ejection of the queued pull request (the event the supervisor logs from `gh pr view <pr> --json state,mergeCommit,autoMergeRequest,mergeStateStatus`, named in the contract) makes `next` answer `recover` for the earlier unit with the ejection reason, before any further successor. Named tests in tests/run.test.mjs over fixture run logs: 'two independent units: the second launches while the first pull request is queued', 'an overlapping successor waits for the queued pull request', 'a dependent successor waits for the queued pull request', 'a queue ejection recovers the earlier unit before any successor'. Each fails on the parent commit."
    check:
      command: node --test tests/run.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The briefs and the yolo rules say the new path. chain/briefs/AGENT.md section 3 step 6 lets a `coordinator` agent hand over once its pull request is queued, keeping the MERGED wait for a base without required checks and for a successor that overlaps; step 7 logs `unit-end` with `pr`, `merge_sha: null` and the changed files; section 2 step 1's rule that one open pull request from an earlier unit is yours to finish first is narrowed to a pull request that is not queued. chain/briefs/SUPERVISOR.md's loop checks each queued pull request's state once per round and logs its landing (with the merge commit) or its ejection. plugin/lib/autonomy.mjs rule 4's BATCH-unit clause says the same as the agent brief. tests/batch-briefs.test.mjs and tests/operator-docs.test.mjs (its MERGED pin and watch pin) are updated with them, and a named test 'a queued pull request lets the unit hand over' pins the agent and supervisor lines."
    check:
      command: node --test tests/batch-briefs.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md documents the overlap rule for a queued pull request in section 5.1 (the member run's gate), adds the new `unit-end` field and the ejection event to section 4.2, and says that acceptance moves to the boundary: `unit-accepted` (chain/program-model.mjs, `laneState`; decision row 9) is the normal acceptance of a pipelined unit, gains an optional `ci_attempts` (chain/program-events.mjs), and `actualsOf` (ops/backlog_cli.mjs) reads `ci_attempts` from it when `unit-end` has none, pinned in the test that covers `actualsOf` (tests/program.test.mjs, 'unit acceptance fills a closed task's actuals'). docs/BATCH.md's event table carries the new field and event."
    check:
      command: grep -qiE 'queued pull request' docs/PROGRAM.md && grep -qiE 'eject' docs/PROGRAM.md && grep -qiE 'queued|eject' docs/BATCH.md
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes, tests/program-spec.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "On the ejection event for a queued pull request, `orbit chain run next` revalidates every started successor's planned paths against the pull request's file list at its new head (`gh pr diff <pr> --name-only` read again through the runner, never the list cached at launch), answers `wait` naming the successor and the overlapping path for a successor that now overlaps (held, never killed) until the run log records the pull request's merge or the program log records `unit-accepted`, and logs `successor-held` with the unit, the pull request and the path; a successor that still does not overlap continues. A named test in tests/run.test.mjs, 'an ejection that widens the queued pull request holds a successor that now overlaps', starts the successor on a non-overlapping file list, ejects with a list that adds a file the successor's scope contains, and fails on the parent commit."
    check:
      command: node --test tests/run.test.mjs
      expected_exit: 0
actuals: { run: 2026-10-15-1-pipeline-0-1, unit: 3, model: gpt-6.1-sol, pr: 368, cycle_minutes: 88, ci_attempts: 1, first_pass: true }
---

Item 12 of the operator's list from the adopting project's unattended programs (2026-10-12 and 13).
chain/briefs/AGENT.md section 3 step 6 makes a `coordinator` unit wait for its pull request to reach MERGED
(watch the checks, merge or queue with `--auto`, poll `gh pr view <pr> --json state,mergeCommit`) before step 7
logs `unit-end` and section 5 hands over. `orbit chain run next` (chain/run.mjs:542-551) launches the successor
only after the agent's process has exited (`isAlive` on the last launch returns `wait` with `quiescing`), so with
one lane the lane is idle for the whole CI-plus-merge-queue wait: about 35 minutes per unit in the adopting
project on 2026-10-13, against about 35 minutes of agent work, so unit throughput halves.

Expected, in the operator's words. Once the pull request is enqueued (or its checks are green and it is queued),
the agent may log `unit-end` with `pr` and no `merge_sha` and hand over; the supervisor launches the next unit on
the current base; the program's boundary already records `unit-accepted` with the merge SHA when the queue lands
it (chain/program-runtime.mjs; chain/program-model.mjs:126 treats `unit-accepted` as acceptance), so acceptance
moves to the boundary. Rules to design: the next unit starts only when its planned surfaces do not overlap the
queued pull request's files (else wait as today); a pull request ejected from the queue turns the earlier unit
into a `recover` for the lane with the ejection reason, before any further successor; a unit that depends on the
earlier unit's task (`depends_on`) still waits. Document the overlap rule in docs/PROGRAM.md and pin it with a
test that a run with two independent units overlaps the first unit's landing with the second's `unit-start`.

The code as it is, for the design. `unit-end` requires `merge_sha` string or null (chain/run.mjs:101-103;
docs/BATCH.md:447), and null today means `authorisation.merge: none` (AGENT.md step 6; docs/PROGRAM.md:262-263:
"a unit can be executed and not yet integrated"). The program model already carries the pipelined state:
`laneState` (chain/program-model.mjs:118-131) calls a unit with `unit-end` and no `merge_sha` "executed",
accepts it on a later `unit-accepted` (:126), and lists it in `pending`, which row 9 of the decision table turns
into `wait {pending}` for the boundary session (:376-377; docs/PROGRAM.md:622), which confirms each merge with
`gh pr view <pr> --json state,mergeCommit,statusCheckRollup` and logs `unit-accepted` (chain/briefs/PROGRAM.md:103-104;
docs/PROGRAM.md:1152-1155). `unit-accepted` is specified at chain/program-events.mjs:13 (`run_id`, `unit`, `pr`,
`merge_sha`, `ci`); its only writer in code is the dry run (chain/program.mjs:450), the boundary session logs it
by the brief. Lane eligibility clause 3 (docs/PROGRAM.md:731-733) refuses a new run while a unit is executed and
not accepted; that stays, it is about starting a run, not a successor inside a live run. `next` decides from the
logs alone (docs/PROGRAM.md:720-722), so a pull request's queue state must enter the run log as events; once the
agent has handed over, the supervisor's loop (chain/briefs/SUPERVISOR.md:47-50, `next --wait`) is the only live
session that can observe it. `recover` today is the crash path: one recovery per unit, launched from the unit's
handover (chain/run.mjs:552-556). The surfaces overlap rule is text over canonical paths (docs/PROGRAM.md:437-439)
with `containedPath` (plugin/lib/config.mjs) as the containment check; compare the queued pull request's files
against the successor's planned paths only (`scope.paths`, docs/PROGRAM.md:439-441), not the lane's whole surface
list, so the close-out files every unit touches (the backlog archive; EN-MV5XYOVRE0ZZ's shared class) do not
block every successor: the merge queue serialises those. `actualsOf` (ops/backlog_cli.mjs:472-479) reads
`ci_attempts` from `unit-end` only and `first_pass` from `unit-accepted.ci`; a pipelined unit's `unit-end` cannot
know its attempts, so `unit-accepted` should carry them.

Surfaces: chain/run.mjs (`next`, `boundary`, the event contract at :101-110), chain/briefs/AGENT.md,
chain/briefs/SUPERVISOR.md, plugin/lib/autonomy.mjs:76, chain/program-events.mjs, ops/backlog_cli.mjs,
docs/PROGRAM.md, docs/BATCH.md, tests/run.test.mjs, tests/batch-briefs.test.mjs, tests/operator-docs.test.mjs,
tests/program.test.mjs. Adjacent, not prerequisites: BF-MV552KQA5NE6 (a Codex unit's same-unit recovery handover
while its pull request waits for CI) and BF-MV5ILF35PXD3 (a test-failure retry with the unit's own pull request
open) both touch the open-pull-request claims this change relaxes; keep their behaviour or say why not.

Operator decision (2026-10-13): one task, not split into the overlap gate and the ejection recover; the rules
hold together, since a successor started without the ejection rule builds on a pull request that may never land.
Operator decision (2026-10-13): minted beside BF-MV6M3S1L7B6R (item 11) in the same pull request.

AC5 (added 2026-10-14) comes from the architect critique of the program speed design (finding 3, atomic
observation): a queued pull request's files can change after a successor started, when ejection recovery pushes a
fix, so the independence check made at launch is not the independence that holds at landing. The rule revalidates
at the ejection event and holds, never kills, a successor that now overlaps.

Agent decision (2026-10-14, yolo): a successor that overlaps after an ejection is held until the pull request lands, not killed and not allowed to continue. Why: its work is sound on the base it started from and only its landing order is at stake; a hold costs the wait, a kill costs the unit. Alternatives: kill and relaunch the successor (rejected: wasted work for a case the hold resolves); let it continue and resolve conflicts at its own merge (rejected: the conflict would land on the lane's second pull request with no rule for which wins).
Agent decision (2026-10-13, yolo): kind feature at 5 points: a new unit-end field, a new ejection event, a gate rule in chain/run.mjs, two briefs, the yolo rule text, two docs and four named tests. Why: the operator's three rules need the run log to carry the queue state and the gate to read it, which is new behaviour with a contract change, not a brief edit. Alternatives: a brief-only change that lets the agent hand over after gh pr merge --auto with no gate (rejected: a successor that overlaps the queued files races the queue, and an ejected pull request would be found only at the boundary); a program-level gate in program next (rejected: successors inside a live run are launched by the supervisor's run next, not by the program, so the program could not hold them)

Agent decision (2026-10-15, yolo): represent queued execution with optional queued_files and observe PR state through a supervisor queue-check command; a held successor saves a same-unit handover and exits cooperatively so the lane can recover the earlier PR. Why: existing unit-end and unit-accepted already separate execution from integration, and cooperative handover preserves one live worker and the successor worktree. Alternatives: launch recovery beside a held live worker (rejected: breaks the one-worker lane rule); kill and restart the successor (rejected: discards work contrary to AC5).

Verification note (2026-10-15): an earlier concurrent full-suite run hit the known real-fzf BACKLOG viewer PTY flake in tests/ops-ui.test.mjs (T-MV73DGN4B35J), which this unit does not change. The exact case passed in isolation with node --test --test-name-pattern='real fzf o leaves the BACKLOG view alive' tests/ops-ui.test.mjs (1/1); the program boundary ruling permits CI to decide with one rerun of a failed job on this known flake.
