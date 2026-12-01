---
id: BF-MX4OL9P7K5YR
title: Expose an explicit OpenRouter host selection through Mirror dispatch
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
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
    text: An explicit OpenRouter host reaches both Ops and headless Mirror preparation, preflight and launch
      records with its matching model, endpoint and key-presence check. Reflection remains the default. With
      only a fixture OpenRouter key the explicit route is not refused for missing Reflection credentials;
      unknown hosts and endpoint overrides still refuse before spawn. Document the selected host in the
      provider guide and operator help, and add an adopter changelog fragment naming the default and how to
      keep the explicit alternative.
    check:
      command: grep -qF 'D5 explicit Mirror host reaches dispatch' tests/mirror-dispatch.test.mjs && node --test
        tests/mirror-dispatch.test.mjs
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
      ref: ops/mirror_dispatch.mjs
  outputs:
    - kind: path
      ref: ops/mirror_dispatch.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/mirror_dispatch.mjs
      - ops/dispatch_headless.mjs
      - ops/agents.zsh
      - bin/orbit
      - tests/mirror-dispatch.test.mjs
      - docs/PROVIDERS.md
      - lib/operator-help.mjs
      - tests/operator-help.test.mjs
      - changelog.d/bf-mx4ol9p7k5yr.md
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a231d5-94e6-75c2-9646-c1c77c4e7170, usage: { input: 109589, cache_read: 2971136, output: 11995 }, context_pct: 26.8 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 98672241, its review and verifier, against the merged contract for EN-MVUIVYPUX0R3. See docs/research/router-d5-results.md for the merge SHA and verdict.

ops/mirror_dispatch.mjs:387 forwards model but no host; ops/dispatch_headless.mjs:155,173,182 hard-codes BEAM. The adapter accepts openrouter but both dispatch entry points cannot select it.

Root-cause hypothesis before implementation: ops/mirror_dispatch.mjs:387 forwards model but no host; ops/dispatch_headless.mjs:155,173,182 hard-codes BEAM. The adapter accepts openrouter but both dispatch entry points cannot select it. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 explicit Mirror host reaches dispatch" in tests/mirror-dispatch.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

## Implementation evidence

Hypothesis before runtime changes: the CLI drops the host and headless preflight/preparation hard-code Reflection. A fixture CLI prepare with --host openrouter should instead record openrouter and its slug; recording Reflection confirms the hypothesis, while recording OpenRouter would refute it.

Reproduction on parent runtime: `node --test --test-name-pattern='D5 explicit Mirror host reaches dispatch' tests/mirror-dispatch.test.mjs` failed: provider actual reflection, expected openrouter (tests/mirror-dispatch.test.mjs:181). Confirmed at ops/mirror_dispatch.mjs:414 (prepare omitted provider), ops/dispatch_headless.mjs:255 (Reflection-only preflight), :516/:554 (Reflection preparation and launch identity). Selecting the host as a provider/model pair and carrying it through each boundary fixes the cause. Readiness checks the selected hosted key_env directly before optional provider-key lookup: provider-key has no OpenRouter Keychain service, so relying on it alone falsely reports a missing fixture OPENROUTER_API_KEY. The same regression covers that boundary.

Agent decision (2026-12-02, yolo): expose --host reflection|openrouter for pinned Mirror dispatch, with the host's matching default Beam id and existing records preserving resumes. Why: explicit, reversible selection keeps Reflection default and prevents automatic routing from replacing the requested host. Alternatives: environment-only host selection (rejected: implicit state obscures the requested route); change the default to OpenRouter (rejected: violates the qualified Reflection default).

Verification: the named regression fails on the parent runtime and passes with the fix. The AC1 check passed (32 tests), including the real Ops task and orbit dispatch shell paths with only a fixture OpenRouter key, matching launch identity, unknown-host/key/endpoint refusals, and the existing default/failure/resume coverage. zsh -n ops/agents.zsh and shellcheck -S warning bin/orbit passed. No live providers were called. Closure is proposed conditional on final-head ci-ok; AC2 remains unset locally.

Sibling search: inspected Mirror ready/prepare/run callers, headless monitor/recovery, stranded resumes and chain/mirror-agent.mjs. Resumes and workers carry their recorded/explicit pair. The adapter-only default-model discrepancy is already tracked by BF-MX4OLBGRV02K; no new in-scope work was found.

Affected validation: `orbit test affected` selected 150 files; `node --test --test-concurrency=4 <selected files>` finished with 4098 passes and one failure in the unchanged foreground trash cleanup case (tests/ops-worktrees.test.mjs:1233, resident process group still present after 10000 ms). `node --test --test-name-pattern='foreground trash publication stalled lock' tests/ops-worktrees.test.mjs` then passed in isolation (1 test). No cleanup code or timing thresholds were changed. This unrelated cleanup observation is outside the initiative and is recorded without minting; final-head CI remains authoritative.
