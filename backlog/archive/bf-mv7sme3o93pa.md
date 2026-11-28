---
id: BF-MV7SME3O93PA
title: Make ANSI styling tests independent of inherited NO_COLOR
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: ANSI styling tests pass with inherited NO_COLOR=1 by explicitly controlling their color environment; retain coverage that production honors NO_COLOR.
    check:
      command: NO_COLOR=1 node --test tests/ops-tokens.test.mjs tests/ops-ui.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes with NO_COLOR inherited or unset.
    check:
      command: NO_COLOR=1 npm test && env -u NO_COLOR npm test
      expected_exit: 0
---

The knowledge unit's unchanged baseline fails ANSI assertions when the invoking environment sets
`NO_COLOR=1`. For example, `node --test --test-name-pattern='a stale reading says'
tests/ops-tokens.test.mjs` fails at line 590 because its output has no dim escape sequence;
the identical command with `env -u NO_COLOR` passes. Other color assertions in ops-ui and
ops-tokens and ops-tooling fail in the same baseline (20 failures out of 1795 tests).

Root-cause hypothesis: tests inherit the host color preference while requiring ANSI output.
`ops/style.mjs` correctly reads NO_COLOR at module load. Control the test environment before
loading the module or spawning a shell, and preserve an explicit no-color production test.
The paired command above confirms the hypothesis; this is test isolation, not a production
styling change.

Tests that prove it: reproduce the named failure under NO_COLOR=1 before the fix; exercise
real rendered output with color enabled and disabled in isolated environments. Search the
nearby styling tests for the same inheritance pattern, then run both full-suite commands.

Investigation (2026-10-15): baseline 682983413c843160c2091f5c912359e9a865cdb0.
`NO_COLOR=1 node --test --test-name-pattern='a stale reading says' tests/ops-tokens.test.mjs`
failed at tests/ops-tokens.test.mjs:590 (missing dim SGR); the identical command prefixed with
`env -u NO_COLOR` passed. A focused sibling run reproduced four token, four menu-row and seven UI
ANSI failures. The new named failed-provider rendering case also fails its red-SGR assertion under
NO_COLOR=1 before the fix; its explicit NO_COLOR=1 and NO_COLOR=0 cases already pass.

Confirmed hypothesis before implementation: ops/style.mjs:10 snapshots the host NO_COLOR at import;
tests/ops-tokens.test.mjs:12 statically imports tokens before any fixture setup, and shell rendering
helpers inherit process.env. Clearing NO_COLOR before those imports and child launches should make
ANSI assertions pass; continued missing escapes would refute this explanation. Production is correct.

Agent decision (2026-10-15, yolo): use one test-only preload in the three ANSI fixture files and close BF-MV4W0O4DCB86 and BF-MV5ALKJGR946 with this task. Why: the existing no-chain-env preload establishes the same isolation pattern, including static imports and shell children, and all three tasks own this defect. Alternatives: patch each spawn separately (rejected: misses transitive static imports and adds duplicated setup); change production styling (rejected: NO_COLOR must continue to suppress ANSI).

Sibling search: tests' ANSI assertions and NO_COLOR setup were inspected. The affected Ops files are
covered by these three assigned tasks; memory-view, unblock, Einstein, Socrates and program fixtures
already isolate color or assert plain output. No additional out-of-scope color defect found.

Fix: test-only ansi-env preload before production imports in all three Ops files. No production changes.
Regression checks under NO_COLOR=1 and unset each pass the stale-reading case, three failed-provider
rendering modes and the two existing plain-output tests. AC1: all 186 tests passed in 106.4 seconds.
Independent review found no actionable issues. Lesson: none (the invariant is captured by regression tests).

Final suite verification: `NO_COLOR=1 npm test && env -u NO_COLOR npm test` exited 0.
Each run passed 1931/1931 tests with zero failures or skips (1087.7s and 792.0s respectively).
CHAIN_PROVIDER was absent throughout, so these runs also verify the narrower tasks' env -u CHAIN_PROVIDER
suite checks. All three affected files passed within each full suite. No timing rerun or weakened assertion
was needed. Lesson: none; no additional found work.
