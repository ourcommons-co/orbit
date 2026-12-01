---
id: BF-MWEUQWFZFIEG
title: Report backlog subscriber startup failures instead of silently losing refreshes
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22f95-6889-7532-b059-2fc3685eade6, usage: { input: 109732, cache_read: 5172736, output: 19657 }, context_pct: 27.6 }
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

## Reproduction and cause

Parent 03acf4ca9dc01b3a29f680af923db1fd1e97c742: `node --test --test-name-pattern='a subscriber that fails to start' tests/ops-backlog.test.mjs` fails both stderr and silent-failure cases: the header has the normal lenses and scan time but no subscriber cause. The fixture waits for the subscriber PID before invoking regen; the dispatch guard still refuses the injected fresh scan failure.

Root-cause hypothesis (before runtime edits): ops/backlog.zsh:118 discards subscriber stderr and does not observe its exit, leaving no failure state for ops/backlog_view.mjs:889's header draw. Confirmed if retaining stderr and publishing a failure marker after nonzero exit makes the named test pass; refuted if that marker does not reach the header through regen. lib/backlog-state.mjs:154 supplies the reported indexed-monitoring startup exception. docs/DESIGN-MAP.md confirms the routed design map is retired; current Ops code and docs are the reference.

Agent decision (2026-12-01, yolo): Report nonzero subscriber exits through the existing cached header and generation refresh, keeping dispatch's fresh guard. Why: it preserves the current interaction and avoids restart policy. Alternatives: retry the subscriber automatically (rejected: outside this task's scope); refuse all picks after subscriber failure (rejected: dispatch already rescans authoritative state).

Confirmed cause: the retained regression fails on the parent with no subscriber warning and passes when the shell retains stderr, observes the exit, and redraws the cached headers before changing the regen token. Every lens carries the warning; a silent failure names its exit status. A healthy subscriber publication still triggers regen with changed rows, and reopening a cache clears its previous error. Dispatch continues to rescan and refuses unavailable fresh facts before choosing an agent.

## Found work

Sibling: ops/ops_menu.zsh `_ops_backlog_watch` also launches `backlog_view.mjs subscribe` with stderr discarded and exits its watcher without publishing the cause. Its menu pane/count reporting is outside this task and is not needed to complete this initiative, so recorded here without minting under the drain's scope restriction. Nearby `_backlog_live` already retains `live.error` and the dispatch guard reports it; no change needed there.

Lifecycle check: a FIFO-ready long-lived Node subscriber was started through `_backlog_subscribe`; terminating and waiting for its supervisor left the subscriber PID absent (`kill -0` refused). The shell syntax check, generality scan (13 tests), and backlog lint pass. The named regression passes all three subcases on the fixed runtime. The violated invariant is retained as the regression; no new workflow documentation is needed.

AC1's exact named-test grep and full `node --test tests/ops-backlog.test.mjs` check pass: 116/116 tests, exit 0 (412.6 s). AC1 is marked locally. AC2 remains unmarked for final-head CI evidence; task closure is proposed conditional on ci-ok and merge.

The failure redraw also detaches Node's stdin from the terminal, preserving fzf's terminal ownership during the background header update. The named regression passes again after this final descriptor change; the affected run's backlog/UI files execute against that final runtime.

Final affected selection: all 39 listed files ran (1,376 tests); 1,367 passed initially. Eight Ops UI cases failed only in cleanup after-hooks: open_view_processes.py:31 refused an unknown process snapshot after /bin/ps timed out, or the unchanged 10-second Python cleanup caller timed out (ops-menu-pty.mjs:120 / open-view-fixture.mjs:22). The Router child-slot race test failed parsing empty CLI output at router-child-request.test.mjs:35. The nine failed cases then passed unchanged together: 9/9 in 41.7 s, exit 0, with the original ownership, cleanup and timing guards. The subscriber regression also passed in the full affected run on the final runtime. No local full suite was run.

Agent decision (2026-12-01, yolo): Retain the unrelated local failure diagnostics and use the unchanged focused recovery plus required CI for publication. Why: every selected case has a passing result, and none of these failures exercises the subscriber change. Alternatives: change toast or Router runtime (rejected: no reproduced runtime defect in this task's scope); relax PTY ownership or timing guards (rejected: the recorded failures do not justify weakening them).

Additional outside-scope evidence: the PTY failures recur in the areas investigated by T-MX3DOGZNR7F6 and BF-MX3G0JB0YST5; the host-event cause is still unproven despite focused recovery. The Router race test's JSON.parse in its error handler masks a CLI failure with empty output. These are recorded without minting under the initiative-only grant; no unrelated runtime or helper was changed, and refused cleanup scratch was left to the existing ownership rules.
