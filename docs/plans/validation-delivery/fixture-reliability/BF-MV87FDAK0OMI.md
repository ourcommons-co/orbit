Configuration C2 — installed revision `259eef17feef4f87d023fc9771d19f306c737d35`; workflow blob `d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`.

# BF-MV87FDAK0OMI — manual observation for measurement task #14

One manual task/PR observation for RS-MVA7HZQGJ4PK, not a program-stage sample
or a fixed-revision benchmark. All validation attempts, including intentional red
and worker mistakes, are retained in the adjacent JSONL. Times are UTC; durations
are monotonic command wall time. The suite revision changes across manual tasks.
No capacity or suite-removal decision follows from this observation.

## Configuration, authority and ownership

- Branch base and installed revision are both `259eef17feef4f87d023fc9771d19f306c737d35`.
- Operator confirmed checkpoint C passed; C2 applies, with unchanged Socrates S1
  design. This task neither updates Orbit nor dispatches further work.
- Initial live checks: task TODO, the sole matching worktree locked to this
  dispatched session; no open PRs, no live batch claims or claim-scan errors.
  Historical worktrees and the coordinator's document worktree were left alone.
- Yolo rules permit branch push, PR creation and required-check auto-merge. No
  override, main-checkout write or hook bypass is used.
- Installed headroom probe: normal memory, 68% CPU idle, GPU 0%, processes 521/2666.
  Heavy-slot holder absent and queue empty. No process killed to improve timing.
- Setup `npm ci` passed in 0.757s. The installed load CLI has no `status` command;
  an initial read-only invocation printed usage. Subsequent observations read
  holder/queue metadata directly. A workflow lookup first used nonexistent ci.yml;
  the corrected test.yml blob is recorded above. Neither was a validation run.
- Human intervention: the operator supplied runbook/checkpoint steering before
  implementation. No decision wait or break has been required during execution.

## Controlled reproduction and scope

The parent assertion at tests/ops-worktrees.test.mjs:703 required a single digit
before s after writing a real start four seconds earlier. Production at
ops/ops_view.sh:306 correctly computes current epoch seconds minus started.
With only the scratch fixture/clock setup added and the old regex retained,
started=1000 and date=1010 printed the correct 10s and failed the named test:

```sh
env -u NO_COLOR node --test --test-name-pattern='keeps menu uplift: the pane is read from the cache at controlled age 10s' tests/ops-worktrees.test.mjs
```

Exit 1, 0 pass / 1 fail, 0.797s command wall time. The actual loader was
`⠙  building the WORKTREES preview  10s`; expected age was `\ds`.
The task body retains the full assertion output without machine-specific paths.

Final tests control only the reader's date +%s. Scratch HOME, cwd and cache are
isolated and inherited ORBIT_* facts are removed. Named 4s/10s cases assert the
complete plain loader including spinner and centering; an unfinished cache file
remains hidden; missing started metadata yields exactly 0s; publication returns
exactly SUMMARY plus newline and clears loading. Source wiring assertions remain.
No production, timeout, polling interval or tolerance changed.

The first AC1 run failed because the worker expected 12 columns for a one-digit
age; with width 60 the renderer correctly uses floor((60-34-3)/2)=11. This was a
worker-written expectation error, not host contention. Corrected AC1 passed 4/4.
Initial lint rejected a wrapped Agent decision because it requires one line;
joining that prose is a metadata-only correction. Both failed attempts remain.

## Found work and lesson

- BF-MVC2RIQE4V7R — Control the phase-progress fixture clock across elapsed-second boundaries.
- BF-MVC2RIVBAL7X — Control heavy-slot wait-notice holder ages across the 130-second boundary.

These tasks record inspected sibling assertions, hypotheses and required controlled
reproductions; they are not implemented here. Existing Ops UI cache-reader cases
already control 5s/10s and 9s-to-10s; other nearby label-only assertions do not bound
age. No new duplicate task was minted for those cases. Lesson: none; the violated
invariant belongs in the regression tests.

## Validation and publication

The adjacent JSONL retains each local attempt. The final local results are below. Hosted run ids, all attempts, per-job queue/setup/
test/audit timings, macOS minutes and post-merge proof belong in this task PR body
for #14, so recording remote observations does not create a second CI run.
A local green result is not a substitute for platform proof.


## Final local results

macOS arm64, Node v26.3.0, zsh 5.9, ShellCheck 0.11.0. CI uses its configured
Node 22 runners. The one full suite ran `orbit load run --priority side -- env -u
NO_COLOR npm test` through the installed executable with ordinary npm concurrency.
It passed **2,375/2,375**, zero failures/cancellations/skips; Node reported
667.801s and the command took **668.563s** including slot/startup overhead.
The slot acquired at 07:30:12.302 UTC; request and acquired times are identical
(0ms measured queue wait). The release event is retained in JSONL. No waiter was
seen in any sample. Load1 ranged from 3.042 before the suite to a sampled peak of
21.470, declining afterward; this observation does not attribute CPU use to a
particular process or compare hardware. The final tail was program-check/program
fixtures, whose changing child processes confirmed progress.

The suite ran on the uncommitted diff over `259eef1`; the final test source SHA-256
is `5814ac4cda3a36f4847995c74d1bfa3e707669e556c2fb937a5db51f4163ddf8`.
No test-source change followed the suite. Task closure/evidence receive fast checks.
Read-only review found no substantive fixture or sibling-definition issue; its
pending-evidence caveat was resolved by this report and the observed suite result.
Both new tasks passed `ready --json` (no reasons); that read-only combined command,
including runbook/diff reads, took 0.596s, not an isolated readiness benchmark.

Installed base-verdict: green via tree on `259eef1`, run 39008470260, explicit
Ubuntu shard jobs 117325738754/117325738793 and macOS job 117325738744, all executing
attempt 1, tested tree f0c9749d69696815928bc6a654cbf529a67ebc72, reuse enabled.

| Local attempt | Seconds | Exit |
|---|---:|---:|
| setup | 0.757 | 0 |
| red | 0.797 | 1 |
| ac1 | 5.030 | 1 |
| ac1-corrected | 4.439 | 0 |
| lint | 0.415 | 1 |
| targeted | 34.764 | 0 |
| lint-corrected | 0.529 | 0 |
| suite | 668.563 | 0 |

Only the suite row is a full-suite invocation. There was no full-suite retry.
The intentionally red reproduction, padding error and decision-line lint error
are retained as distinct costs. No human response wait, process kill, update or
additional dispatch occurred. Suite completion was observed at 07:42:09 UTC,
about 49s after exit (agent polling latency, not compute time or a human break).
