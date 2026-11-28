---
id: BF-MW2VZTLJ070M
title: Take a task's progress in BACKLOG only from worktrees working on it
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A worktree that is not working on a task is no source of that task's progress. Given a snapshot whose observations for one task come from two worktrees not tied to it (neither worktree's task list holds the id, neither branch carries its token), one a `local-deletion` and one a `local-progress` whose criterion marks differ from main's, the live update (the `subscribe` path of ops/backlog_view.mjs) publishes no progress source and no marks for that task; its full view and its preview then show `Acceptance n/m` counted from main's marks, followed at once by the criteria with their text, with no worktree line and no bare criterion id between them. The test 'a worktree not working on a task is not a source of its progress' in tests/ops-backlog.test.mjs passes, and fails on the code before the fix."
    check:
      command: "grep -q 'a worktree not working on a task is not a source of its progress' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: regression-test
    text: "The live update and the live scan (`gatherMarks`) build a task's progress sources by one rule, so the view no longer changes with whichever ran last: from the same snapshot both give the same sources. One tied worktree with local marks is the single source, its marks show and the note reads `progress: from <worktree>`; two tied worktrees with different marks still read `progress: separate observations in 2 worktrees` with each worktree's marks listed. Failure mode: an observation naming a worktree that is absent from the snapshot's worktree list contributes nothing and the update still publishes. The test 'the live update and the live scan agree on a task's progress sources' in tests/ops-backlog.test.mjs passes."
    check:
      command: "grep -q 'the live update and the live scan agree on a task.s progress sources' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: path, ref: lib/backlog-index.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_view.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/ops-backlog.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [ops/backlog_view.mjs, tests/ops-backlog.test.mjs, changelog.d/bf-mw2vztlj070m.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still present. In ops/backlog_view.mjs the live update (`subscribe`, about lines 905-929) makes every observation a
source with no tie rule (913-917), while the live scan (`gatherMarks`, 224-252) applies the tie rule at line 239.
The symbols named below all exist. One thing below is out of date: T-MW1F5PVE5ZHM is DONE, so the counts dated
2026-11-05 no longer describe today's observer, though stale-copy `local-progress` rows are still produced
(lib/backlog-index.mjs, about lines 356-360).

The two paths differ in two more ways than the text below names, and one shared function has to settle both:

- the scan counts a tied worktree with no local change as a source; the update only ever sees observations;
- the scan drops a source that is not fresh; the update ignores the snapshot's source states.

Agent decision (2026-11-27, yolo): the shared function keeps the live scan's rules in both cases. Why: the scan's behaviour is the older one, already covered by tests and by the notes the view prints ("progress: from <worktree>"), and AC2 asks that the view stop changing with whichever path ran last, not that the scan change. Alternatives: adopt the update's behaviour (rejected: it is the path with the bug); settle each case separately (rejected: two rules again).

Each check greps for its named test, then runs the whole file, so the neighbouring tests guard the change; both
fail today. Files this task creates: changelog.d/bf-mw2vztlj070m.md. EN-MWX9MMLK1GIH rewrites the subscriber and
BF-MWEUQWFZFIEG edits the same `subscribe`: no prerequisite among them, but this task is better landed first, so
its tests guard those changes; whichever lands later merges `origin/main` first.

Opening a task in Ops → BACKLOG can show, under `Acceptance 0/5`, a list of worktrees that have nothing to do with the
task, each followed by the bare criterion ids (`· AC1` … `· AC5`), with the task's real criteria and their text pushed
off the screen below. The operator saw it on BF-MVXIJKLGUCDF on 2026-11-05: five worktrees, each labelled
`local-deletion`. All five had branched before that task was minted and never held its file.

Two faults stack up. The first is the index's and is T-MW1F5PVE5ZHM's: `BacklogIndex.reconcile`
(lib/backlog-index.mjs) records `local-deletion` for every landed task a worktree lacks. This task is the second, the
view's:

- The live update, `subscribe` in ops/backlog_view.mjs (the block that sets `live.progressSources` from
  `state.observations`), makes every observation a progress source of its task, whatever worktree it came from. One
  source becomes the task's marks (`live.marks`), which `withMarks` lays over main's; more than one makes `acLines`
  print each worktree and its criterion ids above the criteria.
- The live scan, `gatherMarks` in the same file, builds the same structure by a different rule: only a worktree tied
  to the task (`w.tasks.includes(id)` or `carriesToken(w.branch, taskToken(id))`, the rule `inFlightTag` uses) is a
  source. `live` and `subscribe` each overwrite `live.json`, so the view shows whichever ran last.

Measured on the live snapshot on 2026-11-05 (`orbit backlog-state snapshot --json`; 41 worktrees, 3,206 observations):

- 2,770 observations are `local-deletion` (T-MW1F5PVE5ZHM's fault).
- 434 are `local-progress`, and 427 of those come from a worktree not tied to the task: a stale copy of a task that
  was edited on main after the worktree branched. T-MW1F5PVE5ZHM does not remove these.
- With deletions set aside, 55 tasks still have two or more sources, so they would keep the garbled list (labelled
  `local-progress`) after T-MW1F5PVE5ZHM lands.
- 68 tasks have exactly one source and it is an unrelated worktree; for 56 of them its marks differ from main's, so
  the view shows a stale worktree's marks in place of main's today.

Root-cause hypothesis, to confirm with the regression test before the fix: `subscribe` applies no association rule, so
any worktree whose copy of a task differs from main, or lacks it, counts as work on that task. Expected fix: one
function builds the progress sources for both paths, by `gatherMarks`'s rule. The index's observations are not
changed here.

Tests, next to the view's in tests/ops-backlog.test.mjs: the two named in the criteria, driving the function both
paths share (or `subscribe` itself) with a hand-built snapshot: its `worktrees` (path, branch, tasks), `landed` rows
and `observations`. Run the first against the parent commit once and record that it fails there.

Out of scope, related:

- T-MW1F5PVE5ZHM (TODO): false `local-deletion` rows in the index. Independent of this task; either may land first.
- The index also reports a stale copy as `local-progress` (the 427 rows above), the same "behind the base is not a
  local change" class as T-MW1F5PVE5ZHM. Not fixed here; this task only stops the view reading those rows as
  progress. If it is still unowned when this task is worked, list it as found work.
- BF-MVXIJKLGUCDF (TODO) is only where the fault was seen; nothing in it changes.

Decisions:

- Operator decision (2026-11-05): this mint began as "open up brainstorm sessions to allow web calls, tool use,
  design-map and project-map consultation and more". That failure is already BF-MVXIJKLGUCDF's: "Leave that task
  alone, I will dispatch it now." The mint pivots to the garbled acceptance criteria in the BACKLOG task view.
- Operator decision (2026-11-05): view fix only. The index's stale-copy `local-progress` rows are recorded above as
  related, not added to this task.
