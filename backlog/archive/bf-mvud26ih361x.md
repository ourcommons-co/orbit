---
id: BF-MVUD26IH361X
title: Select tests importing other test modules without coverage routes
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 3
depends_on: [T-MVTP1RMMMNKM]
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Add the live guard 'R16: every test module a test imports selects that test' using literalImports and unroutedReads. Re-derive missing direct literal relative imports of tracked tests/**/*.mjs modules from tracked tests, subtract existing routes, demonstrate the red guard, then add only missing readers to a dedicated extra map. Leave the selector and primary map unchanged."
    check:
      command: "grep -Fq 'R16: every test module a test imports selects that test' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The named fixture 'an unrouted test-module import is reported; fixture paths are excluded' reports each static, side-effect and dynamic importer separately; routing a reader through primary or extra rows clears only its diagnostic. Exclude untracked modules and tests, comments, quoted examples, bare paths, fixture writes and joins off temporary repositories. Keep copied inventoryProject fixtures fully routed."
    check:
      command: "grep -Fq 'an unrouted test-module import is reported; fixture paths are excluded' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "The named case 'CLI selects test-module importers for module-only commits' proves tests/helpers/child-status.mjs selects tests/backlog-cli.test.mjs, tests/helpers/ops-fixture.mjs selects tests/test-affected.test.mjs, and tests/scan.test.mjs selects tests/program-state.test.mjs. Each reader exists at the fixture base and each committed diff is only its imported module. Demonstrate each case fails against parent maps. An unrelated notes.txt commit selects none of these readers."
    check:
      command: "grep -Fq 'CLI selects test-module importers for module-only commits' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18b61-6e8a-7491-aac5-cf0a7119a03e, usage: { input: 75614, cache_read: 1896064, output: 12360 } }
---

Found while checking siblings for T-MVTP1RMMMNKM on parent
`00a5fd99ab6e80cfa008d01b3cba68b0ac547c00`: the direct-literal-import scan reports 439 unrouted pairs across
41 tracked modules under tests/. Most are helpers; one fixture module and a test-file import are also present.
Examples: tests/helpers/child-status.mjs -> tests/backlog-cli.test.mjs;
tests/helpers/ops-fixture.mjs -> tests/test-affected.test.mjs;
tests/fixtures/merge-lock-adapter.mjs -> tests/ops-chain-watch.test.mjs;
tests/scan.test.mjs -> tests/program-state.test.mjs.

Re-derive with literalImports, namedPaths and unroutedReads from tests/review-inventory.test.mjs: enumerate
tracked tests, resolve literal relative imports against each test directory, retain tracked tests/**/*.mjs targets,
and subtract the primary and every extra-directory map. The scan checked all tracked tests, not only tests
already listed by a map. Source strings, comments and generated imports are not direct imports.

Root-cause hypothesis: ops/test_affected.mjs:55-56 unions explicit rows; changing a helper does not discover its
importers. Even changing a *.test.mjs file selects that file and inventory, but not a different test importing it.
Confirm with the live guard and the three module-only committed-change cases; complete routes with missing
selection would refute the hypothesis. T-MVTP1RMMMNKM supplies the shared literalImports helper.

Scope: direct literal imports only, including helpers, fixture modules and other test modules. Reads, spawns,
generated imports and transitive walking are excluded. Use fixture repositories, with no install or update.
The inventoryProject helper copies the guard into a small repository: route its copied helper imports there,
without exempting the live guard. Keep unrelated-change controls.

## Tests that prove it

- AC1's live guard and AC3's three one-module commits are named reported-input regressions, red on the parent
  maps and green after adding rows. Assert readers exist at base and each committed diff is exactly one module.
- AC2 is the failure-mode case: every unrouted reader produces its own diagnostic, each added route clears only
  that diagnostic, and ignored fixture/untracked paths produce none. AC3 retains a negative control.

Agent decision (2026-10-30, yolo): capture test-module imports as a separate 3-point bugfix depending on T-MVTP1RMMMNKM. Why: the sibling scan confirms omitted importers outside the assigned lib scope and the shared helpers are reusable. Alternatives: expand the lib fix (rejected: violates its explicit scope); add a transitive selector (rejected: unnecessary for direct missing map rows).

