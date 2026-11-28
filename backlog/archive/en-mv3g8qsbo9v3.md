---
id: EN-MV3G8QSBO9V3
title: List past programs from their committed records
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on: [EN-MV3G8QJ8BX2P, EN-MV3G8QNSBZ72]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "PROGRAMS lists every program in `batches/*/PROGRAM.md`. One with no local state shows its titles, outcomes, the unit checklist (its plans' units, marked by the backlog's task status) and REPORT.md's metrics, labelled \"from the committed record\". Tested over a fixture `batches/` with no `.orbit/programs`."
    check:
      command: "node --test tests/ops-program-watch.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's PROGRAMS section describes past programs from the committed record, and its \"Behaviour the tests pin\" list names the new test."
    check:
      command: "grep -q 'committed record' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-tooling-0-4, unit: 7, model: gpt-6.1-sol, pr: 187, cycle_minutes: 33, ci_attempts: 1, first_pass: true }
---

Program status reads only local state (`.orbit/programs`, gitignored), so a program disappears from the view when that
state goes, as on this machine today. Nothing in Ops reads the committed `batches/<id>/` folder.

Depends on EN-MV3G8QJ8BX2P (REPORT.md) and EN-MV3G8QNSBZ72 (titles and outcomes).

Source: draft D16 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-12, yolo): combine local program IDs with records in the configured chain.plans
directory (batches/ without that config), prefer local state, and render a separate read-only committed
checklist using current backlog status plus saved REPORT.md accounting. Why: this follows project layout
and existing adapter readers while keeping current DONE tasks distinct from historical accepted units.
Alternatives: initialise replacement local state or reuse the live decision dashboard; rejected because
both would imply runtime facts that the committed record cannot establish.
