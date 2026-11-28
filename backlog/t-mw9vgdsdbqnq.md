---
id: T-MW9VGDSDBQNQ
title: Offer routed headless dispatch in the agent chooser
type: T
kind: feature
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-09
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: The dispatch chooser offers Let Orbit decide with a bounded unpaid recommendation; selecting it uses routed headless dispatch, while cancellation, handout refusal and inactive routing launch nothing.
    check:
      command: node --test tests/router-dispatch-choice.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: Dispatch documentation distinguishes the recommendation preview, headless execution and explicit interactive choices.
    check:
      command: rg -q 'Let Orbit decide' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: Final-head required ci-ok passes with evidence recorded in the PR body.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1be4f-74a7-7781-9eb1-8e2e759afd1a, usage: { input: 1248843, cache_read: 137449216, output: 292366 }, context_pct: 76.7 }
---

Add the existing routed headless command to the task dispatch chooser, alongside explicit Claude, Codex and Mirror choices. The recommendation is advisory and revalidated at launch. No paid advice, assignment or worker starts from opening the menu.

Agent decision (2026-11-10, yolo): Reuse the existing picker and headless launcher with an unpaid recommendation preview. Why: preserve all launch guards and operator choice. Alternatives: route every interactive choice (rejected: changes explicit choices); create a separate dispatch screen (rejected: duplicates the existing flow).
