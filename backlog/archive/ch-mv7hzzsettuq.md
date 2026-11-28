---
id: CH-MV7HZZSETTUQ
title: Main CI runs once per merge commit, and a backlog-only push to main runs the lint alone
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: ".github/workflows/test.yml's concurrency group is keyed on the commit when the ref is main (`github.sha`) and on the ref otherwise, so a merge to main never queues behind the previous merge's run and never cancels it, with cancel-in-progress still off for main and merge groups and on for branches; the scope job classifies a push by the first-parent diff from `github.event.before` to the pushed commit, so a push whose changed files all sit under backlog/ runs the lint alone, while an empty diff, an all-zero or empty `before`, a pull request with other files, and every merge group run the matrix. tests/ci-workflow.test.mjs pins the group expression and runs the scope script for a backlog-only push (lint alone), a mixed push, an empty diff and a zero before (matrix), and fails on the parent commit."
    check:
      command: node --test tests/ci-workflow.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/BATCH.md states the CI concurrency budget: the jobs a main run, a branch run and a merge group each take, how many can overlap with one lane and with two, the observers' polling rate (once a minute per lane from the shared GitHub pool `orbit chain headroom` reads) and that a rate-limited or failed reading is unknown and waits rather than concludes; and it says a lint-only run on main is not evidence that the matrix ran on that tip, which the gate's walk-back rule (NF-MV7HZZWWS599) handles. docs/PROGRAM.md's description of the workflow (its account of #55) says the group is per commit on main."
    check:
      command: grep -q 'concurrency budget' docs/BATCH.md && grep -q 'per commit' docs/PROGRAM.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Levers 2 and 3 of the program speed design (the design note of 2026-10-14 and its architect critique, folded in the
same day). In program 2026-10-11-3 a healthy unit spent 11 minutes between launch and unit-start, most of it
waiting for main's CI run on the previous merge; that run had itself waited about 11 of its 22 minutes queued behind
the run before it, because the workflow's concurrency group is keyed on the ref and `cancel-in-progress` is off on
main (CH-MUWD1FBW2C4T, so a boundary merge minutes after a unit's would not cancel the unit's run). Keying the group
on the commit for main keeps every merge's run and lets them overlap. The scope job already runs the lint alone for a
backlog-only pull request; a push to main always ran the matrix, so a boundary merge (task files only) cost the next
unit a full matrix wait. Classifying the push by its first-parent diff (`github.event.before` to `github.sha`, the
pull request's changes exactly for a merge commit) removes that wait; an empty diff or an unknown `before` keeps
the matrix, since an unclassifiable push must not skip it.

The consequence for the green-base gate: a lint-only run on main is green without the matrix having run on that
tip. Until NF-MV7HZZWWS599's walk-back rule lands, the agent brief's gate reads such a run as green, which masks a
red base only when the previous main run was red and a backlog-only merge followed it; both land in the same
session, and no program is live between them.

Agent decision (2026-10-14, yolo): a per-commit group on main rather than a per-ref group with cancel-in-progress on. Why: the next unit's gate reads the run on the merge commit, so every merge must keep its own run; overlapping runs cost runner minutes, not correctness. Alternatives: cancel the older run (rejected: BF-MV3V41DJK1ZV, a cancelled run leaves the gate without a verdict); a paths filter on the workflow (rejected: a skipped workflow leaves a required check pending, the reason the jobs gate themselves).
