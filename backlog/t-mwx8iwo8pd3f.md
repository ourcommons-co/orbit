---
id: T-MWX8IWO8PD3F
title: Take over a tab speech lock only when the kernel says its owner pid has no process
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The bug as found: `withSpeechLock` in ops/tab_status.mjs, meeting a lock folder whose `owner` file names a pid the kernel cannot be asked about (2147483648, which process.kill refuses with ERR_INVALID_ARG_TYPE) and whose folder is younger than staleMs, does not remove the folder or run fn before waitMs ends; a lock whose owner pid has really ended (ESRCH) is still taken over at once. A named test in tests/tab-status.test.mjs (or the file that covers ops/tab_status.mjs), 'a speech lock with an unqueryable owner pid is not taken over', fails on the parent and passes after the fix."
    check:
      command: "grep -rq 'a speech lock with an unqueryable owner pid is not taken over' tests && node --test --test-name-pattern='unqueryable owner pid is not taken over' $(grep -rl 'a speech lock with an unqueryable owner pid is not taken over' tests)"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/tab_status.mjs }
  outputs:
    - { kind: interface, ref: "tab_status.mjs withSpeechLock: only an ESRCH owner pid is ended", ac: [AC1] }
  effects:
    writes: [ops/tab_status.mjs]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22c89-f387-7b62-9331-a0682f9e25a1, usage: { input: 50873, cache_read: 340736, output: 2313 }, context_pct: 11.2 }
---

## Review note (2026-11-27, checked at the head after #1584)

One field changed: `complexity: small` is now ordinary, with the standard tier hint it already had. Small is
reserved for a task whose every check is one plain `node --test` of a test file, which a cheap worker can prove
offline; this task's check finds its test file by a search. Its check fails today, as it should.

`withSpeechLock` (ops/tab_status.mjs:123) removes another process's speech lock folder and takes it when
`!alive(owner.pid)`. Its local `alive` (ops/tab_status.mjs:349) returns false for any error other than EPERM, so a pid
the kernel cannot be asked about counts as ended, and two speakers can hold the lock at once. The same pattern was fixed
for worktree session locks in BF-MWX7RWSP7HPK (plugin/lib/worktree-owner.mjs `standing` and `operatorClaimIn` now use
`ended()`, ESRCH only).

## Evidence and scope

Found work from BF-MWX7RWSP7HPK's sibling search (2026-11-26):

- ops/tab_status.mjs:349 `const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };`
- ops/tab_status.mjs:123 `if ((owner && !alive(owner.pid)) || age > staleMs) { rmSync(dir, ...); continue; }`
- The owner file is written by `withSpeechLock` itself with `process.pid`, so an out-of-range pid needs a damaged or
  foreign owner file; the staleMs fallback bounds the harm. Low consequence, hence 1 point.

Out of scope: the other `alive` uses in ops/tab_status.mjs (509-570), which ask "may the shell still be running";
lib/update-gate.mjs (already ESRCH-only); lib/router/supervisor.mjs (a dead controller only holds the run, never takes
anything over); chain/headroom.mjs (counts stale records for a report).

## How

Follow the bugfix kind. Write the named test first and run it against the parent. Then judge the owner ended with an
ESRCH-only check (`ended` from plugin/lib/worktree-owner.mjs, or a local copy if the import would cross a boundary)
and leave the local `alive` for its shell-liveness callers.

## Tests that prove it

- 'a speech lock with an unqueryable owner pid is not taken over': a lock folder with `owner` `{"pid":2147483648}`, a
  fresh mtime, small waitMs; fn does not run and the folder stays.
- A really-ended owner (a spawned child that has exited) is still taken over and fn runs.

## Root-cause hypothesis and reproduction

On parent 2d9fe96867e06987124afe8b56747e1a54e867af, `node --test tests/tab-status.test.mjs`
exits 1: the unqueryable-owner regression fails at its `ran === false` assertion (actual true), while
an exited child's lock is reclaimed. Hypothesis: ops/tab_status.mjs:123 negates `alive` at line 349,
so a probe error other than EPERM is treated as proof of death. Keeping the fresh lock on an invalid
pid while reclaiming an ESRCH pid confirms this; either contrary result refutes it.

Agent decision (2026-12-01, yolo): Use a local ESRCH-only ended helper for speech takeover. Why: keeps ops independent of plugin worktree ownership and preserves shell-liveness callers. Alternatives: import the plugin helper (rejected: couples tab speech to plugin worktree ownership); change alive globally (rejected: changes out-of-scope shell-liveness semantics).

## Resolution and validation

Confirmed: the local ESRCH-only `ended` probe retains the unqueryable owner's fresh lock and
allows immediate takeover after a real child exits. The shell-liveness `alive` callers and the
age-based stale fallback are unchanged. Both tests in `tests/tab-status.test.mjs` pass after the fix.
Sibling search checked the shell-liveness callers, update-gate (already ESRCH-only), router supervisor
(holds rather than takes over), and headroom (reporting); no new in-scope found work.
Closure is proposed conditional on final-head ci-ok; AC2 remains locally unset pending CI.
