# Retained slot holder investigation — 2026-10-18

PR #413 remains draft at `ccfddf4b1576f8bf6b5a7d5c1fa97b1b36fe4e3d`;
AC2 remains unmarked. This is diagnostic evidence for measurement #14, not a
repair, task dispatch, suite retry or merge exception. No production, fixture,
scheduling, concurrency, shard or installed-copy implementation changed.

## What is known about the original failure

The full suite's only failure was the final holder-absence assertion in
`tests/ops-load.test.mjs:359`, after all three callers closed with exit 0 and the
priority, niceness and non-overlap assertions passed. Named-test duration was
2967.326542 ms. The full suite remains **2392/2393, exit 1**. Its preserved log
SHA-256 is `16005a755ae6176233440fbecc7b105dbc7232bdacc77501c6ec729e172b14ba`;
that file and the original attempt ledger were not overwritten.

**The failed fixture's holder contents and slot events were not retained.**
The fixture uses a unique temporary HOME (`orbit-slot-*`). Its `t.after` at
`tests/ops-load.test.mjs:299–309` kills the holder group if present, awaits callers,
and recursively removes the HOME even after assertion failure. A read-only search
found no surviving fixture roots. Neither the suite output nor the saved scratch
artifacts contains its holder ID, PID, group identity or events. Existing recorded
holder/queue samples and acquired/released events came from the **outer installed
full-suite slot**, whose supervisor was PID/group 62819. That slot acquired at
06:11:04.301 UTC and released at 06:23:34.763, and its holder was absent afterward.
It cannot identify the inner fixture's retained owner.

Consequently the original observation cannot yet be classified as an active
group, incomplete cleanup, a later writer or an observation race. Missing evidence
includes the holder's bytes and mtime, inner events, gate/queue records, process
identities at the two final snapshots, per-caller stderr, and an absolute timestamp
for the failing assertion. An unchanged source file is not causal exoneration.

## Source constraints and controlled comparison

The launcher awaits supervisor exit (`ops/load.mjs:210–211`); normal supervisor
completion follows its awaited `finally` (`:187–201`, entry-point `run.then`).
`writeAtomic` publishes with synchronous rename, and holder removal is synchronous.
Thus an ordinary delayed unlink should keep the caller open, rather than finish
cleanup asynchronously after `done`. This was tested below.

A relevant alternative is visible at `ops/load.mjs:184` and `:193`: one snapshot
ends the group-drain loop, then another independently decides whether cleanup
runs. If the second sees a live group member, cleanup retains the holder and the
supervisor can still return the command's exit 0. The diagnostic hypothesis and
confirmation/refutation conditions were recorded before injecting this boundary.
A release-gate expiry has a five-second deadline (`:194`), longer than the entire
original 2.967-second test; a reported process-table/removal exception would exit
2. These are poor matches for the observed exit 0 and duration. A different
holder ID or another writer cannot be excluded without the missing record.

Eight short targeted runs used the original three-caller fixture and assertions,
plus a diagnostic preload and pre-teardown snapshots. The CLI ran from either an
extracted `a47d8f5` tree or current `ccfddf4`. No probe helper was loaded in the
parent controls. Source blobs for the slot, fixture and atomic-write helper match
across those revisions; that comparison supplements the experiments rather than
establishing the cause. The copied test harness imports unchanged test helpers.
Each invocation had the original 30-second test timeout and a 45-second external
limit. Total measured command wall time was **18.574 seconds**, sequentially;
no suite, background stressor or unrelated task was launched.

| Attempt | Revision / intervention | Exit | Wall seconds | Finding |
|---|---|---:|---:|---|
| 14 | Current, trace only | 0 | 2.392 | Normal release; no historical attribution |
| 15 | Parent, trace only | 0 | 2.159 | Normal release; no historical attribution |
| 16 | Parent, hold final side unlink | 0 | 2.480 | Supervisor and launcher remained alive; side had not closed at barrier |
| 17 | Current, same unlink barrier | 0 | 2.402 | Same ordering as parent |
| 18 | Parent, child injected inside release gate | 0 | 2.326 | Injection was later than intended; holder removed with child alive |
| 19 | Current, same misplaced injection | 0 | 2.386 | Same result; not retained-holder reproduction |
| 20 | Parent, child injected at final group check | 1 | 2.227 | Original final assertion fails; retained holder, live group member |
| 21 | Current, same final-check injection | 1 | 2.202 | Same failure and state as parent |

The unlink barriers held for at least 150 ms. Only `first` and `program` had closed
at that point; the side holder and both supervising processes were present. Once
the barrier was released, removal completed before caller close on both versions.
This rejects a simple premature-`done` explanation for normal cleanup in those
runs; it is not proof that every historical interleaving obeyed that path.

For attempts 20/21, the preload introduced a real, owned Node child in the
supervisor's group **between** the drained-group snapshot and the final check.
The actual `ps` output, not a mocked liveness return, confirmed that transition.
The final `existsSync` value was captured immediately and asserted unchanged;
diagnostic copying followed the observation. The preserved states were:

- Parent: holder PID/group 61651, injected child 62550. Supervisor absent and child
  alive/reparented to PID 1 at final observation. Side launcher closed with code 0.
