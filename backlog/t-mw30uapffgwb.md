---
id: T-MW30UAPFFGWB
title: "Seat outcomes: link repairs to findings and report rejected against accepted repair rates per tier"
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MW30UALEB0FT
  - T-MW1QPL50NFJN
blocked_reason: null
created: 2026-11-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-05-when-should-a-parent-agent-hand-work-to-a-child.md", session: 1bad4e94-a63b-40ff-ac24-59cfbb7a4792 }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "A repair task can carry a `defects` link naming a seat finding identifier as well as task, PR and head; lint validates it; a link without a finding still counts at PR level; and a malformed one is refused."
    check: { command: "node --test tests/seat-outcomes.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: behaviour-test
    text: "`orbit router report` shows, per tier, how many seated PRs were rejected, accepted and unavailable, each group's later-repair rate, how many are inside an incomplete window and how many could not be observed, with no finding text. A tier whose reviewer rejected everything shows no comparison, not a catch rate."
    check: { command: "node --test tests/seat-outcomes.test.mjs", expected_exit: 0 }
  - id: AC3
    covers: behaviour-test
    text: "Rows `applyOutcomes` skips today (BATCH rows and tasks without a recorded session) are counted as unobserved in the report or joined, never silently dropped, and the report carries the limit that no linked defect is not proof of no defect."
    check: { command: "node --test tests/seat-outcomes.test.mjs", expected_exit: 0 }
  - id: AC4
    covers: behaviour-test
    text: "The report shows child use per harness and model (calls per thousand parent turns, cost and elapsed time where the harness reports them, unknown otherwise), read from the shared session sources without exporting prompt text."
    check: { command: "node --test tests/seat-outcomes.test.mjs", expected_exit: 0 }
  - id: AC5
    covers: docs-updated
    text: "docs/ROUTER.md says how a repair records its link, what the report's comparison can and cannot show, and the proposed minimums for moving a tier to holding, marked proposed; docs/CONFIG.md's defects paragraph names the finding field."
    check: { command: "grep -qi 'later-repair' docs/ROUTER.md && grep -qi 'finding' docs/CONFIG.md", expected_exit: 0 }
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: .orbit/router/seat/, from: T-MW30UALEB0FT }
    - { kind: interface, ref: "orbit router report", from: T-MW1QPL50NFJN }
    - { kind: path, ref: ops/backlog_ledger.mjs }
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: path, ref: lib/router/report.mjs }
    - { kind: path, ref: lib/session-rollup.mjs }
  outputs:
    - { kind: interface, ref: "task frontmatter defects link with a finding identifier", ac: [AC1] }
    - { kind: interface, ref: "orbit router report seat outcomes per tier", ac: [AC2, AC3] }
    - { kind: interface, ref: "orbit router report child use per harness and model", ac: [AC4] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC5] }
    - { kind: doc, ref: docs/CONFIG.md, ac: [AC5] }
  effects:
    writes: [ops/backlog_ledger.mjs, ops/backlog_cli.mjs, lib/backlog-source.mjs, lib/router/report.mjs, lib/router/seat.mjs, ops/router.mjs, lib/session-rollup.mjs, templates/kinds/bugfix.md, docs/ROUTER.md, docs/CONFIG.md, docs/TEMPLATES.md, changelog.d/t-mw30uapffgwb.md, tests/seat-outcomes.test.mjs, tests/backlog-ledger.test.mjs, tests/backlog-cli.test.mjs, tests/router-report.test.mjs]
    changes: [backlog-schema, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1584)

One field changed: the tier hint said standard beside a high consequence (it writes under lib/router/) and a complex task; it is now frontier.
The review's routing rule: consequence is high when a write falls on the Router's high or medium severity lists (`router.severity` in `.orbit/config.json`); the tier hint is frontier for anything high, complex or consequential, standard for low and ordinary, cheap for low and small.

Nothing else was changed. Every non-suite check was run at this head and fails today, as it should.

A tier moves to holding only on outcome evidence, with no operator reading of reports, so that evidence has to exist.
Today it does not: the ledger's `defects` field (`applyOutcomes` in ops/backlog_ledger.mjs, docs/CONFIG.md) is used by no
task, names no finding, and skips BATCH rows and tasks without a session.

The comparison is the point. "Flagged PR later repaired" alone rewards a reviewer that flags everything, so compare later
repairs between PRs the seat rejected and PRs it accepted in the same tier.

Scope:

- The link field, its lint, and a way for repair work to start recording links without relying on memory: propose where
  (the bugfix kind template's criteria, the brief, or a candidate list from file overlap for a person or agent to
  confirm). A file-overlap match alone is never counted as a defect: a crude check found 4 of 31 candidates that way.
- Totals in the report from T-MW1QPL50NFJN's `orbit router report`.
- Child use per harness and model, so the guidance's effect can be judged. This extends the report rather than adding a parallel one.

Out of scope, and not to be built here: the switch that makes a tier hold work. The flip stays an operator record, as gate
records are (docs/ROUTER.md, "Gate records"). This task writes proposed minimums into the docs so they are fixed before
evidence is read; choosing them is the operator's.

Limits to state plainly: a rejection with no later repair is not proof of a false alarm, real faults can go unnoticed, and
over-rejection stays poorly measured by outcomes alone.

Operator decision (2026-11-05): a signal moves from report-only to holding work on outcome evidence only, with no operator reading of reports: did a merged PR the seat flagged later need a repair? Considered: operator reads the first 10 reports against proposed limits (the agent's recommendation), operator judgement with no numbers, staying report-only for good.

Agent decision (2026-11-05, yolo): the outcome rule compares later-repair rates between PRs the seat rejected and PRs it accepted in the same tier, with finding identifiers, instead of counting flagged PRs later repaired, so a reviewer that flags everything cannot qualify. Done under the operator's choice of outcome evidence with no reading, after Socrates; the operator was told. Alternatives: counting flagged PRs later repaired (rejected: a reviewer that flags everything would score well); operator reading the first 10 reports (rejected: the operator chose no reading).

Operator decision (2026-11-05): the seat's report stays hidden from the author until its signal holds work: stored against the PR and shown only in the report's totals. A flagged fault lands as it would today, so the seat protects nothing until then. Repair work must start recording defect links. Considered: shown to the author, randomly showing half.

Tests that prove it: tests/seat-outcomes.test.mjs runs the backlog CLI and `orbit router report` as child processes over a
scratch project with fixture seat records and repair tasks, including all-rejected, incomplete-window and unobserved cases.
