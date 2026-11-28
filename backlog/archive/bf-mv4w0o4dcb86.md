---
id: BF-MV4W0O4DCB86
title: Pin token color fixtures independently of inherited NO_COLOR
type: BF
status: DONE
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
    done: true
    covers: regression-test
    text: With NO_COLOR=1 inherited, the token fixtures explicitly select their intended color mode and all ops-tokens tests pass; record the before/after failure of the four affected color cases while preserving dedicated NO_COLOR coverage.
    check:
      command: NO_COLOR=1 node --test tests/ops-tokens.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: env -u CHAIN_PROVIDER NO_COLOR=1 npm test
      expected_exit: 0
---

After the operator landed the shared style module in PR #214, tests/ops-tokens.test.mjs inherits NO_COLOR=1 from the Codex launcher. Four cases fail: "codex: the pane and actual menu row say on credits in amber and retain the window and reading time", "renderPane fits any width and colours a provider by its level", "preview: bars coloured green, amber and red by the warn and stop thresholds", and "preview: a stale reading says how old it is on its header, dim; a fresh one does not". All four pass with NO_COLOR unset.

Root-cause hypothesis: runtime styles correctly honor NO_COLOR, while these color-specific fixture tests implicitly require ANSI mode. Confirm by pinning the fixtures' color intent and rerunning with NO_COLOR=1. Keep production NO_COLOR behavior and its dedicated assertions; inspect siblings for inherited preference assumptions. This is a sibling of BF-MV4V6HGGCH2E, which covers the provider environment instead.

Agent decision (2026-10-12, yolo): mint this follow-up and keep its implementation outside unit 5. Why: open-file does not change token rendering or color preferences. Alternative: expand the open-file unit into test-environment repair (rejected as unrelated scope). Program mint slot 13. Ordinary-CI verification unsets NO_COLOR only in the test child environment.

Implemented together with BF-MV7SME3O93PA: tests/helpers/ansi-env.mjs clears inherited NO_COLOR before
production imports and shell children in the three Ops ANSI fixture files. Production styling is unchanged.
Baseline evidence and the confirmed import-time cause are recorded in BF-MV7SME3O93PA. A focused baseline
run reproduced all four token assertions and all four menu-row assertions plus seven UI ANSI assertions.
The new failed-provider ANSI regression failed before the preload; explicit NO_COLOR=1/0 children preserve
plain output and visible diagnostics. Existing shell and JavaScript no-color checks remain intact.

AC1 verification: `NO_COLOR=1 node --test tests/ops-tokens.test.mjs tests/ops-ui.test.mjs tests/ops-tooling.test.mjs`
passed all 186 tests (106.4 seconds), including this task's complete test files. Independent review: no findings.

AC2 verification: `NO_COLOR=1 npm test` passed 1931/1931 tests in 1087.7 seconds. CHAIN_PROVIDER
was absent from the invoking environment, equivalent to this task's `env -u CHAIN_PROVIDER NO_COLOR=1 npm test`.
