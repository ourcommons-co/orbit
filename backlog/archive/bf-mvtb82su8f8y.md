---
id: BF-MVTB82SU8F8Y
title: Select tests that import ops or plugin modules without coverage routes
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: [T-MVSYFLD41C8R]
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A live R16 guard reports every tracked test's unrouted literal relative import (static, side-effect or dynamic) of a tracked ops/**/*.mjs or plugin/**/*.mjs module. Re-derive missing pairs on the parent, demonstrate a red guard, and add only missing readers to dedicated extra coverage maps; the primary map and selector remain unchanged."
    check:
      command: "grep -q 'R16: every ops or plugin module a test imports selects that test' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The fixture case 'an ops or plugin import is reported until routed; fixture paths are not imports' reports separate static, side-effect and dynamic importers, accepts primary and extra routes, and excludes untracked modules, bare path strings, fixture writes and joins off a temporary repository."
    check:
      command: "grep -q 'an ops or plugin import is reported until routed; fixture paths are not imports' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "A named case 'CLI selects ops and plugin importers for module-only commits' commits one module change per fixture: ops/activity.mjs selects tests/ops-ui.test.mjs, and plugin/lib/autonomy.mjs selects tests/autonomy-flags.test.mjs. Both reader files exist before the change; assert the one-file diff and an unrelated notes.txt commit selects neither. Demonstrate failure against the parent maps."
    check:
      command: "grep -q 'CLI selects ops and plugin importers for module-only commits' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1883d-4101-7530-8363-2c9ffaa7354f, usage: { input: 70381, cache_read: 1102464, output: 10905 } }
---

Tests directly import ops and plugin modules without a coverage row selecting those tests. A sibling scan for
T-MVSYFLD41C8R at parent `4791f63821987e63983452d5b7216f0d47d1fb9f` found 144 unrouted literal relative-import
pairs outside chain/. Examples: ops/activity.mjs -> tests/ops-ui.test.mjs; ops/agent_holds.mjs -> tests/ops-backlog.test.mjs;
plugin/lib/autonomy.mjs -> tests/autonomy-flags.test.mjs; plugin/lib/config.mjs -> tests/design-map.test.mjs.
Re-derive the set: enumerate tracked tests, resolve quoted static/side-effect/dynamic relative imports against each
test's directory, retain tracked ops/ and plugin/ .mjs modules, then subtract the primary and all extra-map routes.

Hypothesis: ops/test_affected.mjs selects exact map rows; R16 still has no invariant for these importers, so missing
rows hide tests locally. A live guard and the two committed-change CLI regressions must be red before adding rows.
Reuse unroutedReads and the path handling introduced by T-MVSYFLD41C8R, keeping import recognition distinct from
mere fixture-path mentions. Do not add a transitive dependency walker to the selector.

Related: T-MVT4QUB1K34K handles ops script spawns, not imports. T-MVT4QUJM23C0 handles ops/templates.mjs and template
content readers; subtract its rows if already landed. This task covers literal direct imports only; expanding read
or spawn recognition is outside its scope.

## Tests that prove it

- AC1's live guard and AC3's one-file committed changes are the reported inputs as named regressions, each red
  against the parent maps and green after adding the missing rows.
- AC2's fixture failure case distinguishes unrouted imports from fixture files and proves routing clears each
  diagnostic; the unrelated-change case prevents unconditional selection.

