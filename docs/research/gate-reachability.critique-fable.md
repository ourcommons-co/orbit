# Cross-model critique of the gate-reachability study

An adversarial review of [gate-reachability.md](gate-reachability.md), run 2026-10-20 in a separate session on a
different model (Fable 5.1), read-only, from `origin/main`. The text below is the critique as returned, lightly
formatted. Dispositions: [gate-reachability.dispositions.md](gate-reachability.dispositions.md).

## Verdict

The study's headline stands, and it is stronger than three runs make it look: every ordinary full-suite PR run on
the refreshed partition since #440 (seven first attempts, through 39334954226) came to ci-ok in 410 to 656 s, none
under 400. Recommendations 1 (macOS stays on PRs), 2 (no larger runners yet) and 4 (B deferred) stand.
Recommendation 3 does not stand as written: it keeps qualification "not ready" pending a path (move macOS and A4 or
a fourth shard) that by the study's own arithmetic buys about two minutes on a seven-minute CI run, while the 9 to 15
minute local full suite stays in every change's path, and it never states that cost. Two of its supporting claims
are weaker than presented: "macOS bounds ci-ok on every run" has a counterexample (39334954226, bounded by Ubuntu
shard 1), and the A4 projection is an assumed factor, not a projection. The bounding analysis misses the biggest
zero-risk lever: shard 1's structural overhead, which includes running scan.test.mjs and propagation.test.mjs twice.

## Findings

1. **Important.** "macOS bounds ci-ok on every run" is true of the three runs and false of the sample now available:
   with #444 (macOS last by 13 s), #445 (41 s) and 39334954226 (Ubuntu shard 1 ended 12 s after macOS) it is 6 of 7.
   Shard 1 spends 57 to 124 s outside its functional step against 20 to 31 s on shards 2 and 3, yet the partition
   gives it an equal functional share, so shard 1 is the designed Ubuntu bound. Name which shard bounds Ubuntu and
   why, and treat the fixed overhead as a lever.
