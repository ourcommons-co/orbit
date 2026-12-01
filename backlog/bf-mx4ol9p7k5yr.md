---
id: BF-MX4OL9P7K5YR
title: Expose an explicit OpenRouter host selection through Mirror dispatch
type: BF
status: TODO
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
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet 98672241, its review and verifier, against the merged contract for EN-MVUIVYPUX0R3. See docs/research/router-d5-results.md for the merge SHA and verdict.

ops/mirror_dispatch.mjs:387 forwards model but no host; ops/dispatch_headless.mjs:155,173,182 hard-codes BEAM. The adapter accepts openrouter but both dispatch entry points cannot select it.

Root-cause hypothesis before implementation: ops/mirror_dispatch.mjs:387 forwards model but no host; ops/dispatch_headless.mjs:155,173,182 hard-codes BEAM. The adapter accepts openrouter but both dispatch entry points cannot select it. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 explicit Mirror host reaches dispatch" in tests/mirror-dispatch.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.
