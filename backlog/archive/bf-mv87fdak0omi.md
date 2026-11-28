---
id: BF-MV87FDAK0OMI
title: Control the WORKTREES cache-loader clock across the ten-second boundary
type: BF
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
    text: Reproduce the WORKTREES loader's single-digit age assertion failure with a controlled clock at ten seconds, then use deterministic clock inputs while preserving the loader label and cached summary bytes. Use a scratch HOME and cache with inherited ORBIT_* stripped; do not widen the time window or increase timeouts.
    check:
      command: env -u NO_COLOR node --test --test-name-pattern='keeps menu uplift' tests/ops-worktrees.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes at normal concurrency with CI's color environment.
    check:
      command: env -u NO_COLOR npm test
      expected_exit: 0
---

Found during T-MV7ZKADK45GL's sibling search. In `tests/ops-worktrees.test.mjs:699-701`,
"keeps menu uplift: the pane is read from the cache" writes a real start time four seconds
in the past and requires `\ds`. A host scheduling delay of six seconds makes the correct
loader display 10s and fail this assertion. Its child also inherits the operator's HOME
and ORBIT_* facts. This is a separate fixture from the assigned Ops UI case; leave its
production display unchanged.

Root-cause hypothesis: the single-digit regex bounds total child scheduling time rather
than a display invariant. Confirm by forcing started=1000 and date=1010 before the fix;
record the red command and output, then assert the exact controlled age. Inspect nearby
loader assertions and record further siblings through found work.

Investigation hypothesis (2026-10-17, before correction): the assertion at parent
`tests/ops-worktrees.test.mjs:703` mistakes a scheduling-dependent one-digit age for
a display invariant. `ops/ops_view.sh:306` correctly subtracts `started` from
`date +%s`. A controlled start of 1000 and reader time of 1010 should print 10s
and fail the unchanged regex; a different age or failure would refute this cause.
The fixture will use only scratch HOME, cwd and cache with inherited ORBIT_* removed.

Tests that prove it: a named controlled-clock regression beside this loader test, failing
before the fixture correction and passing afterward; include an unfinished/missing pane
and the transition to the exact cached summary, plus missing start metadata's zero-age
fallback. Never use the operator's real HOME or checkout as the fixture. Run the whole
suite once after the fix.

Agent decision (2026-10-15, yolo): mint this sibling separately from T-MV7ZKADK45GL. Why: the assigned task explicitly requires sibling findings to become found work without expanding scope. Alternatives: fix it in the Ops UI task (rejected: expands assigned scope); ignore it because it currently passes (rejected: retains the same scheduling dependency).


Confirmed cause and evidence (2026-10-17): on parent `259eef1`, adding only a scratch
fixture and controlled clock while retaining the old regex made this named case fail:

```sh
env -u NO_COLOR node --test --test-name-pattern='keeps menu uplift: the pane is read from the cache at controlled age 10s' tests/ops-worktrees.test.mjs
```

Exit 1, 0 passes / 1 failure, 0.797s command wall time. Observed assertion output:

```text
AssertionError [ERR_ASSERTION]: the loader, named after the row
actual: '\n\n\n\n           ⠙  building the WORKTREES preview  10s\n\n                   it fills in by itself\n'
expected: /[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏] {2}building the WORKTREES preview {2}\ds/
operator: 'match'
```

The corrected fixture freezes date +%s, started, HOME, cwd and cache, stripping
inherited ORBIT_* through withoutOrbitEnv. Named 4s/10s cases assert the complete
plain loader, reject unfinished output, cover missing-start 0s, and retain exact
`SUMMARY\n` bytes after publication. Production display and all timeouts are unchanged.
The first AC1 attempt exposed a worker-written padding expectation error (12 rather
than floor((60-34-3)/2)=11 columns); it is retained in the measurement record.
Corrected AC1 passed all four selected tests in 4.439s.

Found work: BF-MVC2RIQE4V7R (phase-progress fixture clock) and BF-MVC2RIVBAL7X
(heavy-slot wait-notice holder age). Nearby ops-ui cached-preview tests already
control 5s/10s and 9s-to-10s, including missing-start fallback. Other preview-label
checks do not bound the age. Duration patterns using \d+s permit multiple digits.

Agent decision (2026-10-17, yolo): keep the clock helper local to ops-worktrees and split its runtime cases from the existing source contract. Why: this fixes the separate fixture without changing production or its Ops UI sibling. Alternatives: a shared cross-file refactor (rejected: unnecessary scope); widen the age regex (rejected: loses exact boundary evidence).

Measurement for RS-MVA7HZQGJ4PK (#14): see
`docs/plans/validation-delivery/fixture-reliability/BF-MV87FDAK0OMI.md` and its JSONL.
Lesson: none; the violated clock invariant is captured by tests.

AC2: the one installed side-priority full suite exited 0 (2,375 pass, 0 fail,
0 skip), 668.563s command wall time. The full touched file plus scan/review-inventory
passed 36/36; corrected backlog lint passed. No production source changed.
