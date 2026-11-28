---
id: BF-MUZGL5UNO17J
title: Investigate the intermittent Codex time-cap process-exit failure on Linux CI
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: A named regression reproduces the cause of the Linux Codex time-cap process-exit assertion failure and fails before the fix. The time cap reliably stops the monitor and its SIGTERM-ignoring descendant and reports budget exhaustion, without hiding a live process or blindly widening the wait.
    check:
      command: node --test tests/run.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while validating BF-MUZ4F546U445 in PR #131. Linux CI run 37769824846, job 113286411833,
failed only `Codex time cap stops a live unit and ends with budget, without crash recovery`:
`unit monitor exits with its child`, expected false, actual true, at `waitExit` (tests/run.test.mjs:825),
called from the monitor wait at line 865. The subtest took 6405 ms. The 1300-test suite reported 1213
passes, one failure and 86 platform skips. macOS CI and all 1300 local tests passed.

An isolated local rerun of `node --test --test-name-pattern='Codex time cap stops a live unit' tests/run.test.mjs`
also passed (7114 ms). The launcher and its tests were unchanged in this PR.

Investigate the process-exit observation: `waitExit` polls `pidAlive` up to 300 times with 50 ms sleeps, then
probes it again for its assertion. The observed subtest duration was below that full wait. This may be an
intermittent liveness observation or PID reuse race; the CI output alone does not establish the cause.
Reproduce it with controlled probes or a process fixture and preserve the assertion that no live descendant
survives the time cap. Validate on Linux as well as macOS.

Observed again in PR #136, Linux CI run 37773335332, job 113298067383, inside
`tests/chain-isolation.test.mjs`: the ordinary `Codex launcher: actual thread id, same
environment/checkout/caps, ack order, and token-only unit-end` test failed at the same `waitExit`
assertion (`tests/run.test.mjs:880`, called from line 884) after 1097.62484 ms. This occurrence
does not exercise the time cap, so include normal monitor exit in the investigation. The launcher
and exit observation were unchanged by the citation-support PR.

## Investigation and decision

Agent decision (2026-10-09, yolo): fix the shared `pidAlive` observation and retain the independent
exit assertion and its existing polling budget. Why: controlled probes reproduce the exact early
`unit monitor exits with its child` failure without PID reuse or a surviving process. Alternatives:
lengthen the wait, remove the second probe, or change launcher cleanup; none addresses the demonstrated
false liveness result.

The reproduced sequence is: `kill(pid, 0)` succeeds and `ps` reports a zombie, so `waitExit` leaves its
loop. Its assertion's signal-zero probe still succeeds; the process is then reaped before `ps`, which
returns status 1 with no row. The old unconditional fallback reports alive. Both normal completion and
the time cap can traverse this sequence. The fix repeats signal zero after failed `ps` and returns dead
only for `ESRCH`; failed/missing `ps` and `EPERM` still count as alive. No liveness result is cached.
The historical CI logs do not contain individual probe results, so they cannot establish that exact
interleaving or rule out PID reuse in those runs.

The named `BF-MUZGL5UNO17J` regression exercises that interleaving through the unchanged two-observation
`waitExit` logic. Before the production fix it fails with `true !== false` on native macOS and Linux
(Node 22, Debian container); after it, both pass. Live-process and permission-denied failure cases stay
conservative. The time-cap fixture now records receipt of SIGTERM from its ignoring descendant and
keeps the inherited output pipe open to exercise SIGKILL escalation. Both monitor and provider must
exit, as must the descendant, and the next action must still report `budget: agent time limit`.

Validation: `node --test tests/run.test.mjs` exited 0 with 64/64 passing on macOS and on Linux
(Node 22, Debian container). `npm test` exited 0 on macOS with 1,352 passing, no failures or skips,
including the chain-isolation rerun. Linux and macOS CI also gate this pull request's merge.
