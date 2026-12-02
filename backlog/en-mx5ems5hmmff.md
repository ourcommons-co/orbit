---
id: EN-MX5EMS5HMMFF
title: Optimize Router model selection and tier routing into orbit-best-guess-v2 from paired benchmark evidence
type: EN
status: TODO
owner: operator
stream: needs_operator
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
    done: true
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
      - lib/router/modes.mjs
      - lib/router/unattended.mjs
      - lib/router/check-upgrades.mjs
      - lib/durable-plan-dispatch.mjs
      - lib/status.mjs
      - ops/router.mjs
      - ops/status.mjs
      - ops/systems_state.mjs
      - ops/dispatch_headless.mjs
      - ops/drain.mjs
      - plugin/lib/config.mjs
      - docs/CONFIG.md
      - tests/helpers/practical-router.mjs
      - tests/operator-help.test.mjs
      - tests/orbit-status.test.mjs
      - tests/ops-systems-state.test.mjs
      - tests/config.test.mjs
      - backlog/en-mx5u4ax98us5.md
      - backlog/bf-mx5u4b3imou9.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: high
  complexity: complex
route: { class: ops, detail: "access: AC2's stratified paired router_benchmark trials need an operator-provided disposable runner with provider-only logins and CLAUDE_CODE_OAUTH_TOKEN for the Claude arms; a headless dispatch on the operator machine cannot provide them. v2 code, docs, ledger evidence and the paired-run plan are in the PR; run the matrix in docs/research/router-frontier-benchmark.md (orbit-best-guess-v2, 'The paired run that would move a leader'), record its rows there, then mark AC2 and close." }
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

## Agent decisions

- Agent decision (2026-12-02, yolo): run no paired `ops/router_benchmark.mjs` trial from this headless dispatch; record 0 paired rows, the launch ledger as observational evidence, and the paired run's plan, and route the paired run to the operator. Why: Claude arms need `CLAUDE_CODE_OAUTH_TOKEN` (absent), the protocol needs a disposable runner with provider-only logins, hour-long trials on the dispatch machine would draw on the subscriptions live drains use, and the runner cannot score `small` or `extraction`. Alternatives: run a Codex-and-Gemini-only matrix on this machine (rejected: breaks the protocol's runner rule, contends with live quota, and still ranks no Claude arm); reorder leaders from public leaderboards and the ledger (rejected: the rubric moves a profile only on paired wins, and the ledger's rows are unpaired).
- Agent decision (2026-12-02, yolo): v2 keeps every v1 leader and order, adds `sonnet-medium` to `small` (and `ordinary`), and places the five EN-MX4KRPJM16HU profiles behind each tier's v1 entries; `RECOVERY` is unchanged. Why: the only evidence-backed change is the pinned-Claude `small` hold in the ledger; nothing local ranks one profile above another. Alternatives: put `sonnet-medium` ahead of `sol-low` on `small` (rejected: no outcome supports it, and it would move unpinned launches); use `fable-low` as the `small` Claude fallback (rejected: the task names `sonnet-medium` first, and `fable-low` pins Fable 5.1 at low effort, which no small-implementation outcome supports).
- Agent decision (2026-12-02, yolo): an activation recorded under `orbit-best-guess-v1` is superseded: every reader treats it as no activation and the diagnostics name the re-activation step; a project config naming v1 still opts in and routes under v2. Why: activation evidence is policy-specific by design, and a config that kept working avoids a pull request in every adopter project. Alternatives: keep routing v1 records until they expire (rejected: their compatibility evidence never covered v2's ladders); keep throwing `invalid activation record` (rejected: crashes launches with no guidance).
- Agent decision (2026-12-02, yolo): widen `effects.writes` to every file that reads the policy name or its activation (config validation, status, dispatch, drain and router messages, G5 gate check) and the two found-work tasks. Why: promoting `POLICY_VERSION` without them would switch practical routing off for every project whose config names v1. Alternatives: keep `POLICY_VERSION` at v1 and version only the ladders (rejected: AC1 requires the promotion); bump the version and leave those readers comparing against v1 strings (rejected: silent routing loss and stale guidance).
- Agent decision (2026-12-02, yolo): no change to `lib/router/characterization.mjs`; `eligibility.mjs` changes only where it reads the policy name. Why: the ledger's one systematic mismatch (reversibility unknown on 122 of 127 low-consequence yolo launches) was fixed by BF-MX4KRPE43MX2 and is 0 of 18 since. Alternatives: lower the consequence floor for declared-small high-consequence work (rejected: the floor is intended); demote unknown reversibility to small-eligible (rejected: weakens the coverage rule decision 1A set).
