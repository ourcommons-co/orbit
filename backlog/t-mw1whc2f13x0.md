---
id: T-MW1WHC2F13X0
title: "Router S9: a verified handoff must fence the predecessor's lease, and ROUTER must state recovery's applicability conditions"
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "After a verified `handoff` (lib/router/recovery.mjs), the successor's lease writes and the predecessor's own lease is fenced (`DispatchController.write` in lib/router/dispatch-keys.mjs returns 'fenced' for the token it held at handoff), so exactly one writer holds the worktree. The T19 case asserts the handing-off writer's token, not only an older one; it fails on the current code."
    check: { command: "node --test tests/router-recovery.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "docs/ROUTER.md's 'Bounded recovery' states the design baseline's five applicability conditions or links them, and the whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 0.930669, session: f2f0fbcd-129d-4227-adbc-dc29454ad7cc, usage: { input: 18, cache_creation: 70678, cache_read: 749165, output: 10767 }, context_pct: 10.1 }
---

Found by a trial review in D5 (docs/research/router-d5-protocol.md), on the code as merged in #1046, and confirmed by
reading it. `handoff` copies the caller's `lease` into `successor.lease` unchanged and never touches the controller,
and `DispatchController.write` accepts any token equal to the newest. So after a transfer the predecessor and the
successor hold one valid token, and both write. The T19 test hides this: it takes two leases, hands off the second,
and checks that the *older* one is fenced, which was already true before the handoff.

`docs/ROUTER.md`'s "Bounded recovery" names the activation gate but not the five applicability conditions in the design
baseline ("Evaluation, acceptance and recovery"; G5 cites them as E5's), though S9's acceptance asked for them.

No harm today: recovery routing is a contract only, and nothing calls `handoff`. Fix it before G5.

Tests that prove it: tests/router-recovery.test.mjs T19, asserting `write` for both tokens after the handoff.

## Cause

`handoff` (lib/router/recovery.mjs:67) returned the caller's token as `successor.lease` and had no access to the
controller, so the newest token never advanced. Reproduced on db651bc4: with T19 asserting the handing-off writer's
token, `node --test tests/router-recovery.test.mjs` gave `written` where `fenced` was expected (line 46), and both tokens
wrote after a restart. The fix takes `controller` and `worktree`, refuses a lease that is not current
(`lease-not-current`, which also covers a missing controller) and mints the successor's token only after every check
passes. The new token makes the predecessor's fail `write`, and a refused transfer leaves the writer in place.

Siblings: `git grep` finds no other copy of a lease token outside `lib/router/dispatch-keys.mjs`, and no production caller
of `handoff` or `DispatchController.lease`, so there is nothing further to change.
