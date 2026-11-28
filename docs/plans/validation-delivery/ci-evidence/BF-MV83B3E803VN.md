Configuration: **C3**; base and installed revision **45eea7b106d4b25c00dc319d369561c175ec575d**;
workflow blob **d41b1d41c63eb6244beb0c8b0fb284a80e8baa06**; full-suite priority **side**.

# Idle MINT refresh fixture — BF-MV83B3E803VN

## Ownership and scope

Live checks before editing: fetched `origin/main` and verified both it and the task
worktree equal `45eea7b`; installed-copy classification is `other`. No open PRs;
`scanBatchClaims` returned empty claims and errors. The live agent-holds scan found
only this dispatched session holding this task worktree. Yolo grants publication
and merge. No installed-copy update, second dispatch or sibling implementation.

Only `tests/ops-ui.test.mjs`, this evidence record and the assigned backlog task
change. Production watcher, production helpers, polling budgets, CI configuration,
platform placement and reuse are unchanged. The ordinary PR supplies F2 sample 2;
no suite runs solely for measurement.

## Controlled reproduction and diagnosis

The task body records the hypothesis before the fix. At parent `45eea7b`, after
actual busy-source readiness and busy-title publication, hold the fixture gh
process in a Node preload before its body runs. The new named regression invokes
exactly the original `waitFor(2)`: 100 polls × 30 ms, no widened deadline.

Command:

```sh
env -u NO_COLOR node --test --test-name-pattern='mint not landed: delayed Node' tests/ops-ui.test.mjs
```

**Failed as intended**, exit 1, one failure; test 4.316 s, command 4.572 s.
Trace: `source busy → source idle → gh-node-start`. Title list contained only
`🟠 ⏳ T-7K3M9P2Q4R5W fixture`; assertion `1 !== 2`, `helper calls: none`.
No production or gh-double fix had been applied. The preload gate is released by
fixture teardown, including failure; it is not a timing-based probabilistic race.

Then, still with parent production and the Node double, hold gh's response instead:

```sh
env -u NO_COLOR node --test --test-name-pattern='mint not landed: delayed refresh' tests/ops-ui.test.mjs
```

**Passed**, exit 0, one test, 8.476 s command time. Before idle, no helper calls
cannot satisfy the second title. After idle and helper entry, a held response and
unchanged busy title cannot satisfy it either. Both use `assert.rejects` on the
original title wait. Releasing the response produces not-landed without another
source write, followed by the exact open-PR, waiting, open-PR and merged/done titles.
The watcher retains no-refresh/no-retitle-after-landing assertions.

Localisation: `ops/tab_status.mjs` `show` → `notLanded` synchronously calls
`mintLanding` and `mintPr`; `ops/stranded_tasks.mjs` `mintPr` waits for gh before
`show` publishes. The fixture launched a fresh Node interpreter for every gh call.
Its existing “helper calls” diagnostic only traced selected Node helpers in the
watcher bin, not the landing fixture's gh. A delayed refresh is an intermediate
busy observation, not evidence of a lost refresh. Historical logs do not have this
trace, so they cannot identify the original machine's exact stall.

Fix: prepare JSON replies in the parent and serve them through a shell gh double,
following the watcher's existing shell-double approach. Real Git, real watcher,
process invocation, exact argv, response filtering and failed-query behavior remain.
Trace source changes, gh entry/reply and title publication. Keep named delayed
readiness, delayed Node startup and held-response cases alongside the original.
Removing a refresh, publishing a stale title or failing to invoke gh still fails.

## Validation attempts and contention

All times below are UTC. Command wall time includes test-runner startup and fixture
setup/teardown; test timing is reported separately where relevant. No attempt omitted.

