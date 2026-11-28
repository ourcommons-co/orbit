# Do main push runs re-test a tree a green pull request already tested?

[Documentation index](../README.md)

Measured 2026-11-21 against `b643d10d`, read-only. Window: the 7 UTC days **2026-11-13 to 2026-11-19**, the window
an adopting project's test-reform review read on 2026-11-20; its artifacts and logs are still retained. Every push
run of `test.yml` on `main` in it is sorted into one of five classes by **tree id**: `git rev-parse <sha>^{tree}` of
the pushed commit against the `tested_tree` field of every green pull_request run's `tested-tree` artifact, never
commit ids. The [JSON record](ci-push-retest.json) holds every run (id, sha, tree, class, billed Linux minutes, the
scope job's log line and the proof's refusal reason, and the green pull request runs on its tree). This note
measures; it changes no workflow, script or setting.

## Findings

The window holds **124 push runs** and **7,498 billed Linux minutes**, the review's own figures (124 push runs;
push 7,498 Linux minutes). Push runs used no macOS: `MACOS_ON_LANDING` is `'false'` in `test.yml`.

| Class | Runs | Share of runs | Billed Linux minutes | Share of minutes |
|---|---:|---:|---:|---:|
| 1. Reuse verified or backlog-only (no matrix ran) | 25 | 20.2% | 136 | 1.8% |
| 2. Matrix ran; no green pull_request run tested this tree | 29 | 23.4% | 2,115 | 28.2% |
| 3. Matrix ran; a green pull_request run that ran the full Ubuntu matrix tested this tree | 13 | 10.5% | 954 | 12.7% |
| 4. Matrix ran; the only green pull_request run on this tree passed on the pre-screen | 55 | 44.4% | 4,104 | 54.7% |
| 5. Unreadable | 2 | 1.6% | 189 | 2.5% |
| All push runs | 124 | 100% | 7,498 | 100% |

**Classes 3 and 4 together: 68 runs and 5,058 minutes, 67.5% of push-run Linux minutes.** A push run that ran the
matrix cost 74 billed minutes on average (three shards of about 23 minutes, plus scope and `ci-ok`).

What each class shows:

- **Class 1.** All 25 are backlog-only pushes. **No push run in the week was proven by reuse**: no scope line says
  `proven: true`, on the `sha`, `sha-backlog`, `tree` or `tree-backlog` path alike.
- **Class 3.** All 13 proofs refused with `test-macos: missing execution`. The pull request run had fallen open
  (`fall_open=true`) and passed all three Ubuntu shards on the very tree the push tested, and the proof still refused
  because `judgeProof` asks the tree path for every job in `REQUIRED_JOBS`, `test-macos` included
  (`chain/base-verdict.mjs`), while Orbit's pull requests run no macOS. This confirms from the logged reasons what
  the code said in the measured week: for Orbit's own pull requests the tree path could not succeed. Since
  2026-11-26 (BF-MWTVSZRV9P0Q) it asks for `test-macos` only where the judged tip's workflow places macOS on pull
  requests or landings, so these 13 trees would now be proven.
- **Class 4.** All 55 proofs refused with `test (ubuntu-latest, 1): missing execution`, the first required job the
  pre-screen run lacks. The pre-screen selected **10 to 56 test files, median 23, mean 24.8**, against a full suite of
  324 to 353 files (median 343): about **7%** of the suite on average, and never more than 20%. This is the
  backstop case: the push matrix runs the 93% of files the pull request never ran.
- **Class 2.** In all 29, `main` moved between the pull request's last green run and its merge: the run's recorded
  `base_sha` is not the merge commit's first parent, so the merge commit's tree differs from the `tested_tree`. The
  merged head's newest green run had passed on the pre-screen in 24 and on the full Ubuntu matrix in 5 (369
  minutes). Their refusal reasons are the same two as above, because `judgeProof` checks executions before trees.
- **Class 5.** Two cancelled runs (43414581611, 43776365000), counted and not classified, as the task requires,
  though both scope logs are readable.
- **Red push runs.** 11 push runs failed: 6 in class 2 and 5 in class 4, 4 of those 5 on a failed Ubuntu shard.
  None failed in class 3. In class 4 the push matrix turned red where the pull request's pre-screen had not run
  those files; whether each red was a real fault or a flake is not diagnosed here.

All 210 green pull_request runs created 2026-11-09 to 2026-11-20 had a readable `tested-tree` record; none had
expired.

## Commands

The two scripts beside this note produced the JSON. Both are read-only: `gh api` reads, serial, with `--paginate`
for every listing, cached in a scratch directory so a rerun reads nothing twice.

```bash
node docs/research/ci-push-retest/collect.mjs /tmp/cpr 2026-11-13 2026-11-19 2026-11-09 2026-11-20
WINDOW=2026-11-13..2026-11-19 node docs/research/ci-push-retest/analyze.mjs /tmp/cpr . docs/research/ci-push-retest.json
```

What they run:

- Push runs: `gh api --paginate "repos/{owner}/{repo}/actions/workflows/test.yml/runs?branch=main&event=push&created=2026-11-13..2026-11-19&per_page=100"`.
- Pull request runs: the same listing with `event=pull_request&created=2026-11-09..2026-11-20`, four days either
  side, so a pull request tested before the window and merged in it is seen.
