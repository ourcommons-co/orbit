---
id: EN-MX5U4AX98US5
title: Score small and extraction tiers in the Router frontier benchmark
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/router_benchmark.mjs` accepts `small` and `extraction` task tiers and the profiles their `PREFERENCES` ladders name (`hydrogen-sub-low`, `sol-low`, `sonnet-medium`, `fable-low`), runs an `extraction` arm read-only, and still refuses an unknown tier or profile; fixture tests cover a scored `small` trial, a read-only `extraction` trial whose write counts as a scope violation, and both refusals."
    check:
      command: node --test tests/router-benchmark.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "`docs/ROUTER.md` (Historical profile benchmark) lists the new tiers and profiles and how an extraction arm is scored, and `docs/research/router-frontier-benchmark.md` drops the `small`/`extraction` gap from its found work."
    check:
      command: grep -q 'extraction' docs/ROUTER.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/router_benchmark.mjs
    - kind: path
      ref: lib/router/profiles.mjs
    - kind: doc
      ref: docs/research/router-frontier-benchmark.md
  outputs:
    - kind: path
      ref: ops/router_benchmark.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/ROUTER.md
      ac:
        - AC2
  effects:
    writes:
      - ops/router_benchmark.mjs
      - tests/router-benchmark.test.mjs
      - docs/ROUTER.md
      - docs/research/router-frontier-benchmark.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a23f6c-e894-7362-b245-892aa9104c6d, usage: { input: 71802, cache_read: 1218816, output: 6390 }, context_pct: 18.2 }
---

Found while writing `orbit-best-guess-v2` (EN-MX5EMS5HMMFF). `ops/router_benchmark.mjs` scores only `ordinary`,
`complex` and `consequential` tasks (`TIERS`) over nine frontier profiles (`FRONTIER`), so the paired run that would
rank the `small` and `extraction` ladders, including the `sonnet-medium` Claude fallback v2 added to `small`, cannot be
expressed in a manifest. Extend the runner to those tiers and profiles. An extraction arm should run with the
harness's read-only boundary, and any changed path counts as a scope violation.

## Tests that prove it

Fixture tests in tests/router-benchmark.test.mjs, run through the module's real entry point over a scratch git
repository and stub provider CLIs, as the existing benchmark tests do: one named test per tier added, plus the
refusals of an unknown tier and of a profile outside the allowed set.

## Agent decisions

Agent decision (2026-12-04, yolo): extend the explicit benchmark allowlist by the four AC1 profiles and refuse extraction matrices containing a harness without read-only support. Why: this preserves the existing provider boundary and rectangular matrix while enforcing extraction isolation before any trial. Alternatives: allow every Router profile (rejected: adds paid and unsupported provider paths outside AC1); run Antigravity extraction with prompt-only restrictions (rejected: no qualified read-only boundary).
