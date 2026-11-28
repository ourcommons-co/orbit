# EN-MV9FDO59O055 validation evidence

Configuration: manual dispatch #1, before installed-slot activation and before any CI changes.
Base: `d40fbbdfa35aabedd1631835be4784b558c5762a` (2026-10-16).
Dispatch readiness: task TODO and ready; no open PRs; no live batch claims, units or read errors;
only this task's worktree claims the ID. Installed and dev checkouts both match the base.
Update check: checkout current; plugin refresh is an unconditional `would` in `lib/adopt.mjs`,
not proof of an outdated plugin. No install/update performed by this worker.

## Ownership design gate

S1 remains satisfied for the published plan. A concrete ownership refinement was independently
critiqued through Orbit Socrates by Claude, default profile
`a1b837fe59230cf0004d469ed20697138f4b99b6832113328f270d5368e6a718`.
Snapshot SHA-256: `6ad04ffb91b4617067b8dc6e216132325dabcb5ea0aee40f98a4da1a586ae6bb`.
Critique completed 2026-10-16 05:26 UTC, 1.4 minutes. Snapshot and full critique are in the
configured ideas directory, `local-slot-2026-10-16-design/OWNERSHIP.md` and
`OWNERSHIP.socrates-claude.md`. Result: ready with revisions; dispositions follow.

- PID reuse: accepted. Persist process start identity and compare against the process table;
  unreadable process tables fail closed. Ignore zombies when deciding whether work remains.
- Orphan launcher: accepted. IPC disconnect cancels the supervised group, with TERM then KILL
  after a cleanup grace. Retain ownership until it drains. The supervisor is necessary to observe
  launcher death even between acquiring the slot and starting the command.
- Detached descendants: accepted limitation. The contract covers participating commands and
  descendants in their process group, not intentionally daemonised children or unrelated consumers.
  Detached test fixtures must retain their existing explicit teardown; this change does not replace it.
- Replace bakery with rename-and-verify reclaim: rejected with a race. Reclaimer A observes stale
  lock X; B removes X and acquires live lock Y; A renames Y before verifying, exposing an empty lock
  path; C acquires Z while B is still in its critical section. Verification after rename cannot undo
  C's grant. Unique per-contender bakery records avoid deleting or moving a shared live lock path.
  Existing acquireStateLock deliberately refuses stale locks and cannot meet dead-holder reclaim.
- Holder age/manual release: age is printed at first wait, every minute and on timeout; acquisition
  and release events are logged. No force-unlock command: it could overlap a still-running suite.
  Document cancellation by signalling the recorded supervisor PID; live work is never preempted.
  Command runtime remains caller-owned; only acquisition has the specified 30-minute default bound.
- Exit 3 ambiguity: accepted. Timeout has an explicit `load run: wait expired` stderr marker;
  command exit 3 remains unchanged as required by passthrough.
- Location wording: clarified. The slot uses the existing user load-cache convention,
  `~/.cache/orbit/load-slot`, never the per-project ORBIT_STATE_DIR. This meets the explicit
  machine-wide/user-state and never-in-repository requirements without changing scope.

## Validation ledger

- RED: new brief tests fail on missing program/side slot instructions.
- RED: seven new process/maintenance cases fail on missing run mode or missing warning.
- GREEN: `node --test tests/ops-load.test.mjs`: 32/32, 26.536 seconds.
- GREEN: `node --test tests/batch-briefs.test.mjs tests/ops-tooling.test.mjs`: 84/84, 81.640 seconds.
- GREEN: operator-help tests (in a 54-test core run, 17.721 seconds); documentation grep checks.
- GREEN: scan/review inventory tests and backlog lint (315 task files).
- Failed development attempts retained: initial core run exposed its own `ps` probe being counted
  as a surviving child; the next core run passed 22/22. Broader targeted run: 110/113, three
  failures from stale presence assertions and fixture cleanup hook ordering; all corrected.
- Fresh code review found timezone-dependent process identity, reused group identity and absent
  wait notices during metadata contention. Each received a controlled failing regression before
  the fix: mixed-zone callers timed out with an empty slot; stale group identity waited on unrelated
  work; blocked arbitration reported only after timeout. All now pass. Process identity probes use
  UTC/C without changing the command's environment. Unique mutex tickets and records-before-liveness
  snapshots also prevent a newly born process from being misclassified from an older process table.
