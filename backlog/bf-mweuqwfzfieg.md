---
id: BF-MWEUQWFZFIEG
title: Report backlog subscriber startup failures instead of silently losing refreshes
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A regression test injects a backlog subscriber startup failure with stderr and proves the interactive backlog exposes the cause without dispatching or treating the subscriber as healthy; it fails before the fix and passes afterwards. It is the test 'a subscriber that fails to start is named in the BACKLOG header and dispatch stays guarded' in tests/ops-backlog.test.mjs: the header names the cause, a pick still goes through the dispatch guard, and a healthy run shows no such line."
    check:
      command: "grep -q \"^test('a subscriber that fails to start is named in the BACKLOG header and dispatch stays guarded'\" tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog.zsh }
    - { kind: path, ref: ops/backlog_view.mjs }
    - { kind: path, ref: lib/backlog-state.mjs }
  outputs:
    - { kind: path, ref: ops/backlog.zsh, ac: [AC1] }
    - { kind: path, ref: ops/backlog_view.mjs, ac: [AC1] }
    - { kind: path, ref: tests/ops-backlog.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/backlog.zsh, ops/backlog_view.mjs, tests/ops-backlog.test.mjs, changelog.d/bf-mweuqwfzfieg.md]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at 086665a8)

Still present. ops/backlog.zsh line 118 starts the subscriber with both stdout and stderr sent to `/dev/null`, so
when it fails to start (for example "indexed monitoring unavailable", thrown in lib/backlog-state.mjs) nothing says
why and the list simply stops refreshing. The header already shows a cause for a stale cache
(ops/backlog_view.mjs, about lines 822-825): that is the place for this one too.

The check used to pass with nothing done: it ran the whole file (111 tests, about two minutes) and named no test.
It now greps for the named test at the start of a line, so it fails today, and takes up to 600 s.

Fixture: the file's zsh fixture with a `node` wrapper that fails only `backlog_view.mjs subscribe`, printing a
cause on stderr, the way the existing failing-scan case does. Run the task picker, wait on the subscriber's pid
(not a pause), then run the regen bind. Files this task creates: changelog.d/bf-mweuqwfzfieg.md.

Shared files with other open tasks, none a prerequisite: tests/ops-backlog.test.mjs (EN-MWX9MM5R4XFD),
ops/backlog_view.mjs (EN-MWX9MMLK1GIH, BF-MWYBSBJVBYLC). Whichever lands later merges `origin/main` first.

Found while fixing BF-MW24RPSAM9D2. In ops/backlog.zsh, _task_select starts
`backlog_view.mjs subscribe` with both stdout and stderr redirected to /dev/null
and saves only the PID. A startup failure loses its cause while the initial rows
remain visible and automatic updates stop. Preserve the error and expose a concise
unavailable indication in the interactive backlog. Keep dispatch guards intact;
do not broaden this into subscriber restart/retry policy.

## How

Reproduce first in the existing zsh fixture by failing only the subscribe command.
Record the parent failure and root-cause hypothesis before fixing; consult the
routed design map, then make the smallest fix and rerun the regression. Search
nearby callers for siblings and record the confirmed cause in this task.

## Tests that prove it

Add a named regression next to the backlog failure tests in tests/ops-backlog.test.mjs.
Assert the startup stderr cause is visible, dispatch remains guarded, and a healthy
subscriber still updates the view. Cover silent failure with a useful fallback.
Run the regression against the parent once and retain it with the fix.