- Current: holder PID/group 66318, injected child 67132, same ownership state and
  successful launcher exit.
- Both event files contain acquired/released for first and program, then acquired
  for side with **no side release**. No later holder write appears in the trace.
  Existing fixture teardown killed these two owned groups; subsequent `ps` found
  neither injected child.

These controlled failures represent **active group ownership retained after the
supervisor exits**, not a late write or delayed holder deletion. They demonstrate
that the exit-0/retained-holder symptom is reachable in the parent without the
probe change. They **do not reproduce the ordinary fixture's causal inputs**:
its command spawns no descendants, and no evidence shows that a new process or an
inconsistent `ps` snapshot appeared between its original two checks. The mechanism
is established; attribution of the historical failure remains open.

The harness's first injection targeted line 194 via any matching stack frame;
that hit a `processTable` inside `slotGate`, after the final check, rather than
line 193. Trace audit corrected an initial mistaken zero-injection interpretation;
the failed interpretation is retained in the raw hypothesis journal. Attempts
18/19 are preserved, not discarded. Their extra children survived ordinary
teardown because the holder had already been removed. Only those two diagnostic
children (53178, 56752), verified by PID, group, UTC start identity and unique
marker argv, were subsequently terminated; the cleanup record confirms absence.
No unrelated process was signalled. Earlier baseline/barrier copies took their
snapshot before the final assertion, so they cannot independently exclude an
extremely short observation race. Instrumentation also changes scheduling.

## What the host contention evidence establishes

All times here are UTC from the original full-suite ledger, not these later
checks. The machine reported eight CPU cores. The maxima were **not simultaneous**:

| Observation | Time | Load1 | System process count |
|---|---|---:|---:|
| Maximum sampled process count | 06:15:34.152 | 57.472 | 739 |
| Maximum sampled load1 | 06:16:34.252 | 61.565 | 661 |

The process snapshots came later, at **06:18:06.478** and **06:18:16.637**. The first
reported Node PID 12920 at 109.8% and PID 51508 at 81.5% in `ps` CPU readings, but
neither PID has an ancestry chain in the second snapshot. Their different process
groups alone do not establish that they were unrelated work. The second snapshot
positively identifies:

- Node 70019 (31.5%) under zsh/login/Ghostty, outside the captured suite ancestry.
  Command arguments and working directory were not captured: this does not prove
  another full suite, a runaway worker, or disposable work.
- Node 25679 (15.0%) under the suite's Node/npm/62819 chain.
- Node 69676 (8.6%) in group 63038, also a suite descendant through 48403/73538/63218.
  This is a concrete reason not to classify unrelated work by group inequality.
- Chrome renderer 3086 (11.4%) and system `syspolicyd` 247 (10.9%), outside the suite.

These establish mixed host CPU activity during the suite. They do not apportion
CPU over the run, identify peak contributors, or connect a process to the failing
fixture. The `ps` percentages are reported samples, not a complete scheduler trace.
No process inventory was captured at either peak, no fixture PID is known, and the
assertion has no absolute timestamp to correlate. Load is not a causal test, and
739 total system processes is not the same denominator as the precheck's per-user
process count/limit. The precheck's normal memory reading is not a memory trace.

The probe change itself adds a controlled 200 ms wait and a 75 ms CPU negative
control and changes CLI invocation counts. It can change scheduling of concurrent
files even though slot code is unchanged. These checks neither demonstrate nor
exclude that indirect contribution to the historical failure.

## Smallest justified next step

No runtime repair is justified as a fix for the original event on the evidence
available. In particular, adding a wait/retry to the final holder assertion would
hide the active-group case and erase useful evidence. For the artificial
late-member case alone, continuing supervision when the final snapshot becomes
nonempty is a candidate, but it is not proposed as the historical repair.

The smallest useful exception would authorise **failure-only evidence retention
in this one slot fixture**, preserving the original immediate assertion and all
its bounds, followed by **one diagnostic ordinary-concurrency full suite through
the installed side-priority slot**. Capture holder bytes/stat, events, gate/queue,
caller stderr/PIDs and group identities before teardown; bounded final-snapshot
tracing may be needed if the observed failure remains ambiguous. A passing
unchanged diagnostic run would provide no fix evidence and would not clear AC2.
That exception is proposed only: it was not exercised and is not a request to
merge, dispatch the found-work task or change global scheduling.

Raw scripts, snapshots, full process tables, all eight outputs and a hash manifest
were first retained under `.probe-holder-diagnostics/`, then moved intact to
`<scratch>/holder-diagnostics/` before the authorised diagnostic suite so raw local
paths and the extracted parent are not repository content. The original manifest
and files remain available; no failed evidence was deleted. Adjacent `T-MV9BHCOQA6VR-holder-investigation.jsonl` and
`-checks.txt` preserve sanitized attempt/state evidence for #14. The original
failed-suite files are unchanged. Hosted Ubuntu shards and macOS on run
39104053210 remain green on the existing PR head, as already recorded; they do
not supersede local AC2. AC1's earlier 48/48 result remains recorded. No new full
suite, hosted rerun, merge, implementation change or dispatch occurred.
