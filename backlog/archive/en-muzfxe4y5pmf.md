---
id: EN-MUZFXE4Y5PMF
title: Label heading-only acceptance criteria in the docs task template as review items
type: EN
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "templates/kinds/docs.md tells a minting session to mark a criterion whose check only greps for a heading (for example `grep -q '^## Findings'`) as a review item, saying in its text that the substance is reviewed in the pull request, not proven by the check; it gives one good and one bad example. tests/templates.test.mjs pins the new guidance."
    check:
      command: "node --test tests/templates.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-08-1, unit 4 (run 2026-10-08-1-research-0-4): "docs task template could label
heading-only criteria so their substance is visibly a review item". Research tasks' checks mostly grep for
headings, so a passing check can be mistaken for proof that the content is right.

Agent decision (2026-10-08, yolo): minted by program 2026-10-08-2's planning session after the operator asked that found follow-ups no longer be skipped for the mint cap; program 2026-10-08-1 had reached its three slots and would have held this discovery. Criteria written by that session. Alternatives: leave it held for a brainstorm or /unblock.

Agent decision (2026-10-09, yolo): use a plain "Review item:" label in criterion text and pin the guidance and
example check in tests/templates.test.mjs. Why: this follows the task's scope and existing template conventions;
the example check demonstrates that a heading match cannot establish the substance. Alternatives: add a new
structured review field or change the backlog validator, which would need a separate task.
