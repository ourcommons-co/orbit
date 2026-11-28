---
id: BF-MVHEJBKQ2JWQ
title: "A unit's backlog edits are not checked locally: orbit test affected ignores backlog/** and the decision-line rule runs only in CI"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change under backlog/** (a new, edited or archived task file) makes the affected-test loop run the backlog lint before the pull request opens: either `orbit test affected` lists a test file whose only work is `ops/backlog_cli.mjs lint` on the repository (a new small file, or the existing well-formedness test moved into one), or `orbit test affected` runs the lint itself and names it in its output. A fixture change that wraps an `Agent decision` line across two lines, as #494's first head did, fails that local step; before the fix `orbit test affected` printed nothing for it. A test in tests/ops-test-affected.test.mjs covers it, red before the fix. docs/BATCH.md's unit loop says backlog edits are covered by that run, not by a separate step the agent must remember, and R16's rule that the coverage map's keys are tracked runtime files still holds (tests/review-inventory.test.mjs)."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by the managing session reading #494 (BF-MVGL13KIYLQA, 2026-10-21). Its first head wrapped two
`Agent decision` lines across several lines in the archived task file. CI's `test (ubuntu-latest, 1)` and
`test-macos` failed "Orbit's own config adopts its built-in backlog, and Orbit's backlog is well formed"
(tests/backlog-cli.test.mjs:1124), which runs `ops/backlog_cli.mjs lint`; the lint's decision check
(ops/backlog_cli.mjs:295) needs the whole line to read the alternatives. The second head joined the lines and
passed: one fix round, about ten minutes, for a rule a sub-second local lint enforces.

**Cause.** The unit loop (docs/BATCH.md section 4, chain/briefs/AGENT.md) runs `orbit test affected` and the files
it lists. The coverage map holds runtime paths only (R16, tests/review-inventory.test.mjs), so a change under
backlog/** selects nothing, and CI's own `backlog lint` job runs only on backlog-only pull requests
(.github/workflows/test.yml, the `backlog` job); on a unit's pull request the rule is reached only through the
functional suite. Every unit edits backlog files (it closes its task, often mints found work), so every unit carries
this gap. It is the same class as BF-MVGQ727RULME (#490), which closed it for the gate study's claim checks.

**Fix shape (the implementer chooses).** Cheapest in run time: a small test file whose only test runs the lint on
the repository (the well-formedness test moved out of tests/backlog-cli.test.mjs, which takes about 20 to 30 s and
should not run on every unit), selected for any backlog/** change by a rule in ops/test_affected.mjs rather than a map
row, since the map's keys are runtime files. Or `orbit test affected` runs the lint directly when backlog/** changed
and prints the result beside the file list.

## Tests that prove it

- A fixture backlog change with a wrapped decision line fails the local step; the same change with the line joined
  passes; a runtime-only change still selects only its mapped tests.

## Cause (confirmed)

Hypothesis: ops/test_affected.mjs selects tests only from the coverage maps and changed test files, so a path under
backlog/ matches nothing and the lint is reached only through tests/backlog-cli.test.mjs in CI. Confirmed: in an
ops-test-affected fixture whose backlog holds a task with a decision line wrapped across two lines, `orbit test
affected` against the parent commit's ops/test_affected.mjs printed nothing (`node --test
--test-name-pattern=R16 tests/ops-test-affected.test.mjs`: actual '' and `{ tests: [], unmapped: [] }`), while
`ops/backlog_cli.mjs lint` in that fixture exits 1 with "at least two distinct alternatives".

Fix: the lint of Orbit's own backlog moved out of tests/backlog-cli.test.mjs into tests/backlog-lint.test.mjs
(one test, under a second), and ops/test_affected.mjs selects it by rule for any change under the configured
`backlog.dir`. The map's keys stay runtime files (R16). The fixture runs that test file: red with the wrapped line,
green with it joined.

Agent decision (2026-10-21, yolo): a small tests/backlog-lint.test.mjs selected by a rule on the configured backlog.dir. Why: it is the brief's cheapest shape, keeps `orbit test affected` read-only and its output a plain file list, and a project without the test selects nothing. Alternatives: `orbit test affected` runs the lint itself (rejected: mixes running with selection, and its JSON output callers would need a new field); a map row per backlog path (rejected: map keys are tracked runtime files under R16, and new task files would never have a row).
