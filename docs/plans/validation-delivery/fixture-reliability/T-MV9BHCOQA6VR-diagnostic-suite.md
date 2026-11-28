# One authorised diagnostic suite — T-MV9BHCOQA6VR

Coordinator authorisation received 2026-10-19 (local date): add failure-only
evidence capture in the one slot fixture, verify capture with a bounded controlled
failure, then run exactly one diagnostic full suite at normal concurrency through
the installed side-priority slot. Keep #413 draft, auto-merge off and AC2 unmarked
regardless of outcome. No production repair, stressor, successful-path sampling,
extra retry, installed update or sibling dispatch is authorised.

Before editing the fixture: the original failure remains causally unresolved;
prior controlled late-child tests identify a possible path but not its historical
inputs. This change is observability only. Preserve the immediate assertion and
normal teardown. Capture failures must never replace the original assertion.

Capture check first runs against the unmodified fixture: a test-only preload
inserts a known malformed holder at the original final assertion. Its deliberately
nonnumeric PID cannot signal a process during existing teardown. The test must
fail with the original `true !== false`, and the check must fail because capture
is absent. After instrumentation the same test still fails; the evidence verifier
must pass, including normal fixture cleanup. This is not a reproduction or repair
of the historical slot cause.

All earlier failed logs and the original ledger remain immutable. Diagnostic
attempts and exact source/revision evidence will be appended here and to the
adjacent diagnostic ledger. Acceptance will be assessed separately by the
coordinator; a diagnostic pass is not fix evidence or an AC2 mark.

## Capture validation, before the diagnostic suite

Only `tests/ops-load.test.mjs` changes executable repository code: 44 added lines,
3 removed lines. The original immediate `existsSync` assertion is inside a
try/catch; after it throws, capture runs and the same error is rethrown. No
pre-assertion observation, retry, readiness delay or successful-path sample was
added. Fixture teardown, assertion bounds and test timeouts are unchanged. The
single process-table read has a 1000 ms timeout and 1 MiB output limit, with no
retry. Raw bytes are base64-encoded alongside file identity/timestamps; queue and
gate records, caller PIDs/exit state/stderr/start/end, and the failure timestamp
are captured before teardown. Evidence is written to a separate temporary
artifact and included inline in diagnostic output, including read/write errors.

- Attempt 22, before capture: original controlled assertion failed, test exit 1;
  evidence verifier exit 1, specifically `missing failure capture`; wall 2.281 s.
- Attempt 23, after capture: same original assertion and test exit 1; verifier
  exit 0, validating all requested fields plus normal cleanup; wall 2.252 s.
- Attempt 24, additional negative input: the evidence-file write deliberately
  raises EACCES. Test still exits 1 with the same original assertion; inline
  evidence survives and the verifier exits 0; wall 2.168 s. This tests failure
  reporting, not an unchanged retry to obtain green acceptance.

All controlled commands use
`env -u NO_COLOR node --test --test-name-pattern='load run serialises concurrent callers' tests/ops-load.test.mjs`
with a test-only preload, a 40-second external bound, and no stressor. The preload
is **not present in the diagnostic suite**. Raw artifacts were moved intact out
of the worktree to `<scratch>/holder-diagnostics/`; no files were ignored to bypass
the repository scanner. Sanitized complete outputs and exact attempt records are
in `T-MV9BHCOQA6VR-diagnostic-capture-checks.txt` and the adjacent JSONL.

Agent decision (2026-10-19, yolo): keep evidence capture local to the existing final slot assertion and run only the coordinator-authorised diagnostic suite. Why: original inner evidence is missing and the exception is for observation, not repair or acceptance. Alternatives: sample every successful slot operation (rejected: changes normal scheduling and exceeds the exception); wait for holder disappearance or clear AC2 on a passing retry (rejected: weakens the assertion and confuses a diagnostic result with a fix).

Before freezing the diagnostic revision, the repository scanner passed 2/2
(Node duration 19.605 s; separate wall/host samples not captured), backlog lint
passed, `git diff --check` was clean, and byte comparisons confirmed unchanged
normal teardown and all original failure logs. Installed load check reported fit:
normal memory, load1 1.90 on eight cores, 361 user processes of limit 2666. Its
existing git-maintenance advisory was recorded; no configuration was changed.
No successful-path fixture data or during-suite process samples are added.

## Exact diagnostic revision and result

Tested commit: `b9df9b751c08a936896990fe249dad0f6f9a5d69`.
Tested tree: `b8cecd638e8e2fefcb9d8d99573bf6c90d456525`.
Installed slot revision: `5a499b0685e3222500ea2373fa3eda2789b7ba99` (unchanged).
The exact executable diff is
`git diff ccfddf4b1576f8bf6b5a7d5c1fa97b1b36fe4e3d b9df9b751c08a936896990fe249dad0f6f9a5d69 -- tests/ops-load.test.mjs`:
44 added lines, 3 removed, confined to the stat import, failure capture method,
fixture return value and final assertion catch. All other changes in that commit
are the task/evidence records. No executable file changed during or after the run.
The coordinator reviewed this diff before completion and requested no change.

**Attempt 25 — the sole authorised diagnostic full suite:**

`orbit load run --priority side -- env -u NO_COLOR npm test`

