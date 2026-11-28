---
id: DO-MVI04PKUHINR
title: The planning brief cuts a two-lane stage from the dependency graph, with a pair-merge rehearsal and named review owners
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "chain/briefs/PROGRAM.md's 'Planning stages' gives the procedure for a two-lane stage: build the module import graph over the member tasks' named files, take `backlog_cli.mjs map --json` edges, assign each task to the lane that owns its hub files, keep renames and deletes in one lane or serialised, record the two surface lists, and before landing run a pair-merge rehearsal (two scratch branches from the base, one representative edit per lane, `git merge` with no conflict) and record it in PROGRAM.md. tests/program-brief.test.mjs pins it."
    check:
      command: "grep -q 'pair-merge rehearsal' chain/briefs/PROGRAM.md && node --test tests/program-brief.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/PROGRAM.md section 3's surfaces text says that `shared` only exempts a surface from the lane-overlap check and serialises nothing, so `shared` holds the backlog and re-pinned anchors, and a fixture or doc two lanes might both edit belongs to one lane, which owns it; the check pairs the claim with the checker's overlap refusal."
    check:
      command: "grep -q 'serialises nothing' docs/PROGRAM.md && grep -q 'overlaps shared surface' chain/program-check.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "Review item: the brief names the two owners of the cut's judgment, the planning session's Socrates critique before the program lands and the stage-end report, which judges a two-lane stage on per-lane conflicts, surface mismatches and the `clean` flag. The grep proves the sentence exists; its substance is reviewed in the pull request."
    check:
      command: "grep -q 'Socrates critique and the stage-end report' chain/briefs/PROGRAM.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-throughput-0-1, unit: 3, model: "claude-fable-5-1[1m]", pr: 546, cost_usd: 13.56, cycle_minutes: 36, ci_attempts: 2, first_pass: false }
---

Change 5 of docs/plans/program-throughput/PLAN.md, its step 4. Must land before EN-MVI04POXB495 raises the grant's
lane ceiling, so the first two-lane program is planned by a brief that knows how to cut one.

**Why.** The brief already says to cut lanes as dependency communities and keep hubs in one lane, but no program has
had two lanes, so the cut has never been exercised on Orbit's backlog, and nothing in the brief says how to check it
before landing.

**What the corpus says.** Lanes are dependency-graph communities at module granularity, with hubs, shared fixtures
and docs owned by one lane or serialised, and renames, moves and deletes serialised (team-practices note rulebook:
Co-Coder, CooperBench, the PR conflict study; strong). Conflict probability grows with file count and concurrent
writers (SEAG-22-VCS_LIMITS_SPLIT_CHANGES). A contended resource has one owner that checks and updates it
(PP-06-ACTOR_OWNS_RESOURCE_SERIALIZES), and others write through it (SAHP-09A-DELEGATE_TECHNIQUE): that is why a
fixture two lanes might edit goes to one lane, not to `shared`, which only exempts a path from the overlap check
(chain/program-check.mjs:187; the Socrates critique's finding 1).

**What the checks prove, and what stays a judgment.** The pins prove the procedure is in the brief; a rehearsal
proves two chosen edits merge. Neither proves that the lanes' real changes, fixtures and renames compose, so the
cut is a review item with two owners (AC3; the critique's finding 7; BRAS-S023-TEST_WORKFLOWS_NOT_JUST_AGENTS:
test the whole workflow; BAAA-02B-END_TO_END_REALISTIC_EVALUATION). A two-lane stage that ends unclean on a
conflict is the evidence the grant's demotion (EN-MVI04POXB495) acts on.

## Tests that prove it

- tests/program-brief.test.mjs pins the procedure's lines in its 'Planning stages' map (AC1).
- Greps pairing the docs/PROGRAM.md claim with the checker's refusal string (AC2) and the brief's owner sentence
  (AC3); tests/operator-docs.test.mjs and tests/scan.test.mjs in the suite.

## Agent decisions

Agent decision (2026-10-21, yolo): kept the brief's 16000-character pin by putting the pair-merge rehearsal's steps in docs/PROGRAM.md section 3, pointed to from the brief's "Two lanes:" sentence, and by nineteen wording compactions listed in the pull request, as the unit 2 boundary ruled (decision 28). Why: the plan keeps the pin by compacting wording, never by dropping an instruction, and the boundary named this fit; the planning entry measures 15973. Alternatives: raise the pin (rejected: a documented design cap and the started stage's acceptance); spell the rehearsal's steps in the brief and compact Health by reference to docs (rejected: a boundary of this program reads Health from the brief, and the plan says no boundary instruction changes).
Agent decision (2026-10-21, yolo): claimed the unit worktree with EnterWorktree (a hop by name, then entry by path) after the one-shell start exited nonzero and the claim hook, which fires only on a successful call, left it unlocked. Why: the guard's own message names EnterWorktree, the hook documents entry-by-path claiming, and unit 1 did the same. Alternatives: route the task as access and stop (rejected: the guard's sanctioned path was open and nothing was overridden); unlock or re-add the worktree by hand (rejected: a guard refusal is never worked around with another tool).
