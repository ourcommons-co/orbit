---
id: T-MVI0VH8PMW1S
title: orbit test affected misses tests/operator-docs.test.mjs for a doc its docs/ link walk reads
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-2, run: 2026-10-21-2-affected-loop-0-1, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change to only a docs/**/*.md file or README.md that no suite test reads by literal path (for example a doc with no row in tests/fixtures/review-coverage-extra.json, or a new doc) selects tests/operator-docs.test.mjs, without a per-doc row that every new doc would have to add. A named CLI case in tests/ops-test-affected.test.mjs fails before the fix (nothing selected) and passes after it; PR #533's `R16: a docs/BATCH.md-only change selects the suite tests that read it` case and the malformed-extra-map refusal cases still pass."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-0-1, unit: 3, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 625, cycle_minutes: 21, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by unit 3 of run 2026-10-21-2-affected-loop-0-1 (BF-MVHPZWXCYKXP, PR #533), recorded in its unit-end:
"tests/operator-docs.test.mjs checks the links and anchors of every docs/**/*.md and README.md through a
readdirSync walk, so editing a heading or link in a doc no test reads by path selects nothing locally and a broken
anchor fails first in CI; a row per walked doc would make every new doc fail the guard instead, so it wants a
reader rule or a config-named docs test."

Verified at the program boundary on 3773f2c: tests/operator-docs.test.mjs:18 builds `files` from README.md and
`readdirSync('docs', { recursive: true })`, and `operator docs have valid local Markdown targets and anchors`
(:611-627) checks every one. PR #533 added rows only for docs a test reads by path, so a heading change in any
other doc selects nothing.

The fix is a prefix or glob rule (docs/**/*.md and README.md select operator-docs) in ops/test_affected.mjs, or a
config key that names the docs test, not a row per doc. A reader change lands for agents only after the
operator's `orbit update`; say so in the pull request body. Related: T-MVHZZW3LYFCV (the same test's walk of
chain/**/*.mjs), which wants the same prefix mechanism; if one lands first, the other reuses it. If
CH-MVHVEQ9A9D2D (the merge-friendly extra map) has landed, use its form.

## Tests that prove it

- A named CLI case in tests/ops-test-affected.test.mjs with only an unrowed doc changed, asserting
  tests/operator-docs.test.mjs is selected; run it red before the fix.
- The failure mode: a change outside docs/ and README.md does not select operator-docs through the new rule, and
  the malformed extra-map cases (exit 2, a diagnostic, no selection) still pass.

## Investigation

Root-cause hypothesis: `tests/operator-docs.test.mjs:19` builds its Markdown inputs from README.md and a recursive
docs/ walk, but `selectAffected` in `ops/test_affected.mjs:41` only has a recursive reader rule for chain modules.
Exact-path extra maps cannot cover the next new doc. CLI cases changing only an unrowed Markdown input should
select nothing before the fix and operator-docs after it, while paths outside that walk remain unselected.

Confirmed: `node --test --test-name-pattern='Markdown walk' tests/ops-test-affected.test.mjs` failed before the
fix in all five positive cases (README, top-level and nested docs, a new doc and a deleted doc), each selecting
nothing; the unrelated-path control passed. The Markdown reader rule covers those inputs without changing map
parsing, exact-path unions, unmapped diagnostics or the runtime inventory.

An additional `docs/.md` CLI case failed against the first rule's nonempty-basename assumption. Matching the
walk's `.md` suffix also covers that filename; the retained edge case proves it stays selected.

Agent decision (2026-10-23, yolo): extend the existing recursive reader rule to README.md and docs/**/*.md. Why: it covers the walk and future docs with the existing selector pattern, effective after the next orbit update. Alternatives: enumerate docs in extra maps (rejected: new docs recreate the gap); add a configurable docs-test key (rejected: adds configuration and validation for an existing reader rule).
