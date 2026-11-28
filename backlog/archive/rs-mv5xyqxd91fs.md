---
id: RS-MV5XYQXD91FS
title: Should program wake reinstall the waiter instead of launching a boundary session while the run is live
type: RS
status: WONTFIX
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "docs/research/program-wake-live-run.md answers whether an operator `program wake` on a program whose member run is live and whose waiter has died should reinstall the waiter rather than launch a boundary session. Sections: Question, Code as it is (`wakeProgram` chain/program-runtime.mjs:370-389, `boundaryProgram` :255-321, `needsSession` :148-154, decision row 9 `wait {pending}` chain/program-model.mjs:376-377), Evidence (the adopting project's program log: the wake, the `boundary-launched` that followed, the `boundary_usd` it spent and what the session did before the run ended), Options (reinstall the waiter when a run is live and the pending review can wait for `run-ended`; keep the mid-run review as docs/PROGRAM.md:318-319 intends; a `--now` flag for the operator who wants the review), Recommendation, and Follow-up. Every claim about the code names a file and line."
    check:
      command: "f=docs/research/program-wake-live-run.md; test -f $f && for s in Question 'Code as it is' Evidence Options Recommendation Follow-up; do grep -q \"^## $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
  - id: AC3
    done: true
    text: "Review item: if the recommendation is to change `wake`, the fix lands in this task with a named test 'operator wake on a live run with a dead waiter reinstalls the waiter' in tests/program.test.mjs (the existing 'launches review even during wait' at tests/program.test.mjs:1357-1375 pins the waiter path's behaviour and is kept or revised with a reason) and docs/PROGRAM.md:1639's row for `wake` says what it does on a live run; if not, Follow-up says what would change the answer. The substance is reviewed in the pull request, not proven by the check."
    check:
      command: grep -q '^## Follow-up' docs/research/program-wake-live-run.md
      expected_exit: 0
---

Found in the adopting project's first large unattended program (71 units, 11 stages, run on 2026-10-12 and 13).
A member run was live but the program's waiter had died. The operator ran `orbit chain program wake <program>`
expecting the waiter back; the program launched a boundary session at once instead, spending boundary budget
before the run had ended.

