---
id: BF-MVUYSFWSXNB5
title: Gate help PTY caller-kill teardown on preview writer readiness
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
spec:
  inputs:
    - { kind: path, ref: tests/ops-help.test.mjs }
    - { kind: path, ref: tests/helpers/help-pty.py }
  outputs:
    - { kind: path, ref: tests/ops-help.test.mjs, ac: [AC1] }
  effects:
    writes:
      - tests/ops-help.test.mjs
      - backlog/bf-mvuysfwsxnb5.md
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "The help PTY caller-kill test waits for the preview writer before it kills the driver: `drive` in tests/ops-help.test.mjs takes `readyFile` and `startupTimeout`, as tests/helpers/ops-menu-pty.mjs does, and the caller-kill case passes the writer's control file as `readyFile` instead of relying on a fixed `callerTimeout`. When the writer never becomes ready the run fails with 'PTY startup failed: preview writer not ready', proven by the new test 'help PTY teardown: missing-writer readiness fails with a startup diagnostic'. The existing caller-kill test still passes."
    check:
      command: "grep -q 'help PTY teardown: missing-writer readiness fails with a startup diagnostic' tests/ops-help.test.mjs && grep -q readyFile tests/ops-help.test.mjs && node --test --test-name-pattern='help PTY teardown' tests/ops-help.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

## Review note (2026-11-27, checked at 43cd7f01)

The sweep (DO-MWXJLF7QVFTQ) found this task's one check passing with nothing done: it ran an existing test, from
BF-MVRMUA5IV34F, that passes without the fix. The criterion and check are rewritten so they fail today.

Still wanted. #1002 gave the Ops menu's PTY helper a readiness gate (`readyFile` and `startupTimeout`,
tests/helpers/ops-menu-pty.mjs, about lines 116 and 137-188) and left the help helper alone:
tests/ops-help.test.mjs names neither. There, `drive` (line 202) runs one synchronous spawn bounded by
`callerTimeout`, so it cannot watch for readiness, and the caller-kill case (line 434) kills after a fixed 6000 ms
whether or not the preview writer has started. Under load the kill can land first, and the test then proves nothing
about teardown.

The new test mirrors the Ops menu's missing-readiness case (tests/ops-menu-pty-teardown.test.mjs): a preview that
blocks on a handshake file which never appears, a short `startupTimeout`, and an assertion on the startup
diagnostic. The readiness file must appear only when it is complete: the project's own history
(PHF6544F33946E5DAED194-S1-FILE_EXISTENCE_IS_NOT_READINESS) records that a file's existence is not readiness when
the writer creates and fills it in place, so the writer publishes its control file by writing a temporary path and
renaming it, or the test gates on its content. Use a handshake, not a pause: tests/no-clock-coordination.test.mjs refuses a literal wait of 500 ms or
more. The check greps for the new test's name and for `readyFile` before it runs the teardown tests by name, because
a name pattern that matches no test exits 0.

BF-MVUSUKMEAZY0 changes the same teardown helper in the same file. Neither waits on the other; whichever lands
later merges `origin/main` first.

ops-help caller-kill case kills the PTY driver before the preview writer may publish identity under slow startup; gate kill on observed writer readiness.

## Verified spec scope (2026-11-16)

The proposed fixture-only repair is in terminalFixture/helpTeardownCase and the caller-kill case in tests/ops-help.test.mjs: the writer identity is published there, but the synchronous drive currently kills on callerTimeout before identity is observed. Coordinate the caller with that publication; tests/helpers/help-pty.py and production help remain unchanged.

The task file itself is included for criterion marks and closure. Any implementation that needs other writes must
update this characterization from code evidence before using the expanded scope.
