---
id: CH-MWQ2Y13VI04Z
title: Measure whether main push runs re-test trees a green pull request run already tested
type: CH
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/ci-push-retest.md reports, for one stated window of 7 consecutive days, every push run of the test workflow on main sorted into the five classes below by tree id (`git rev-parse <sha>^{tree}` against each green pull_request run's tested-tree artifact `tested_tree`, never commit ids), with each class's run count, share of push runs and billed Linux minutes, the commands that produced them, and the raw per-run table as a JSON file beside it (docs/research/ci-push-retest.json). The check proves the sections and the JSON exist; the substance is reviewed in the pull request, not proven by the check."
    check:
      command: "test -f docs/research/ci-push-retest.md && grep -q '^## Findings' docs/research/ci-push-retest.md && grep -q 'tested_tree' docs/research/ci-push-retest.md && node -e \"const j=require('./docs/research/ci-push-retest.json'); if(!Array.isArray(j.runs)||!j.runs.length||!j.runs.every(r=>r.tree&&r.class&&Number.isFinite(r.linux_minutes)))process.exit(1)\""
      expected_exit: 0
      timeout_s: 60
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: the note's Recommendation section says, from the counts, whether a second step is warranted (class 3 plus class 4 above a quarter of push-run Linux minutes) and, if so, names the follow-up task minted as found work in this pull request with the backstop that would stay; otherwise it says no change follows. It records both caveats: the figures cover one week only, and whether to act is Orbit's call. This task changes no workflow, script or setting."
    check:
      command: "grep -q '^## Recommendation' docs/research/ci-push-retest.md && grep -qi 'one week' docs/research/ci-push-retest.md && git diff --quiet origin/main -- .github/ chain/ ops/"
      expected_exit: 0
      timeout_s: 60
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.355234, session: d52a3dbb-80cb-46ab-affd-92e685a5c757, usage: { input: 142, cache_creation: 131914, cache_read: 7086870, output: 44099 }, context_pct: 14.4 }
---

Measure, before changing anything, whether the test workflow's push runs on `main` re-test a tree that a green
pull request run already tested. This is a measurement task: its deliverable is a research note and its data, not a
workflow change.

## Why

An adopting project's test-reform review (2026-11-20) read these figures for Orbit's test workflow, 7 days,
2026-11-13 to 2026-11-19:

- 303 runs, 11,821 billed minutes in total; macOS 419 minutes.
- Linux minutes by event: push 7,498; pull_request 3,856; schedule 28; workflow_dispatch 20 (11,402 in total).
- Matrix shard minutes 9,621; mean shard 23.6 minutes; 124 push runs.

GitHub billing, gross US dollars, organisation level (billing usage API, read 2026-11-20):

| Period | Orbit macOS | Orbit Linux | Adopter Linux |
|---|---:|---:|---:|
| October 2026, dollars | 741.77 | 233.25 | 327.97 |
| October 2026, minutes | 11,964 | 38,875 | 54,661 |
| 1 to 20 November 2026, dollars | 278.57 | 216.87 | 278.59 |
| 1 to 20 November 2026, minutes | 4,493 | 36,146 | 46,432 |

The macOS cost is already handled (T-MW4MLJPKIKXI: the full macOS suite twice a day, 419 minutes in the week). What
remains is the Linux matrix on pushes to `main`: 7,498 of 11,402 Linux minutes, about two thirds. The review marked
unproven the claim that those push runs re-test a tree a green pull request run already tested. Measure it first.

## What the code already does (read before measuring)

