---
id: RS-MWK1WPZ9N7WA
title: "Compare routed and default launches after seven days of automatic routing"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - DO-MWK1WPNSH7KX
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/router-routed-vs-default.md compares, from `orbit router report` over at least seven days of launches, routed against default launches: share routed, cost per completed task, first-pass check rate, recovery attempts; with the report's inputs and the date range. This comparison gates nothing: no task depends on it and no mode waits for it."
    check:
      command: "test -f docs/research/router-routed-vs-default.md && grep -q 'gates nothing' docs/research/router-routed-vs-default.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1fd8d-d33a-7191-af48-9e0dcff98f43, usage: { input: 95323, cache_read: 2834560, output: 17173 }, context_pct: 24.8 }
---

docs/plans/router-remediation.md asks for a one-week routed-versus-default comparison; no task holds it. It is a read of the launch log once a week of automatic launches exists, not an observation period: nothing waits for it.

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on DO-MWK1WPNSH7KX for ordering only (lane order). It needs none of that task's behaviour.

Agent decision (2026-11-21, yolo): compare the existing eight-day window and publish unknown quality and accepted-task cost measurements explicitly, preserving operator lane order. Why: the observed launch endpoints span 7.970 days, while the report lacks first-pass and independent acceptance observations. Alternatives: use only the seven-day rollup (rejected: observed endpoints span less than seven days); wait for new outcomes or treat missing values as zero (rejected: this is an advisory read of existing history and unknown measurements are not zero).

Research: docs/research/router-routed-vs-default.md, with frozen inputs in docs/research/router-routed-vs-default.json. Local AC1 holds; AC2 remains unset pending final-head ci-ok. Proposed closure is conditional on that check and merge.
