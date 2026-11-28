---
id: T-MW1F5Q4L989S
title: Answer observer pings outside its queue and skip fresh work for clients that have gone
type: EN
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "While a reconcile holds the observer's queue, a ping is answered within 100 ms, and a fresh request whose client has disconnected starts no reconcile. The test 'a ping is answered during a reconcile and a departed client costs no reconcile' in tests/backlog-state.test.mjs passes."
    check:
      command: "grep -q 'a ping is answered during a reconcile and a departed client costs no reconcile' tests/backlog-state.test.mjs && node --test --test-name-pattern 'a ping is answered during a reconcile' tests/backlog-state.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-11-04-1-dispatch-path-0-1, unit: 1, model: "claude-opus-5-5[1m]", harness: claude, reason: "operator: approved candidate A on 2026-11-04; models.prefer is claude; Claude 7d window 27% (resets 2026-11-09T18:00:00Z), Codex 7d window 90% (resets 2026-11-08T01:15:53Z)", cycle_minutes: 11, refusals: 0, intake_rejections: 0 }
---

ops/backlog_observer.mjs handles every request through one serial queue, including `ping`, and a reconcile holds that
queue for about 2.2 s. A client now treats a ping timeout as a busy observer and waits up to 10 s for a fresh reply, so
dispatch no longer fails on a short wait. Two costs remain.

- A client that gives up does not cancel: its queued fresh request still runs a full reconcile for nobody. Measured
  2026-11-04: back-to-back rounds of a no-op fetch and a fresh request succeeded 9 of 15 times, the rest failing at
  the 10 s deadline, while the same client spaced 4 s apart succeeded 12 of 12.
- Heavy load still exhausts the deadline, and dispatch refuses as it should: at load 65 fresh requests took 10 s or
  more, and at load 4 they took about 3.3 s. Removing wasted reconciles leaves more of the machine for real ones.

Check `socket.destroyed` when a queued request reaches the front, and answer `ping` from the socket handler, before
`enqueue`. The ping must still prove the process is serving requests. A running observer outlives `orbit update`, so
these take effect only when it next restarts.

Tests: tests/backlog-state.test.mjs against the real observer fixture.

Cause: the socket handler in ops/backlog_observer.mjs parsed and answered every message inside `enqueue`, and nothing
looked at the socket when a queued request reached the front. Confirmed by the regression test against a held
reconcile: on the old code the ping hits its 2 s timeout, and with only the ping moved a departed client's fresh request
still runs git against its repository. The fix answers `ping` before `enqueue` and skips a reply-only read whose socket
has gone.

Agent decision (2026-11-04, yolo): skip only reply-only reads (snapshot, status, watch, harness, plan and their watches) for a departed client; rebuild, cue, disable and invalidate still run. Why: notifyMutation gives up after 300 ms and disable after 1 s, so skipping them would drop a change the client already asked for. Alternatives: skip every queued command (rejected: loses invalidations and opt-outs behind a reconcile); skip only fresh snapshot requests (rejected: harness and plan reads also do work for nobody).
