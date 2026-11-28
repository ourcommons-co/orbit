---
id: EN-MV3G8RABVFCR
title: "Give bugfix tasks a method: reproduce, localise, hypothesise, fix, test, sibling search"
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
    text: "templates/kinds/bugfix.md gains a \"How\" section with seven steps: (1) reproduce first, the failing test run against the parent commit before any fix; (2) localise with evidence (file:line, a log line); (3) state one root-cause hypothesis in the task before changing code; (4) fix; (5) the regression test; (6) search for siblings of the same pattern and list them as found work; (7) record the cause in the task body. ops/task_brief.mjs includes it for kind bugfix and not for other kinds. Lint does not enforce the prose."
    check:
      command: "node --test tests/templates.test.mjs tests/yolo-briefs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/TEMPLATES.md describes the bugfix method, including the sibling search."
    check:
      command: "grep -q 'sibling' templates/kinds/bugfix.md && grep -q 'sibling' docs/TEMPLATES.md"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-tooling-0-4, unit: 4, model: gpt-6.1-sol, pr: 184, cycle_minutes: 30, ci_attempts: 1, first_pass: true }
---

The bugfix template enforces the outcome (a test that reproduces the bug, fails before and passes after) and nothing
about the method. No brief references a debugging procedure, and the health playbook (chain/playbook.mjs) covers
run-environment faults only. The operator asked for agents that learn from bugs.

Agent decision (2026-10-11, yolo): put the method inline where the kind is known, the template body and the dispatch
brief. Why: it is the method the evidence supports (reproduce first, avoid anchoring), it is cheap, and the brief is
read every dispatch. Alternatives: require the superpowers systematic-debugging skill (rejected: Orbit cannot depend
on a plugin a project may not have); a playbook engine for code bugs (rejected: code bugs do not reduce to fault
codes).

Agent decision (2026-10-11, yolo): kind feature, and no depends_on on EN-MV3FHHFWML4D. Why: the draft said "docs +
feature" and a task takes one kind, and the brief change is behaviour. EN-MV3FHHFWML4D (found work 4) will carry the
kind-template pointer to units and other briefs; until it lands, only dispatch shows the method, which stands on its
own, and the phased plan stages it later. Alternatives: depend on it (rejected: would hold this behind a later stage).

Source: draft D20 of the 2026-10-10 triage brainstorm.
