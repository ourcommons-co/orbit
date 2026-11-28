---
id: T-MVTP1RMMMNKM
title: Select tests that directly import lib modules without coverage routes
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: [BF-MVTB82SU8F8Y]
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Add the live guard 'R16: every lib module a test imports selects that test' using the literal-import and unroutedReads helpers. Re-derive all missing direct literal relative imports of tracked lib/**/*.mjs modules from tracked tests, subtract every existing map route, demonstrate a red guard before adding rows, then add only the missing readers to a dedicated extra map. Leave the primary map and selector unchanged."
    check:
      command: "grep -Fq 'R16: every lib module a test imports selects that test' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The fixture case 'an unrouted lib import is reported; fixture paths are excluded' reports separate static, side-effect and dynamic importers until primary or extra rows route each one. Exclude untracked files, bare path strings, fixture writes, comments, quoted examples and temporary-repository joins."
    check:
      command: "grep -Fq 'an unrouted lib import is reported; fixture paths are excluded' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "The named case 'CLI selects lib importers for module-only commits' uses separate fixture commits for lib/adopt.mjs -> tests/agent-deck-recovery.test.mjs; lib/yolo.mjs -> tests/unblock.test.mjs. Reader files exist at base, each diff is exactly one module, and an unrelated notes.txt commit selects neither reader. Demonstrate each module regression fails against the parent maps."
    check:
      command: "grep -Fq 'CLI selects lib importers for module-only commits' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18aa5-ab6c-7f40-89fa-5f53fbf3498e, usage: { input: 64050, cache_read: 729600, output: 9342 } }
---

Direct lib imports have no coverage rows selecting their tests. Found by BF-MVTB82SU8F8Y at parent
`25ae3f2b1484519f4f92890facf9bda041313519`: 7 unrouted direct-import pairs across 4 modules.
The scan enumerated tracked tests, resolved quoted relative imports against each test directory, retained tracked
modules in this scope and subtracted the primary, legacy extra and every extra-directory map. Re-derive the set
with the live guard before fixing it; source strings and comments are not imports.

Hypothesis: `ops/test_affected.mjs:56-58` unions explicit rows, so missing routes omit readers despite a correct
git diff. Confirm with the named one-file committed-change regressions and live guard before adding rows;
a complete route with a missing selection refutes it. Reuse the direct-import recognition, namedPaths and
unroutedReads introduced by BF-MVTB82SU8F8Y, which is the implementation dependency.

- lib/adopt.mjs: tests/agent-deck-recovery.test.mjs, tests/agent-deck.test.mjs, tests/installed-copy.test.mjs
- lib/design-map-brief.mjs: tests/design-map-dedup.test.mjs
- lib/operator-help.mjs: tests/operations-list.test.mjs
- lib/yolo.mjs: tests/unblock.test.mjs, tests/yolo-briefs.test.mjs

Scope: direct literal imports only. Reads, spawns, generated imports and transitive dependency walking are outside
this task. Keep lifecycle commands in fixture repositories; do not install or update Orbit to reproduce this selection bug.

## Tests that prove it

- The reported input as a named live R16 guard and the two committed-change CLI cases above, red before adding
  routes and green after. Assert readers exist at the base and the committed diff contains only the module.
- A failure mode in the named fixture case: each unrouted importer gets its own diagnostic, routing it clears
  only that diagnostic, and fixture files/untracked paths produce none. Keep the unrelated-change negative control.

Agent decision (2026-10-30, yolo): capture lib import routes as a separate 2-point bugfix depending on BF-MVTB82SU8F8Y. Why: the sibling scan verifies omissions outside the assigned ops/plugin scope and the new guard helpers are reusable. Alternatives: expand the current fix (rejected: violates its explicit scope); add a transitive selector (rejected: unnecessary runtime behavior and unbounded dependencies).

## Investigation

