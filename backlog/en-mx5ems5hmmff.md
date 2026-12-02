---
id: EN-MX5EMS5HMMFF
title: Optimize Router model selection and tier routing into orbit-best-guess-v2 from paired benchmark evidence
type: EN
status: TODO
owner: agent
stream: implement
points: 5
depends_on:
  - EN-MX4KRPQ1Q1OJ
  - BF-MX3WI4TYVTEF
blocked_reason: null
created: 2026-12-02
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "`lib/router/profiles.mjs` promotes `POLICY_VERSION` to `orbit-best-guess-v2` with evidence-backed `PREFERENCES` and `RECOVERY` ladders over the post-DeepSeek frontier roster (including `carbon-sub-high`/`carbon-high`, `sonnet-medium`/`sonnet-high`, and `astra-62-high`), ensures every preference tier including `small` carries an eligible Claude fallback so pinned `--provider claude` never refuses `small` tasks with `capable-profile-unavailable`, applies any benchmark-justified tier boundary fixes in `lib/router/characterization.mjs` / `lib/router/eligibility.mjs`, and handles `orbit-best-guess-v1` -> `orbit-best-guess-v2` activation transition cleanly in `lib/router/activation.mjs`."
    check:
      command: node --test tests/router-practical.test.mjs tests/router-grants.test.mjs tests/router-eligibility.test.mjs tests/router-dispatch-choice.test.mjs tests/dispatch-headless.test.mjs
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "`docs/research/router-frontier-benchmark.md` records the stratified paired `ops/router_benchmark.mjs` trial results and rationale governing `orbit-best-guess-v2`, `docs/ROUTER.md` and `docs/ROUTER-ADOPTING.md` document `orbit-best-guess-v2` and the re-activation step, and `changelog.d/` holds a fragment describing the policy update and re-activation step."
    check:
      command: grep -q 'orbit-best-guess-v2' docs/ROUTER.md && grep -q 'orbit-best-guess-v2' docs/research/router-frontier-benchmark.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: lib/router/profiles.mjs
    - kind: path
      ref: lib/router/characterization.mjs
    - kind: path
      ref: lib/router/eligibility.mjs
    - kind: path
      ref: lib/router/activation.mjs
    - kind: path
      ref: ops/router_benchmark.mjs
    - kind: doc
      ref: docs/research/router-frontier-benchmark.md
    - kind: doc
      ref: docs/ROUTER.md
    - kind: doc
      ref: docs/ROUTER-ADOPTING.md
  outputs:
    - kind: path
      ref: lib/router/profiles.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/router/characterization.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/router/activation.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/research/router-frontier-benchmark.md
      ac:
        - AC2
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC2
  effects:
    writes:
      - lib/router/profiles.mjs
      - lib/router/characterization.mjs
      - lib/router/eligibility.mjs
      - lib/router/activation.mjs
      - tests/router-practical.test.mjs
      - tests/router-grants.test.mjs
      - tests/router-eligibility.test.mjs
      - tests/router-dispatch-choice.test.mjs
      - tests/dispatch-headless.test.mjs
      - docs/ROUTER.md
      - docs/ROUTER-ADOPTING.md
      - docs/research/router-frontier-benchmark.md
      - changelog.d/*.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: complex
---

Following `EN-MX4KRPJM16HU` (3 added frontier profiles), `EN-MX4KRPQ1Q1OJ` (`ops/router_benchmark.mjs`), and `BF-MX3WI4TYVTEF` (DeepSeek retirement), replace the hand-guessed `orbit-best-guess-v1` routing ladders with an empirically validated `orbit-best-guess-v2` policy.

Scope:
1. **Empirical evaluation:** Run stratified paired trials via `ops/router_benchmark.mjs` across Orbit and an adopted downstream project covering `extraction`, `small`, `ordinary`, `complex`, and `consequential` tiers over the post-DeepSeek frontier roster (`gemini-4-{hydrogen,carbon,neon}`, `claude-{fable,sonnet-5-5,opus-5-5}`, `gpt-{6.1-sol,6-astra,6.2-astra}`, and `beam` where bounded). Record pass rate, CI rounds, scope/hook cleanliness, cost, and wall-clock latency in `docs/research/router-frontier-benchmark.md`.
2. **Policy & tier optimization (`orbit-best-guess-v2`):**
   - Update `PREFERENCES` and cross-provider `RECOVERY` in `lib/router/profiles.mjs` based on measured tier efficiency and pass rates.
   - Ensure every preference tier — specifically including `PREFERENCES.small` — carries an eligible Claude fallback (e.g. `sonnet-medium` or `fable-low`) so pinned `--provider claude` launches never refuse `small` tasks with `capable-profile-unavailable` under `router.mode: automatic`.
   - Audit `lib/router/characterization.mjs` and `lib/router/eligibility.mjs` for misclassified task complexity/consequence/reversibility tiers and tighten any documented mismatches.
   - Keep `lib/router/activation.mjs` backward-compatible when reading older `orbit-best-guess-v1` activations (clear re-activation guidance, no crashes).
3. **Tests & docs:** Update unit/integration tests covering `orbit-best-guess-v2` selection, recovery, `small`-tier Claude eligibility, and activation transition; update `docs/ROUTER.md`, `docs/ROUTER-ADOPTING.md`, and add a `changelog.d/` fragment. Coordinate with deferred phase-routing task `T-MW4MLM2IOHZU` where relevant without pulling phase-routing implementation into this PR.
