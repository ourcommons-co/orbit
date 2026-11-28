---
id: DO-MV3FHHSSV6TF
title: Drop the missing tools/plan-debate reference from OPS-MENU
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/OPS-MENU.md no longer names `tools/plan-debate`, which is not in the repository. Its BRAINSTORM section (around line 1033) says what does exist for a second opinion (the one-shot review in ops/review_once.mjs, which it already describes) and does not promise a multi-round debate tool. docs/voyager/DESIGN.md's note that the path is absent (line 61) is left as it is: it is a dated observation."
    check:
      command: "! grep -q 'tools/plan-debate' docs/OPS-MENU.md && test -f ops/review_once.mjs && grep -q 'review_once' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-docs-seedling-0-1, unit: 1, model: gpt-6.1-sol, pr: 197, cycle_minutes: 30, ci_attempts: 1, first_pass: true }
---

docs/OPS-MENU.md:1033 ends the BRAINSTORM second-opinion paragraph with "The full multi-round debate
(`tools/plan-debate`) is unchanged and stays post-mint, on a task id." There is no tools/ directory in the
repository, so the sentence points at nothing. The only debate-like code is the one-shot review
(ops/review_once.mjs).

Source: found work 7 of the 2026-10-10 triage brainstorm. Verified still true on main at 3a997f8 (`ls tools`: no
such directory).

Agent decision (2026-10-11, yolo): remove the reference rather than build or restore a debate tool. Why: it is the
smallest change that makes the doc true, and the brainstorm's draft D19 is where a debate step gets designed.
Alternatives: restore a tools/plan-debate (no source for it in this repository), or reword it as a planned feature
(would promise something no task owns yet). If the line also mentions `/mint-task`, check that command exists and
fix it the same way.

Agent decision (2026-10-11, yolo, at the operator's /unblock: "just handle it"): approved as is, ahead of EN-MV3GIZSVRK3O. Why: nothing in it needs to change for the rows waiting on it.