Before adding routes, ran
`node --test --test-name-pattern='R16: every lib module|an unrouted lib import|CLI selects lib importers' tests/review-inventory.test.mjs tests/test-affected.test.mjs`
against dispatch parent `00a5fd99ab6e80cfa008d01b3cba68b0ac547c00`'s unchanged maps and selector. Exit 1: the live guard reports exactly the seven
pairs listed above. Both module subtests fail independently: adopt selects adopt, machine-hygiene, operator-docs
and static-safety, omitting agent-deck-recovery; yolo selects operator-docs, static-safety and yolo, omitting unblock.
Both readers exist at each fixture base and each committed diff is exactly the named module. The fixture
diagnostic/exclusion case and unrelated notes.txt committed-change control pass.

Root-cause hypothesis before the fix: `ops/test_affected.mjs:55-56` unions explicit map rows, but these seven
direct lib importers have no routes and no live invariant detecting their absence. Missing routes therefore omit
readers despite a correct committed diff. The live diagnostics and both missing CLI selections confirm this;
a complete route with missing selection would refute it. The primary and every extra-directory map were read;
there is no legacy extra map in this parent. Add only the missing routes and reuse the existing literal-import
recognition, namedPaths and unroutedReads; leave the selector and primary map unchanged.

Cause confirmed: missing coverage rows without a direct lib import invariant. The dedicated
tests/fixtures/review-coverage-extra/lib-module-importers.json contains exactly the seven missing pairs; a
scan using the shared helpers and all parent maps verified equality, not just inclusion. After adding the map,
the same reproduction command passes all six tests/subtests. AC1 and AC2 each pass the complete inventory file
(23 tests); AC3 passes the complete selector file (37 tests). The fixture clears diagnostics one at a time
through primary and extra routes and excludes untracked tests as well as untracked imported modules.
AC4 is pending the final PR head's ci-ok evidence in the PR body; the local suite-green mark stays unset.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queried through MCP, project first:
- Project: "Why do runtime imports need explicit coverage rows and extra maps list only readers beyond existing routes?"
- testing-and-verification: "Prefer failing module-only committed-change regressions and a live import coverage invariant when missing routes omit affected tests."
- code-design-and-refactoring: "Prefer reusing literal-import recognition and unrouted-reader helpers over duplicating parsing for a new module scope."
- reliability-and-operations: "Prefer automated invariant checks that report every missing test coverage route over repeatedly repairing isolated routing omissions."

- PH32C17AD74DE4DF695502-S1-RUNTIME_READS_NEED_MAP_ROWS: applied: the new live R16 lib import guard and seven missing reader routes.
- PH923AF062EE8329C45C6B-S1-EXTRA_MAP_ROWS_LIST_BEYOND_PRIMARY: applied: lib-module-importers.json lists only missing readers and retains the primary map unchanged.
- WELC-11-SIMPLIFY_SKETCHES_REMOVE_DUPLICATION: applied: ops/plugin and lib guards share literalImports, namedPaths and unroutedReads without changing import recognition.
- none found (reliability-and-operations): returned messaging, MCP, finance and connection-failover guidance does not fit this invariant.

Three fitting entries read, within the two-per-domain and four-total limits. Design retrieval reported degraded
Jev reranking (missing credentials), using the cross-encoder order; the maps were available.

## Agent decisions

Agent decision (2026-10-30, yolo): route exactly the seven live lib import omissions in one dedicated extra map and share the existing literal-import helper. Why: the red guard confirms the reported set and reuse preserves recognition for all three module roots. Alternatives: broaden the selector to walk imports (rejected: outside scope and unnecessary for missing map rows); copy the import recognizer for lib (rejected: duplicate parsing could diverge).

## Found work

- BF-MVUD26IH361X — Select tests importing other test modules without coverage routes: sibling scan found
  439 unrouted direct import pairs across 41 modules under tests/, including helpers, a fixture and another test.
  Minted as a 3-point bugfix with named live, diagnostic and committed-change regressions, depending on this task.
- Existing T-MVTP1SFJ014Q covers the 31 experimental-module pairs across ten modules; no duplicate minted.
- No remaining direct-import omissions under chain/, ops/, plugin/ or lib/ after this map.

Lesson: none — the violated invariant is captured by the live R16 guard.