- Tested trees: `gh api --paginate "repos/{owner}/{repo}/actions/artifacts?name=tested-tree&per_page=100"`, then
  `gh api repos/{owner}/{repo}/actions/artifacts/<id>/zip` for each green pull_request run, read with
  `unzip -p <zip> tested-tree.json` for `tested_tree` and `base_sha`.
- Jobs and minutes: `gh api --paginate "repos/{owner}/{repo}/actions/runs/<id>/jobs?filter=all&per_page=100"`.
  `actions/runs/<id>/timing` returns `total_ms: 0` for this repository, so billed minutes are each executed
  non-macOS job, every attempt, rounded up to a whole minute from its `started_at` and `completed_at`; skipped jobs
  count zero. Unrounded, the push runs total 7,118 minutes.
- The path a push took: `gh api --allow-escape-sequences repos/{owner}/{repo}/actions/jobs/<scope job id>/logs`,
  the line `backlog-only: ...; proven: ... via ...; ci.reuse: ...` and the compact proof after it for the refusal
  reason. A pull request run's pre-screen selection is the `tests=[...]` line of its own scope log.
- Trees: `git rev-parse <sha>^{tree}`; the merged head `git rev-parse <sha>^2`; the suite size
  `git ls-tree --name-only <sha>:tests`, counting `*.test.mjs`.

A class is decided in this order: a cancelled run or an unreadable scope line is class 5; no shard executed and the
scope line says backlog-only or proven is class 1; otherwise a green pull_request run whose `tested_tree` equals
the push's tree and which passed all three Ubuntu shards makes class 3, one that passed on the pre-screen makes
class 4, and none makes class 2.

## Recommendation

**A second step is warranted.** The threshold (agent decision, 2026-11-21, in the task) is classes 3 and 4 above
a quarter of push-run Linux minutes; they are 67.5%, 5,058 of 7,498 minutes in the week. The decision task
**T-MWQ5YKXK3JBU**, *Decide whether main push runs proven by a green pull request tree can be skipped or reduced*,
is minted as found work in this pull request. It asks:

- **Class 3 (954 minutes, 13 runs):** whether the tree path should accept a pull request run's three Ubuntu shards
  without `test-macos` when the tip's workflow places no macOS on pull requests or landings, as the exact-commit
  path already does through `MAIN_MACOS_JOBS` and `MACOS_ON_LANDING`. No push run in this class failed.
- **Class 4 (4,104 minutes, 55 runs):** whether a reduced push run (for example, only the files the pre-screen did
  not select, or a cheaper sample) is safe, given that 4 of the 55 turned red on a shard (real or flake, not diagnosed).
- **Which backstop stays.** The task names the full suite on `land/**` pushes, merge groups and the schedule. In
  this week there were **no** `land/**` or merge-group runs (`landing.authority` is `agents`, and no merge queue is
  enabled), and the scheduled run is the full suite on **macOS only** (`test-macos-full`); it runs no Linux
  matrix. Today the push matrix is the only full Linux run, so any skip of class 4 must name a replacement.

Class 2 (28.2%) is not reuse at all: `main` moved and the merge tree was never tested. It stays on the push matrix
unless a merge queue or an up-to-date rule changes what a pull request tests.

Caveats:

- The workflow figures cover **one week only** (2026-11-13 to 2026-11-19); the share will move with how often
  pull requests fall open and how often `main` moves under them.
- **Whether to act at all is Orbit's call.** This note recommends a decision task; it decides nothing. At the
  October rate of $0.006 per Linux minute ([October Actions cost](actions-cost-2026-10.md)), the 5,058 minutes are
  about $30 a week, so the decision should weigh the red runs the matrix caught against dollars and the push run's
  wall-clock.
- Source: an adopting project's test-reform validation (its register line O1, its task T-G807SQ35CMN3), figures read
  2026-11-20. Related: [October Actions cost](actions-cost-2026-10.md),
  [Orbit CI reduction options](orbit-ci-reduction.md).

## Claim checks

The test `ci-push-retest research pairs its class totals and proof claims` in `tests/operator-docs.test.mjs` reads
the table above back from the JSON and checks the code claims below.

| Claim | Check |
|---|---|
| The tree path requires `test-macos` (until 2026-11-26; since then only where the tip places macOS) | `grep -n "REQUIRED_JOBS = " chain/base-verdict.mjs` lists `'test-macos'`; `grep -n "treeMacosRequired(f) ?" chain/base-verdict.mjs` |
| Push runs place no macOS | `grep -n "MACOS_ON_LANDING: 'false'" .github/workflows/test.yml` |
| The scope job logs the path each push took | `grep -n 'echo "backlog-only: $only; proven: $proven via $via; ci.reuse: $reuse"' .github/workflows/test.yml` |
| A pull request run records `tested_tree` | `grep -n "tested_tree: git('rev-parse', 'HEAD^{tree}')" .github/workflows/test.yml` |
| The schedule runs no Linux matrix | the `test` job's `if:` in `.github/workflows/test.yml` names `push`, `merge_group` and `pull_request` only |
