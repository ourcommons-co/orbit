---
id: BF-MVUYSFWSXNB5
title: Gate help PTY caller-kill teardown on preview writer readiness
type: BF
status: DONE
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
    done: true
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
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22ed8-98f4-74c3-b571-953adc5a386f, usage: { input: 55228, cache_read: 492928, output: 3457 }, context_pct: 14.4 }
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

## Investigation

Root-cause hypothesis: terminalFixture.drive synchronously starts help-pty.py with callerTimeout (tests/ops-help.test.mjs:202-213), so caller cancellation is armed before the preview publishes its writer identity. A blocked writer must produce a startup diagnostic rather than an ordinary caller timeout; that regression failing before the fix and passing with readiness observation confirms the hypothesis. An existing startup diagnostic would refute it.

Reproduction on parent implementation (only regression/fixture setup added): `node --test --test-name-pattern='help PTY teardown: missing-writer' tests/ops-help.test.mjs` failed (exit 1): expected `PTY startup failed: preview writer not ready`, received `status null, signal SIGTERM, error ETIMEDOUT` at drive's spawnExited call. This confirms cancellation bypasses startup observation.

## Agent decisions

Agent decision (2026-12-01, yolo): keep synchronous fixture callers and use a bounded Node orchestrator only for readyFile runs, matching the Ops menu pattern. Why: this observes atomic writer publication without changing production help or the Python driver. Alternatives: convert every help test to async (rejected: broad unrelated churn); retain a longer fixed callerTimeout (rejected: it cannot prove writer readiness).

## Cause and validation

The parent implementation armed the outer spawn timeout immediately, before fzf started its preview. The regression's unopened `start` handshake reliably reproduces missing writer readiness; before the fix it failed with ETIMEDOUT instead of a startup diagnostic. `drive` now observes `readyFile` under `startupTimeout` in a bounded orchestrator, then starts callerTimeout. The existing writer.new → writer rename publishes the complete identity atomically. The caller-kill case uses that identity and specifically requires the post-readiness cancellation diagnostic, then proves the writer was ended while its unrelated sentinel survives.

AC1's exact grep-and-teardown command passed: 6 tests, 0 failures, 0 skipped. The regression was run against parent 1e1dde5's helper before modifying drive. Affected tests are selected with `bin/orbit test affected`; suite-green remains pending for final-head CI, with no local AC2 mark. Closure is proposed conditional on ci-ok passing and PR merge.

Sibling search: callerTimeout/caller-kill uses in tests/ops-help.test.mjs, tests/helpers/ops-menu-pty.mjs, tests/ops-menu-pty-teardown.test.mjs and nearby PTY fixtures. The Ops menu caller-kill test already supplies readyFile; no additional ungated caller-kill case found. No found work minted. The durable invariant is captured by the new missing-readiness regression.