Tested-tree reuse exists (T-MW4MLJTS6TRQ, T-MW4ZI0GZ7KLD): every pull_request run's `scope` job uploads a
`tested-tree` artifact (`.github/workflows/test.yml`, "record tested tree": `tested_tree`, `base_sha`, `head_sha`,
`merge_sha`, `workflow_blob`), and a push run asks `chain/base-verdict.mjs proof` whether a green run proves its
commit (`via: sha`, `sha-backlog`) or its tree (`via: tree`, `tree-backlog`). `judgeProof` accepts a tree only when
the pull request run executed every job in `REQUIRED_JOBS` (`chain/base-verdict.mjs:24`: the three Ubuntu shards
and `test-macos`). Pull requests run no macOS now (the file's header says "Orbit's own PR runs prove nothing"), so
read from the code the tree path cannot succeed for Orbit's own pull requests at all: confirm that from the proof
reasons the push runs logged, rather than assuming it. A pull request whose `ci-ok` passed on the pre-screen alone
ran no matrix either, so the push matrix is then the backstop for what the pre-screen did not select. A pull request run also tests its merge onto the `main` it saw; when `main` moves
before the merge, the merge commit's tree differs. The `scope` job's log line
`backlog-only: ...; proven: ... via ...; ci.reuse: ...` and the proof reason say which path each push run took.

## What to measure

Over one window of 7 consecutive days (the 2026-11-13 to 2026-11-19 window if its artifacts are still retained,
else the latest complete 7 days; state which), sort every push run on `main` into one class:

1. reuse verified or backlog-only (no matrix ran);
2. matrix ran, and no green pull_request run tested this tree;
3. matrix ran, and a green pull_request run that executed the full Ubuntu matrix (it fell open) tested this tree:
   record the proof's refusal reason (a missing `test-macos` or something else);
4. matrix ran, and the only green pull_request run on this tree passed on the pre-screen (the backstop case: record
   how many test files the pre-screen selected against the full suite);
5. unreadable (expired artifact, cancelled run, missing log): count it, never guess its class.

Report per class the run count, the share of push runs and the billed Linux minutes (job timings from
`gh api repos/{owner}/{repo}/actions/runs/<id>/timing` or the jobs' start and end), and per run its id, sha, tree,
class and minutes in docs/research/ci-push-retest.json. Use `gh` read-only, once a minute at most for polling and with
paging for listings (every session on the account shares one API pool). Name the adopting project nowhere: the
note is about Orbit's workflow (tests/scan.test.mjs fails on project names); call it "an adopting project" as
docs/research/actions-cost-2026-10.md calls it "comparison repository".

## Second step, only if the share is large

Agent decision (2026-11-21, yolo): a second step is warranted when classes 3 and 4 together exceed a quarter of push-run Linux minutes. Why: the request asks for a step only "if the share is large" and names no threshold; a quarter of push minutes is about 1,900 minutes a week at the measured pace, worth a decision task. Alternatives: any nonzero share (rejected: a few runs do not repay a change to a guard of main); half (rejected: would ignore a class-3 reuse gap costing thousands of minutes)

Agent decision (2026-11-21, yolo): billed Linux minutes are each executed non-macOS job, every attempt, rounded up to a whole minute from its start and end. Why: `actions/runs/<id>/timing` returns `total_ms: 0` for this repository, and per-job rounding reproduces the review's 7,498 push minutes exactly. Alternatives: unrounded job durations (rejected: 7,118 minutes, below what GitHub bills); the timing endpoint (rejected: it reports zero).

Agent decision (2026-11-21, yolo): pull request runs are read from 2026-11-09 to 2026-11-20, four days either side of the window. Why: a pull request tested before the window can merge inside it, and every class-2 push's merged head had its green run in that range. Alternatives: the window alone (rejected: misses pull requests tested on 11-12 and merged on 11-13); all retained runs (rejected: hundreds of extra API reads from the shared pool for no class change).

When it is warranted, mint, as found work in this pull request, a decision task that says
whether such a push run can be skipped or reduced (for example widening reuse to class 3, or a reduced matrix for
class 4) and which backstop stays (the full suite on `land/**`, merge groups and the schedule). This task changes no
workflow.

## Caveats to record in the note

- The workflow figures cover one week only.
- Whether to act at all is Orbit's call; the note recommends, it decides nothing.
- Source: an adopting project's test-reform validation (its register line O1, its task T-G807SQ35CMN3), figures read
  2026-11-20. Related: docs/research/actions-cost-2026-10.md.
