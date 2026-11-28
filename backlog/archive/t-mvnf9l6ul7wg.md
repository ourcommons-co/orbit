---
id: T-MVNF9L6UL7WG
title: "Research artifacts pin ops/design_map.mjs's digest, so any change to the module fails CI"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-project-map-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change to ops/design_map.mjs that does not alter a measurement's inputs no longer fails CI: the four results files under docs/research/design-map-dev/ keep the digests they were measured at as provenance, and tests/design-map-dev.test.mjs either pins the measurement scripts and frozen inputs only, or reports a module digest that has moved as stale provenance rather than failing. A named case, 'a moved module digest is reported, not failed', changes a copy of ops/design_map.mjs in a fixture and asserts the suite verdict; it fails on the code before the fix."
    check:
      command: "grep -q 'a moved module digest is reported, not failed' tests/design-map-dev.test.mjs && node --test tests/design-map-dev.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The frozen dev set, the query sets and the measurement scripts stay pinned: changing any of them still fails tests/design-map-dev.test.mjs, so a re-measurement is still forced when its inputs change."
    check:
      command: "node --test tests/design-map-dev.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17273-ac62-7c21-a452-3dfadff2abf8, usage: { input: 86611, cache_read: 1178624, output: 8790 } }
---

tests/design-map-dev.test.mjs (lines 518, 609, 695 and 818 at ea5b9ec) asserts every entry of each results file's `digests` map equals the current file's SHA-256. The four results (docs/research/design-map-dev/results-{lexical,embedding-text,fusion,rerank-inputs}.json) record ops/design_map.mjs among them, so any edit to that module fails CI until the design-map lane re-measures. project-map unit 2 (NF-MV8S9JGBZ5OK, #686) hit it and moved its change into ops/design_map_maps.mjs to avoid it.

Root cause: provenance (what was measured) and currency (what must not change) share one assertion. Fix: pin what forces a re-measurement (scripts, frozen inputs) and record the module digest as provenance. Tests that prove it: AC1's named case in tests/design-map-dev.test.mjs; run it on the parent commit first.

Found at the project-map stage end of program 2026-10-23-1, from a deferred unit-end item, and minted under program slot 19.

Agent decision (2026-10-25, yolo): mint this as an agent-owned bugfix at the project-map stage end. Why: the unit could not mint (plan mint: none), and the item names a concrete failing rule or defect with its evidence. Alternatives: hold it as found-held for a brainstorm (rejected: the report already specifies it and the slots allow it); fold several rules into one task (rejected: each guard converts its own files and closes its own open rows).

## Investigation

Parent: `6060f5ddb52793d6684e6bc2cee7e6f348507cd2`. Before changing the four
digest assertions, added the named fixture regression and ran
`node --test --test-name-pattern='a moved module digest is reported, not failed' tests/design-map-dev.test.mjs`.
Exit 1: all four child artifact checks failed, comparing the recorded module digest
`fa34df0b06f87299fb58dca3eb68a28d6c497b5d145109a6371bc0729df71526` with
`bc4227692b941e063473648fb570bd623c03cf2c1f763eb2e3b1ac4b626576a4` after adding
only a comment to a fixture copy of `ops/design_map.mjs`.

Root-cause hypothesis (before fix): the unconditional digest assertions at parent
`tests/design-map-dev.test.mjs:517`, `:609`, `:695`, and `:818` conflate historical
module provenance with pinned measurement inputs. Reporting the module mismatch
while retaining the other assertions should make the fixture pass; independent
script/query mutations must still fail. Either contrary result would refute the fix.

Agent decision (2026-10-25, yolo): report drift only for ops/design_map.mjs and retain all other existing pins. Why: this is the smallest change meeting AC1, and does not relax unrelated measurement contracts. Alternatives: regenerate the results (rejected: it would erase the original measurement provenance); exempt every runtime digest (rejected: the other runtime pins need a separate scope decision).

## Resolution and verification

The four checks now share a digest assertion that validates recorded SHA-256 values
and reports moved `ops/design_map.mjs` provenance with both measured/current digests.
Every other digest assertion remains strict. The four results JSON files were not
edited. `docs/research/design-map-dev.md` explains why passing historical artifact
checks does not establish current-module benchmark scores.

The named regression now passes. `grep -q 'a moved module digest is reported, not failed' tests/design-map-dev.test.mjs && node --test tests/design-map-dev.test.mjs`
exited 0 with 47 tests passing, confirming the hypothesis. Negative fixtures mutate
all six recorded measurement scripts and all four query/label inputs separately;
each still fails the real child artifact suite. Malformed module provenance is
also rejected. Suite-green remains pending the final PR head's `ci-ok` run, with
its evidence recorded in the PR body rather than an evidence-only commit.

Independent review reproduced a fixture symlink failure for repository paths with
spaces. The symlink now uses `import.meta.dirname` rather than URL-encoded pathname.

## Found work

- T-MVNNC6PW1YCZ — Treat runtime dependency digests in development research artifacts as provenance.
  The same loops still pin embedding/rerank dependencies. Minted as a separate
  2-point bugfix depending on this task; backlog lint passes. Its AC2 legitimately
  passes early because it preserves the existing script/input protections.
- Inspected the held-out comparison freeze in `design-map-retrieval/evaluate.mjs`:
  it verifies tooling before running a new frozen measurement, rather than making
  historical artifact CI contingent on current module bytes. No defect identified there.

Lesson: none. The violated invariant is captured by the regression tests and the
repository fact by the research documentation.
