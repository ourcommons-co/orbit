---
id: BF-MX4OLBGRV02K
title: Choose a Mirror plan default model from its explicit hosted provider
type: BF
status: TODO
owner: operator
stream: needs_operator
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: agent
  via: drain
  drain: en-mx4lohg465om
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A two-field engine with provider mirror and model_provider reflection validates and launches the
      Reflection model with --api reflection. The corresponding OpenRouter two-field engine keeps its existing
      default; an explicit mismatched model/host or unknown host refuses.
    check:
      command: grep -qF 'D5 Mirror defaults match the selected host' tests/mirror-workers.test.mjs && node --test
        tests/mirror-workers.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: doc
      ref: docs/research/router-d5-results.md
    - kind: path
      ref: chain/plan-check.mjs
  outputs:
    - kind: path
      ref: chain/plan-check.mjs
      ac:
        - AC1
  effects:
    writes:
      - chain/plan-check.mjs
      - chain/harnesses.mjs
      - tests/mirror-workers.test.mjs
      - tests/harnesses.test.mjs
      - changelog.d/BF-MX4OLBGRV02K.md
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a231a5-7b4b-7800-9de8-96acdc900997, usage: { input: 68240, cache_read: 2717184, output: 7368 }, context_pct: 18.7 }
route: { class: ops, detail: "Local verification blocked: host load average exceeded 330; backlog observer fixture-read deadlines failed in affected run and focused rerun, mint symlink fixtures also failed. Affected run stopped to release load. AC1 passes (27 Mirror tests), registry passes (16). Reverify affected tests on a usable host and final-head ci-ok before merging." }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 98672241, its review and verifier, against the merged contract for EN-MVUIVYPUX0R3. See docs/research/router-d5-results.md for the merge SHA and verdict.

chain/plan-check.mjs:232 resolves an omitted model from the harness-wide OpenRouter default before validating the explicit reflection host at :241.

Root-cause hypothesis before implementation: chain/plan-check.mjs:232 resolves an omitted model from the harness-wide OpenRouter default before validating the explicit reflection host at :241. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 Mirror defaults match the selected host" in tests/mirror-workers.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

## Investigation

Hypothesis before runtime changes: plan-check resolves an omitted Mirror model from the harness-wide OpenRouter default before validating the explicitly selected Reflection host, then repeats that default in the snapshot. A two-field Reflection engine failing with a provider mismatch confirms it; successful validation and a Reflection snapshot would refute it.

Reproduction on parent f93219030d65b57fa22872f0e795367b749ebfae with only the regression added: `node --test --test-name-pattern='D5 Mirror defaults match the selected host' tests/mirror-workers.test.mjs` exited 1. The Reflection engine reported `engine.model_provider: must be "openrouter", the provider reflection/beam-1.0-501b-a23b's model row names`. This confirms the hypothesis at chain/plan-check.mjs:237 and the duplicate snapshot resolution at :336.

Agent decision (2026-12-01, yolo): keep explicit Mirror defaults per hosted provider in the harness registry and reuse the resolved model in the snapshot. Why: preserves existing OpenRouter and other harness defaults while making host choice authoritative. Alternatives: change the global Mirror default to Reflection (rejected: breaks the existing OpenRouter two-field engine); infer the first model row for a host (rejected: makes defaults depend on registry ordering).

The regression passes after the fix, including both fixture launches. Validation and the normalized snapshot now share one resolved model; the harness registry pins both hosted-provider defaults. The registry schema assertion also names the new optional field.

Sibling search: searched `default_model` and `model_provider` through chain/, ops/, and lib/. The duplicate snapshot resolution is part of this fix. Other harness-default reads are display/report fallbacks, not Mirror plan validation/launch selection; Ops/headless selection is already tracked by BF-MX4OL9P7K5YR. No new initiative work identified.

Local verification: AC1's exact grep-and-test command exited 0 (27 tests); the registry file also passed (16 tests). Proposed DONE closure remains conditional on final-head ci-ok and merge. AC2 is deliberately unmarked pending CI evidence.

## Verification blocked (2026-12-02)

The 170-file affected run was stopped after about 40 minutes with host load averages above 330. It reported 3,040 passes, 12 failures and 52 cancellations (including interruption effects). Before interruption, three backlog observer tests failed on fixture-read deadlines (also reproduced in a focused rerun); two mint symlink cases timed out with ETIMEDOUT/SIGTERM, one while fetching its local fixture origin. The complete Mirror worker file passed independently (27 tests), and its second execution in the broad run also passed. These failures do not establish a Mirror regression, but the required local affected-green prerequisite is unmet. Route to Ops for verification on a usable host; keep AC2 pending and the PR open without auto-merge. The earlier proposed closure is withdrawn until verification succeeds. No unrelated runtime fix or new task was minted.