- Start/end: **2026-10-18 22:34:19.168440–22:46:15.249541 UTC**
  (2026-10-19 in the operator's timezone).
- Exit **0**, **2393/2393 passed**, 0 failed/cancelled/skipped; 105 file reports.
- Wall **716.078672 s**; Node **715302.68725 ms**. Normal file concurrency and
  existing reporters; no extra preload, stressor, scheduling or shard option.
- Original slot case: **2787.755292 ms**, passed. Its complete file passed in
  **33323.319041 ms**. No `LOAD_SLOT_FAILURE_EVIDENCE` or capture-error output:
  **zero inner captures**. Successful-path capture remained inactive.
- Program watcher file passed in **86578.983417 ms**. Probe own CPU **20.011 ms**,
  elapsed 20.522458 ms, bootstrap 66.114167 ms, parent 118.727292 ms, in-process
  CPU 0.769 ms. Controlled pause CPU **21.558 ms**, elapsed 225.548166 ms. The
  50 ms own-cost and behavior/tree assertions remain unchanged.
- Outer slot PID/group 20311 acquired at **22:34:19.602 UTC**, released at
  **22:46:15.240 UTC**. Holder absent and queue empty at both boundary samples.
- Before/after host samples: load1 **1.623 / 4.132**; **608 / 607 system processes**.
  No during-run host series was collected, so there is no peak contention claim
  or claim that this run was uncontended. These differ from the earlier failed
  run's observations and do not support a controlled performance comparison.

Raw log SHA-256:
`f70c8a05df24facc63b1f9570bbacc4b0e5cbe2765754f963792d04b6bdc5caf`.
Sanitized durable output: `T-MV9BHCOQA6VR-diagnostic-suite-output.txt`, SHA-256
`59d1740f086d9ee20ace70fe4a59376c0d0d5b6d651aaa959e33793739c4b56a`.
The JSONL retains command, revision/tree, boundary samples, slot events, all
controlled check attempts and result summary. Original failed evidence is intact.

## What this establishes and what remains open

The capture mechanism was verified under a controlled retained-record failure,
including persistence failure, without replacing the original assertion or
changing normal teardown. The one ordinary concurrent diagnostic run was green
on the stated revision. The historical holder failure **did not reproduce**, so
no new inner-owner or final-process evidence was obtained. This is not a holder
repair and does not establish that the earlier failure was unrelated to the
probe changes. Its causal classification remains unresolved.

The result was reported to the coordinator before any publication or acceptance
mark. **AC2 remains unmarked, the task remains open, and #413 remains draft with
auto-merge off.** The diagnostic commit is local and unpushed. Hosted platform
proof from run 39104053210 still applies to the existing PR head `ccfddf4`, not
this changed diagnostic revision; no new hosted validation was initiated.
Acceptance and any publication are reserved for separate coordinator assessment.
No further suite, production repair, installed update or sibling dispatch follows
from this diagnostic result.

## Subsequent acceptance disposition — 2026-10-19

The coordinator separately reviewed the literal task criteria, executable diff,
ledger and full log, then authorised marking AC2 and closing **only
T-MV9BHCOQA6VR**. AC2 requires a whole-suite pass at ordinary concurrent scheduling;
attempt 25 supplies that evidence on `b9df9b7`. AC1 has its separate controlled
red/green probe evidence. The immediate holder assertion was preserved and passed.
The earlier held-for-review statements above remain the historical decision at
those points, superseded by this explicit later disposition.

This disposition is **not a holder fix, proof of independence, broader release
gate or merge exception**. BF-MVDFWPHUUV2J stays unresolved and undispatched. All
failed runs remain retained. Only evidence/docs/backlog changes follow the tested
executable revision; no executable change or additional local suite is authorised.
Publication is now authorised as one final closing revision, ready for review,
followed by complete required final-revision CI and tested-tree/platform proof,
normal merge and verification of main. A CI failure requires stopping/reporting,
not a blind rerun. No installed update or successor dispatch is authorised.

Execution environment verified adjacent to the run: macOS **Darwin 25.3.0 arm64**,
Node **v26.3.0**, npm **11.16.0**, eight reported CPU cores. Node/npm resolve from
Homebrew; `orbit` resolves to the installed checkout. The full-suite wrapper
asserted absence of NODE_OPTIONS and all diagnostic-control variables before
launch, explicitly removed NO_COLOR, and supplied no concurrency/shard flags.
Installed revision stayed `5a499b0685e3222500ea2373fa3eda2789b7ba99`; workflow blob
stayed `d41b1d41c63eb6244beb0c8b0fb284a80e8baa06`. No environment, installation or
scheduling configuration was changed to obtain this pass.

The backlog CLI marked AC2 and moved T-MV9BHCOQA6VR to its archive with status DONE.
The final publication and platform evidence will be recorded in #413's body to
avoid an evidence-only CI rerun; the coordinator will receive the timings, run
IDs and hashes for #14.

Final documentation/closure checks: backlog lint passed; scan/review inventory
passed 3/3 (Node 20.320 s, separate wall/host timings not captured); diff whitespace
check passed. Executable paths still match b9df9b7, and the unresolved found-work
task is byte-identical to its prior published version. No extra local suite ran.

## Post-publication provenance stop and integration authority

Run 39174030707 passed every platform job and the task acceptance audit, but the
installed proof judge rejected a merge-tree mismatch: the artifact/API recorded
base a47d8f5 while the tested merge's first parent was 681059a. No merge, guard
bypass, artifact rewrite or blind CI rerun followed. The coordinator separately
authorised a normal docs-only merge of current main and a fresh publication after
blob and reconstruction checks. The complete rejected proof, timing record and
integration conditions are preserved in
`T-MV9BHCOQA6VR-provenance-fallback.md` and its adjacent JSON.