2. **Important.** Shard 1's functional selection includes tests/scan.test.mjs and tests/propagation.test.mjs, which
   the same job already ran as named steps; macOS runs scan, adopt and propagation as steps and again inside
   tests/*.test.mjs. That is 21 to 31 s on shard 1 and up to 31 s on macOS for no coverage. Exclude them from the
   functional glob, or drop the named steps: the same tests, once each.
3. **Important.** A4's 1.3 to 1.6 speedup is an assumed factor, which cannot show the gate reached. One draft-branch
   run with `--test-concurrency=2`, never merged, would measure it without exposing main, and is not the "mint" the
   ten-run rule guards. Recommend that measurement; until then say "unknown", and drop "possible with A4" from the
   headline.
4. **Important.** Recommendation 3 weighs no cost. EN-MV9GSKJYWB8L's reason is that "with a 10-minute hosted gate the
   local run still catches failures sooner than CI does". Hosted ci-ok is now 410 to 453 s on an ordinary run; the
   local full suite is 532 s at side priority and 12 to 15 minutes loaded, so CI already catches failures sooner.
   Staying "not ready" holds the largest term in a change's wall time hostage to a two-minute CI difference. The
   quality guard is the 1.35 attempts-per-PR reversal rule, not the five-minute number.
5. **Important.** Flakes are gated on A4 but not ranked first. 0 flaky reds in the 15 ordinary runs between #429 and
   the refresh (39240024638 was a real failure, fixed by the next push); 2 in 8 since, both on Ubuntu under serial
   execution; 6 clean since #440. So the A4 precondition's stated reason (the local flakes' concurrency) does not
   describe the hosted flakes; it is still right because A4 puts two process-heavy files on 2 vCPUs. Expected flake
   cost, 2/8 x about 7.5 min, is about 1.9 min per PR, above every option's saving. Put the flake fixes first.
6. **Minor.** #443's own run (39280507122) stalled: scope's last step ended 15:46:42 and the job closed 15:50:29, so
   every test job started 227 s late and ci-ok came at 656 s. Define a stall (a job created more than 60 s after its
   needs completed, or ci-ok over 1.5 times the median) and count it: one in eight.
7. **Minor.** On pull_request the test jobs wait on scope only for backlog_only; scope's steps take about 8 s and the
   rest is scheduling, a 17 to 23 s tax and a single point of delay. Classifying inside the test jobs would save
   about 20 s and have avoided the stall. Medium risk (ci-ok's one-path check, the reader's skipped-shard semantics).
8. **Minor.** Shard 3's functional step is bimodal (216/303/302/305/205/300 s on the same files): two runner speed
   classes, so the projections inherit an unnamed runner term. The acceptance audit can bound the gate too (77 s in
   #404, 26 s in #444).
9. **Minor.** macOS's 3.36 overlap on macos-26-arm64 implies Node runs four or more files at once there, or that the
   reporter's durations include queue time; test-macos prints no parallelism. Whether macOS is CPU-bound or
   concurrency-limited hinges on that number: print `availableParallelism()` on macOS.
10. **Minor.** program.test is predicted at 80.5 s and measured 90.7 to 113.5 s; at about 40% of a shard, greedy
    placement cannot be finer than it. Splitting the file (195 top-level tests, 2,906 lines, no describe blocks) is
    the structural balance fix.
11. **Minor.** gate-reachability.json has `pr: null` on every run, attempt 2 of #440 repeats attempt 1's jobs under
    new ids, and skipped jobs carry negative `whole_s`. Harmless to the tables; the fact-check line should say so.

## The four decisions

1. **macOS placement: agree, keep it on pull requests.** Main-side reuse now works (#444 and #445 main runs: 31 and
   30 s), so moving macOS after merge turns a 30 s main run into about seven minutes on every merge, with
   REQUIRED_JOBS still demanding test-macos; the PR-side saving is 12 to 92 s and was negative once.
2. **Larger runners: agree, not yet,** with a sharper trigger: E-Ubuntu if the A4 branch measurement shows the 2-vCPU
   box CPU-bound; E-macOS only if macOS proves CPU-bound and macOS-on-PR under five minutes is insisted on.
3. **Gate wording: disagree.** Keep five minutes as the compound path's target, but qualify EN-MV9GSKJYWB8L on what its
   goal depends on: (a) first-attempt ci-ok p50 under the local full suite's time, say at most 8 minutes over ten
   ordinary runs (met: 410 to 453 s in six of seven); (b) at most one flaky red in ten consecutive ordinary runs (not
   met); (c) no stall over 60 s on a dependency edge in those ten (not met); (d) Linux and macOS evidence before merge
   (met). The 1.35 reversal rule stays the guard. The operator set the number (2026-10-15), so this goes to them as
   the alternative, with the cost of waiting stated.
4. **Option B: agree, stays deferred.**

**On the goal.** A change pays, serially, the local full suite (9 to 15 min), PR CI (7 to 7.5 min), main CI (30 s
when reuse holds), about 1.9 expected minutes of flaky retry and the slot queue. The local suite dominates, so the
ordering that fits the goal is: flake fixes, qualify on the restated gate, remove the local full run, then shave CI.

## Missed options (by effect over risk)

1. Run scan, adopt and propagation once per job: exclude them from the functional glob on shard 1 and macOS. Effect
   21 to 31 s on shard 1, up to 31 s on macOS. Risk nil.
2. Weight shard 1's fixed overhead in ci-shard.mjs's partition (about 40 s for index 1). Effect 15 to 25 s on the
   Ubuntu bound. Risk trivial.
3. Measure A4 on a draft branch, one run, not merged. Effect: a number in place of the assumption. Risk nil to main.
4. Split tests/program.test.mjs into two or three files by its row groups. Effect about 20 to 30 s of worst-shard
   overshoot. Risk low.
5. Classify backlog-only inside the test jobs on pull_request. Effect 17 to 23 s per PR and immunity to #443's
   stall. Risk medium.
6. Print `availableParallelism()` on macOS; raise `--test-concurrency` there if Node is below the core count. Effect
   unknown until printed. Risk low to print, medium to raise.
7. Trim `apt-get update` (about 10 s). Risk stale lists. Low priority.

Not worth it: macOS on fewer files on PRs (less merge-time platform coverage, and macOS is not the only bound).

## Not verified by the reviewer

The macOS runner's core count and Node's effective concurrency there; why #443's scope job closed 227 s after its
last step; whether the two post-refresh flakes are neighbour-induced; what A4 would yield; what the five-minute
figure was derived from; #438's own run at step level.