## Reproduction and root cause

Dispatch parent: `14bd111f` (unchanged selector and maps). Before adding any routes, ran
`node --test --test-name-pattern='R16: every test module|CLI selects test-module importers' tests/review-inventory.test.mjs tests/test-affected.test.mjs`.
The live guard failed with 442 missing pairs across 42 tracked test modules. All three module-only
committed-change subtests failed independently: child-status selected nothing; ops-fixture selected seven
existing readers but omitted test-affected; scan selected itself, inventory and operator-docs but omitted
program-state. Each fixture asserts all readers exist at base and the committed diff is exactly its one
module. The unrelated notes.txt committed-change control passed.

Hypothesis before the fix: `ops/test_affected.mjs:55-56` unions explicit map rows, so a test module's
unrouted direct importers are omitted. Changing a test also selects itself and inventory (lines 36-39),
but cannot discover another importer. The missing rows and independent CLI failures confirm this;
complete rows with missing CLI selection would refute it. Reuse the literal-import guard and fill
only absent routes, leaving both the selector and primary map unchanged.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queries: project: "Why were explicit coverage maps chosen for test affected instead of import graph traversal?"; testing-and-verification: "Prefer module-only committed-change regressions and unrelated-change controls when repairing affected-test coverage."; code-design-and-refactoring: "Prefer missing declarative coverage rows over an import graph traversal when the existing selector already unions explicit routes."; reliability-and-operations: "Prefer failing with one actionable diagnostic per missing dependency route when validating maintained test coverage." (CLI hybrid/rerank, session 1d7a539f-8c50-4a1c-9026-12d5d01bd670; four fitting entries read after reproduction and before the fix.)
- PH2FDFECB3D4766F3F8D9D-S1-AFFECTED_SET_MAP_NOT_IMPORT_GRAPH: applied: dedicated extra-map rows; selector and primary map unchanged.
- WELC-02-TESTS_DETECT_CHANGE: applied: three isolated module commits plus unchanged notes.txt control in test-affected.
- POSD-02-UNKNOWN_UNKNOWNS: applied: live inventory guard exposes each hidden importer-to-route dependency.
- PP-03-DONT_ASSUME_PROVE_IT: applied: reproduced the real omissions and scanned sibling imports across all tracked tests.

## Fix and decisions

Added only the 442 missing readers, grouped by 42 imported modules, to
`tests/fixtures/review-coverage-extra/test-module-imports.json`. The new R16 guard reuses
`literalImports` (and its `namedPaths` resolution) plus `unroutedReads`; it checks every tracked test.
The failure-mode fixture covers helper, fixture and test modules, static/side-effect/dynamic syntax,
primary/extra routes clearing one diagnostic each, and excluded source examples and untracked paths.
The copied inventoryProject fixture explicitly routes its two copied helper imports, without an exemption.

Agent decision (2026-10-30, yolo): re-derive the route set at the dispatch parent and add all 442 missing pairs in one dedicated extra map. Why: the original 439-pair snapshot has grown and AC1 requires current tracked direct imports. Alternatives: freeze the original snapshot (rejected: leaves the live guard red); change the selector to walk imports (rejected: outside scope and contrary to the maintained-map design).

## Found work

- T-MVTP1SFJ014Q (existing TODO): reconfirmed its 31 experimental-import omissions across 10 modules and
  appended evidence there. No new task minted; no additional out-of-scope direct-import gaps found.

Lesson: none. The violated invariant is captured by the live guard.

## Local verification

- AC1 exact check: exit 0, 25 inventory tests pass.
- AC2 exact check: exit 0, 25 inventory tests pass.
- AC3 exact check: exit 0, 50 affected-selection tests pass.
- The focused red command above passes after adding routes (7 tests, including the parent case).
- Verified all 442 added pairs match the pre-fix missing set, without duplicating any existing route.
- AC4 remains pending the final PR head's required ci-ok run. Closure is proposed conditional on CI;
  the suite-green command and local mark are unchanged. No local full-suite run.