| Attempt | Start | End | Wall s | Result |
| --- | --- | --- | ---: | --- |
| Parent: delayed Node startup | 10:15:17.865 | 10:15:22.438 | 4.572 | Expected exit 1; 0/1 passed |
| Parent: held refresh ordering | 10:15:27.525 | 10:15:36.001 | 8.476 | Exit 0; 1/1 passed |
| Fixed: exact AC1 command | 10:16:35.621 | 10:16:59.103 | 23.482 | Exit 0; 8/8 passed |
| Required scan/review checks | 10:19:32.120 | 10:19:50.584 | 18.464 | Exit 0; 3/3 passed |
| Whole changed test file | 10:17:30.170 | 10:19:25.630 | 115.460 | Exit 0; 97/97 passed, no skips |
| Backlog lint | 10:19:33.274 | 10:19:33.711 | 0.437 | Exit 1; decision record spanned lines |
| Backlog lint after prose correction | 10:19:39.003 | 10:19:39.521 | 0.517 | Exit 0; 322 tasks |
| Final installed side-slot suite | 10:20:06.159 | 10:31:43.764 | 697.603 | Exit 0; 2,379/2,379 passed, no skips |

AC1 command:

```sh
env -u NO_COLOR node --test --test-name-pattern='mint not landed' tests/ops-ui.test.mjs
```

Startup/ownership inspection used no test suite. `npm ci` installed the one locked
dependency, exit 0, 755 ms reported, zero audit findings. Two initial read-only
inspection commands named absent source paths and an unsupported `load status`
subcommand; these failed before validation and were corrected by reading the CLI.
No guard refusal or workaround. `git diff --check` passed. The lint failure was
corrected by putting the complete decision/alternatives record on one line; no
code changed. Independent read-only code review found no actionable issues.
Local runtime: Node 26.3.0, npm 11.16.0, macOS.

Headroom before targeted work: normal memory pressure, 509 processes / 2666 limit,
8 CPU cores, 22% sampled idle, load average 6.24; `orbit load check --json` judged
fit with the existing git-maintenance warning. OS metadata indexing, WindowServer
and terminal/UI processes contributed CPU load. No other suite held the slot; its
last release was the preceding task's run. Heavy targeted commands ran sequentially,
outside the full-suite slot; the lightweight backlog lint overlapped the scan. No processes were killed to manufacture headroom.

## Sibling search and lesson

Searched watcher helpers, gh doubles and adjacent title waits. The exited-MINT path
shares the corrected landing fixture; its existing not-landed/landed and gh-failure
checks remain. Codex's lightweight shell doubles already address the same interpreter
startup pattern. The separate picker gh double has no demonstrated idle-MINT title
failure; the existing BACKLOG viewer investigation remains outside this task.
No new confirmed sibling bug and no found-work mint. Lesson: none; the violated
fixture invariant is retained as regression coverage.

## Final local suite and hosted evidence

Exactly one final full-suite invocation:

```sh
orbit load run --priority side -- env -u NO_COLOR npm test
```

Exit 0, **2,379/2,379** passed, no failures/cancellations/skips, 105 unique successful
`CI_TIMING` rows. Runner duration **696.805 s**, command wall **697.603 s**. Changed
file `ops-ui.test.mjs`: **167.313 s** under the normal concurrent suite; all controlled
MINT cases passed. Both criteria were marked and the task closed after this result.

The installed slot acquired at **10:20:06.613 UTC**, with no wait notice, and released
at **10:31:43.756 UTC**. Wrapper-start to acquisition was **0.454 s** (launch/inspection,
not an observed contention wait). No competing suite holder. Immediately before
it: 43% sampled CPU idle, load 4.54, normal memory pressure, 491 processes. During
it at 10:29:49.532: 39% idle, load 4.86, normal memory pressure, 509 processes. Both
checks judged fit with the existing git-maintenance warning. No manual intervention
or human response wait was needed.

Independent review found no actionable issues. No implementation changed after the
final suite; subsequent edits record evidence and close the backlog task. The final
publication scan/lint result is recorded in the PR body.

The ordinary PR's body preserves hosted run/job IDs, predicted and observed shard
times, printed parallelism, audit duration, PR completion intervals and complete
platform/landing evidence. F2 sample 2 is that same run; its coordinator can copy
the figures into `CH-MVC5HJ6ROB1P.md`. No second PR run or suite is requested for
measurement. The suite gained three controlled cases, so this is operational
throughput evidence, not a fixed-revision benchmark.
