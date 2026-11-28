---
id: EN-MVZTW0ICBCYV
title: "Router S7: operator inspect, disable, rollback and fixed/shadow/automatic modes"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: ["EN-MVZTVY7P16U3", "EN-MVZTVZHSROW1", "EN-MVZTW05MBPU8"]
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Inspecting a decision shows requested and actual values, exclusions, unknowns, policy version and reasons (T25); disabling automatic mode during a running BATCH plan restores qualified fixed behavior for new decisions and leaves the snapshot unchanged (T26); shadow executes the fixed baseline and logs disagreement and cost without claiming the alternative succeeded (T35); automatic with stale or missing gate evidence is refused (T36)."
    check: { command: "node --test tests/router-modes.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md documents the proposed router mode key with `fixed` as the default, and CHANGELOG.md says what the next `orbit update` changes and how to opt out."
    check: { command: "grep -q 'router' docs/CONFIG.md && grep -q -i 'router' CHANGELOG.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 77.715617, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 1177, cache_creation: 873764, cache_read: 303307583, output: 502964 } }
---

Slice S7 of the [Router delivery plan](../docs/plans/model-routing.md#s7). Requirements R13, R18; proposed tests T25, T26, T35, T36 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests). The baseline is authoritative; this task implements its
contract for these rows and does not change selection policy, admission or activation.

Scope: Default stays `fixed`; `shadow` and `automatic` need their gates. The in-tab view (T-MVYYJT2CVD48) can show the same requested/applied state.

Gate: Activation of each mode follows G1–G7; the slice itself activates nothing. Rollback: Set the mode to `fixed`.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Implementation (2026-11-03)

`lib/router/modes.mjs` (`routerMode`, `applyMode`, `gateGaps`, `changeMode`, `inspect`) and a validated `router`
key in `.orbit/config.json` (`mode`, `workerHome`; plugin/lib/config.mjs), documented in docs/ROUTER.md "Operator
modes", docs/CONFIG.md and CHANGELOG. `fixed` is the default and asks the Router nothing; `shadow` runs fixed and
records the recommendation with `alternative_outcome: unknown`; `automatic` needs passing, unexpired G1–G4 records.
Launch sites read the mode in EN-MW012XHL1P1N.

Agent decision (2026-11-03, yolo): make the mode a project config key rather than a machine setting or an Ops toggle. Why: routing changes what a project's work runs on, so it belongs with the project's other committed choices and is reviewed like them; rollback is one edit. Alternatives: a machine-local file (rejected: two machines would route the same project differently); an Ops menu toggle first (rejected: a UI before the key exists hides the state).

Lesson: none.
