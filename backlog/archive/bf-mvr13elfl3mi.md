---
id: BF-MVR13ELFL3MI
title: Select tests/program-pm-practice.test.mjs when chain/run.mjs or chain/start.mjs changes
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-chain-fixes-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change to chain/run.mjs alone, and one to chain/start.mjs alone, makes `orbit test affected` list tests/program-pm-practice.test.mjs: a named test in tests/test-affected.test.mjs, 'CLI selects program-pm-practice for a chain/run.mjs or chain/start.mjs change', commits each change in a fixture checkout and asserts the selection; it fails on the parent commit (the maps name the test only for docs/research/program-pm-practice.md)."
    check:
      command: "grep -q 'selects program-pm-practice for a chain/run.mjs or chain/start.mjs change' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The coverage rows that select it live in the extra-maps directory (tests/fixtures/review-coverage-extra/), so an older `orbit test affected` reading only the single map keeps working; both chain/run.mjs and chain/start.mjs name tests/program-pm-practice.test.mjs there."
    check:
      command: "node -e \"const fs=require('fs'),d='tests/fixtures/review-coverage-extra/';const rows=fs.readdirSync(d).filter(f=>f.endsWith('.json')).flatMap(f=>Object.entries(JSON.parse(fs.readFileSync(d+f,'utf8'))));const has=k=>rows.some(([p,t])=>p===k&&[].concat(t).includes('tests/program-pm-practice.test.mjs'));process.exit(has('chain/run.mjs')&&has('chain/start.mjs')?0:1)\""
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

**What is wrong.** tests/program-pm-practice.test.mjs pins code in chain/run.mjs and chain/start.mjs by regex, but the
coverage maps name it only for docs/research/program-pm-practice.md
(tests/fixtures/review-coverage-extra.json:184, tests/fixtures/review-coverage-extra/docs.json:52). So
`orbit test affected` skips it when either runtime file changes, and the failure first shows in CI: PR #809's first
CI run failed on it.

Found by run 2026-10-27-1-chain-fixes-0-1, unit 1 (T-MVKKONFKTT2K). Minted at the chain-fixes stage-end boundary of
program 2026-10-27-1 (mint slot 2). Same class as the affected-loop stage's four selection gaps (T-MVKXJZQ2138Y,
T-MVKYS8COSVC5, T-MVNF9LEZUQLE, T-MVNSUQS6JGV7); none of them covers this file.

**Root-cause hypothesis.** No coverage row maps chain/run.mjs or chain/start.mjs to the test. Confirm with AC1's test on
the parent commit.

**Fix shape (the implementer confirms).** Add the two rows to a small map under tests/fixtures/review-coverage-extra/
(chain.json already maps both files; the directory's maps are unioned, so a row there adds to the existing
selection). Bugfix step 7: check whether other tests that read chain/*.mjs by path are unmapped, and list any as found
work.

## Tests that prove it

- The reported input as its own named case in tests/test-affected.test.mjs, beside 'CLI selects batch-briefs for a
  ...-only program grant change': a fixture checkout with one commit changing chain/run.mjs, another changing
  chain/start.mjs, each asserting tests/program-pm-practice.test.mjs is selected (red on the parent commit).
- A failure mode: an unrelated change (the existing 'CLI does not select batch-briefs for an unrelated change' shape)
  does not select it.

## Cause

Confirmed: no coverage map routed chain/run.mjs or chain/start.mjs to tests/program-pm-practice.test.mjs. The test reads
both by path (`read(file)` over its `claims` table, tests/program-pm-practice.test.mjs:29-40), but the maps named it
only for docs/research/program-pm-practice.md, .orbit/config.json and batches/STANDING-GRANT.md. R16 in
tests/review-inventory.test.mjs guards doc and config reads, not runtime-module reads, so nothing reported the gap.
Evidence: on the parent commit, 'CLI selects program-pm-practice for a chain/run.mjs or chain/start.mjs change' failed
with chain/run.mjs selecting 23 tests, none of them program-pm-practice (`node --test --test-name-pattern
'program-pm-practice' tests/test-affected.test.mjs`). The fix adds tests/fixtures/review-coverage-extra/program-pm-practice.json,
whose two rows add the test to each file's existing selection; the same case passes after it.

Sibling search (step 7): 57 test/module pairs import, read or spawn a chain module with no selecting row; minted as
T-MVSYFLD41C8R with a guard as its fix shape.

Agent decision (2026-10-29, yolo): a new map tests/fixtures/review-coverage-extra/program-pm-practice.json with the two rows and no row for itself. Why: the directory's maps are unioned, and selection already adds the inventory readers for any file under it, as 58 of the 65 maps rely on. Alternatives: add the test to chain.json's rows (rejected: chain.json's chain/start.mjs row is a single test, and editing a shared map risks collisions with parallel units); add a self-row as standing-grant.json does (rejected: redundant with the automatic reader selection, and the minority pattern).
