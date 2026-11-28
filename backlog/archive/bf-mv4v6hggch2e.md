---
id: BF-MV4V6HGGCH2E
title: Isolate context percentage fixture tests from an inherited Codex provider
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-12
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-ops-surfaces-0-3, unit: 5 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: With CHAIN_PROVIDER=codex inherited, all context-pct fixture tests pass; the Claude fixture commands explicitly select their fixture provider while Codex coverage still selects Codex. Record the before/after regression result.
    check:
      command: CHAIN_PROVIDER=codex node --test tests/context-pct.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: CHAIN_PROVIDER=codex npm test
      expected_exit: 0
---

The two CLI tests in tests/context-pct.test.mjs assume the Claude provider but their child commands inherit CHAIN_PROVIDER. In a Codex batch unit, `node --test tests/context-pct.test.mjs` reports 5 passing and 2 failing; `env -u CHAIN_PROVIDER node --test tests/context-pct.test.mjs` reports 7 passing. The full suite's baseline reproduced the same two failures before open-file implementation.

Root-cause hypothesis: the CLI correctly defaults its provider from the environment, while these fixture tests do not declare which format their fixture contains. Confirm by pinning the Claude fixture child invocations to their format and running the file with CHAIN_PROVIDER=codex. Preserve the production provider selection and existing Codex coverage; inspect nearby fixture tests for the same inheritance pattern.

Agent decision (2026-10-12, yolo): mint this separate bugfix and keep its implementation outside open-file unit 5. Why: this unit does not change context percentage behavior. Alternative: expand unit 5 to repair the test isolation (rejected: unrelated scope). Program mint slot 12. The feature suite can be verified in a child environment with CHAIN_PROVIDER unset, matching ordinary CI; unit usage and context commands remain explicitly Codex.

Agent decision (2026-10-12, yolo): closed as a duplicate of BF-MV3UXFSPDEY4 (minted by program 2026-10-11-3's
boundary in #176 from tooling unit 1's found list, still TODO with checks). Why: the same two context-pct CLI tests
and the same cause; one fix, one task. Alternatives: keep both open (the same work twice).
