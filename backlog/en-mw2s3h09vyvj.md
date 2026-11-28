---
id: EN-MW2S3H09VYVJ
title: "Router S12: a rules predictor over the declared characterization"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "With a `router.rules` matrix in the project config and several eligible configurations, `orbit plan route` chooses the first eligible preference of the first row matching the request's role and declared characterization, records `predictor.called: true` and the matrix's version in the assignment, and with one field undeclared or high keeps the incumbent whatever the rows say (T07, T08, T49)."
    check: { command: "node --test tests/router-rules.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A row naming a configuration outside the eligible set is skipped and never added; a task's kind, points, text and prompt length change no choice; a malformed matrix is refused by the config validator, and with no matrix the decision is byte-for-byte what it is today (T11, T12, T49)."
    check: { command: "node --test tests/router-rules.test.mjs tests/router-eligibility.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md documents `router.rules` (row shape, matching order, the keep-the-incumbent rule) and docs/ROUTER.md's 'The decision, in order' says where the rules are consulted; CHANGELOG.md says what the next `orbit update` adds and that leaving `router.rules` unset opts out."
    check: { command: "grep -q 'router.rules' docs/CONFIG.md && grep -q 'router.rules' docs/ROUTER.md && grep -q 'router.rules' CHANGELOG.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: Beam-1.0-501B-A23B, harness: mirror, session: dcc5ccab920a4197b7490ba45cd1d46f, usage: { input: 392423, cache_creation: 0, cache_read: 10510528, output: 50821 } }
---

Slice S12 of the [Router delivery plan](../docs/plans/model-routing.md#s12). Requirements R04, R06, R23; tests T07, T08, T11, T12, T49 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests), as changed by its
[2026-11-05 amendment](../docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments). The baseline and its amendment are authoritative.

`route()` in lib/router/controller.mjs consults `ctx.predictor` when several configurations are eligible and neither a
lock nor a valid binding decides. Nothing supplies one: its only production path, `orbit plan route` (ops/plan.mjs,
`stageRoute` in lib/durable-plan-dispatch.mjs), takes `ctx` from a JSON file, which cannot carry a function. So a
decision keeps the incumbent or refuses with `no-predictor`, and the Router never sends work to a different model.

Operator decision (2026-11-05): "I dont want to do any experiments, I want to trust my gut and then see what
happens after we implement."

The amendment's item 5 fills the slot with simple rules by this decision. It supersedes the operator decision of
2026-11-04 that no predictor task is minted.

Scope:

- A pure rules module in lib/router/ that turns a matrix, the request's role and its declared characterization
  (`DECLARED` in lib/router/eligibility.mjs: `consequence`, `ambiguity`, `reversibility`, `verifiability`) into the
  function `route()` already calls. It returns one of the eligible configurations it is given.
- The matrix is project configuration, `router.rules` in `.orbit/config.json`, validated beside `router.mode` in
  plugin/lib/config.mjs: ordered rows, each a condition over role and declared fields and an ordered list of preferred
  configurations. The first matching row's first eligible preference is chosen. Orbit ships no matrix and names no
  model: with `router.rules` unset nothing changes.
- An undeclared field never matches a row, and any undeclared or high field keeps the incumbent, as `characterize`
  already requires `high` coverage for it. No rule reads task kind, points, text or prompt length.
- Attach the predictor where the decision is built from a file (`stageRoute`), and record the matrix's version as the
  assignment's `policy_ref`.

Starting matrix for the docs, from the baseline's "Outcomes and workload boundaries" table and the dossier's
engineering-activity table (docs/research/model-routing.md, "Transfer to Orbit"): fetching known references or data
without interpreting them, GitHub and pull-request housekeeping, backlog updates and minor reversible fixes with an
independent check may prefer a cheaper granted configuration; writing criteria, choosing test coverage, design,
ambiguous diagnosis and review keep the trusted capable configuration. The baseline rejects a universal
kind/points-to-model table; this matrix is over declared role and characterization, not task kind or size.

Boundaries this task keeps: it grants nothing (S10), sets no matrix for any project (S16 sets Orbit's own), and does
not make dispatch build a decision (T-MW1QPLHR3EW7). A bought or adapted predictor still goes through
`boundedPredictor` (lib/router/data-boundary.mjs) behind the same slot.

Tests that prove it: tests/router-rules.test.mjs runs the rules module over hand-built requests and eligible sets
(tests/helpers/router-fixture.mjs), and `orbit plan route` as a child process over a scratch project whose config
carries a matrix; one named test per case in T49.

Gate: G1. Rollback: unset `router.rules`.

No production routing, model promotion or automatic dispatch follows from completing this task.
