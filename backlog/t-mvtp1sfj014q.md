---
id: T-MVTP1SFJ014Q
title: Select tests that directly import experimental modules without coverage routes
type: BF
kind: bugfix
status: WONTFIX
owner: agent
stream: implement
points: 3
depends_on: [BF-MVTB82SU8F8Y]
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "Add the live guard 'R16: every experimental module a test imports selects that test' using the literal-import and unroutedReads helpers. Re-derive all missing direct literal relative imports of tracked experiments/**/*.mjs modules from tracked tests, subtract every existing map route, demonstrate a red guard before adding rows, then add only the missing readers to a dedicated extra map. Leave the primary map and selector unchanged."
    check:
      command: "grep -Fq 'R16: every experimental module a test imports selects that test' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "The fixture case 'an unrouted experimental import is reported; fixture paths are excluded' reports separate static, side-effect and dynamic importers until primary or extra rows route each one. Exclude untracked files, bare path strings, fixture writes, comments, quoted examples and temporary-repository joins."
    check:
      command: "grep -Fq 'an unrouted experimental import is reported; fixture paths are excluded' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: "The named case 'CLI selects experimental importers for module-only commits' uses separate fixture commits for experiments/jev/typesafe.mjs -> tests/jev-client.test.mjs; experiments/jev/corpus.mjs -> tests/jev-fixtures.test.mjs. Reader files exist at base, each diff is exactly one module, and an unrelated notes.txt commit selects neither reader. Demonstrate each module regression fails against the parent maps."
    check:
      command: "grep -Fq 'CLI selects experimental importers for module-only commits' tests/jev-selection.test.mjs && node --test tests/jev-selection.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/review-inventory.test.mjs }
    - { kind: path, ref: tests/jev-retrieval.test.mjs }
    - { kind: path, ref: ops/test_affected.mjs }
    - { kind: path, ref: tests/test-affected.test.mjs }
  outputs:
    - { kind: path, ref: tests/review-inventory.test.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/fixtures/review-coverage-extra/jev-experiment-imports.json, ac: [AC1, AC3] }
    - { kind: path, ref: tests/jev-selection.test.mjs, ac: [AC3] }
  effects:
    writes: [tests/review-inventory.test.mjs, tests/fixtures/review-coverage-extra/jev-experiment-imports.json, tests/jev-selection.test.mjs, tests/helpers/test-affected-project.mjs, tests/test-affected.test.mjs, tests/fixtures/review-coverage-extra/test-module-imports.json]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still wanted, and the gap has grown: a scan today finds 34 unrouted pairs across 12 modules, not 31 across 10.
Three modules are new since this was written (experiments/jev/impact/judge.mjs, experiments/jev/impact/score.mjs
and experiments/jev/results.mjs, each imported by tests/jev-impact.test.mjs). Re-derive the list; do not copy the
numbers below. The R16 import filters cover only ops, plugin, lib and tests
(tests/review-inventory.test.mjs, about lines 200-202). The cited ops/test_affected.mjs lines are now about 71-73.
BF-MVTB82SU8F8Y is DONE; the edge stays as history.

**AC3 moves to a new test file.** As written, its case sits in tests/test-affected.test.mjs and names
`experiments/jev/typesafe.mjs`. A guard in tests/jev-retrieval.test.mjs (about lines 225-232) fails on any file
outside its allowlist whose text names `experiments/jev`, so that case would turn the guard red.

Agent decision (2026-11-27, yolo): AC3's case goes in a new tests/jev-selection.test.mjs, which the guard's prefix already allows, with the two helpers it needs moved out of tests/test-affected.test.mjs into a shared helper. Why: it keeps the guard green without editing ops/test_affected.mjs, a file on the Router's high severity list. Alternatives: add tests/test-affected.test.mjs to the guard's allowlist (rejected: the allowlist is in ops/test_affected.mjs, a high-severity file, for a test-only task); drop the Jev paths from the case (rejected: the criterion names them).

