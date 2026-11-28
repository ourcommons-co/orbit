---
id: T-MVT4QUB1K34K
title: Select the tests that spawn an ops script by path when no coverage row routes them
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
    text: "A guard in tests/review-inventory.test.mjs, 'R16: every ops script a test spawns by path selects that test', fails while any tracked test spawns this repository's ops/*.mjs file by path (`join(OPS, 'x.mjs')`, `join(ROOT, 'ops', 'x.mjs')`, `join(<root>, 'ops/x.mjs')`, `resolve('ops/x.mjs')`, `f.cli('ops/x.mjs', ...)`) and no coverage map routes that file to it; it is red on the parent commit (the pairs listed below) and green after the rows land."
    check:
      command: "grep -q 'R16: every ops script a test spawns by path selects that test' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A failure mode beside it, 'an ops script spawned by path is reported until a row routes it; a fixture file is not': over a fixture tracked set, an unrouted `spawnSync(process.execPath, [join(OPS, 'x.mjs')])` and `f.cli('ops/x.mjs')` are each reported, a routed one is not, and a spawn of `join(tmp, 'ops/x.mjs')` off a temporary repository is not."
    check:
      command: "grep -q 'an ops script spawned by path is reported until a row routes it' tests/review-inventory.test.mjs && node --test tests/review-inventory.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "An ops/tab_status.mjs-only change makes `orbit test affected` list tests/ops-codex.test.mjs and tests/tab-speech.test.mjs: a named case in tests/test-affected.test.mjs, 'CLI selects every test that spawns ops/tab_status.mjs for an ops/tab_status.mjs-only change', commits the change in a fixture checkout and asserts the selection; it fails on the parent commit."
    check:
      command: "grep -q 'selects every test that spawns ops/tab_status.mjs for an ops/tab_status.mjs-only change' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18777-55ce-71c0-b243-46e21eed0907, usage: { input: 82830, cache_read: 1122176, output: 10525 } }
---

**What is wrong.** Tests spawn ops scripts by path, but no coverage row routes the script to them, so `orbit test
affected` skips them when the script changes and the failure first shows in CI. An ops/tab_status.mjs change selects
neither tests/ops-codex.test.mjs nor tests/tab-speech.test.mjs, though both start its watcher.

