---
id: BF-MVZ65CMGYVZM
title: "Determine refusal evidence for dispatched routing gates"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: [EN-MVXJ2FMF7G4P]
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/research/dispatched-refusal-evidence.md documents the current dispatch actuals and gate guard with code references: unknown refusal observations block promotion and are never zero. Extend operator-docs coverage to pin the statement to the current null check."
    check: { command: "test -f docs/research/dispatched-refusal-evidence.md && grep -q 'dispatched refusal evidence preserves admission policy' tests/operator-docs.test.mjs && node --test tests/operator-docs.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: the note compares available dispatch/transcript/outcome sources, recommends a trustworthy explicit observation contract or reports that none is available, and lists the implementation work and maintainer/operator decision needed. Proposed interfaces are marked proposed. Missing evidence continues to mean insufficient; a policy waiver requires separate approval. The heading check establishes structure only; the substance is reviewed in the PR."
    check: { command: "grep -q '^## Evidence contract' docs/research/dispatched-refusal-evidence.md && grep -q '^## Approval boundary' docs/research/dispatched-refusal-evidence.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.83094, session: 37a736ff-1b01-416e-83cd-c4c33ee27d2b, usage: { input: 230, cache_creation: 184312, cache_read: 4988371, output: 32190 } }
---

Dispatched task actuals never record refusals. After EN-MVXJ2FMF7G4P repairs PR, outcome, CI and comparable
landed cycles, real dispatched trials still cannot reach a gate verdict without refusal observations.
ops/backlog_ledger.mjs deliberately reports a null refusal check and insufficient when the sample is absent.
The clarified scope of EN-MVXJ2FMF7G4P requires this policy to remain intact. Successful CI or a merged PR
must not be taken as evidence of zero refusals.

Investigate a trustworthy explicit refusal-evidence source for Ops/headless dispatch. Read ops/task_actuals.mjs,
ops/backlog_cli.mjs actualsOf and the program log refusal accounting, then the dispatch/transcript records they
actually expose. Document semantics, provenance, coverage and missing-source behavior. Recommend a bounded
implementation task if reliable evidence can be collected; otherwise name the missing evidence and the
maintainer/operator decision needed. Keep this task documentation-only: it does not approve or implement a
relaxation of admission policy, collect new production data, or relabel scoped exceptions as gate passes.

## Tests that prove it

- tests/operator-docs.test.mjs: `dispatched refusal evidence preserves admission policy` pairs the note's
  current-behavior claim with the gate's null handling and dispatch actuals shape. Proposed contracts are
  explicitly marked proposed; no test presents a proposed interface as implemented.
- The Evidence contract and Approval boundary criteria are review items: headings alone do not prove the
  research. Cite repository paths and record concrete observations, including an unavailable source.
- Run the docs and help tests selected by orbit test affected and leave suite-green for PR CI.

## Agent decisions

Agent decision (2026-11-03, yolo): report that no trustworthy refusal source exists for Ops/headless dispatch and recommend running gate trials as program member units, with a dispatched review observation documented as proposed and gated on operator approval. Why: refusals are a separate seat's judgment, dispatch has no such seat, and stage 2 already assigns trials to the planner and boundary seats. Alternatives: derive refusals from GitHub pull-request reviews (rejected: agents and the operator share one account, GitHub forbids self-review, and dispatched PRs #984 and #1021 have zero reviews); read a merged PR or green CI as zero refusals (rejected: a policy waiver this task may not grant).
Agent decision (2026-11-03, yolo): mint the session-form lint hole as found work BF-MVZTJ9DSYON3 and leave the gate's one-observed-row coverage as a named maintainer decision, not a task. Why: the lint fix enforces the documented shape and preserves policy, while requiring fuller coverage tightens stage 2, which the note says changes in routing-evidence.md first. Alternatives: fix the lint here (rejected: this task is documentation-only); mint a coverage task now (rejected: it presumes the maintainer's policy choice).
