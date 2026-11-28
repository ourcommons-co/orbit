---
id: CH-MW2S3PNR0GSW
title: "Router S17: run Orbit's own repository in automatic"
type: CH
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on:
  - CH-MW2S3MET7AS1
  - BF-MW3DJIGHR527
  - T-MW8JQAKLWJ1P
  - T-MW8JQ94TJESY
  - T-MW8JQA4QBE8S
  - EN-MW2S3KTM8J06
  - EN-MW2S3LG99DUC
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Orbit's own `.orbit/config.json` sets `router.mode` to `automatic`, and docs/ROUTER.md's status line says this repository runs automatic by operator exception and how to turn it off."
    check: { command: "bin/orbit config get router.mode | grep -qx automatic && grep -q 'by operator exception' docs/ROUTER.md", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 0.602971, session: 6f712206-e54b-4af6-84fb-b49234931ab1, usage: { input: 22, cache_creation: 49659, cache_read: 572856, output: 4552 }, context_pct: 6.1 }
---

Slice S17 of the [Router delivery plan](../docs/plans/model-routing.md#s17). Requirements R18, R22; tests T36, T47 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests), as changed by its
[2026-11-05 amendment](../docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments). The baseline and its amendment are authoritative.

Operator decision (2026-11-05): "I dont want to do any experiments, I want to trust my gut and then see what
happens after we implement."

Scope: set `router.mode` to `automatic` in this repository's `.orbit/config.json`, and say so in docs/ROUTER.md.

This is safe to merge before the operator's records exist: with no gate exceptions and no grants, a launch runs fixed
and prints `automatic-unavailable`. The Router starts choosing only when the operator has recorded, from their own
terminal, the grants and gate exceptions S16's section lists.

2026-11-09 amendment: activate after complete integration, required CI, native compatibility and a ready
configuration preview. No shadow-report waiting quota or drain comparison gates activation. The operator runs the
single terminal activation command. The comparison dependency is removed; technical dependencies remain.

Historical operator decision (2026-11-05, superseded on 2026-11-09): S17 waits until the drain comparison is finished. That comparison is T-MW1M7LVN3VRQ,
now a dependency: automatic routing changes which model runs a task, which would change the task sets the comparison
measures. Shadow (S16) runs the same models as fixed and does not wait.

Keep this task out of any drain's umbrella. A drain starts a member as soon as its dependencies are done, which would
skip the operator's reading of the shadow report.

Boundaries this task keeps: no grant, gate record or exception; no change to any other project's configuration.

Gate: G1 passing, G2-G4 passing or excepted (R18 as amended). Rollback: set `router.mode` to `shadow` or `fixed`.

Agent decision (2026-11-05, yolo): S17 also waits on BF-MW3DJIGHR527. Why: automatic is what first routes a launch, and a routed Codex seedling's policy check reads the wrong home until that lands. Alternatives: a note only (rejected: nothing would stop the hand-out); hold S16 too (rejected: shadow routes nothing).

## Reconciliation, 2026-11-17

AC1's first half already holds (`router.mode` is `automatic`); what remains is the "by operator exception" line in docs/ROUTER.md and the dependencies.

## Order of work for the Router programme

The operator's decision (2026-11-17): the whole open Router programme is in scope, and the Router goes to `automatic` in the adopter project too (runbook: [DO-MWK1WPNSH7KX](do-mwk1wpnsh7kx.md)). At most two agents work on Orbit at once: one here, one on the Morse initiative ([EN-MWK1WQUCI4XH](en-mwk1wquci4xh.md), which names the hub files its lane owns per stage). Tasks on one line run one after another: they write the same hub file.

| Stage | Tasks, in order | Hub files this lane owns | Operator's steps |
|---|---|---|---|
| 1 | [EN-MWK1WMXQ8VI0](en-mwk1wmxq8vi0.md); [BF-MWJ6D32BLYRY](bf-mwj6d32blyry.md) then [T-MWINU9DKL4C8](t-mwinu9dkl4c8.md) (tests/router-report.test.mjs); [BF-MW33DDAQJSC8](bf-mw33ddaqjsc8.md); [CH-MW2S3MET7AS1](ch-mw2s3met7as1.md); [BF-MWK1WQDT69YX](bf-mwk1wqdt69yx.md) | lib/status.mjs, ops/router.mjs | Renew the activation before it lapses (`--days` up to 30) |
| 2 | [BF-MWJ6D2GX8ELA](bf-mwj6d2gx8ela.md), [BF-MW33DBOAT759](bf-mw33dboat759.md), [T-MW33LMXRX82X](t-mw33lmxrx82x.md), [T-MWA9ASKQY63Q](t-mwa9askqy63q.md), [T-MWITGRNSMIV7](t-mwitgrnsmiv7.md), [BF-MWITONUOGFG9](bf-mwitonuogfg9.md) | ops/dispatch_headless.mjs, lib/router/launch-site.mjs | Review [BF-MW3DJIGHR527](bf-mw3djighr527.md) personally; it runs alone while ops/agents.zsh is free, with no merge on green |
| 3 | [EN-MW2S3KTM8J06](en-mw2s3ktm8j06.md); [T-MW1QPL9D683J](t-mw1qpl9d683j.md) then [T-MW1QPLDL0KH9](t-mw1qpldl0kh9.md) (attended) | ops/ops_menu.zsh, docs/OPS-MENU.md | [T-MW8JQAKLWJ1P](t-mw8jqaklwj1p.md): bounded dispatches, then inspect assignments, receipts and spend |
| 4 | [EN-MW2S3LG99DUC](en-mw2s3lg99duc.md), [EN-MW33DCECIYFS](en-mw33dceciyfs.md), [T-MW30UAD8KCRF](t-mw30uad8kcrf.md), [T-MWA9SW8PYMAF](t-mwa9sw8pymaf.md) | ops/dispatch_headless.mjs, ops/agents.zsh, docs/PROVIDERS.md, docs/CONFIG.md | none |
| 5 | [T-MW30UA9DTRKH](t-mw30ua9dtrkh.md), [T-MW30UALEB0FT](t-mw30ualeb0ft.md) then [T-MW30UAPFFGWB](t-mw30uapffgwb.md), [T-MW1EB25ZHDKA](t-mw1eb25zhdka.md), [bounded Beam initiative](t-mwmz7ffu5vjk.md), [DO-MWK1WPNSH7KX](do-mwk1wpnsh7kx.md), [RS-MWK1WPZ9N7WA](rs-mwk1wpz9n7wa.md), this task, [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md), [DO-MWK1WP8PG0OZ](do-mwk1wp8pg0oz.md) last | chain/harnesses.mjs, docs/PROVIDERS.md, docs/CONFIG.md, docs/ROUTER.md | Paid Beam probes; release tag; activate in the adopter |

Several of these are partly shipped (each has a reconciliation note dated 2026-11-17): read the task against main and mark what already passes before building. [T-MW4MLM2IOHZU](t-mw4mlm2iohzu.md) stays deferred.

The bounded Beam initiative joins the stage 5 Router lane for integration after native feasibility and workspace qualification pass. Its adopter acceptance follows the eligible release and the external activation pilot. Engineering can proceed while activation is pending.
