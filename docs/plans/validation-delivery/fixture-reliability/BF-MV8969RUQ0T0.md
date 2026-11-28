Configuration **C3**; dispatch base `d76cd1a04cef016c831cf8ac0994d36b17cabf79`;
installed revision `5a499b0685e3222500ea2373fa3eda2789b7ba99`; workflow blob
`d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`; full-suite priority **side**.

# BF-MV8969RUQ0T0 — cleanup observation evidence for #14

Only runbook #11 is implemented. S1's fixture integrity design is unchanged.
The worktree is a dev copy on its dispatched branch. Yolo authorises publication
and required-check auto-merge. Initial open PR #406 changes documentation only.
The local slot is empty. Initial load check: fit, normal memory, load1 3.07,
489 processes / 2666 limit; automatic git maintenance warning, no refusal.
No installed Orbit update or successor dispatch is authorised or performed.

The task records the pre-fix hypothesis and source locations. Test attempts,
including intentional red runs, and slot contention go in the adjacent JSONL.
Setup `npm ci` exited 0 (0.686 s tool wall; npm reported 692 ms).
Initial read-only searches included missing guessed filenames; these were not
validation attempts or guard refusals.

Hosted attempts and platform evidence will be added to the PR body, preserving
the complete history without an evidence-only extra CI run.

## Reproduction and cause

The current base no longer has the originally reported immediate assertion or
test name. Its successor confined-model tests use 100 iterations of 10 ms; the
resident caller still uses 50. Before the fix, those loops were extracted
verbatim into local functions so named regressions could exercise exactly the
existing checks. Production remained at the dispatch base throughout.

The controlled fixture creates a detached child under a Python reaper which
withholds waitpid. A separate Node caller sends SIGKILL to the child's process
group and exits 0. Both the dead child's PID and group remain observable until
the test releases the reaper after 1.2 seconds. This is real process state, not
a mocked kill result. That delay is an adverse test input, never a sleep used
to decide whether cleanup succeeded.

Attempt 01 (55.399 s, exit 1) found a harness defect: macOS reports EPERM for a
zombie-only process group, so a group-exists assertion and early teardown threw.
The two owned reapers were terminated explicitly; all four fixture PIDs were
then verified absent. The harness was corrected to recognise EPERM as presence
and release the reaper in finally. This attempt is not counted as the regression.

Attempt 02 (1.638 s, exit 1) failed both named tests with the intended assertions:

- `terminating a resident caller waits for controlled delayed child reaping
  (BF-MV8969RUQ0T0)`: `embedding child survived its caller`.
- `MCP hybrid search cleanup waits for controlled delayed child reaping
  (BF-MV8969RUQ0T0)`: `encoder survived parent shutdown`.

Both reapers completed teardown and verified ESRCH for their child PID and group.
The hypothesis is confirmed: caller exit can precede observed child disappearance,
even after successful SIGKILL. These old checks confuse delayed reaping with a leak.

## Fix and negative coverage

`tests/helpers/resident-cleanup.mjs` observes every supplied PID and process group
until ESRCH, with a monotonic deadline and real timers. EPERM remains present;
other errors propagate. The default 10-second observation budget matches the
existing resident condition-wait budget. It is not an inference request timeout.
The resident caller, confined encoder and paired encoder/reranker checks use it;
the paired children share one deadline. Their scratch deletion and signal/exit
assertions remain. Teardown explicitly kills recorded groups and checks absence.

Separate negative cases keep a real child alive, request a 100 ms cleanup deadline,
and require rejection identifying its PID or process group. They check that the
deadline elapsed and the observer did not kill the survivor. Teardown then kills,
reaps and verifies absence. Removing either PID or group checks makes its negative
case fail. Immediate cleanup success fails the delayed-reaping regressions.

Attempt 03 (4.091 s, exit 0) passed AC1's pattern: **11/11**, including real EOF,
SIGTERM, restricted-scratch and rerank-failure cleanup plus controlled regressions
and both negative cases. The MCP names now include the task's existing pattern,
which previously selected no MCP tests on this dispatch base. AC1 is marked.

## Scope, siblings and authority

Live batch claims and scan errors were empty; agent-holds showed this dispatched
session as the only holder of this worktree. Other interactive sessions existed;
this is shared-host evidence, not an isolated CPU benchmark. No local full suite
held or queued for the slot during the targeted attempts.

The nearby request-failure cleanup already uses a bounded condition wait. The
paired confined-model loop is the same cleanup check and is included in #11.
The caller-owned signal-handler test checks handler ordering, not termination
observation. No other fixed-count cleanup check remains in these two files.
BF-MVCBI89SXSQ7 and #10 were neither changed nor dispatched; no new sibling task
is minted. No production file, timeout or signal behaviour changed.

Agent decision (2026-10-18, yolo): use one test-only monotonic cleanup deadline with explicit PID and process-group probes, matching the existing 10-second resident observation budget. Why: real delayed reaping defeats both fixed-count checks and must not be mistaken for a leak; a live child must still fail at the deadline. Alternatives: increase the poll counts (rejected: retains incidental timing); await only caller exit (rejected: the controlled reproduction disproves that condition).