Agent decision (2026-10-29, yolo): depend on T-MVSYFLD41C8R and scope this task to direct literal ops/plugin imports. Why: reuse its guard helpers while covering the verified sibling gap. Alternatives: include every runtime root and transitive import (rejected: unbounded scope); fold imports into the existing ops-spawn task (rejected: changes another task's explicit scope).

## Investigation

Parent: `25ae3f2b1484519f4f92890facf9bda041313519`. Before changing any coverage maps, ran
`node --test --test-name-pattern='R16: every ops or plugin module|an ops or plugin import|CLI selects ops and plugin importers' tests/review-inventory.test.mjs tests/test-affected.test.mjs`.
Exit 1: the live guard reported 133 missing pairs. Both committed-change subtests failed independently:
ops/activity.mjs selected activity-safety, ops-contrast and static-safety, omitting ops-ui;
plugin/lib/autonomy.mjs selected autonomy, operator-docs and static-safety, omitting autonomy-flags.
The fixture failure/exclusion case and unrelated notes.txt committed-change control passed.
Both readers existed on each fixture's base; each module commit changed exactly one file.

Root-cause hypothesis before the fix: `ops/test_affected.mjs:56-58` unions exact map rows, but the primary
rows at `tests/fixtures/review-coverage.json:78,208` and the existing extra maps omit the two required readers.
R16 guards chain reads and ops spawns, without an invariant for direct ops/plugin imports. Missing rows therefore
hide importers locally. Unrouted live diagnostics and missing selections for verified one-file commits confirm
this; complete routes with missing CLI selections would refute it. The reproduction confirms the hypothesis.
The fix will add only the live guard's missing readers, retaining the primary map and selector unchanged.

Cause confirmed: coverage-map omissions, with no direct-import invariant to prevent new omissions. An independent
quoted-import scan produced exactly the same 133 missing pairs as the live guard. The new maps contain 81 ops
routes across 35 modules and 52 plugin routes across 13 modules, excluding every route already present in the
primary, legacy extra and extra-directory maps (including the landed templates-module-readers rows).
`opsPluginImports` distinguishes actual imports from mere path mentions and reuses `namedPaths` for relative
normalization, `unroutedReads` for diagnostics and the existing spawn guard's masking through `literalPathSource`.
The spawn recognition is unchanged; neither the selector nor primary map changed.

After adding the maps, the same reproduction command passed all six tests/subtests. Each AC1 and AC2 check passed
the complete inventory file (22 tests); the AC3 check passed the complete selector file (29 tests). The fixture
asserts each missing diagnostic separately and clears them one route at a time. AC4 remains pending final-head
ci-ok evidence in the PR body; local suite-green is intentionally unset.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Queried through MCP, project first:
- Project: "Why do runtime imports need explicit coverage rows and extra maps list only readers beyond existing routes?"
- testing-and-verification: "Prefer failing committed-change regressions and a live coverage invariant when missing import routes hide affected tests."
- code-design-and-refactoring: "Prefer reusing path normalization and unrouted-reader helpers over adding a transitive dependency walker to an exact-map test selector."
- reliability-and-operations: "Prefer automated invariant checks that report every missing test coverage route over repeatedly repairing isolated routing omissions."

- PH32C17AD74DE4DF695502-S1-RUNTIME_READS_NEED_MAP_ROWS: applied: the live R16 import invariant and all 133 newly routed reader pairs.
- PH923AF062EE8329C45C6B-S1-EXTRA_MAP_ROWS_LIST_BEYOND_PRIMARY: applied: both new extra maps contain only missing readers; the primary map is unchanged.
- WELC-11-SIMPLIFY_SKETCHES_REMOVE_DUPLICATION: applied: live and fixture tests share unroutedReads/namedPaths; imports and spawns share literalPathSource masking.
- none found (reliability-and-operations): returned messaging, MCP, finance and connection-failover guidance does not fit this invariant.

Design retrieval reported degraded Jev reranking (missing credentials), using the cross-encoder order. The maps
were available; three fitting entries were read, within the consultation limits.

## Agent decisions

Agent decision (2026-10-30, yolo): route all 133 currently missing import pairs in separate ops and plugin extra maps and reuse the existing lexical masking unchanged. Why: the parent scan verifies this exact set, and dedicated maps avoid concurrent coverage-map conflicts. Alternatives: use the stale 144-pair count (rejected: would repeat already-landed routes); expand selection into a transitive import walker (rejected: outside scope and unnecessary for exact-map omissions).

## Found work

- T-MVTP1RMMMNKM — Select tests that directly import lib modules without coverage routes (2 points, depends on BF-MVTB82SU8F8Y): seven verified pairs across four modules.
- T-MVTP1SFJ014Q — Select tests that directly import experimental modules without coverage routes (3 points, depends on BF-MVTB82SU8F8Y): 31 verified pairs across ten modules, preserving the manual-only experiment boundary.

Both tasks retain their CLI-stamped origin, include named live/fixture/committed-change regressions and suite-green,
and pass backlog lint and lint --run-checks with no already-passing-check warnings. Existing BF-MVTHB3NU2BYH covers
generated eval imports; T-MVTFEG4ITQBP covers transitive template content. Neither is expanded here.

Lesson: none — the violated invariant is captured by the new R16 guard.
