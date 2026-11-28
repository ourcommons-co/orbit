---
id: CH-MW2S3MET7AS1
title: "Router S16: preview practical unattended routing configuration"
type: CH
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - EN-MW2S37ACPR36
  - EN-MW2S3GG0CVO0
  - EN-MW2S3H09VYVJ
  - T-MW1QPL50NFJN
  - T-MW1QPLHR3EW7
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "The versioned practical policy and its configuration preview validate each eligible profile, native effort, characterization fallback and explicit override without launching a model. No shadow observation quota is required."
    check: { command: "node --test tests/router-practical.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/ROUTER.md documents the single activation preview and operator-only activation, required compatibility and spending evidence, report interpretation and fixed rollback."
    check: { command: "grep -q 'Practical unattended routing' docs/ROUTER.md && grep -q 'orbit router activate' docs/ROUTER.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.427115, session: b4414f21-b750-4ca2-b0e8-8252d996d300, usage: { input: 60, cache_creation: 77127, cache_read: 2813895, output: 12354 }, context_pct: 10.7 }
---

Slice S16 of the [Router delivery plan](../docs/plans/model-routing.md#s16). Requirements R13, R18; tests T35 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests), as changed by its
[2026-11-05 amendment](../docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments). The baseline and its amendment are authoritative.

Operator decision (2026-11-05): "I dont want to do any experiments, I want to trust my gut and then see what
happens after we implement."

The 2026-11-09 practical-routing amendment replaces the shadow waiting step with a configuration preview.
The historical scope below describes the earlier rollout; the amended criteria above govern this task.

Scope:

- Set `router.mode` to `shadow` in this repository's `.orbit/config.json`, with a `router.rules` matrix for Orbit's
  own work drawn from S12's starting matrix. Leave `router.workerHome` to the operator: it names a folder on their
  machine, and shadow applies no decision.
- Write the operator's command list into docs/ROUTER.md, in plain words, with what each command grants and how to
  withdraw it. The operator runs them; this task records no grant and no exception.
- State the rollback triggers from the baseline's non-negotiable failures: a launch outside its authority, a broken
  override, a wrong applied configuration, writes outside a child's worktree, or spending past a grant.

Boundaries this task keeps: no grant, gate record or exception; no change to any other project's configuration.

Dispatch after S10, S11, S12, the launch log (T-MW1QPL50NFJN) and dispatch decisions (T-MW1QPLHR3EW7) have landed, or
shadow records nothing useful.

Gate: none: shadow applies no decision. Rollback: set `router.mode` to `fixed`.

## Reconciliation, 2026-11-17

The "What this delivers" step that sets `router.mode` to `shadow` is superseded: this repository has run `automatic` since 2026-11-09, and the 2026-11-09 amendment above already replaced the shadow step with the configuration preview. This task closes on the preview and docs criteria alone; it changes no mode.

## Agent decisions

Agent decision (2026-11-17, yolo): close on the landed preview and docs, adding only the rollback-trigger paragraph to docs/ROUTER.md, a test pinning it to the gate-withdrawal code, and a refreshed S16 entry in the plan. Why: AC1 and AC2 already held on main; the historical scope's rollback triggers were the one item not yet written. Alternatives: set `router.mode` to `shadow` as the historical scope says (rejected: the 2026-11-17 reconciliation says this task changes no mode, and main runs `automatic`); close with no change (rejected: the rollback triggers and the stale plan entry would stay unrecorded).
