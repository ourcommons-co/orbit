---
id: T-MVTFHYSOYN0F
title: Pid-file teardowns must skip an empty pid file, which process.kill reads as the runner's own group
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named case, 'a teardown never signals a pid read from an empty pid file', in tests/static-safety.test.mjs fails a test file that passes a pid parsed from a file (process.kill(Number(readFileSync(...)))) to process.kill without a positive-pid guard or the shared helper; it fails on the parent commit, and the sites below are converted so it passes."
    check:
      command: "grep -q 'a teardown never signals a pid read from an empty pid file' tests/static-safety.test.mjs && node --test tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A named case, 'a pid file reader answers null for an empty or malformed pid', proves the helper that reads a pid file answers null for an empty, zero, negative or non-numeric file and the pid for a well-formed one, and the converted files pass: tests/acceptance-timeout.test.mjs, tests/backlog-lint.test.mjs, tests/einstein.test.mjs, tests/refresh-check-timeout.test.mjs, tests/run.test.mjs."
    check:
      command: "grep -rq 'a pid file reader answers null for an empty or malformed pid' tests && node --test tests/static-safety.test.mjs tests/acceptance-timeout.test.mjs tests/backlog-lint.test.mjs tests/einstein.test.mjs tests/refresh-check-timeout.test.mjs tests/run.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a189de-98f4-7a12-9487-b4786553e85b, usage: { input: 94885, cache_read: 3149056, output: 18601 } }
---

Found while doing BF-MVT54VPBTEHR. Several teardowns end a fixture process by reading its pid file and calling
`process.kill(Number(readFileSync(file, 'utf8')), 'SIGKILL')`. A fixture writes that file with `writeFileSync`, which
creates it before writing the pid. A writer killed between the two (exactly what the interrupt and timeout cases do
to their descendants) leaves an empty file, `Number('')` is 0, and `process.kill(0, 'SIGKILL')` signals every process
in the caller's group: the node --test runner and its sibling test processes. Verified: `node -e "process.kill(Number(''), 0)"`
is accepted (signal 0, harmless). The window is microseconds, but the result would be a whole CI shard dying with no
test named.

Sites (2026-10-29):
- tests/acceptance-timeout.test.mjs:48
- tests/backlog-lint.test.mjs:469
- tests/einstein.test.mjs:143
- tests/refresh-check-timeout.test.mjs:75 (its new `reap()` already skips a non-positive pid, BF-MVT54VPBTEHR)
- tests/run.test.mjs:394
- check tests/ops-worktrees.test.mjs:575 (`process.kill(Number(pid))`) for where its pid comes from.

Fix shape: one helper in tests/helpers (for example beside owned-processes.mjs) that reads a pid file and returns a
positive integer or null, used by every site, plus the static rule. Writers may also publish the pid by rename
(R5, docs/research/test-reliability.md), which closes the empty-file window at the source.

Related: T-MVSVUVCCYK0F converts four of the same teardowns to wait for the signalled pid; BF-MVRU3BTRVF7N covers raw
`ps` probes in the same files. No ordering dependency; whichever lands second rebases onto the other's edits.

## Tests that prove it

- The static rule's named case, with samples: an unguarded parse into process.kill (reported), a guarded one and one
  through the helper (not reported).
- The helper's failure modes: an empty file, `0`, `-1`, `abc` and a missing file answer null.

## Root-cause hypothesis and reproduction

On parent bda27a3b5a79c9cbc7f5484c7da7fb76ee00243b, before changing any helper or caller,
`node --test tests/pid-file.test.mjs` failed its empty-file case: actual `0`, expected `null`.
The test used the existing `readParsed(file, Number)` path. `tests/helpers/probe.mjs:129` passes the
empty text straight to Number, which accepts it as zero. `tests/acceptance-timeout.test.mjs:52`
and `tests/run.test.mjs:399` filter only null, so zero reaches endPids (which now rejects it);
direct process.kill callers without a positive-pid check can instead signal the runner's group.

Hypothesis: numeric conversion is not PID validation. A shared reader rejecting absent, empty,
malformed and non-positive input before signalling will close the remaining reader-side hole,
while preserving the atomic publications and exit waits added by related tasks. Confirmation:
the empty-file regression fails before the reader, then it and the static guard pass after all
listed callers use it. Refutation: any invalid input reaches a signal or valid PID fails to round-trip.

The static regression was also run before caller changes:
`node --test --test-name-pattern='a teardown never signals a pid read from an empty pid file' tests/static-safety.test.mjs`
exited 1, naming acceptance-timeout:52, einstein:125, ops-worktrees:594, refresh-check-timeout:80,
run:400 and the additional design-map-project:376 sibling. Its unsafe/guarded/helper samples passed.
The shared reader now rejects invalid input before it reaches endPids or process.kill; missing files
return null, while unexpected I/O errors still fail loudly. Refresh's reap only probes validated PIDs.
The existing rename publications and exit waits remain in place. The named reader and static cases pass.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: project: "what broke when test teardown pid files were parsed before publication"; testing-and-verification: "Prefer deterministic malformed PID fixtures and static guards over timing-dependent teardown race tests"; code-design-and-refactoring: "Prefer one validated PID file reader over duplicated numeric parsing at teardown call sites"; reliability-and-operations: "Reject empty or non-positive process identifiers before signalling a process during cleanup" (session 745a683d-6160-41a8-a0cc-ccd8cbdd1498).
- PH470130A121B8BA1DE751-S1-PID_ZERO_TEARDOWN_GOTCHA: applied: readPidFile rejects zero before cleanup.
- SEAG-13B-PREFER_REAL_IMPLEMENTATIONS: applied: pid-file.test.mjs exercises real temporary files, including missing and malformed input.
- REF-03-ELIMINATE_DUPLICATED_CODE: applied: one tests/helpers/pid-file.mjs reader serves all listed fixture families.
- none found (design map, reliability-and-operations): no additional result fit the PID validation problem; the project-map entry above applies.

## Agent decisions

Agent decision (2026-10-30, yolo): Use a shared strict decimal PID reader, preserving existing atomic publication and exit waits. Why: validation is the missing contract and one helper keeps callers consistent. Alternatives: duplicate positive checks at every site (rejected: validation can drift); rely only on rename publication (rejected: malformed or empty input must still be safe).

Agent decision (2026-10-30, yolo): Keep the additional design-map and open-file cleanup families in found task T-MVU592R1YB1R, with one exact-call static exception for the existing design-map teardown. Why: the brief explicitly requires out-of-scope siblings to be recorded rather than expanding this unit. Alternatives: convert those families here (rejected: expands the assigned fixture scope without their failure-path coverage); exclude the whole design-map test file (rejected: would hide new unsafe calls).

## Found work

- T-MVU592R1YB1R: Validate remaining design-map and open-file PID teardowns with the shared reader.
- ops-worktrees reads sleep.pid only after its shell writer exits successfully; it now uses readPidFile too.
- ops-tokens already checks a safe positive integer; other numeric reads found are counters, timestamps or assertions, not unguarded PID teardowns.

Lesson: none. The violated invariant is captured by the reader regression and static guard.

## Validation

- AC1: its exact check passed, 15 tests.
- AC2: its exact check passed after the final changes, 297 tests, 0 failures.
- The other files selected by `orbit test affected` passed, 159 tests, 0 failures:
  ops-test-affected, ops-worktrees, pid-file and review-inventory.
- The scratch repository in ops-test-affected now copies the new helper alongside backlog-lint.
- AC3 remains pending the final pull-request head's ci-ok; no full local suite was run.
