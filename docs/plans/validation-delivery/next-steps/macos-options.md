# macOS on pull requests: the options after A4

Written 2026-10-21 for the operator's decision; nothing here is decided. Figures are from the runs named; any price
is from memory and must be checked against GitHub's current pricing page before a purchase.

## Where it stands

- **The restated gate is met without touching macOS.** EN-MV9GSKJYWB8L's decision line asks for first-attempt `ci-ok`
  p50 at most 8 minutes and p90 at most 12; program 2026-10-20-2's seven runs gave p50 413 s, p90 456 s. Five minutes
  is the compound path's target, no longer a gate.
- **macOS now bounds `ci-ok`.** After A4's measurement (docs/research/gate-reachability.md, "A4 measured") the slowest
  Ubuntu shard takes 248 s under `--test-concurrency=2`; macOS takes 304 to 343 s whole. Without A4 minted, Ubuntu
  shard 2 (347 to 388 s) and macOS trade places from run to run.
- **What macOS is doing** (run 39431934408, #483): `macos-latest`, 5 execution units, Node runs 4 test files at once;
  111 files whose per-file times sum to 1186 s; functional step 309 s, which is the sum over four lanes (296 s). So the
  job is **throughput-bound, not bound by its longest file** (ops-ui 108 s, ops-tooling 79, program 77, chain-isolation
  67, run 62, ci-workflow 61). #481's split of tests/program.test.mjs took macOS from 369 to 388 s down to 304 to
  343 s, because its parts now run in parallel lanes: the one lever in the stage with a visible effect.
- **What macOS buys has grown.** Before EN every unit ran the full suite on the operator's Mac; since #470 local runs
  are the affected tests only, so `test-macos` is now the only full-suite run on macOS anywhere. A macOS-only break
  (BSD tools, PTY behaviour, a case-insensitive file system, the zsh layer at runtime) is caught there or on the
  operator's machine after merge.
- **macOS has had one flake.** The first two hosted flakes (BF-MVFC51PRDC2J, BF-MVFD49CS3MT6) were both Ubuntu
  shards. The first macOS one came on 2026-10-20 at 23:29Z, on #490's first run (39514873109): tests/ops-ui.test.mjs
  test 1458's teardown failed with `ENOTEMPTY` removing its fixture folder while a fixture process still wrote into it,
  now BF-MVHBIAXJUL0X, minted by that unit. No macOS fallback or stall since the trial began on 2026-10-17.
- **The trial's review is due.** docs/BATCH.md runs the bounded trial of macOS on pull requests "through the
  qualification stage, reviewed at S2"; the qualification stage was program 2026-10-20-1. The task that set the trial
  up (RS-MVA7HZQGJ4PK) is DONE, so the review's outcome is a decision line in PLAN.md, and this note is its input.
- **Cost.** The repository is private; GitHub bills macOS minutes at ten times Linux minutes on standard runners, and
  a pull request run uses about 6 macOS minutes (so does a main push without verified reuse). Larger macOS runners
  cost more per minute again.

## The options

| | Option | `ci-ok` effect (estimate) | Cost | Gives up | Needs |
|---|---|---|---|---|---|
| 0 | Keep as is | 368 to 456 s | nothing | the five-minute target | nothing; the gate is met |
| 1 | `--test-concurrency=5` on macOS, using its fifth core | functional 309 s toward about 250 s if the cores are free; unknown until measured | one draft run, closed unmerged, as A4's | nothing, if the flake rate holds under one more lane; the ops-ui teardown race (BF-MVHBIAXJUL0X) is the kind of fault more concurrency provokes, so fix it first | the operator's approval of one measurement run (the standing instruction forbids runs made to measure without it) |
| 2a | Reduce macOS's total work: split tests/ops-ui.test.mjs and tests/ops-tooling.test.mjs as tests/program.test.mjs was split | about 20 to 40 s, from better lane balance | agent time only | nothing | two small CH tasks |
| 2b | Run on macOS only the tests whose behaviour depends on the platform | macOS well under Ubuntu; `ci-ok` Ubuntu-bound, about 272 s with A4 | agent time only | macOS evidence for every other test, which since EN exists nowhere else | a defensible selection rule, and a decision of the same weight as placement |
| 3 | A larger macOS runner (E-macOS) | unknown until measured; more lanes help a throughput-bound job if its cores are free | 1.5 to 2 times the per-minute price, less per run if faster | nothing | one measurement run on the larger label, then a purchase |
| 4 | macOS after merge (revert the placement commit) | pull request `ci-ok` Ubuntu-bound: about 272 s with A4, 300 to 400 s without | none in minutes; they move to main | pre-merge macOS evidence; and `REQUIRED_JOBS` demands `test-macos` (chain/base-verdict.mjs:16), so main's 30 s verified-reuse run becomes about 6 minutes on every merge and the next unit's base gate waits on it: in a one-lane program the next unit starts about 2 minutes after the merge, so it loses more than its pull request saved | the base-gate change (accept Linux green with macOS pending), a trust decision of its own |

A4 itself (Ubuntu concurrency) saves no `ci-ok` time while macOS bounds the run; it is minted when macOS no longer
does, and its ten-run precondition now reads as met.

## Recommendation

1. **Keep macOS on pull requests, full suite, and record the trial as passed at S2:** no macOS flake, fallback or
   stall; about 6 macOS minutes per pull request. EN strengthened the case for it rather than weakening it.
2. **Spend nothing on macOS now.** The five-minute target is worth about 110 s per unit; the unit turnaround
   (unit-cycle-2026-10-20-2.md) is worth about the same, is Orbit's own code, and changes nothing CI validates. Take
   that first.
3. **When CI is again the largest wait, take the options in cost order:** 1 (one approved draft run), then 2a, then
   3's measurement, and 4 only together with the base-gate change. 2b only if the operator accepts losing macOS
   evidence on the rest of the suite.

## For the operator

- Accept 1 as the S2 review, or name what else the review should read.
- Whether to approve option 1's single measurement run now (cheap, and its answer decides whether 3 is worth
  measuring) or leave it until CI is the constraint again. Recommendation: leave it.
