---
id: BF-MWJ6D32BLYRY
title: Router report headline counts the activation's gate exceptions, not only the gate store
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a current practical-policy activation whose G2–G5 exceptions cover a surface, `orbit router report` does not say 'automatic unavailable on every routed surface' or 'Router automatic: failing' for that surface; it reports automatic available by exception, as the launch sites decide (lib/router/launch-site.mjs reads activationGates when an activation exists). With no activation and no gate records it still says unavailable. tests/router-report.test.mjs has a case that fails before the change."
    check: { command: "node --test tests/router-report.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/report.mjs }
    - { kind: path, ref: lib/router/activation.mjs }
  outputs:
    - { kind: path, ref: lib/router/report.mjs, ac: [AC1] }
  effects:
    writes: [lib/router/report.mjs, tests/router-report.test.mjs]
  consequence: high
  complexity: small
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f1c8-f619-75a0-b0ac-4734dd36cb07, usage: { input: 232556, cache_read: 17742464, output: 42103 }, context_pct: 90.9 }
---

Found by T-MWIJUI0XQWFL (M1) on 2026-11-16. Right after three launches were routed (`automatic-by-exception`, receipts
confirmed), `orbit router report --since 1` printed "Router automatic: failing (automatic unavailable on every routed
surface)". lib/router/report.mjs (~:200) judges each surface from the gate store alone, which holds only G1 records.
Launch sites instead use the activation's G2–G5 exceptions (`activationGates`), so the report contradicts what
actually happened, and an operator reading it would think routing is off.
