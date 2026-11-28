---
id: EN-MWX9MMSK128U
title: "Bound how often the status line's usage refresh runs when a run is slow or many sessions are open"
type: EN
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/session-record.test.mjs has the test 'a slow usage refresh is not restarted the moment it ends': with a stub `ccusage` on PATH whose recorded last run took 200 s and six session ids each holding an expired cache, six draws in a row after that run ended start no new refresh until the machine-wide spacing has passed (the stub's start log stays empty), each draw still prints that session's last line, and once the spacing has passed exactly one refresh starts. With a recorded last run of 1 s the first draw starts a refresh at once, as today. It fails on the code before the fix, where the first draw starts a run."
    check:
      command: "grep -q 'a slow usage refresh is not restarted the moment it ends' tests/session-record.test.mjs && node --test tests/session-record.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "`shellcheck -S warning claude/statusline-throttled.sh` passes, and the script's header states the spacing rule and the figures it rests on with their date, replacing the 2026-09-29 figures (35 s, 720 MB, 2.6 GB of transcripts) where they no longer describe the tool."
    check:
      command: "shellcheck -S warning claude/statusline-throttled.sh && grep -q 'spacing' claude/statusline-throttled.sh"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: claude/statusline-throttled.sh }
    - { kind: doc, ref: docs/research/harness-memory.md }
  outputs:
    - { kind: path, ref: claude/statusline-throttled.sh, ac: [AC1, AC2] }
    - { kind: path, ref: tests/session-record.test.mjs, ac: [AC1] }
  effects:
    writes: ["claude/statusline-throttled.sh", "tests/session-record.test.mjs", "changelog.d/*.md"]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a21cb2-cfe7-7730-b11b-60c6bbc636e1, usage: { input: 49734, cache_read: 676736, output: 6831 }, context_pct: 13.7 }
---

Minted by BF-MWX7469EX092 (docs/research/harness-memory.md, finding F2). On a loaded 16 GB laptop the report that
opened the research saw one `ccusage statusline` process nearly always running, 225 to 414 MB, one run lasting over
three minutes. The wrapper Orbit installs allows that; the tool's own speed decides whether it happens.

## Measured (2026-11-26, 16 GB laptop, 8 cores, load average about 4, ccusage 20.0.26, 1.06 GB of transcripts in 538 files)

- One refresh: 1.06 s of wall time, 116 MB peak resident, 15.7 MB peak footprint (`/usr/bin/time -l`); a second
  straight after, 0.08 s.
- Over 20 minutes with nine sessions open: eight refreshes, 0.5 to 1.9 s each, about 150 MB resident while one ran.
  A refresh was running under 1% of the time.

So the finding is not reproduced on this machine: this build of the tool is a small launcher over a native binary.
The mechanism is confirmed from the script.

## Root cause

`claude/statusline-throttled.sh:19` sets `TTL=300` for each session's cache, and `claude/statusline-throttled.sh:50`
starts a refresh whenever the drawing session's cache is older than that and the one machine-wide lock is free. With
S sessions and a run of R seconds the lock is held for min(1, S x R / 300) of the time: at R = 200 s and two or more
sessions, always. Nothing spaces refreshes by how long the last one took, so a slow tool on a loaded machine is
restarted by the next draw the moment it ends.

## Root-cause hypothesis to confirm first

A machine-wide spacing derived from the last run's duration (for example, no new refresh until ten times that
duration has passed since it ended, never less than the existing lock and never more than a stated ceiling) bounds
the refresh to about a tenth of the time whatever the session count, and changes nothing where a run takes a second.
Confirm with the stub before choosing the factor; refuted if the status line then goes stale for longer than the
ceiling.

## Out of scope

The transcripts' size and the tool's own speed: neither is Orbit's. Computing the line without the tool.

## Tests that prove it

tests/session-record.test.mjs already runs the script under a hermetic HOME ('R12: statusline session IDs cannot
traverse out of the private cache'). Add the named test there with a stub `ccusage` and cache and stamp files whose
times the test sets. The failure mode: a refresh that died without recording a duration does not block refreshes
beyond the existing stale-lock rule.

## Investigation (2026-11-27)

Reproduced before changing the wrapper (parent HEAD):
`node --test --test-name-pattern 'a slow usage refresh is not restarted the moment it ends' tests/session-record.test.mjs`
failed: `six stale sessions must respect the completed slow run`, actual `start\n`, expected empty.
Localisation: `claude/statusline-throttled.sh:50` checks only per-session cache age and machine-wide lock acquisition.
Hypothesis: a shared completed-run duration and completion time can gate refreshes after slow runs, independent of
session count. Confirm with six stale sessions blocked until the computed spacing, one refresh after expiry, and
an immediate refresh after a one-second run; refute if spacing exceeds its one-hour ceiling or an unrecorded crash
outlives the existing 600-second stale-lock recovery.

Confirmed: the named regression fails on the original script and passes with the shared completion stamp.
The 200-second stub run produces a 1700-second pause across all six sessions; the ceiling test permits a new
refresh at 3600 seconds, and the missing-duration test recovers an abandoned lock at 601 seconds.
Completed runs publish their duration atomically before releasing the lock, including failed tool invocations.
The spacing check is repeated under the lock to exclude readers that saw an older stamp before acquiring it.

Agent decision (2026-11-27, yolo): Use min(3600, max(0, 10*duration - 300)) seconds of machine-wide spacing after completion. Why: preserves quick-run behaviour and gives the reported 200-second run about 11% duty while capping added delay at one hour. Alternatives: unconditional ten-times-duration spacing (rejected: delays even the measured one-second runs); uncapped spacing (rejected: can leave usage stale for unbounded periods).

Sibling search: `rg 'ccusage statusline|refresh.lock|TTL=300' claude plugin codex ops lib tests` found no other usage-refresh launcher with this pattern. No found work.

Local checks: AC1 named regression and session-record file pass; AC2 ShellCheck and header check pass.
AC3 remains conditional on CI; the local suite-green mark is deliberately unset.
GNU stat is tried first for modification times, because a failed BSD-form invocation on GNU may emit filesystem
data to stdout; the timing tests require numeric mtimes on both platforms.
Lesson: none (the violated invariant is covered by the regression tests).
