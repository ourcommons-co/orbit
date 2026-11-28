---
id: T-MWBJSKG0V1O2
title: Stop a change to the review inventory making a pull request land alone
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [T-MWBJ85R4J7EA]
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`BARRIER_FILES` in ops/land.mjs holds `CHANGELOG.md` alone. Two ready pull requests that each add a row to `docs/REVIEW.md` and to `tests/fixtures/review-coverage.json` at different places go into one batch with `barrier: false`. Two that insert at the same point are not both merged: the first goes on, the second is handed back with the tip it would not merge on and the conflicting files named, as for any other file. A pull request that changes `CHANGELOG.md` still goes alone. The test 'review inventory changes share a batch, and a same-point conflict hands the second one back' in tests/land-shadow.test.mjs builds those batches over a real repository."
    check:
      command: "grep -q 'review inventory changes share a batch, and a same-point conflict hands the second one back' tests/land-shadow.test.mjs && node --test tests/land-shadow.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/LAND.md, 'Which batch', names `CHANGELOG.md` as the only barrier, says that the review inventory's two files were barriers until this change and why they no longer are (the measured conflict rate, and that a batch of one meets the same conflict), and says what to count to judge it: hand-backs whose files name either one. changelog.d/t-mwbjskg0v1o2.md says that pull requests changing those two files now batch with others, and that under `landing.direct: never` they wait for a batch like any other instead of going at once."
    check:
      command: "grep -qi 'review inventory' docs/LAND.md && test -f changelog.d/t-mwbjskg0v1o2.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/land.mjs, from: T-MWBJ85R4J7EA }
    - { kind: path, ref: docs/LAND.md, from: T-MWBJ85R4J7EA }
    - { kind: doc, ref: docs/research/pr-pipeline-audit-2026-11.md }
  outputs:
    - { kind: interface, ref: "ops/land.mjs BARRIER_FILES", ac: [AC1] }
    - { kind: doc, ref: docs/LAND.md, ac: [AC2] }
  effects:
    writes: [ops/land.mjs, tests/land-shadow.test.mjs, docs/LAND.md, changelog.d/t-mwbjskg0v1o2.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.514794, session: e6cbe354-156b-47df-864d-330227378e0c, usage: { input: 57, cache_creation: 89723, cache_read: 2773511, output: 12104 }, context_pct: 12 }
---

Half of Orbit's runtime pull requests land alone, each with a batch run of its own, because they add a row to the
review inventory. The lander treats `docs/REVIEW.md` and `tests/fixtures/review-coverage.json` as barriers
(`BARRIER_FILES`, ops/land.mjs:40; the rule is at :104-105 and docs/LAND.md, "Which batch"), "since most landings
would fight over those files". Measured, they do not.

Operator decision (2026-11-11): "Yes to the first two, and yes to all of the other options. Create a plan to do them all- land the concrete improvements first, and start investigating where you need more information". The first two were fixing the pull request body check and getting macOS off hosted runners (an owned runner, or the schedule only); the other options were splitting landing by change type, using the lander only when there is a queue, fixing the lander's wasted runs, evaluating a third-party batching queue, a cheaper required check, and fewer, larger pull requests.

## What was measured (2026-11-11)

Over the 496 landings from 2026-10-26 to 2026-11-10, every pull request that touched either file was read (95: 92
touched `docs/REVIEW.md`, 85 the map), not a sample.

- **What the rule costs.** 138 of the 273 runtime pull requests in that window touch one of the two files. Since
  #1167, when changelog fragments took `CHANGELOG.md` out of everyday pull requests, 32 of 78 landings do, and every
  barrier flag comes from these two files.
- **The edits are insertions.** The map gained 186 rows; none was removed, changed or moved. 76 of the 92 pull
  requests that touched `docs/REVIEW.md` only inserted, most often one row inside a table. Neither file has a count
  or a total line.
- **They seldom conflict.** Redoing each catch-up merge in history where both sides had changed the file:
  `docs/REVIEW.md` conflicted in 3 of 28, the map in 6 of 27, `CHANGELOG.md` in 40 of 48. Replaying the 54 pairs of
  pull requests that were open at the same time and shared one of the two files, as a batch would merge them: 3
  conflict in either file and 1 in those files alone. Other files caused more of the replayed conflicts (5 pairs)
  than these two (3).
- **Every conflict is two insertions at one point**: two rows appended at the end of the map (4 of its 6), sibling
  rows after the same neighbour, or two appends at the end of `docs/REVIEW.md`.
