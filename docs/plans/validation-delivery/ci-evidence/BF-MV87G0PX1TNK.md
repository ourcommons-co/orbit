Configuration: **C3**; base **2ac835ed1d245496867eaaa9ba6ee908c98d39d0**;
installed revision **45eea7b106d4b25c00dc319d369561c175ec575d**;
workflow blob **d41b1d41c63eb6244beb0c8b0fb284a80e8baa06**; full-suite priority **side**.

# Command-provider fixture scheduling — BF-MV87G0PX1TNK

## Ownership and scope

Fetched main before editing: this worktree and origin/main both equal `2ac835e`.
Installed-copy classification is `other`. The live batch claim scan returned empty
claims/errors; the agent-holds scan found only this dispatched session holding this
task worktree. The only open PR was #406, a documentation evidence update. The task
was TODO with no dependencies. Yolo grants publication and gated merge. S1's fixture
integrity design remains unchanged; no installed update, other dispatch or scope
expansion.

Changed paths: `tests/ops-tokens.test.mjs`, the CLI-only
`tests/helpers/tokens-command-clock.mjs`, this record and the assigned backlog task.
Production code/deadlines, CI configuration, UI and design-map behavior are unchanged.

## Controlled reproduction and cause

The task body records the hypothesis before fixing: real command deadlines race
semantic assertions, and the mixed provider test applies a three-second bound to
an entire multi-command build. On parent `2ac835e`, add only the named smallest
regression and investigation note: a scratch shell sleeps six seconds, then emits
one valid 75% window. Run:

```sh
env -u NO_COLOR node --test --test-name-pattern=BF-MV87G0PX1TNK tests/ops-tokens.test.mjs
```

It failed, exit 1, at 5.019 s: `broken !== ok`, with note `timed out after 5000 ms`.
The deadline callback at `ops/tokens.mjs:269` fired while the controlled subprocess
was still delayed. The build-wide ceiling was at parent
`tests/ops-tokens.test.mjs:393`. This confirms the hypothesis without asserting a
historical failure on an uncontrolled host. The same regression passed after the
fixture clock fix, 6.034 s test / 6.237 s command.

Semantic cases freeze only setTimeout using the existing node:test approach;
real shell startup, stdout/stderr, exits, JSON parsing and rendering still execute.
The CLI cases load the same clock approach via --import, never inherited
NODE_OPTIONS. Delayed stderr, exit-only and malformed JSON results are asserted
exactly. Finite 4 MiB + 1 byte output replaces unbounded yes and must report the
size diagnostic, never timeout or malformed JSON. Scratch HOME, command files and
withoutOrbitEnv remain.

The separate command timeout case waits for actual shell and descendant PID
acknowledgements and verifies both are alive before arming the requested real
200 ms timer. It asserts the timeout diagnostic, empty windows, pane error and
observed termination of both processes (including terminated zombies awaiting
reaping), without a build completion-time ceiling. Unknown ps failures fail the
probe. Teardown validates positive PIDs and releases a held timer even when
readiness fails. The unchanged GitHub test separately exercises the real default
5000 ms deadline and cached error.

## Sibling audit and review

The GitHub auth-failure case had the same real deadline, including its CLI call.
Both now delay before failure and assert the not-logged-in diagnostic; the CLI
also retains row/pane checks. The fresh-account-cache build case now freezes the
command clock while retaining fetch-call assertions. Other CLI cases use the
preload. The headroom reader uses controlled cached data; menu token fixtures use
controlled reader time and publication readiness. No new out-of-scope defect was
confirmed, so no found-work task was minted. Plan-limit and explicitly isolated
transcript performance cases remain unchanged.

Independent read-only review found one issue: an empty PID file could become PID
zero during teardown. The fixture now accepts only safe integer PIDs greater than
one. A scratch-module mutation changed group termination to leader-only termination. The new timeout case failed at the descendant-termination assertion after 10.275 s, as intended; teardown killed the surviving descendant. Both scratch copies were removed. No production changes resulted. Lesson: none; the violated invariant is
captured by regression tests.

## Validation attempts and contention

All times are UTC. Command wall time includes launch, fixture setup and teardown.
The full-suite result and hosted evidence are recorded below and in the PR body;
no failed or aborted validation attempt is omitted.

