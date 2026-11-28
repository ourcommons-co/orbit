---
id: BF-MWX7RWSP7HPK
title: Count a worktree session lock as ended only when the kernel says its pid has no process
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The bug as reported: `standing(tree, session)` in plugin/lib/worktree-owner.mjs, for a lock `orbit:session=<other id>@2147483648` (a pid Node's process.kill refuses with ERR_INVALID_ARG_TYPE, so no kernel answer), returns `other`, not `own`, and `claim` does not take that worktree for another session. A named test in tests/worktree-owner.test.mjs, 'an unqueryable or EPERM owner pid is not ended', covers the out-of-range pid and an EPERM pid (a live process the caller may not signal, pid 1 for a non-root user) for both standing and claim. Run against the parent once to prove the out-of-range case fails."
    check:
      command: "node --input-type=module -e \"import { standing } from './plugin/lib/worktree-owner.mjs'; process.exit(standing({ path: '/x', locked: 'orbit:session=other@2147483648' }, 'me') === 'other' ? 0 : 1)\" && grep -q 'an unqueryable or EPERM owner pid is not ended' tests/worktree-owner.test.mjs && node --test --test-name-pattern='unqueryable or EPERM owner pid' tests/worktree-owner.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "standing and claim (through standing) and the operator recovery claim (`operatorClaimIn`, `orbit wt claim`) treat a session lock's pid as ended only when `ended(pid)` holds (process.kill(pid, 0) throws ESRCH), as `releaseEnded` already does; a pid that is the caller's own Claude process, or a session id that matches, stays `own` as today; a pid that has really ended (ESRCH) stays claimable. The existing cases in tests/worktree-owner.test.mjs ('a session lock's successor ...', 'continued session in a new process ...') still pass, and the operator recovery path refuses a lock whose pid is out of range with its live-holder message."
    check:
      command: "grep -q 'operator claim refuses an unqueryable owner pid' tests/worktree-owner.test.mjs && node --test tests/worktree-owner.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: tests/worktree-owner.test.mjs }
  outputs:
    - { kind: interface, ref: "worktree-owner.mjs standing/claim: only an ESRCH pid is ended", ac: [AC1] }
    - { kind: interface, ref: "worktree-owner.mjs operatorClaimIn refuses an unproven-ended holder", ac: [AC2] }
  effects:
    writes: [plugin/lib/worktree-owner.mjs, tests/worktree-owner.test.mjs, backlog/bf-mwx7rwsp7hpk.md]
    changes: [plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: small
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.340597, session: 75335ae4-edd4-484d-845f-18ccb86623fa, usage: { input: 47, cache_creation: 79611, cache_read: 2276503, output: 12411 }, context_pct: 10.9 }
---

`standing()` and the operator recovery claim in plugin/lib/worktree-owner.mjs decide that a session lock's owner has
ended with `!alive(o.pid)`. `alive` returns false for any error other than EPERM, including a pid the kernel cannot be
asked about, so an unqueryable pid counts as ended and another session can take the worktree as its own. Use the
stricter `ended()` (ESRCH only) there, so only a proven-ended owner is claimable.

## Evidence and scope

Found work from drain EN-MWSZHBCBGL0T (`.orbit/drain/en-mwszhbcbgl0t/REPORT.md`, "Found work"). Verified on origin/main
(5f6dccb1):

- plugin/lib/worktree-owner.mjs:75 `alive(pid)`: `try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }`.
- :101 `standing()`: `o.id === session || (o.pid !== null && (o.pid === pidOf(pid) || !alive(o.pid))) ? "own" : "other"`.
- :255 `claim()` takes a session lock when `standing(...) === "own"`, so it inherits the same judgement.
- :316 `operatorClaimIn` refuses only when `alive(o.pid)`, so an unqueryable pid lets the operator recovery claim
  through without naming a live holder.
- :222 `ended(pid)` already returns true only for ESRCH, and `releaseEnded` uses it; the SessionEnd hook
  (plugin/hooks/worktree-release.mjs:30-31) guards pids above 2147483647 explicitly.
- `owner()` accepts any `[1-9]\d*` pid, so `orbit:session=x@2147483648` parses with pid 2147483648.

Reproduced: `node -e 'process.kill(2147483648, 0)'` throws `ERR_INVALID_ARG_TYPE`, and
`standing({ path: '/x', locked: 'orbit:session=abc@2147483648' }, 'zzz')` returns `own` (pid 1, EPERM, returns `other`).

Out of scope: `alive` itself stays as it is for its other callers (plugin/hooks/worktree-release.mjs,
lib/morse/host.mjs, lib/morse/transfer.mjs), whose question is "may still be running", not "has ended". List any
sibling that uses `!alive` to mean "ended" as found work.

## How and tests that prove it

Follow the bugfix kind. Write the named tests first in tests/worktree-owner.test.mjs using in-memory tree records
(`{ path, locked }`) for standing, and the existing git-worktree fixtures there for claim and the operator recovery
path: an out-of-range pid (2147483648), an EPERM pid (1, when not running as root; skip with a reason when root), a
really-ended pid (a spawned child that has exited) and the caller's own pid. Run them against the parent to see the
out-of-range case read `own`. Then switch the two `!alive(o.pid)` / `alive(o.pid)` judgements to `ended` / `!ended`.

## Agent decisions

Agent decision (2026-11-26, yolo): change standing and operatorClaimIn to use the existing `ended()` and leave `alive()` unchanged. Why: `ended()` already encodes "the kernel says no such process" and is what releaseEnded uses, so the fix reuses one rule; `alive()` has other callers that ask a different question. Alternatives: make `alive()` return true for every error except ESRCH (rejected: changes Morse host and transfer liveness without evidence they need it); add a pid range check to `owner()` so out-of-range locks parse as pid null (rejected: covers only the out-of-range case, not other unprovable answers, and changes what the release hook and Morse read).

## Cause

Hypothesis (stated before the fix): `standing()` (plugin/lib/worktree-owner.mjs:101) judges a session lock's owner
ended with `!alive(o.pid)`, and `operatorClaimIn` (:316) judges it live with `alive(o.pid)`. `alive` returns false for
every error other than EPERM, so a pid the kernel gives no answer for (out of range: `process.kill` throws
ERR_INVALID_ARG_TYPE before any syscall) reads as ended. Confirmed if the named tests fail on the parent with the
out-of-range lock reading `own` and the operator claim succeeding; refuted if they pass there.

Evidence: `node --test --test-name-pattern='unqueryable' tests/worktree-owner.test.mjs` on the parent (only change:
`operatorClaimIn` exported for the test) failed both tests: 'out of range: no kernel answer' (actual `own`, expected
`other`) and the operator claim (`ok` actual true, expected false). EPERM pid 1 already read `other`, as `alive`
returns true for EPERM.

Fix: both judgements use the existing `ended()` (ESRCH only), as `releaseEnded` does, so only a proven-ended owner is
claimable. `alive()` is unchanged for its other callers. After the fix tests/worktree-owner.test.mjs passes 19/19.

Found work: T-MWX8IWO8PD3F, `withSpeechLock` in ops/tab_status.mjs takes over a lock on its own local `!alive`.
