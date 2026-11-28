---
id: T-MVUG0LYZ3O4B
title: Make the Voyager lint fixture exercise a discovered task
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named case 'Voyager lint fixture is discovered' in tests/voyager-design.test.mjs proves the labelled fixture is returned by readTasks before asserting lint accepts it. Use a valid 12-character task token in both filename and front matter. The discovery assertion fails with the parent fixture's nf-fixture000001.md filename, which is silently ignored."
    check:
      command: "grep -q 'Voyager lint fixture is discovered' tests/voyager-design.test.mjs && node --test tests/voyager-design.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A named failure-mode case 'Voyager-labelled tasks retain kind-tag validation' uses a discovered labelled feature task missing a required tag and asserts lint reports that tag, while the complete fixture lints clean. Both cases assert a nonempty discovered task set, so ignoring the fixture cannot pass."
    check:
      command: "grep -q 'Voyager-labelled tasks retain kind-tag validation' tests/voyager-design.test.mjs && node --test tests/voyager-design.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "Once the valid fixture makes voyager-design a measured feature-template reader through backlog lint, a feature.md-only fixture commit selects it and a notes.txt-only commit does not. Add a dedicated extra-map row, update the existing direct-template-importer exact-set assertion to include this feature-only indirect reader, and keep the primary map and selector unchanged. The named case 'CLI selects the discovered Voyager task fixture for a feature template change' is red before its route is added."
    check:
      command: "grep -q 'CLI selects the discovered Voyager task fixture for a feature template change' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: Beam-1.0-501B-A23B, harness: mirror, session: 8d17b25bbad0438ea7929baf661dfa4d, usage: { input: 297237, cache_creation: 0, cache_read: 4092672, output: 21767 } }
---

The case 'a Voyager label in the body is invisible to the backlog parser and lint, as Baseline says' in
tests/voyager-design.test.mjs writes nf-fixture000001.md with id NF-FIXTURE000001. FIXTURE000001 is 13 characters;
Orbit's TASK_FILE recognizer expects a 12-character token. parseTask reads the string, but lint's readTasks scan
ignores the file, so `assert.deepEqual(errs, [])` establishes no lint behaviour.

Found during T-MVTFEG4ITQBP's required-tag probes at dfbba20f1f0a640ff3ddfc405d1010488cfd8d0c: adding a required
feature tag did not fail this test despite its hard-coded [behaviour-test, docs-updated, suite-green] criterion.
A scratch fixture using its exact filename returned `{read: 0, lint: []}`; changing both filename and id to
NF-FIXTURE00001 returned one discovered task. Confirm with the discovery assertion on the parent before fixing.
Hypothesis: task discovery ignores the malformed filename, so the apparent lint control is vacuous; a nonempty
discovery assertion confirms/refutes it. Keep production discovery rules unchanged.

## Tests that prove it

- Put the discovery regression and missing-required-tag failure case beside the existing labelled-task test.
  Preserve the parser/body-label assertions. Use real temporary files and the real readTasks/lint entry points.
- With the corrected fixture, repeat a temporary required-tag probe on feature.md to establish the dependency,
  then restore the template and add the committed-change selector regression with the reader present on the base.
  The existing 'CLI selects every test that reads kind templates through ops/templates.mjs' currently excludes
  voyager-design for all templates, since its direct import reads KINDS; retain that precision for other kinds.
- Follow bugfix reproduction, root-cause and routed design-map consultation before implementing the fix.

Related: T-MVTFEG4ITQBP (measured transitive readers) and T-MVT4QUJM23C0 (direct template readers). No prerequisite
is necessary: this fixture correction and its dedicated map can be implemented independently. No template edit
should remain. The absent named regression checks should fail until implementation; suite-green stays pending CI.