| Attempt | Start UTC | End UTC | Wall s | Exit |
| --- | --- | --- | ---: | ---: |
| 01-parent | 10:50:46.591 | 10:50:51.806 | 5.215 | 1 |
| 02-fixed-regression | 10:52:44.636 | 10:52:50.872 | 6.237 | 0 |
| 03-ac1 | 10:53:06.322 | 10:53:57.958 | 51.635 | 0 |
| 04-cleanup-mutation | 10:54:41.259 | 10:54:51.715 | 10.456 | 1 |
| 05-final-ac1 | 10:55:36.499 | 10:56:28.336 | 51.837 | 0 |
| 06-backlog-lint | 10:56:01.510 | 10:56:02.024 | 0.513 | 0 |
| 07-fast-checks | 10:56:23.041 | 10:56:41.609 | 18.567 | 0 |
| 08-full-suite | 10:56:54.479 | 11:08:37.947 | 703.466 | 0 |
| 10-publication-scan | 11:09:24.134 | 11:09:42.418 | 18.284 | 0 |
| 09-publication-lint | 11:09:24.134 | 11:09:24.652 | 0.518 | 0 |


Startup inspection initially named an unsupported `load status`, absent guessed
source/workflow paths, and attempted claim scans before npm ci installed yaml.
These were read-only inspection failures, not test attempts; all were corrected
by reading actual paths/CLI and installing the locked dependency. No guard refused
an action. npm ci exited 0, reported 482 ms and no audit findings. Local runtime:
macOS, Node 26.3.0, npm 11.16.0.

Initial headroom at 10:49:35: normal memory pressure, 498 processes / 2666 limit,
8 cores, 0% sampled CPU idle, load average 8.39; load check judged fit with CPU and
existing git-maintenance warnings. No full-suite holder was present (the previous
side-slot suite released at 10:31:43.756). During targeted work at 10:53:07: normal
memory pressure, 491 processes, 76% sampled CPU idle, load 1.95; fit, with only the
existing maintenance warning. No unrelated processes were stopped to manufacture
headroom. The final token run and required scan overlapped for 5.295 s; backlog lint also overlapped that token run. The full suite starts only after all targeted checks finish. The reviewer only read code.

## Final local suite and hosted evidence

Both exact AC1 invocations passed **42/42**, no failures, cancellations or skips;
the final one took 51.837 s command / 51.760 s runner. Fast scan/inventory: **3/3**,
18.567 s; backlog lint: **322** tasks, exit 0. git diff --check passed. Final code
blobs: token tests `6d30e7e7d7c7f16af63a0718e80bbda05a4fc3ce`, CLI preload
`044628abd89731ffe9f208fb13cab9596ee5e21b`.

Exact targeted criterion and fast checks:

```sh
env -u NO_COLOR node --test tests/ops-tokens.test.mjs
node --test tests/scan.test.mjs tests/review-inventory.test.mjs
node ops/backlog_cli.mjs lint
```

Exactly one full-suite invocation, after the final code changes and targeted checks:

```sh
orbit load run --priority side -- env -u NO_COLOR npm test
```

Exit **0**, **2,381/2,381** tests passed; no failures, cancellations or skips.
Runner duration **702.715 s**, command wall **703.466 s**. All **105** unique
CI_TIMING file rows succeeded; the changed token file took **52.777 s**. AC2 was
marked and the task closed only after this result. No code changed after it. After task closure and evidence edits, publication scan/inventory passed 3/3 (18.284 s) and backlog lint passed 322 tasks (0.518 s).

The slot acquired at **10:56:54.906 UTC**, without a wait notice, and released at **11:08:37.942 UTC**. Wrapper launch to
acquisition was **0.426 s**, launch/inspection rather than an observed contention
wait. Before the suite: normal memory, 485 processes, 76% sampled CPU idle, load
1.92. During it at **11:00:34.770**: normal memory, 509 processes, 0% sampled CPU
idle, load 17.15; load check still judged fit with CPU and existing maintenance
warnings. This records observed contention without attributing all load to one
consumer. No other validation was launched by this session during the suite; no
operator reaction wait or manual intervention was needed.

Hosted execution/attempt IDs, tested tree, Ubuntu shards, macOS, ci-ok, audit and
landing evidence will be preserved in the PR body for measurement task #14. This
suite changes by two named tests, so timings are operational throughput evidence,
not a fixed-revision benchmark.
