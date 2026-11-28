---
id: BF-MV6QHIXCVRWQ
title: Isolate context and token-pane tests from inherited Codex provider and color settings
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: agent, program: 2026-10-11-3, run: 2026-10-11-3-socrates-einstein-3-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: With NO_COLOR=1 and CHAIN_PROVIDER=codex inherited, the context and token-pane tests still pass using their intended fixture provider and color mode. Their CLI cases never consult the real operator's sessions; product NO_COLOR behavior remains plain. The regression fails on the parent implementation, with both affected classes represented.
    check:
      command: env NO_COLOR=1 CHAIN_PROVIDER=codex node --test tests/context-pct.test.mjs tests/ops-tokens.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while verifying Einstein in run 2026-10-11-3-socrates-einstein-3-0-1, unit 1.
The Codex launch environment sets CHAIN_PROVIDER=codex and NO_COLOR=1. A plain npm test
then produces false failures in the context CLI fixture cases and token-pane ANSI assertions.
Removing those variables from the test subprocess made all affected context and token tests pass;
the unrelated documentation-index failure was corrected in the Einstein feature.

Root-cause hypothesis: tests/context-pct.test.mjs:46 invokes the CLI without pinning the fixture's
Claude provider, and :66 copies process.env into its temporary-HOME child. The color tests at
tests/ops-tokens.test.mjs:404 and :540 inherit NO_COLOR, while ops/style.mjs:9 correctly disables
SGR under that flag. Confirm by running AC1 on the parent; refute if the same failures occur with
both variables absent. Fix the test environment or explicit test mode, not the product contracts.

Tests that prove it: retain the existing fixture CLI assertions with explicit isolated provider
settings, exercise color output in a controlled subprocess/module environment, and keep a separate
NO_COLOR assertion that expects plain output. Build scratch HOME/session fixtures; never read a
real operator transcript. Search callers and sibling tests for the same inherited-environment pattern
and record any remaining siblings as found work. Record the confirmed cause and regression result
before closing this task.

Agent decision (2026-10-13, yolo): closed as a duplicate of BF-MV3UXFSPDEY4 (context-pct inherits CHAIN_PROVIDER) and BF-MV4W0O4DCB86 (ops-tokens fixtures inherit NO_COLOR), both TODO with checks. Why: the same tests and the same cause; one fix each. Alternatives: keep all three open (rejected: the same work twice); merge them into this one (rejected: the older two already carry criteria and checks).
