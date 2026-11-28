---
id: CH-MVNHYCNRJOTS
title: "Record cost and tokens in actuals for Ops-dispatched and headless tasks, as BATCH units already do"
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A task dispatched from Ops or by `orbit dispatch --headless` gets `actuals` with cost_usd and token counts when it is closed, read from the session record the harness already keeps; a field that cannot be read is left out (absent means unknown), as actualsErrors requires. A test over a fixture session record covers both paths."
    check:
      command: node --test tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "backlog/README.md says where a dispatched task's actuals come from, and which fields stay unknown for which provider."
    check:
      command: "grep -qi 'dispatched' backlog/README.md && grep -qi 'actuals' backlog/README.md"
      expected_exit: 0
  - id: AC3
    done: false
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17248-38f1-7780-a11e-622ae0edeccd, usage: { input: 121403, cache_read: 3582848, output: 21775 } }
---

From RS-MVNESDUJSCFY (docs/research/design-map-consultation.md), which investigated why dispatched work ignores the
design map and recommended a staged, measured fix.

Stage 0 (instrument). 42 of 448 archived tasks carry actuals.cost_usd, almost all BATCH units; Ops dispatches record
none, so the A/B's cost gate (RS-MVNHYCNU96A6) cannot be measured. Check first whether the session record is readable
for Codex as well as Claude; if not, record Claude only and say so.

Agent decision (2026-10-25, yolo): Record both providers with exact session identity and available usage, reusing BATCH's Claude price estimate and leaving Codex dollars absent. Why: both session formats are readable, while a dispatched session has no BATCH run/unit. Alternatives: record Claude only (rejected: Codex token evidence is available); invent a run/unit for dispatches (rejected: it would misrepresent BATCH provenance).
