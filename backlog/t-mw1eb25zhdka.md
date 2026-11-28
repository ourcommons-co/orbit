---
id: T-MW1EB25ZHDKA
title: "Finish the unrestricted Mirror qualification evidence and ledger coverage"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - EN-MW2S3LG99DUC
  - BF-MW33DBOAT759
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Exercise the unrestricted Mirror decision using recorded token counters and unknown dollars. An unpriced run must never outrank a known one on price. Reuse existing usage and pricing code."
    check: { command: "rg -q 'Mirror cost stays unknown' tests/router-eligibility.test.mjs && node --test tests/router-eligibility.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Use fixture Mirror dispatch evidence for refusals, first-pass and CI attempts through the existing ledger gate. Check all three measured fields, missing evidence and admission with or without a scoped exception. A grant alone confers no admission."
    check: { command: "rg -q 'Mirror admission evidence' tests/backlog-ledger.test.mjs && node --test tests/backlog-ledger.test.mjs tests/router-eligibility.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "Review the pinned unrestricted boundary and evidence class for children, approval modes, worker reach, model and effort in the research record. Reconcile stale unqualified-adapter wording in the Router, provider and delivery docs. Add a fragment for any adopter-visible change."
    check: { command: "rg -q '^## Mirror qualification' docs/research/model-routing-probes.md && ! rg -Fq 'Mirror (no qualified adapter)' docs/ROUTER.md", expected_exit: 0 }
  - id: AC4
    done: true
    covers: behaviour-test
    text: "Pin the shipped unrestricted Mirror outcomes at the BATCH and headless launch boundaries. Fixed preserves its arguments, shadow records the choice, automatic applies the qualified profile and a missing or changed build refuses before launch. Use local fixtures."
    check: { command: "rg -q 'unrestricted Mirror launch' tests/router-launch-sites.test.mjs && node --test tests/router-launch-sites.test.mjs", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "Final-head ci-ok passes. Record its run and SHA in the pull request."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/eligibility.mjs }
    - { kind: path, ref: ops/backlog_ledger.mjs }
    - { kind: doc, ref: docs/plans/model-routing-checkpoint-handoff.md }
  outputs:
    - { kind: path, ref: tests/router-eligibility.test.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/backlog-ledger.test.mjs, ac: [AC2] }
    - { kind: path, ref: tests/router-launch-sites.test.mjs, ac: [AC4] }
    - { kind: doc, ref: docs/research/model-routing-probes.md, ac: [AC3] }
  effects:
    writes: [tests/router-launch-sites.test.mjs, tests/router-eligibility.test.mjs, tests/backlog-ledger.test.mjs, tests/fixtures/review-coverage-extra/router-mirror-qualification.json, lib/router/acceptance.mjs, lib/router/eligibility.mjs, ops/backlog_ledger.mjs, docs/research/model-routing-probes.md, docs/ROUTER.md, docs/PROVIDERS.md, docs/plans/model-routing.md, changelog.d/**]
  capabilities: { required: [node-tests], tier_hint: standard }
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a20189-3859-71d1-890e-6fb4bec69a6d, usage: { input: 230434, cache_read: 7231872, output: 18457 }, context_pct: 80.2 }
---

The November 4 task preceded the writable native route. The original criteria are accounted for below. This task owns only unrestricted qualification evidence, launch-site regression coverage, price and admission coverage. Run the existing fixtures before adding cases.

| Original scope | Evidence or remaining owner |
|---|---|
| AC1, native boundaries | This task documents unrestricted child/tool reach and the `auto` and `approve` modes with evidence class and held items. The bounded feasibility spike owns all new bounded native probes. |
| AC2, flags and observations | Shipped in `lib/router/launch.mjs` (`mirrorLaunch`, `observedMirror`). `tests/router-practical.test.mjs` covers confirmed, mismatch and unknown receipts. The November 9 [native low-effort tool read](../docs/plans/model-routing-checkpoint-handoff.md) covers writable Mirror. |
| AC3, selection and launch | `lib/router/launch-site.mjs` accepts Mirror, rejects changed or unobservable activated Mirror builds and applies the pinned adapter checks. `tests/router-launch-sites.test.mjs` covers fixed and shadow, and `tests/router-practical.test.mjs` rejects an unqualified adapter build. This task owns the remaining unrestricted launch-site regression in AC4. Bounded selection, fallback and immediate prelaunch revalidation belong to the gated integration milestone. |
| AC4, cost | This task owns the Router cost assertion. T-MVX0S2Z3WX97 owns the separate TOKENS view. Measured tokens do not establish dollars. |
| AC5, admission | `lib/router/profiles.mjs` already enables `beam-low` for `unrestricted-write`. This task owns the evidence/exception and ledger cases for the evidence-based gate, not a change to the practical profile registry. Use the existing independent refusal and CI derivation in `ops/backlog_ledger.mjs`. |
| AC6–7, publication | This task owns unrestricted docs and its own CI. The bounded initiative owns workspace tests, launch controls, refresh instructions, release and adopter acceptance. |

[Bounded initiative](t-mwmz7ffu5vjk.md) · [Router programme](ch-mw2s3pnr0gsw.md)

### Live-probe grant

On 2026-11-19 UTC the operator approved **one authenticated turn** for [RS-MWN3D3DX7O4O](rs-mwn3d3dx7o4o.md) on the pinned Apple Silicon Mac (macOS 26.6.2, build 25G83). Use the production Orbit adapter, Mirror 0.1.1 and managed Microsandbox 0.7.7. Select Reflection at `https://api.reflection.ai/openai/v1`, model `Beam-1.0-501B-A23B`, effort `low`.

- Before launch, use dummy credentials to verify the current disposable VM by its exact `UUID@created_at` and confirm tool-side credential isolation and denied egress. Keep the live key on the host. [Executor setup and evidence](../docs/PROVIDERS.md#headless-isolated-executor)
- Use the existing Reflection free allowance with a **USD 0 spend ceiling**. Verify that the account evidence is current and that exhaustion refuses further requests. If the bound cannot be verified, stop. [Reflection account evidence](../docs/plans/model-routing-checkpoint-handoff.md#reflection-account-evidence--2026-11-09)
- Record the attempt against this grant before launch. Start one fresh conversation, request one read of a disposable fixture and have Beam return the value. Set `maxIterations: 2` for the read and its continuation. Arm a 120-second timer that calls the adapter handle’s `cancel()`.
- End the attempt on the first answer, refusal, failure or timeout. Zero retries or resumes. Record the session and observed model, effort, tool result, continuation and usage where available. Retain any unresolved reservation. This task’s fixtures and CI stay offline.

Agent decision (2026-11-19, yolo): use the documented free allowance, two Mirror iterations and a 120-second cancellation deadline for the one granted turn. Why: this permits a fixture read and final answer within a bounded attempt. Alternatives: one iteration (rejected: it can end before Beam consumes the read); a paid allowance (rejected: the existing account evidence covers the free tier).

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on EN-MW2S3LG99DUC for ordering only (both write docs/PROVIDERS.md); depends on BF-MW33DBOAT759 for ordering only (both write tests/router-launch-sites.test.mjs; lib/router/eligibility.mjs and tests/router-eligibility.test.mjs, which BF-MWN35Z30QPNW writes, are ordered through it). It needs none of those tasks' behaviour.

Agent decision (2026-11-22, yolo): Cover AC1 at the existing complete-path promotion comparison and include lib/router/acceptance.mjs in the write set. Why: the regression reproduced a promotion when Mirror supplied tokens and no dollars. Alternatives: test reporting alone (rejected: it misses the false promotion); change the practical profile order (rejected: that order expresses task suitability).
