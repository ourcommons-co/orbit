---
id: T-MV7ZKADK45GL
title: Make cached-preview elapsed-time assertions independent of host scheduling
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: Reproduce the cached-preview loader failure with a controlled clock or delayed child execution, then make its elapsed-time assertion independent of host scheduling while preserving exact cached output, vertical and horizontal centering, spinner advancement, refresh-preview ticks and zero git/gh/lsof calls. The regression fails before the fix and passes afterward without increasing timeouts or widening a literal time window as a substitute for controlling the fixture. Inspect sibling preview timing assertions.
    check:
      command: env -u NO_COLOR node --test --test-name-pattern='preview reads cache' tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes at normal concurrency with CI's color environment.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
---

Found during CH-MV7I005ZYOSR on 2026-10-14. The full suite and a separate focused run both failed
`tests/ops-ui.test.mjs:1130` in "preview reads cache: the preview command only reads the cache".
The Node 26.3.0 focused run took 4948 ms and reported `__einstein__: building the EINSTEIN preview 10s`.

Node 22.23.2 (the hosted CI version) also reproduced the same failure: the UNBLOCK row displayed 10 seconds after 4547 ms. The shared host load average was about 147.

Reproduction: `env -u NO_COLOR node --test --test-name-pattern='preview reads cache: the preview command' tests/ops-ui.test.mjs` (exit 1).

Root-cause hypothesis, supported by the fixture: it writes one real start time five seconds in the past,
then invokes multiple shell children for every menu row. The regex requires every displayed age to be
`[5-9]s`. When those calls take about five seconds, the real age correctly reaches 10 seconds and the
assertion fails. Confirm with a deterministic delayed-child or controlled-clock case; preserve the
production display and the fixture's other invariants. This is separate from the watcher publication
and result-header races tracked in BF-MV7TIKEZ7VEE.

Tests that prove it: a named regression beside the existing cache-loader case over a scratch cache and
HOME, with inherited ORBIT_* removed through withoutOrbitEnv; preserve the shims that fail and log
unexpected git/gh/lsof calls. Exercise both a cached pane and an unfinished pane, including a controlled
age crossing ten seconds. Assert cached bytes, centering, elapsed age, spinner progression and tick output.
Never use the operator's real HOME or checkout as a fixture. Run the whole suite after the fix.

Agent decision (2026-10-14, yolo): mint this timing-fixture defect and keep its implementation outside the CI-sharding task. Why: both the full and focused runs reproduce an unrelated wall-clock assumption in the preview test. Alternatives: widen its regex in the CI task (rejected: hides the scheduling dependency and expands scope); ignore the failure after a retry (rejected: loses a reproducible defect).

Investigation (2026-10-15): the dispatched parent already contains db7fb84, which replaced
this fixture's real start time and `[5-9]s` window with a PATH-local clock and exact ages
5 and 10. The original defect is therefore partly fixed before this task starts.
Hypothesis: the original assertion rejected a correct loader solely because wall time
crossed ten seconds between child calls; forcing started=1000 and date=1010 should fail
that assertion without changing production. A failure elsewhere would refute this explanation.

Confirmed before edits: restored the cache-loader case from db7fb84^ into a temporary
sibling test file, changing only its clock inputs to started=1000/date=1010 and its HOME
to the scratch directory. Ran
`env -u NO_COLOR node --test --test-name-pattern='preview reads cache: the preview command' tests/.cached-preview-repro.mjs`:
exit 1, `__worktrees__: ... building the WORKTREES preview  10s`, at the old regex assertion
(line 1147 in the temporary file). `ops/ops_view.sh:289` correctly subtracts the start time;
the test's literal single-digit window was the defect. Temporary reproduction removed afterward.

Agent decision (2026-10-15, yolo): retain the already-landed controlled clock and complete fixture isolation plus a named 9s-to-10s transition regression. Why: db7fb84 already fixes the original assertion but does not strip inherited ORBIT_* or exercise the boundary within one cache. Alternatives: revert the prior fix to recreate it (rejected: unnecessary churn); close this task without changes (rejected: leaves explicit isolation and transition coverage incomplete).

Implementation: a local cachedPreviewFixture runs real pane/tick children with
withoutOrbitEnv(), scratch HOME/cwd/cache, and the existing failing/logging git/gh/lsof
shims. The existing exact-age cases remain. The named boundary regression advances one
cache from 9s to 10s, checks exact cached ANSI bytes, all loader lines and padding at
61 columns, spinner frames, and exact refresh-preview output. Missing start metadata
reports the existing 0s fallback; publishing the missing pane clears loading and ticks.
No production code, timeout or tolerance changes.

Sibling inspection: the stranded-pane case only asserts its label, not elapsed seconds;
result-header durations use measured bounds and toast/log agreement; completion-toast
clock cases already inject time. Found the single-digit WORKTREES loader assertion at
`tests/ops-worktrees.test.mjs:699-701`: minted **BF-MV87FDAK0OMI — Control the WORKTREES
cache-loader clock across the ten-second boundary** separately as required.

AC1 verification: `env -u NO_COLOR node --test --test-name-pattern='preview reads cache' tests/ops-ui.test.mjs`
exited 0: all four cases passed, including the named boundary regression.

Local full-suite verification (2026-10-15): `env -u NO_COLOR npm test` at normal
concurrency exited 1 after 1139s: 1979 passed, two failed. All four cached-preview
cases passed under load (the controlled 5s case took 7875ms; 10s took 5986ms).
The unrelated failures were:
- `resident death is bounded and falls back once`, `tests/design-map.test.mjs:1239`:
  ENOENT for its `starts` log before the 300ms fixture deadline. Its isolated command
  `env -u NO_COLOR node --test --test-name-pattern='resident death is bounded' tests/design-map.test.mjs`
  passed unchanged (1/1). Minted **BF-MV885G6B9X8L — Make the resident-death fixture wait
  for child startup before asserting restart counts**; design-map code is untouched.
- `real fzf o leaves the BACKLOG view alive after the stub viewer receives a quoted path`:
  `sent: True, opened: False`; already tracked by **T-MV73DGN4B35J**.
AC2 remains unmarked pending complete hosted CI verification; the local red result is
not represented as a green full suite. Independent review found no issues and independently
passed all four focused preview cases. Lesson: none (the invariant is covered by tests).

Isolated touched-file verification: `env -u NO_COLOR node --test tests/ops-ui.test.mjs`
exited 0: all 93 tests passed, including the real-fzf opener, with no changes to that case.

Agent decision (2026-10-15, yolo): use complete hosted CI verification for AC2 and retain the local failure evidence. Why: the required local full run exposed two unrelated shared-host failures while the preview cases passed. Alternatives: weaken unrelated tests (rejected: hides defects and expands scope); repeatedly rerun the whole local suite (rejected: conflicts with the single full-run instruction and does not remove scheduling dependencies).

AC2 hosted verification (2026-10-15): PR #326 run 38584103265 passed the complete
normal-concurrency macOS functional suite on Node 22 (job 115921444158, 6m15s), with CI's
color environment. This verifies AC2 by the complete hosted suite; it does not change
the recorded local exit 1. Ubuntu shard 1 also passed (job 115921444241, 5m20s).

The task-record follow-up initially failed the repository naming scan on its full CI
URL. Kept the run and job IDs above and the clickable evidence in the PR description
instead, preserving the rule that repository files contain no organization names.