- Additional negative coverage passes: launcher death, queued cancellation, surviving descendants,
  TERM-resistant child escalation, stale PID identities and failed process-table reads.
- Full suite attempt 1 on `2b46a34dba50577e2098b56e3da594e882687863`, Darwin arm64,
  Node v26.3.0: **2279/2280 passed**, exit 1. Node runner duration 659.141 seconds;
  externally observed wall time 663.710 seconds (10-second sampling resolution).
  2026-10-16 05:39:06.789–05:50:10.501 UTC. One top-level test runner in every sample;
  no competing suite observed. The only failure was the intentional standalone brief change
  against `tests/templates.test.mjs`'s preserved baseline. Fix asserts and normalizes exactly
  that added instruction, retaining both original dispatch hashes and every other baseline byte.
  This is a deterministic snapshot correction, not a timing retry or suppressed assertion.
- The suite actually reports 2280 tests (nested tests included), 2279 passed; the interim
  progress counter counted only top-level checkmark lines. Use runner totals for measurement.
- Machine-readable attempt data, revisions, test totals, timings, load samples and log hash:
  [VALIDATION.json](VALIDATION.json). Raw local logs remain under `/tmp/orbit-slot-suite.*`.
- GREEN: full suite attempt 2 on `6a0724496bdafb3304ebfd22f59f1d23d24a3dbc`, Darwin arm64,
  Node v26.3.0: **2280/2280 passed**, exit 0. Node runner duration 688.848 seconds;
  measured command wall time 689.082 seconds. 2026-10-16 05:55:57.467–06:07:26.551 UTC.
  Preflight found no test runners; every 10-second sample showed exactly one runner after startup.
  Existing interactive Ops shells and OS services remained active; no unrelated process was killed.
  This is evidence of no observed suite overlap, not a claim that all CPU consumers were isolated.
- Final commit after this run changes only task closure and validation records. Runtime and test code
  match the tested revision; scan/review-inventory and backlog lint are rerun for those records.
- Remote Linux/macOS evidence and publication/merge timings are recorded in the PR body and linked
  GitHub Actions run/job records after publication; the required `ci-ok` gate and matrix are unchanged.
  Do not interpret this pre-publication record as remote success.

No failed/aborted full-suite or CI attempt is omitted: one failed and one successful full suite are recorded; no CI attempt before publication. Targeted development
failures above are not full-suite/CI retries. No human decision wait or operator reaction delay occurred
in implementation; the ownership critique took 1.4 minutes. No infrastructure purchase or runtime
update was performed. Lesson: none (the discovered invariants are captured in tests and documentation).

## Activation checkpoint A

Required after merge: with runtime workers idle, the operator updates the installed copy if it
lacks this change, verifies its revision, scratch slot behaviour and program/side brief instructions,
and refreshes instructions in existing sessions. Do not dispatch task #2 before that verification.
This worker does not run `orbit update`. S2 and qualification remain later work, not claims here.

## First CI attempt and platform correction

PR #389, run `38859645986` (linked in the PR body),
head `1fb10e1`: both Ubuntu shards passed; macOS failed only the new absolute niceness
assertion (`nice >= 10`), so `ci-ok` failed. Full job/step timing and conclusions are retained
in VALIDATION.json. The original assertion did not log the inherited or child value.

The native macOS nice(1) manual and GNU Coreutils nice documentation specify an increment,
not an absolute target. The correction compares the command with its supervisor's measured
niceness plus 10, clamped to Darwin's documented 20 / Linux's 19. A controlled local fixture
starting at niceness 12 demonstrated Darwin's 20 ceiling. Removing the production `nice`
wrapper made that regression fail (12 instead of 20); restoring the unchanged wrapper passes.
The tests also verify that program commands retain their supervisor's priority, and emit
parent/child measurements for hosted evidence. No production behavior or timing bound changed.

Auto-merge was disabled while validating this correction. The corrected head receives its
own solitary local full suite and fresh Linux/macOS CI in parallel on separate machines.
Their final evidence will be recorded in the PR body and Actions records before enabling
merge; no failed attempt is discarded and no required platform check is bypassed.