When the new coverage map file is added, add a row naming that file too, or its checks do not run under
`orbit test affected` (PH9B6134DEE444EB287C14-S1-NEW_FILE_WITHOUT_ROW_SKIPS_SELECTION, from the project's history).

AC2's fixture uses made-up paths (for example `experiments/demo/mod.mjs`), and the new coverage map is named
`jev-*.json` so the guard allows it too. All three checks grep for their named cases, so all fail today. Files
this task creates: the coverage map, tests/jev-selection.test.mjs and tests/helpers/test-affected-project.mjs.
T-MW1GF6V6T2MA measures selection misses and is better run after this lands; it is not a prerequisite.

Direct experimental imports have no coverage rows selecting their tests. Found by BF-MVTB82SU8F8Y at parent
`25ae3f2b1484519f4f92890facf9bda041313519`: 31 unrouted direct-import pairs across 10 modules.
The scan enumerated tracked tests, resolved quoted relative imports against each test directory, retained tracked
modules in this scope and subtracted the primary, legacy extra and every extra-directory map. Re-derive the set
with the live guard before fixing it; source strings and comments are not imports.

Hypothesis: `ops/test_affected.mjs:56-58` unions explicit rows, so missing routes omit readers despite a correct
git diff. Confirm with the named one-file committed-change regressions and live guard before adding rows;
a complete route with a missing selection refutes it. Reuse the direct-import recognition, namedPaths and
unroutedReads introduced by BF-MVTB82SU8F8Y, which is the implementation dependency.

- experiments/jev/citation-rubric.mjs: tests/jev-citations-live.test.mjs, tests/jev-citations.test.mjs
- experiments/jev/citations.mjs: tests/jev-citations-live.test.mjs, tests/jev-citations.test.mjs, tests/jev-fixtures.test.mjs
- experiments/jev/corpus.mjs: tests/jev-citations-live.test.mjs, tests/jev-citations.test.mjs, tests/jev-design-map-brief-gate.test.mjs, tests/jev-design-map-rerank-fresh.test.mjs, tests/jev-design-map-rerank-larger.test.mjs, tests/jev-design-map-rerank.test.mjs, tests/jev-fixtures.test.mjs, tests/jev-results.test.mjs
- experiments/jev/design-map-brief-gate.mjs: tests/jev-design-map-brief-gate.test.mjs
- experiments/jev/design-map-rerank.mjs: tests/jev-design-map-rerank-fresh.test.mjs, tests/jev-design-map-rerank-larger.test.mjs, tests/jev-design-map-rerank.test.mjs
- experiments/jev/evaluate.mjs: tests/jev-evaluation.test.mjs
- experiments/jev/listwise.mjs: tests/jev-results.test.mjs
- experiments/jev/results.mjs: tests/jev-results.test.mjs
- experiments/jev/rubric.mjs: tests/jev-citations.test.mjs, tests/jev-client.test.mjs, tests/jev-evaluation.test.mjs
- experiments/jev/typesafe.mjs: tests/jev-citations-live.test.mjs, tests/jev-citations.test.mjs, tests/jev-client.test.mjs, tests/jev-design-map-brief-gate.test.mjs, tests/jev-design-map-rerank-fresh.test.mjs, tests/jev-design-map-rerank-larger.test.mjs, tests/jev-design-map-rerank.test.mjs, tests/jev-retrieval.test.mjs

Scope: direct literal imports only. Reads, spawns, generated imports and transitive dependency walking are outside
this task. Preserve the manual-only experiment boundary: select the existing offline/replay tests, never invoke a paid live experiment. New inventory paths mentioning the experiment may need a narrow manual-only guard exemption; avoid a broad exemption.

## Tests that prove it

- The reported input as a named live R16 guard and the two committed-change CLI cases above, red before adding
  routes and green after. Assert readers exist at the base and the committed diff contains only the module.
- A failure mode in the named fixture case: each unrouted importer gets its own diagnostic, routing it clears
  only that diagnostic, and fixture files/untracked paths produce none. Keep the unrelated-change negative control.

Agent decision (2026-10-30, yolo): capture experimental import routes as a separate 3-point bugfix depending on BF-MVTB82SU8F8Y. Why: the sibling scan verifies omissions outside the assigned ops/plugin scope and the new guard helpers are reusable. Alternatives: expand the current fix (rejected: violates its explicit scope); add a transitive selector (rejected: unnecessary runtime behavior and unbounded dependencies).

Sibling confirmation (BF-MVUD26IH361X, 2026-10-30): on dispatch parent `14bd111f`, scanning all tracked
tests with `literalImports` and `unroutedReads` and subtracting the primary and every extra-directory
map still reports exactly these 31 experimental-import pairs across 10 modules. They are the only missing
direct literal-import pairs outside tests/. Recorded here instead of minting duplicate found work; this
scan is local evidence, not a CI-red observation. The test-module task leaves these routes to this task.


## Clean-slate reconciliation (2026-11-30)

Superseded by retirement of the entire Jev experiment tree and its tests (7c30331, landed in #7). No tracked experiments/jev modules or Jev test readers remain to route. Reopen only for a newly introduced experimental-module selection gap; do not recreate Jev for this task.
