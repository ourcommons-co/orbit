---
id: DO-MWK1WPNSH7KX
title: "Router docs: a runbook for activating the Router in an adopter project"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/ROUTER-ADOPTING.md gives the ordered steps for a project other than Orbit: the config pull request (mode and policy; automatic runs fixed until activation exists), worker homes, the gate records and qualifications to record in that project, `orbit router activate --check` then `activate`, what is per machine and what is per project, renewal, and rollback. Every command it names exists. Review item for the substance."
    check:
      command: "test -f docs/ROUTER-ADOPTING.md && grep -q 'orbit router activate --check' docs/ROUTER-ADOPTING.md && grep -q 'activate' ops/router.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1fd6e-327b-7be2-8b9b-67c059967239, usage: { input: 72027, cache_read: 846848, output: 8856 }, context_pct: 18.9 }
---

docs/ROUTER.md describes activation as it was done for Orbit's own repository. An adopter has no gate records, qualifications or activation of its own (they are per project), partial activation is refused, and nothing lists the steps in order. A new file, so it does not contend for docs/ROUTER.md.

Agent decision (2026-11-21, yolo): document complete practical activation with explicit provider bounds and generated boundary qualifications. Why: the current activation refuses partial readiness and its TypeSafe default expires. Alternatives: document a provider subset (rejected: activation rejects it); depend only on the expiring default bound (rejected: the runbook would stop working when it lapses).

Proposed closure is conditional on the final pull request head's ci-ok; AC2 remains locally unset.
