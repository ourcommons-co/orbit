---
id: EN-MVNHYCNTKWAA
title: "Checks for the PR-body '## Design map' record: a CI format lint and a local command that resolves the recorded codes"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - EN-MVNHYCNSJOKR
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A CI lint over the pull-request body requires the '## Design map' section when the task's class requires consultation and its arm is B. Each line must read `<CODE>: applied: ...`, `<CODE>: not applicable: ...` or `none found (...)`, with each code matching CODE_PATTERN. A local command (proposed: `orbit design-map check-pr`) resolves each code against the configured design and project maps, and reports unknown codes and applied entries outside the required domains. Tests cover a pass, a missing section, a bad verdict and an unknown code, over fixture bodies and a fixture map."
    check:
      command: node --test tests/design-map-check-pr.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the record and both checks, and says CI checks format only because the map lives outside the repository."
    check:
      command: "grep -q 'check-pr' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC3
    done: false
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a174d7-6a65-74b0-a934-325b0fae9b21, usage: { input: 101608, cache_read: 2904320, output: 17028 } }
---

From RS-MVNESDUJSCFY (docs/research/design-map-consultation.md), which investigated why dispatched work ignores the
design map and recommended a staged, measured fix.

Stage 2 (checks C1 and C2). Review-based checking (C3) waits until the A/B shows the step earns its tokens.

## Agent decisions

Agent decision (2026-10-26, yolo): Transport the existing study's frozen arm and required domains in a PR-body comment; lint publication in ci-ok and body edits in a separate lightweight workflow. Why: CI has neither the external study assignment nor the maps, and body edits must not republish the suite. Alternatives: introduce a separate arm flag or config switch (rejected: duplicates the study assignment); commit external study/map state into each branch (rejected: adds repository state and exposes out-of-repository material).