Lesson: none. The invariant is captured by the regression and negative tests.

## Validation and platform baseline

Both touched files passed 195/195 (attempt 04, 86.049 s, exit 0). Scan and review
inventory passed 3/3 (attempt 05, 18.793 s, exit 0); backlog lint passed (attempt
06, 0.576 s, exit 0). The scan/lint overlapped the touched-file run; all completed
before the full suite. Independent read-only review found no actionable issues
and explicitly left full-suite/platform proof pending.

The installed base-verdict reader verified main `92d731b` as green via
tree-backlog reuse: run `39031089836`, executing attempt 1 for both Ubuntu shards
(jobs `117391550395`, `117391550414`) and macOS (`117391550302`), tested tree
`1a10dfb15c1373eaf04e37395e64d7c793af9a38`, unchanged workflow blob, reuse enabled.
That main advance contains only #10's already-addressed backlog closure and does
not overlap this fixture change. This is base evidence, not proof for #11's diff.

## First full-suite attempt — red, retained

Attempt 07 ran through installed
`orbit load run --priority side -- env -u NO_COLOR npm test` on macOS arm64,
Node v26.3.0. It ran from 00:18:54.981 to 00:30:47.957 UTC on 2026-10-18:
**712.975 s wall**, Node duration 712.178 s, exit **1**, **2388/2389 passed**,
zero cancelled/skipped tests. All #11 cases passed. Test file blob identities
are preserved in JSONL; subsequent edits are evidence/backlog only.

The only failure was `launcher: reports no guard as none, and a guard it stopped
as stopped` (`tests/run.test.mjs:219`). Its pgrep status assertion at line 230
expected 1 and got 3. That file and its launcher are untouched. The test does not
retain pgrep stderr, so the full run does not establish why the probe failed.
Attempt 08 reran only that named case and passed 1/1 (exit 0); this is localisation
evidence, not a fix or replacement for a green whole suite. No scope expansion,
suppressed assertion, new sibling task or automatic whole-suite retry followed.

AC2 remains unmarked. The operator was asked for an explicit exception to the
one-suite instruction before any additional full run. The failed attempt remains
in #14's denominator regardless of later disposition.

## Authorised additional suite — red, investigated

The operator authorised exactly one additional full suite after inspection of the
guard failure and fixture process cleanup. No test or production code changed
between the two full runs. The original pgrep stderr is unavailable: the assertion
discarded it. Retained guard-stopped logs from both full-suite contexts report
`guard=stopped`; `tests/chain-isolation.test.mjs:14,37` also runs `run.test.mjs`,
explaining the two contexts. Current probes of both recorded sessions return 1
with empty stdout/stderr. These later observations do not explain the original 3.

Pre-run process inspection found no controlled reapers, sleeping fixture children,
resident caller/provider processes or zombies. Installed load check was fit:
normal memory, 480 user processes / 2666 limit, load1 1.53. A separate interaction
probe (attempt 11, exit 0) invoked pgrep before a child, with a live child, with
the real SIGKILLed child held unreaped, and after teardown. All four probes
returned 1 with empty stdout/stderr. The held child was observed in state Z;
teardown verified PID and group absence. This did not reproduce a direct link
between the new fixture and pgrep's internal error; its original cause is still
unresolved, and neither this diagnostic nor a later pass is a guard fix.

Attempt 12 used the same installed side-priority command, from
2026-10-18 02:10:06.772 to 02:21:50.583 UTC: **703.809 s wall**, Node duration
703.001 s, **exit 1, 2388/2389 passed**, zero cancelled/skipped tests. All eleven
#11 cases passed, as did the guard test that failed in attempt 07. The only
failure was `Ctrl-C stops a long install command and removes its progress buffers`,
`tests/install.test.mjs:389`: `the install command kept mutating after Ctrl-C`.
The slot was acquired at 02:10:07.228 (0.456 s after invocation); no holder or
waiter preceded the run and no waiter appeared. Sampled load1 peaked at 19.280;
system process count peaked at 803. Thirty-second snapshots are observations,
not a complete process trace. Two transient zombies appeared in one sample and
were absent from the next. Final inspection found no fixture matches or zombies.
Both local full-suite failures remain in the denominator (1416.784 s combined).

The install failure is already tracked by **T-MV72Z1BV9W7Q**, including the same
assertion on a base predating #11. Its fixture writes `started`, sleeps one second,
then writes `finished` (line 371); the parent observes readiness before sending
SIGINT (lines 382–385). Attempt 13 tested that existing hypothesis using a
temporary copy of the install test, resolving its imports to this worktree and
inserting only a diagnostic 1.2-second synchronous parent pause immediately
before SIGINT. Repository tests and all original assertions remained unchanged.
The diagnostic logged `started=true, finished=true` **before** SIGINT, then
`code=130, signal=null`, empty stderr, and the same mutation assertion failure
(3.424 s wall, exit 1, 1/1 intentionally failed). It used the original scratch HOME/stub PATH
and process-group teardown. Thus this assertion can fail because mutation
precedes cancellation; it does not establish that mutation happened after the
signal. This controlled result supports the existing task's timing hypothesis,
but cannot retrospectively establish the full run's exact ordering.