Found by BF-MVR6JAFCZHOW (bugfix step 7), which routed the nine tests that spawn ops/task_brief.mjs and pinned that
list with a derived check in tests/test-affected.test.mjs. A scan at its head (2026-10-29) of spawn and cli calls naming
an ops/*.mjs path on one line found 16 unrouted test/script pairs. Re-derive them with the guard; do not trust this list
once main moves.

- ops/backlog_cli.mjs: operator-help:74 (`resolve('ops/backlog_cli.mjs')`), yolo-hooks:163 (`join(HOOKS, '..', '..', 'ops', ...)`)
- ops/backlog_mint.mjs: ops-backlog:885
- ops/brainstorm.mjs: design-map-brief:85 (`f.cli`)
- ops/brainstorm_brief.mjs: design-map-brief:83 (`f.cli`)
- ops/chain_watch.mjs: ops-tooling:1765
- ops/design_map.mjs: design-map-brief:53 (`f.cli`), design-map-mcp:46
- ops/einstein.mjs: ops-einstein:358
- ops/einstein_view.mjs: einstein:200 (`resolve('ops/einstein_view.mjs')`)
- ops/socrates.mjs: design-map-study:523, ops-brainstorm:1572
- ops/stranded_tasks.mjs: ops-backlog:1228, ops-ui:2460
- ops/tab_status.mjs: ops-codex:157, tab-speech:133

**Root-cause hypothesis.** Rows were added per reported gap; no guard keeps ops-script spawners routed, so each new
spawn lands unmapped. Confirm with AC1's guard on the parent commit: it must list these pairs.

**Fix shape (the implementer confirms).** T-MVSYFLD41C8R adds the chain/ form of this guard in
tests/review-inventory.test.mjs (built on `unroutedReads` and `namedPaths`) and names widening it to ops/ as the
follow-up; this task is that widening, for spawns, so it lands after. Count only a path inside a spawn or cli call, since
tests/test-affected.test.mjs and others write 'ops/x.mjs' into fixture checkouts. Add the rows it reports to one small
map under tests/fixtures/review-coverage-extra/, listing only tests beyond each file's primary row
(PH923AF062EE8329C45C6B-S1-EXTRA_MAP_ROWS_LIST_BEYOND_PRIMARY). Imports of ops modules (for example the importers of
ops/templates.mjs, T-MVT4QUJM23C0) are a wider candidate follow-up, not this task.

Agent decision (2026-10-29, yolo): depends_on T-MVSYFLD41C8R. Why: its fix shape builds the R16 machinery this task widens and names this widening as its follow-up, so landing first avoids two parallel guards in one file. Alternatives: no dependency (rejected: two implementers would write the same guard twice in review-inventory.test.mjs); fold the ops/ widening into T-MVSYFLD41C8R (rejected: changes another task's scope and points without its implementer).

## Tests that prove it

- The reported input as its own named case: AC1's live guard over this repository, and AC3's fixture checkout with one
  commit changing ops/tab_status.mjs (the shape of 'CLI selects every test that spawns ops/task_brief.mjs or mints from
  a kind template'), each red on the parent commit.
- A failure mode: AC2's fixture-set case, where an unrouted spawn and cli call are each reported and a spawn off a
  temporary repository is not.

## Investigation

Parent: `2128311ad6ec9d80e8ba7c50b1b2bcfb81b950e0`.

Root-cause hypothesis before the fix: `selectAffected` unions only explicitly mapped test paths
(`ops/test_affected.mjs:56`), while the R16 guards cover docs, config and chain modules but not ops script spawners.
Missing map rows therefore omit the watcher tests. The new live guard and a committed tab-status-only fixture
change will confirm this if both fail against the parent's unchanged maps; a selected watcher would refute it.

Reproduction: `node --test --test-name-pattern='CLI selects every test that spawns ops/tab_status.mjs' tests/test-affected.test.mjs`
exited 1: selection included agent-tab-glyphs, operator-docs, ops-stdin-siblings, ops-ui and static-safety, but neither
ops-codex nor tab-speech. `node --test --test-name-pattern='R16: every ops script' tests/review-inventory.test.mjs`
also exited 1 with 19 missing ops-script routes before any coverage map edit: all 16 in the original report, plus
ops/backlog_cli.mjs -> ops-test-affected, ops/design_map.mjs -> socrates, and ops/socrates.mjs -> socrates-profile.
Verified these additional call sites at tests/ops-test-affected.test.mjs:890, tests/socrates.test.mjs:65, and
tests/socrates-profile.test.mjs:43. The maps were unchanged from the parent during both red runs.


Cause confirmed: explicit map omissions, with no ops-spawn invariant to prevent them. The fix reuses
unroutedReads/namedPaths, resolves literal repository directory aliases, and checks only spawn/cli calls. One
ops-script-spawners.json file supplies the 19 missing pairs; the primary map and selector remain unchanged.
The fixture case covers each required spelling, multiline calls, primary/extra routes, untracked files, imports,
comments, quoted examples, embedded eval programs and temporary repository paths. The live guard and committed
watcher-change CLI regression both pass after adding the rows.

Agent decision (2026-10-29, yolo): derive and route all 19 literal ops-spawn pairs using the existing R16 helpers and one extra map. Why: the live guard confirms three additional callers beyond the old scan and a per-change map follows existing coverage conventions. Alternatives: hard-code the original 16 pairs (rejected: leaves verified spawners unrouted); widen the selector to discover JavaScript dependencies (rejected: unnecessary runtime change and imports are outside this task).

Sibling search: direct ops/plugin imports already have BF-MVTB82SU8F8Y. Generated imports in node eval programs
are separate: minted BF-MVTHB3NU2BYH, Select tests that import ops modules inside spawned node eval programs
(2 points, no dependencies), for the two verified missing routes described there.

Lesson: none; the violated invariant is captured by the guard.
