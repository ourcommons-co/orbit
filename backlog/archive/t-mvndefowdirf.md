---
id: T-MVNDEFOWDIRF
title: A failed waiter wake retries every 15 seconds forever, flooding the program log
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-project-map-0-1, unit: 5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "When a fired waiter's boundary launch throws the same error repeatedly, the waiter backs off (each retry interval grows, bounded) and after a named attempt cap it stops re-arming and logs one `held` (scope program, reason route) quoting the error, instead of a `health` waiter-wake-failed every 15 s without end. A named test in tests/program-boundary.test.mjs, 'a repeatedly failing waiter wake backs off and holds', drives the wake with an injected failing launch and asserts the intervals, the cap, a single hold and the bounded event count; it fails on the code before the fix."
    check:
      command: "grep -q 'a repeatedly failing waiter wake backs off and holds' tests/program-boundary.test.mjs && node --test tests/program-boundary.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A single transient wake failure still re-arms promptly and the next successful wake proceeds as today; an operator `orbit chain program wake` resets the backoff; the existing waiter tests in tests/program-boundary.test.mjs (waiters: next_wake installation, replacement, stale fire, cancellation and release) and tests/program-state.test.mjs pass unchanged."
    check:
      command: node --test tests/program-boundary.test.mjs tests/program-state.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-chain-fixes-0-1, unit: 5, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 813, cost_usd: 6.99, cycle_minutes: 45, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

`program wake --fire` (chain/program-runtime.mjs:567-590 at 7ce365f) catches a failed `boundaryProgram` launch, logs a
`health` event `waiter-wake-failed` (response retry), and re-arms the waiter at `at + 15000` whenever none is
installed. There is no cap, no backoff and no deduplication, so a deterministic failure retries every 15 s for good.

Evidence (program 2026-10-23-1): after project-map unit 3's b5bbc19 added `projectMap` to `.orbit/config.json`, the
installed Orbit's config validator refused it (`projectMap: unknown key (docs/CONFIG.md lists them)`). From
2026-10-24T18:55:22Z to 2026-10-25T05:07:15Z the waiter fired and failed 2428 times. The program log grew to 2839 lines
(about 800 KB), and `program status --json` grew to 803 KB, so a boundary's first read overflowed its tool output.
No boundary could launch in those ten hours, so #686's surface ruling and unit 2's deferred review waited on them.

Root cause: the failure path assumes a transient error. Fix: exponential backoff with a ceiling, a cap of named
attempts, then one program `held` (reason route) quoting the error, so `status` surfaces it and the operator's wake
releases it. Optionally collapse repeated identical health events.

Tests that prove it: AC1's named case beside the waiter tests in tests/program-boundary.test.mjs, with an injected launch
that throws and a controlled clock. Run it on the parent commit first: it logs one event per 15 s with no bound.

Agent decision (2026-10-25, yolo): mint at the project-map boundary from the observed flood. Why: a deterministic wake failure silently idles the program for hours and bloats every later read. Alternatives: rely on the operator noticing (rejected: nothing surfaced it for ten hours); cap only the event logging (rejected: the retries themselves are the waste).

## Cause and fix (2026-10-27, run 2026-10-27-1-chain-fixes-0-1 unit 5)

Confirmed: `wakeProgram`'s catch (chain/program-runtime.mjs, the fired branch) re-armed every failure at `at + 15000`
with no count. The new test 'a repeatedly failing waiter wake backs off and holds' failed on the parent commit
14293ef1: twenty fires, twenty retries, every interval 15000 ms. Fix: `program.json.wake_failures` (`count`,
`held_id`) is read and cleared under the wake's first lock and rewritten by a failed fired wake. Retry n waits
min(15 s · 2^(n−1), 15 min); failure 8 arms nothing, logs one program `held` (`route`) quoting the error and a health
line with response `route`. A fired wake that succeeds, or any operator `program wake`, resets the count.

Agent decision (2026-10-27, yolo): back off 15 s doubling to 15 minutes, hold at the eighth failure in a row. Why: eight matches the worktree wait's and untimed admission's recheck caps, fifteen minutes matches admission's recheck deadline, and the episode lasts about half an hour, long enough for a transient fault to clear. Alternatives: a cap on fixed 15 s retries (rejected: it holds within two minutes, so a short outage would need the operator); a time window instead of a count (rejected: it needs the failures' history, more state for the same bound).
Agent decision (2026-10-27, yolo): count every fired-wake failure in a row, whatever its message; the hold quotes the last. Why: a deterministic fault whose message carries a pid or a path would never reach a same-message cap. Alternatives: count only identical errors (rejected: that loophole); collapse identical health lines as well (rejected: the cap already bounds them at eight, and each one records its retry time).
Agent decision (2026-10-27, yolo): keep the count in program.json, not on the waiter registration or in the log. Why: a successful wake logs nothing, so the log has no reset point, and a registration the boundary installs before a failed mechanical start would reset a per-waiter count, leaving that failure to retry every 15 minutes for good. Alternatives: derive it from the health lines (rejected: no reset point); carry it on `waiter` (rejected: that reset).