No third full suite, assertion relaxation, retry, unrelated fix, duplicate task,
installed update or successor dispatch followed. **AC2 remains unmarked and the
PR remains draft/unmerged.** The install task was neither changed nor dispatched.
The first hosted run's complete Ubuntu/macOS proof remains attached to its exact
published revision; hosted success does not replace the failed local criterion.
Hosted results for later evidence publication belong in the PR body. Operator
response time was not precisely instrumented; the gap between attempts is not
claimed as compute time or accepted-work throughput.

After recording these results, scan/review-inventory passed 3/3 (attempt 14,
18.717 s, exit 0) and backlog lint passed (attempt 15, 0.570 s, exit 0).
These checks overlapped each other, after the full suite and diagnostic ended.
The evidence update changes only this record, its JSONL and the assigned task;
fixture, guard and install test blobs remain identical to published `4425108`.

## Integrated validation after PR #412 — local AC2 satisfied

The operator confirmed PR #412's repair had landed and authorised incorporation
of current main, affected checks and one full local suite. Its one-off merge
exception does not apply to #411. Before merging, the installed evidence reader
verified main `3bf6a7e8256e39e1696bda0c23ed455a170602f9` green via exact tested-tree
reuse from run `39097977740`, attempt 1: Ubuntu jobs `117588294697` and
`117588294749`, macOS job `117588294664`, tested tree
`0a34238c676d403f612278819790eb04b26248a3`, unchanged workflow blob. This is
platform proof, not an exception to local acceptance.

Main merged cleanly into this branch as
`d2f3ef458b646c394b18d198d34708f98a69f05d`. All three resident-cleanup file blobs
remained identical; the install test exactly matched main. No repair or sibling
work was added. Installed Orbit remained at `5a499b0` and was not updated.

Affected checks on that clean revision:

- Attempt 16: AC1's exact name-pattern command, 11/11, exit 0, 4.317 s.
- Attempt 17: `node --test tests/install.test.mjs`, 19/19, exit 0, 43.659 s.
- Attempt 18: scan/review-inventory, 3/3, exit 0, 19.443 s.
- Attempt 19: backlog lint, exit 0, 0.940 s. Only 18 and 19 overlapped.

Attempt **20-integrated-full-suite** ran installed
`orbit load run --priority side -- env -u NO_COLOR npm test` from
**2026-10-18 05:16:59.282 to 05:29:37.470 UTC**, macOS arm64, Node v26.3.0:
**2390/2390 passed, exit 0**, zero failed/cancelled/skipped tests, **758.183 s wall**
(Node 757.269 s). Both the start and end checkout were clean at exact revision
`d2f3ef458b646c394b18d198d34708f98a69f05d`, tree
`acc890e5ba029a984714f604a39a1fc24e6c5a26`. The observer wrote only outside the
checkout until the run ended. The slot acquired at 05:16:59.799, 0.517 s after
invocation, with no preceding holder/waiter and no sampled waiter. Sampled load1
peaked at 26.875 and system process count at 709. Final inspection found no
resident-fixture survivors or zombies; the slot was released. These are sampled
shared-host observations, not an isolated CPU benchmark.

The [complete local suite log](BF-MV8969RUQ0T0-local-suite.txt) is preserved byte
for byte, SHA-256
`19b3549c1850ff718b1fe3cb8c341a4c55b3111443a687816e987716485578f5`.
The original is also retained as `20-integrated-full-suite.log` under the local
temporary evidence directory. No paths needed redaction. The JSONL records the
revision, clean-state checks, log hashes, timings and slot events. All earlier
failed attempts remain; total local full-suite wall time is **2174.967 s** across
three attempts on the recorded revisions. A green integrated run does not
establish the original pgrep error's cause or erase either prior failure.

This run satisfies #11's local AC2 and provides exact-revision local suite evidence
for **T-MV72Z1BV9W7Q**, because that revision contains its merged repair. Per the
operator, the separate task and its AC marks are unchanged; its owner may use
this record. Only BF-MV8969RUQ0T0 is marked and closed here. Final publication
changes only task/evidence files after this run; runtime and test code are
unchanged. Final-revision CI, acceptance-audit and landing proof are recorded in
the PR body, without another evidence-only push. No broader release gate or
permission to remove local suites is claimed.

After archiving only the assigned task and adding the complete log, the staged
evidence passed scan/review-inventory again (attempt 21, 3/3, exit 0, 18.027 s)
and backlog lint (attempt 22, exit 0, 0.615 s). These fast
checks overlapped; no further full suite ran.