The code as it is. Operator `wake` (`wakeProgram`, chain/program-runtime.mjs:370-389, with no `--fire`) skips
the sleep, and under the lock returns `stale` if terminal, logs `released` with `--release`, clears
`worktree_wait` (:384), sets `waiter = null` and bumps the generation without checking whether the old waiter is
alive (:385), then calls `boundaryProgram(id, { recheck: false })` (:388). From there the operator's path and the
waiter's are one. `boundaryProgram` (:255-321) runs `reconcileRuns` (:259; a live supervisor gets no `run-ended`,
:74), `computeNext` (:260), and then branches on `needsSession` (:148-154): false, and it installs a waiter from
`next_wake` and returns (:265-268); true, and it launches a headless `claude -p` on the program brief with
`--max-budget-usd` of `min(limits.boundary_usd, remaining)` plus any resumed transcript's cost (:269-316),
logging `boundary-launched`. `needsSession` is true when `decision.pending` is non-empty, a `boundary-pending`
lacks `boundary-considered`, any `run-ended` lacks a `surface-check`, or the action is anything but `wait`. With
a live run the table's answer is `wait {runs, check_at}` (chain/program-model.mjs:399-400), but row 9's `wait
{pending}` (:376-377, a `unit-end` with no `merge_sha` and no `unit-accepted`) comes first and is routine
mid-run, so wake on a live run launches the integration review. tests/program.test.mjs:1357-1375 ("launches
review even during wait") pins that for `boundaryProgram`, and docs/PROGRAM.md:318-319 states the intent:
"Pending integration and unit reviews need a session even when the decision table's action is `wait`". Nothing
in the docs (docs/PROGRAM.md:1232-1235, :1244-1245, :1639) makes wake depend on whether a run is live, and no
test covers operator wake with a live run and a dead waiter.

So the behaviour fits the review rule rather than a liveness misjudgement, and the question is a design one: is
a mid-run integration review worth a boundary session while units are still landing, or should the operator's
wake, when a run is live, restore the waiter and leave the review to the run's end? The research reads the
adopting project's log for what the launched session did with its budget and recommends. If the answer is to
change wake, the fix is in scope.

Agent decision (2026-10-13, yolo): mint as research with the fix in scope, rather than a bugfix. Why: the code does what docs/PROGRAM.md:318-319 says it should, so the question is whether that intent holds for an operator wake, and the answer needs the log. Alternatives: a bugfix that makes wake always reinstall the waiter on a live run (rejected: it would silently drop the mid-run review the spec asks for); a docs-only task saying wake may launch a session (rejected: it leaves the budget surprise in place).

Investigation (2026-10-15, unit 5): current-base code analysis and the three options are recorded in
`docs/research/program-wake-live-run.md`. The required incident records are unavailable locally: the adopting
project's program records end on October 8, before the reported October 12–13 run. Actual session cost and
pre-run-end work remain unknown. AC1 is unmet and unmarked; this task stays open for the incident evidence.

Agent decision (2026-10-15, yolo): preserve wake behavior provisionally and route the missing incident evidence as ops. Why: the existing review predicate covers discoveries and routing that a live successor may need, while no available incident log establishes a dispensable review or its cost. Alternatives: a live-run waiter-only bypass (rejected: liveness does not establish that pending review can wait); close as no change needed from code alone (rejected: AC1 expressly requires incident cost and session work, which are unknown).

Operator decision (2026-10-29, at plan review): the incident records exist on the operator's machine, outside any
repository: four session logs from the adopting project's 2026-10-12 program (starts at 05:17, 06:28, 08:19 and
09:33 UTC). The operator passes their absolute paths in the dispatch note; the agent reads them read-only, quotes
no project name, person or home path in the report, and closes AC1 on their evidence (the wake, the
`boundary-launched` that followed, what the session did and spent before `run-ended`). Why: the route's premise,
that the records are absent from this machine, no longer holds. Alternatives: close on the provisional
recommendation (rejected: the logs are at hand); WONTFIX (rejected: same).

Investigation (2026-10-30, headless): all four supplied files were read in full, read-only. Their 5,344 JSON
records all identify Renovate; none contains program wake, boundary-launched, boundary-ended, run-ended,
boundary_usd, waiter or supervisor-start. The duplicate of the first file is byte-for-byte identical. The
anonymised inventory, record timestamps and updated source references are in
`docs/research/program-wake-live-run.md`. The files exist, but are dependency-update logs rather than the
matching Orbit incident records. Actual boundary spend and pre-run-end work remain unknown; AC1 is unmet
and unmarked. The task stays open, routed ops for the matching evidence, with no runtime change.

Agent decision (2026-10-30, yolo): retain wake behavior provisionally and publish the supplied-log mismatch with an ops evidence route. Why: every supplied record is from Renovate, so neither actual boundary spend nor the value of its pre-run-end work can be established; current code already defers found-only review while preserving other successor reviews. Alternatives: close AC1 from the supplied filenames or heading check (rejected: neither establishes the required incident facts); add a live-run waiter-only bypass now (rejected: the unrelated records do not justify delaying pending integration, routing or minting reviews).

Correction (2026-10-30): the operator decision of 2026-10-29 above is wrong in its premise. The four files it named
("the adopting project's 2026-10-12 program session logs") were chosen by the supervising session from their file
names without being opened; they hold 5,344 Renovate JSON records and no program wake, boundary-launched,
boundary-ended or run-ended evidence (the unit that read them routed the task back, #918). The incident records AC1
asks for are not on this machine.

Operator decision (2026-10-30, at Juncture 3): close on the provisional recommendation. Wake behaviour stays as it
is (docs/research/program-wake-live-run.md, Recommendation), AC1's incident evidence is not available and will not
be sought further, so the task closes WONTFIX with AC1 unmarked; reopen it if an operator wake on a live run again
launches a boundary session whose cost matters. Why: two attempts found no records, and the code analysis already
supports leaving wake unchanged. Alternatives: keep it open for logs that may not exist (rejected: an open row with
no path to its evidence); change wake without the evidence (rejected: the research found no case for it).
