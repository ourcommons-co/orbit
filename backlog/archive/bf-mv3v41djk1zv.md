---
id: BF-MV3V41DJK1ZV
title: A merge to main cancels the previous merge's CI run, so the next unit's green-base gate fails
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: ".github/workflows/test.yml cancels an in-progress run only on a ref that is neither main nor a merge group (`cancel-in-progress` is `github.event_name != 'merge_group' && github.ref != 'refs/heads/main'`), so every merge commit on main keeps its own completed run; tests/ci-workflow.test.mjs pins it."
    check:
      command: "node --test tests/ci-workflow.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "chain/briefs/AGENT.md's green-base gate says a cancelled run is neither green nor red: fetch again and check the new tip if it moved, else treat the cancelled run as still going (re-run it when nothing newer is queued); a brief test pins the wording."
    check:
      command: "node --test tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Seen 2026-10-11 in program 2026-10-11-3, run 2026-10-11-3-tooling-0-2: unit 1's pull request #175 merged at
13:22Z as f5e6c9a and its push run started; the program's boundary pull request #176 merged at 13:28Z as c674435,
and the workflow's `cancel-in-progress` (group `<workflow>-<ref>`, true for every event but a merge group) cancelled
f5e6c9a's run on ubuntu-latest. Unit 2's agent then applied chain/briefs/AGENT.md's gate ("the base branch must be
green") to its fetched tip f5e6c9a, found the cancelled run, and stopped with `base-red: green base not established
on f5e6c9a`; the supervisor ended the run and the program went to a 30-minute `base-red` retry. Under a program
every unit is followed by a boundary pull request within minutes, so this would recur at every unit.

Two layers: the workflow must not cancel a merge commit's run on main (each merge keeps its own completed run, as
a merge queue already does), and the brief must say what a cancelled run means, since one can still happen (a
manual cancel, a runner outage): it is not a verdict, so fetch again and check the moved tip, or wait for a re-run.