- **A clean merge did not break the inventory.** tests/review-inventory.test.mjs asserts presence (a key in the map,
  a path in `docs/REVIEW.md`) with no count and no order. Its rule was run on the merged tree of each of the 28
  pairs that merged with no conflict in any file: no new failure.
- **The barrier does not avoid the conflict.** `buildBatch` (ops/land.mjs:190-205) merges a batch of one onto the
  tip as well, so the second of two conflicting pull requests is handed back whether it lands beside the first or
  after it. What the barrier changes is the tip it is told to merge.

Limits: the pairs are pull requests open at the same time, not ones ready at the same time, so the replay counts
more chances to conflict than a lander would have had; only pairs were replayed, not batches of three; catch-ups
done by rebase are not visible; the period since #1167 is 3.85 days and two conflicts.

## What to build

- Take `docs/REVIEW.md` and `tests/fixtures/review-coverage.json` out of `BARRIER_FILES`. `CHANGELOG.md` stays: it
  conflicted in 83% of catch-ups, CI refuses a direct edit to `[Unreleased]`, and nothing has touched it since #1167,
  so it costs nothing to keep.
- The barrier mechanism (`compose`, the `barrier` flag in a batch record) is unchanged.
- This follows T-MWBJ85R4J7EA because a barrier at the head goes at once and an ordinary pull request waits for a
  batch to fill: before that task removes the wait, taking the flag off would make these pull requests slower.

To judge it afterwards: count batch records whose `handed_back` names either file (`orbit pr audit`,
NF-MWBGD08LSJCB, reads the same records). The replay puts it at about one in five days. If it passes one a day over a
week, restore the line and take the next option below.

## Tests that prove it

- tests/land-shadow.test.mjs already builds batches over a real repository for the barrier rule ('a barrier file
  batches alone, and a later barrier keeps its place for its own batch'). The new test uses the same harness: two
  pull requests inserting rows at different places in both files (one batch, neither a barrier), two appending a row
  at the end of the map (the first lands in the batch, the second is in `handed_back` with the map named and the
  batch's tip), and one changing `CHANGELOG.md` (alone, `reason: barrier`).
- The existing barrier tests move to `CHANGELOG.md` where they name the other two files by index.
- The failure mode: a pull request that conflicts in the map and is the only one ready is still handed back, not
  retried each tick.

## Agent decisions

Agent decision (2026-11-11, yolo): drop the two files from the barrier list and rely on the hand-back the lander already has. Why: the measured conflict rate is 3 of 54 pairs, a clean merge broke nothing in 28, the barrier does not prevent the hand-back, and the change is one line to undo. Alternatives: one file per area read together, as `tests/fixtures/review-coverage-extra/` and `changelog.d/` already work (rejected: `docs/REVIEW.md` has no reader that assembles parts and 64 of its 92 pull requests add prose, which is a larger change for about one conflict in five days; it is the next step if hand-backs prove frequent); `merge=union` on both files (rejected: tried on the 10 conflicted cases, it left a map that does not parse in 5); keeping rows sorted (rejected: a simulation gives 5 same-gap collisions against 2 real conflicts); generating the mechanical rows (rejected: the test chosen per row is derivable by rule for only 109 of the map's rows, and 64 pull requests would still edit `docs/REVIEW.md` by hand).

Agent decision (2026-11-11, yolo): build this now instead of minting a measure-then-choose task. Why: the measurement was done for this mint and supports one option clearly. Alternatives: wait for a week of lander data with the other fixes in (rejected: the barrier itself hides the data, since barriers never share a batch); make the list a config key (rejected: no second project has asked, and the constant is one line).

Agent decision (2026-11-12, yolo): route `docs/REVIEW.md` to tests/land-shadow.test.mjs in tests/fixtures/review-coverage-extra/land.json, and name `CHANGELOG.md` there through `BARRIER_FILES[0]`. Why: R16 reads the new test's fixture paths as doc reads, and a row is what that rule asks for. Alternatives: spell the path so the scanner misses it (rejected: working around a guard); move the case to another fixture path (rejected: the barrier rule matches the exact path, so the case would prove nothing).

Agent decision (2026-11-12, yolo): prove the lone-conflict failure mode in tests/land-shadow.test.mjs, as a second tick that keeps the same batch record. Why: the task names that file as the one this change writes, and the real lander's unlabel-on-conflict is already proved in tests/land-path.test.mjs. Alternatives: a new tests/land-path.test.mjs case (rejected: outside the declared writes, and it repeats the conflict test there); no separate case (rejected: the failure mode is a required test).
