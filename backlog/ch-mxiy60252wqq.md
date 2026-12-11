---
id: CH-MXIY60252WQQ
title: "Wire or delete simple-router's unused selectRoute, and defer outcome-based routing to its data trigger"
type: CH
status: TODO
owner: agent
stream: implement
kind: refactor
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-unchanged
    text: "Either a production launch path calls selectRoute, or it and its eval provider are deleted; launch routing decisions on the existing router fixtures are unchanged."
    check:
      command: "node --test tests/router-*.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: lib/router/simple-router.mjs, ac: [AC1] }
    - { kind: path, ref: evals/promptfoo/router-provider.mjs, ac: [AC1] }
    - { kind: path, ref: tests/safety-wrapper.test.mjs, ac: [AC1] }
    - { kind: path, ref: docs/ROUTER.md, ac: [AC1] }
  effects:
    writes: [lib/router/simple-router.mjs, evals/promptfoo/router-provider.mjs, tests/safety-wrapper.test.mjs, docs/ROUTER.md]
  capabilities:
    required: []
    tier_hint: standard
  consequence: low
  complexity: small
---

Rows 01-n9a (cheap-first cascade, FrugalGPT) and 02-n18 (does the router route on recorded outcomes?).

**Verified 2026-12-11.** `selectRoute` is called only by `tests/safety-wrapper.test.mjs` and `evals/promptfoo/router-provider.mjs`;
`lib/router` holds 54 files against the audit's target of about 8. The router routes on declared capability, not recorded
outcomes. Outcome routing and cheap-first phase routing (T-MW4MLM2IOHZU) wait on their trigger: first_pass and
failure_class on at least 95% of 40 consecutive closes.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
