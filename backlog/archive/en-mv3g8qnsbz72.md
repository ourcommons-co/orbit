---
id: EN-MV3G8QNSBZ72
title: Make Program status say what the program, its stages and its units are for
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "Program status (ops/program_watch.mjs) shows the program title and `outcome`, then per stage `Stage <id>: <title>` with its `outcome`, and per unit the task title beside its id (from the backlog)."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "An optional `outcome:` at program and stage level is accepted by program-check, chain/briefs/PROGRAM.md asks the planner for it, and old program files stay valid."
    check:
      command: "node --test tests/program-check.test.mjs tests/program-brief.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: view-test
    text: "A key in Program status opens Run history on the selected live member run."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md opens with a glossary (program → stages → lanes → units; a lane runs one plan file; a batch run is one supervised execution of a plan), and docs/OPS-MENU.md's Program status section describes the titles, outcomes and the new key."
    check:
      command: "grep -qi 'glossary' docs/PROGRAM.md"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-tooling-0-4, unit: 6, model: gpt-6.1-sol, pr: 186, cycle_minutes: 44, ci_attempts: 1, first_pass: true }
---

Program status prints `Stage <id>` and units as ids plus task ids, with no program title, stage title, task titles or
purpose: the operator forgets what a program was built for and what each stage means. The committed program file is
legible; the dashboard is not.

Agent decision (2026-10-11, yolo): no structural consolidation of programs, plans and batches; name the layers and
make the dashboard explain itself. Why: the user-facing merge already happened (PROGRAMS → New program), and the run
layer is the tested engine. Alternatives: fold batch runs into programs (rejected: a rewrite with no visible gain);
rename `batches/` (rejected: paths in grants, briefs and tests for a cosmetic win); parse the body's first paragraph
for purpose (rejected: free text, fragile).

Source: draft D15 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-12, yolo): carry purpose metadata through the shared status snapshot, resolve task titles from the existing backlog records, and use a live-member picker before Run history. Why: status and committed reports share one representation, and concurrent lanes need an explicit run selection. Alternatives: reread PROGRAM.md in the view, infer purpose from its body, or open an arbitrary live member; rejected because they lose snapshot consistency or operator control.
