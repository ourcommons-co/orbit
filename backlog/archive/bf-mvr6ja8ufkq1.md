---
id: BF-MVR6JA8UFKQ1
title: Route tests that read the repository config, or a file a config key names, through R16
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-affected-loop-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/review-inventory.test.mjs's R16 guard (or a sibling beside it) reports a test that reads the repository's own `.orbit/config.json` by path, and a test that reads a file through a config key (`config.chain.standingGrant.file`, `config.chain.programGrant.file`, resolved against the repository's config), when no coverage row routes that file to the test. A named fixture test, 'R16: a test reading the repository config, or a file a config key names, is reported until a row routes it', fails on the parent commit, where R16 sees only quoted paths under docs/, chain/briefs/ or a top-level *.md."
    check:
      command: "grep -q 'a test reading the repository config, or a file a config key names, is reported until a row routes it' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The reported case is routed: a `.orbit/config.json`-only change selects tests/program-pm-practice.test.mjs (which reads the config at tests/program-pm-practice.test.mjs:42-44), and every other test the extended guard finds gets its row in tests/fixtures/review-coverage-extra/, so R16 passes on the repository."
    check:
      command: "node -e \"const fs=require('fs'),d='tests/fixtures/review-coverage-extra/';const rows=[...fs.readdirSync(d).filter(f=>f.endsWith('.json')).map(f=>d+f),'tests/fixtures/review-coverage-extra.json'].flatMap(f=>Object.entries(JSON.parse(fs.readFileSync(f,'utf8'))));process.exit(rows.some(([p,t])=>p==='.orbit/config.json'&&[].concat(t).includes('tests/program-pm-practice.test.mjs'))?0:1)\" && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

**What is wrong.** A `.orbit/config.json`-only change selects only tests/batch-briefs.test.mjs, though
tests/program-pm-practice.test.mjs:42-44 also reads the repository's config (`chain.standingGrant.file`) and the grant
it names. The guard that should catch such gaps, R16 in tests/review-inventory.test.mjs (`unroutedDocReads`,
`namedPaths`), sees only quoted or joined paths whose file matches its doc pattern (docs/, chain/briefs/, a
top-level *.md). It does not see a read of `.orbit/config.json`, or a read through a config key such as
`chain.standingGrant.file` or `chain.programGrant.file` (files under batches/). Those rows have to be added by hand. A
guard that resolved them would have caught T-MVKXJZQ2138Y and BF-MVK4JI81658D before CI did. Unit 1 did not survey the
other tests that read the repository's own config.

Found by run 2026-10-27-1-affected-loop-0-1, unit 1 (T-MVKXJZQ2138Y), as two discoveries with one cause. Minted at
the affected-loop stage-end boundary of program 2026-10-27-1 (mint slots 9 and 10). Adjacent: BF-MVR13ELFL3MI
(program-pm-practice for chain/run.mjs and chain/start.mjs, runtime files rather than config). Not a dependency in
either direction.

**Root-cause hypothesis.** R16's doc pattern excludes `.orbit/config.json`, and `namedPaths` has no rule for a path
read through a parsed config value. Confirm with AC1's fixture on the parent commit: no report.

**Fix shape (the implementer confirms).** Count `.orbit/config.json` as a read file in R16. Resolve the config keys
tests are known to read through (`chain.standingGrant.file`, `chain.programGrant.file`; grep tests/ for
`config.chain.` reads) against the repository's config, and treat each as the file it names. Then add the rows the
extended guard reports. Keep the guard lexical, as R16 is: no test is executed.

## Tests that prove it

- The reported input as its own named fixture case in tests/review-inventory.test.mjs, beside "a doc read by a quoted,
  relative or root-joined path is reported until a row routes it": a fixture test reading `.orbit/config.json` and
  `read(config.chain.standingGrant.file)` with no rows is reported (red on the parent commit), and passes once rows
  route both.
- A failure mode: a fixture test that writes a temporary repository's `.orbit/config.json` (a `join(dir, ...)` path)
  is not reported, as R16 already treats a fixture's file.

## Cause

**Reproduced** on a4b8083f before any change: the parent's `unroutedDocReads`, extracted verbatim and run on
tests/program-pm-practice.test.mjs with no rows, and on a fixture test reading `read('.orbit/config.json')` and
`read(config.chain.standingGrant.file)` with no rows, reported `[]` for both. The new named case
'R16: a test reading the repository config, or a file a config key names, is reported until a row routes it'
fails there (`unroutedConfigReads is not defined`) and passes after the fix.

**Confirmed hypothesis.** `namedPaths` does name `.orbit/config.json` for program-pm-practice (a quoted path), but
`unroutedDocReads` keeps only `docText` files (docs/, chain/briefs/, a top-level *.md), so the config was filtered out.
Nothing resolved a path read through a parsed config value, so `batches/STANDING-GRANT.md` was never named at all.

**Why the fix is a narrower rule, not a wider pattern.** Adding `.orbit/config.json` to `docText` would report 23
tests, about 16 of them naming a fixture's config (a git argument, a helper's write, an object key, a join off a
temporary `root`). The sibling rule `configReads` counts the repository's config only as a path relative to the test,
a join off a name the test binds to the repository root (`rootBinding`), or a bare `read`/`readFileSync` of the path
quoted whole. In a test that reads it, each key path after a dot (`.chain.standingGrant.file`), other than an
assignment's target, is resolved against the repository's config, and a tracked file it names counts as read. The
extended guard found 10 unrouted reads: `.orbit/config.json` for backlog-cli, config, design-map-brief,
design-map-setup, program-brief, program-check, program-pm-practice, review-inventory and test-affected, and
`batches/STANDING-GRANT.md` for test-affected. They are routed in
tests/fixtures/review-coverage-extra/repository-config.json.

**Siblings.** R16's doc rule still treats only `ROOT|root|REPO` as the repository root: it misses `repo`/`ORBIT`
bindings and counts fixture `root`s. Nothing is missed today. Minted as T-MVSVQBSI2D3S. Tests that read the config
only through a spawned command run from the root: none found.

## Agent decisions

- Agent decision (2026-10-29, yolo): a sibling config rule that counts only reads of this repository's config (a test-relative path, a join off a name bound to the repository root, a bare read quoted whole), leaving the doc rule unchanged. Why: widening `docText` reported 23 tests, about 16 of them fixtures' configs, and every later fixture test would need a false row. Alternatives: add the config to `docText` and route all 23 (rejected: mostly false rows that every config change then runs, so the guard stops being trusted); move the doc rule to binding-based roots too (rejected: changes the doc rule's semantics beyond this task; minted as T-MVSVQBSI2D3S).
- Agent decision (2026-10-29, yolo): resolve a key path under any top-level config key, skipping assignment targets, rather than only the two grant keys. Why: it costs the same and also covers `chain.briefs.*` and a later key that names a file. Alternatives: only `chain.standingGrant.file` and `chain.programGrant.file` (rejected: the next file key would reopen the gap); a hand-kept list of key paths in the test (rejected: a hand-kept list is the gap this task closes).
- Agent decision (2026-10-29, yolo): keep the reported row `batches/STANDING-GRANT.md: tests/test-affected.test.mjs`, though that test compares the key's value and reads no grant text. Why: a lexical guard cannot tell a value comparison from a read, and the row adds one test to a grant-text change. Alternatives: skip key paths passed to `assert.*` (rejected: program-pm-practice also compares the value and reads the file, and a call-name heuristic misses helpers like batch-briefs' `brief()`); reword test-affected to avoid naming the key path (rejected: edits an unrelated test to suit the guard).
