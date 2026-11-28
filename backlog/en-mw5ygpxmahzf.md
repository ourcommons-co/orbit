---
id: EN-MW5YGPXMAHZF
title: "Diagrams: orbit update turns the daily diagram check on for projects that name diagrams"
type: EN
status: DONE
owner: agent
stream: ops
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-07
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: diagramsStep, run by orbit adopt and adoptAll (orbit update), schedules the daily check and runs a first check for a project that names diagrams, changes nothing on a second run, respects the schedule-off opt-out, returns null without diagrams and reports a scheduler failure as a warning; tests/diagrams.test.mjs drives it over a fixture project with a stub crontab.
    check:
      command: node --test tests/diagrams.test.mjs tests/adopt.test.mjs
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: docs/DIAGRAMS.md says orbit update and orbit adopt turn the daily check on and how schedule off opts out.
    check:
      command: grep -q 'schedule-off' docs/DIAGRAMS.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
---

orbit adopt and orbit update (adoptAll) add a diagrams step: a project whose config names diagrams gets the daily model-free check scheduled and a first check run, without a manual orbit diagrams schedule daily. orbit diagrams schedule off records an opt-out the step respects.
