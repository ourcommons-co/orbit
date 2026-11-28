---
id: T-MVG3L1RLO06J
title: Keep sibling ASCII pgrep probes valid beside non-UTF-8 argv
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: agent, program: 2026-10-20-1, run: 2026-10-20-1-fixtures-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Named regressions for the sibling ASCII process probes reproduce unrelated non-UTF-8 argv causing pgrep exit 3 on macOS, fail before the fix and pass after it. Guard matching and teardown retain real positive and negative process checks; only definitive no-match permits absence or scan completion, and persistent inspection errors remain observable failures. The launcher's pre-existing stop_guards error path no longer reports guard=none on an unreadable process list."
    check:
      command: "node --test tests/program-dry-launch.test.mjs tests/ops-ui.test.mjs tests/ops-backlog.test.mjs tests/acceptance-evidence.test.mjs tests/program.test.mjs tests/run.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-affected-fixtures-1-1, unit: 1, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 627, cycle_minutes: 38, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found during T-MV46V1SL0M3S, program mint slot 2. Its native experiment confirmed
that an unrelated process argument containing bytes ff fe makes macOS pgrep -f
exit 3 with `Regular expression evaluation error (illegal byte sequence)` under
C.UTF-8 and en_US.UTF-8, while the same probe under LC_ALL=C returns no-match.
The primary task records the exact command. The historical incident's cause
cannot be proved because the old assertion discarded stderr.

These sibling probes remain outside that unit's fixture fix:

- tests/program-dry-launch.test.mjs:65: final stand-in guard exit assertion.
- tests/ops-ui.test.mjs:2253: noSurvivors waits for a definitive no-match.
- tests/acceptance-evidence.test.mjs:165: grandchild exit probe.
- chain/transports/run-dir.mjs:16: stopForkGuard's ASCII session matcher.
- tests/ops-backlog.test.mjs:1248: removeAfterScans ends its wait on any nonzero
  status, including 3; an unreadable scan is not completion.
- chain/launch-agent.sh:219: the pre-existing `pgrep ... || true` path turns
  process-list failures into guard=none. The locale repair removes the confirmed
  regex failure, but persistent sysmon or other errors still need distinct handling.

Tests that prove it: establish each native failure before choosing the repair;
then use a controlled executable boundary to replay it without exposing other
suite processes to invalid argv. Delegate successful probes to real pgrep and
keep a real surviving-process control. Include exit 3 with stderr and ensure it
cannot be read as absence. Preserve existing cleanup and caller error contracts;
do not retry or widen deadlines to hide invalid bytes or unreadable process lists.

Agent decision (2026-10-20, yolo): collect these related probe defects in a separate bugfix. Why: they are outside the launcher's original fixture and need caller-specific error and cleanup coverage. Alternatives: widen unit 2 to every process probe (rejected: it would couple several separately planned fixture files); discard the siblings (rejected: native evidence and code inspection show the same unsafe assumption remains).

Root-cause hypothesis (2026-10-23, before implementation): sibling ASCII probes
inherit a multibyte locale, so an unrelated argv containing bytes ff fe makes
macOS pgrep return 3. Some callers then mistake that inspection failure for
absence. Replaying each probe shape beside the task's ready-signalled invalid
argv child returned 3 with the illegal-byte stderr in both UTF-8 locales, and
1 in C (including the launcher's already byte-locale probe as a control).
This confirms locale isolation plus explicit 0/1/error handling is needed;
if the byte-locale probes still failed, that would refute the locale repair.


Agent decision (2026-10-23, yolo): keep each existing caller's probe and use LC_ALL=C with explicit status handling; abort the launcher's guard watch on inspection errors. Why: ASCII patterns need byte matching and only exit 1 proves absence, while existing cleanup and deadlines remain intact. Alternatives: retry inspection errors (rejected: hides unreadable process lists); replace probes with a new process-table implementation (rejected: widens platform behavior and scope).

Implementation evidence: the controlled executable boundary delegates successful
probes to real pgrep and returns the native illegal-byte error outside C. All
11 named regressions pass after the fix. Before it, 9/11 failed on the first
run; strengthening the short-lived survivor control then made the other two
locale regressions fail as well (3/3 failing in that focused rerun). Persistent
exit 3 is now a diagnostic failure in every caller, preserving the scan fixture
directory and suppressing any successful launcher guard observation. Native
probe shapes were replayed after the fix beside the same ff fe argv: all C
probes returned exit 1 with empty stderr, with both UTF-8 controls still exit 3.
The historical incident remains unproven because its old assertion lost stderr.

Local verification environment: the first affected run passed 657/658 tests;
the unchanged NOT LANDED fixture returned [] instead of nine tasks under the
launcher's inherited ORBIT_MAIN. Parent test source reproduced the same failure;
unsetting only ORBIT_MAIN passed the named case. This is already tracked as
BF-MVKGNJKJHR6O. Subsequent local checks use an unscoped shell environment;
no production scanner or unrelated fixture assertions were changed.
