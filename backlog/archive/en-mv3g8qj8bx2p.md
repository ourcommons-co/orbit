---
id: EN-MV3G8QJ8BX2P
title: Commit each program's end metrics and stage reports
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "At program end the boundary session commits `batches/<id>/REPORT.md` with the `program status --json` metrics and each `report-<stage>.md`."
    check:
      command: "node --test tests/program.test.mjs tests/program-brief.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md and chain/briefs/PROGRAM.md describe REPORT.md."
    check:
      command: "grep -q 'REPORT.md' docs/PROGRAM.md && grep -q 'REPORT.md' chain/briefs/PROGRAM.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-tooling-0-4, unit: 5, model: gpt-6.1-sol, pr: 185, cycle_minutes: 39, ci_attempts: 2, first_pass: false }
---

Stage reports go to `.orbit/programs/report-<stage>.md` (docs/PROGRAM.md) and program metrics to local state, both
gitignored. The calibration work needs them and they vanish with `.orbit/` (this machine's is already empty). The
committed `batches/<id>/` folder is the only durable record.

Agent decision (2026-10-11, yolo): commit them at program end. Alternatives: leave them local (rejected: already lost
on this machine); back up `.orbit/programs` (rejected: a second store).

Source: draft D14 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-12, yolo): provide `program report` to export the status snapshot and stage reports
beside the recorded PROGRAM.md in the boundary's linked worktree; the brief lands them before settlement.
Why: this keeps normal PR review and the existing no-model-call-after-settle rule, supports project layouts
outside batches/, and preserves unknown coverage and outstanding final-boundary accounting explicitly.
Alternatives: Git commits inside settlement (rejected: bypasses normal landing and couples state to Git);
change the drain lifecycle to force a model at every stop (rejected: outside this bounded record task).
