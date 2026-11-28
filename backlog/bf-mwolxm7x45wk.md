---
id: BF-MWOLXM7X45WK
title: "Morse: a release accepts the predecessor's own lock re-taken at a new pid after a resume"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A pending transfer survives the predecessor's resume. With a ticket requested while the worktree's lock was `orbit:session=pred-session@999999` (`expected`), and the lock then re-taken by the same session at another pid (`orbit:session=pred-session@111`, as the claim hook re-locks on a resume), `releaseTransfer` (lib/morse/transfer.mjs:188) moves the lock to `orbit:transfer=<ticket>` and the ticket to `assigned`, with its `expected` now the lock it moved from; `acknowledgeTransfer` then gives the successor the worktree. An abort of such a ticket after the move (`abortTransfer`, :261) and a failure after the move (`restore`, :210-214) put back `orbit:session=pred-session@111`, the lock the session holds now, not the one at request time. The case 'a release accepts the predecessor's own lock at another pid' in tests/morse-transfer.test.mjs holds it and fails on the code before the fix, where the release aborts with 'the worktree's lock changed (orbit:session=pred-session@111) since the transfer was requested'."
    check:
      command: "grep -q \"a release accepts the predecessor's own lock at another pid\" tests/morse-transfer.test.mjs && node --test tests/morse-transfer.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "Every other lock change still aborts, the lock left as it is: another session's lock (`orbit:session=other-session@111`), a launch reservation (`orbit:launch=<ms>`), a foreign lock, and an unlocked worktree each make the release record `aborted` with 'the worktree's lock changed (<lock>)' and leave that lock unchanged; the lock compare stays inside the transition lock, so a lock that changes again between the read and the move aborts too. The existing case 'a live writer, a failed check or a changed lock leaves the transfer pending or aborted, never overlapping' keeps its changed-lock abort with another session's id in place of `pred-session@111`, and tests/morse-rehearsal.test.mjs passes every leg (abort-mid-release included)."
    check:
      command: "grep -q 'other-session@111' tests/morse-transfer.test.mjs && node --test tests/morse-transfer.test.mjs tests/morse-rehearsal.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    text: "docs/MORSE.md's 'Transfers' paragraph that begins 'A failed read, a live writer, a lock that changed' says that a lock the same session re-took at another pid (a resumed Claude session) is not a change: the release moves the lock from the one the session holds now and the ticket records it; any other change aborts. changelog.d/bf-mwolxm7x45wk.md says what the next `orbit update` changes: attaching to or resuming a session asked to release no longer aborts its transfer."
    check:
      command: "grep -q 'same session at another pid' docs/MORSE.md && test -f changelog.d/bf-mwolxm7x45wk.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/transfer.mjs }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: plugin/hooks/worktree-claim.mjs }
    - { kind: path, ref: lib/morse/contracts.mjs }
    - { kind: path, ref: lib/morse/probe.mjs }
    - { kind: path, ref: tests/morse-transfer.test.mjs }
    - { kind: path, ref: tests/morse-rehearsal.test.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "releaseTransfer's lock move: from the ticket's expected lock, or from a lock naming the same session at another pid (recorded as the ticket's new expected lock); any other lock aborts as before", ac: [AC1, AC2] }
    - { kind: doc, ref: "docs/MORSE.md, 'Transfers'; changelog.d/bf-mwolxm7x45wk.md", ac: [AC3] }
  effects:
    writes: ["lib/morse/transfer.mjs", "tests/morse-transfer.test.mjs", "docs/MORSE.md", "changelog.d/bf-mwolxm7x45wk.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a2053b-ada2-74b3-a3b1-eb76c48431df, usage: { input: 68196, cache_read: 950656, output: 6790 }, context_pct: 32.3 }
---

An operator who asks a Claude session to hand its worktree over, and then attaches to that session to tell it to
release, loses the ticket: the attach resumes the session, its claim hook re-locks the worktree at the new Claude
process's pid, and the release then aborts because the lock string changed. The lock still names the same session. The
abort is safe, but it means the obvious way to get a background session to release cannot work. Found on EN-MWK1WQUCI4XH's
real transfer (its '## Evidence').

## What was seen

2026-11-20, Claude Code 2.1.311, installed Orbit 2026.11.20-1. The worktree of a background session
(`morse:claude:2d8c2b14-5ea7-432d-8ed9-71993a502d3e`) was locked `orbit:session=2d8c2b14-...@50975`. The operator
requested a transfer: ticket `tr-89c3fc38-7504-4c98-90b8-20f69a2b5deb`, journal seq 3288 (05:45:37Z), `expected:
"orbit:session=2d8c2b14-5ea7-432d-8ed9-71993a502d3e@50975"`. The operator attached to the session (`claude attach`),
which resumed it as Claude process 14370; SessionStart re-enrolled it (seq 3292, 05:46:24Z) and the claim hook re-locked
the worktree `orbit:session=2d8c2b14-...@14370`. Once the session could authenticate (BF-MWOLXJ02K6PY), its release
passed the writer check and was aborted at the lock: seq 3365 (06:23:03Z), state `aborted`, "the worktree's lock
changed (orbit:session=2d8c2b14-5ea7-432d-8ed9-71993a502d3e@14370) since the transfer was requested". A second ticket,
requested after the resume (tr-658997ac-..., seq 3370, `expected` `...@14370`), completed.

## What is wrong

Confirmed in the code on origin/main (0917fc27):

- `requestTransfer` records the lock string as it is at request time, pid included: `expected: tree.locked`
  (lib/morse/transfer.mjs:172).
- On a resume the claim hook re-locks: at SessionStart it claims the worktree it starts in when `standing` says the lock
  is its own (plugin/hooks/worktree-claim.mjs:41-44), and `standing` says so whenever the lock names this session,
  whatever its pid (`o.id === session`, plugin/lib/worktree-owner.mjs:99-104); `claim` then locks
  `orbit:session=<id>@<the new Claude pid>` (:175-190). The pid suffix is the Claude process (`claudePid`, :67-73), so it
  changes on every resume. `owner` (:81-95) parses the lock into `{ kind: 'session', id, pid }`.
- `releaseTransfer` moves the lock with `compareAndLock(tree, t.expected, held)` (lib/morse/transfer.mjs:206), an exact
  string compare inside the transition lock (plugin/lib/worktree-owner.mjs:145-156), and on false aborts the ticket (:207).
  `restore` (:210-214) and `abortTransfer` (:266-268) put back `t.expected` as recorded at request time.
- The existing case 'a live writer, a failed check or a changed lock leaves the transfer pending or aborted, never
  overlapping' (tests/morse-transfer.test.mjs:228-246) re-locks the worktree `orbit:session=pred-session@111`, the same
  session at another pid, and asserts the abort: the test pins the behaviour this task changes.

## Root-cause hypothesis

The release treats the pid in a session lock as part of who owns the worktree, while every other reader of the lock
(`standing`, `claim`, `requestTransfer`'s own predecessor lookup by `o.id`, :161-164) treats it as which process of that
session holds it. Confirming evidence: on the code before the fix, AC1's case (request at `pred-session@999999`, re-lock
at `pred-session@111`, release) records `aborted` with 'the worktree's lock changed'. Refuting evidence would be a
release that passes there.

## The rule

In `releaseTransfer`, after the writer check and the first snapshot, read the worktree's lock (as :202 does):

1. It is `t.expected`, or already this ticket's: as today.
2. It is a session lock (`owner(tree).kind === 'session'`) whose `id` equals the `id` of `owner` parsed from
   `t.expected`, at another pid or with none: record the ticket, still `pausing`, with `expected` set to that lock (the
   ticket's own compare, `record(..., 'pausing')`, guards it), then `compareAndLock(tree, <that lock>, held)`. From here
   `restore`, the later records and `abortTransfer` use the new `expected`, so the lock goes back to the one the session
   holds now.
3. Anything else, or a lock that changes again before the move (the compare inside the transition fails): abort, as
   today, leaving the lock as it is.

Agent decision (2026-11-20, yolo): the release accepts a lock that names the same session at another pid, and records it as the ticket's expected lock, rather than the claim hook leaving a pending ticket's lock alone. Why: the lock's id is who owns the worktree and every other reader already reads it so; the releasing credential authenticates as the ticket's predecessor (`t.predecessor === me.id`, :192), which is that session, whichever incarnation; and recording the lock it moved from keeps abort and restore exact. Alternatives: the claim hook skips a worktree with a pending transfer (rejected: the hook reads no Morse state today, so every SessionStart would read the journal, and the lock it leaves names a dead pid, which `standing` treats as claimable by any other session, so the worktree would be open during the transfer it is meant to protect); record `expected` without its pid at request time (rejected: abort and restore must put back an exact lock string, and the ticket's `expected lock` is part of its contract, lib/morse/contracts.mjs); accept any live session's lock (rejected: that is the change the abort exists to catch).

## How

Follow templates/kinds/bugfix.md: write AC1's case first and run it on the parent commit.

1. Reproduce. In tests/morse-transfer.test.mjs, with the existing `fixture` (lines 28-43, locked
   `orbit:session=pred-session@999999`): request, re-lock `orbit:session=pred-session@111` with `git worktree unlock` and
   `lock --reason` as :241-242 do, then release with `writers: quiet`. On the parent commit it aborts; record the command
   and output in this file.
2. Put the rule in `releaseTransfer`. Parse both locks with `owner` from plugin/lib/worktree-owner.mjs; do not write a
   second parser.
3. Change the existing changed-lock case (:241-245) to lock `orbit:session=other-session@111` and keep its assertions;
   add AC2's other locks (a launch reservation, a foreign reason, unlocked) as rows of one table case.
4. AC1's restore and abort legs: a `snapshot` that throws on its second call after the move (as :260-266 do) puts back
   `pred-session@111`; an `abortTransfer` of an `assigned` ticket that moved from `pred-session@111` restores it.
5. docs/MORSE.md and the changelog fragment (AC3). Search for siblings and list them under Found work: `acknowledgeTransfer`
   (:251) compares the transfer lock only, which no hook can claim, so it needs no change; the rehearsal's
   abort-mid-release leg (lib/morse/probe.mjs) must keep passing.

## Tests that prove it

- tests/morse-transfer.test.mjs, 'a release accepts the predecessor's own lock at another pid': the re-locked worktree
  released and acknowledged; the ticket's `expected` is `orbit:session=pred-session@111` after the release; a failure
  after the move and an abort of an assigned ticket each put back `orbit:session=pred-session@111`.
- The same file, the changed-lock case and its new rows: another session's lock, a launch reservation, a foreign lock and
  an unlocked worktree each abort with the lock unchanged.
- tests/morse-rehearsal.test.mjs: every leg passes unchanged.

## Checks

AC1 fails today (no such case; the release aborts). AC2's grep fails today: the file has no `other-session@111`. AC3
fails: docs/MORSE.md does not say 'same session at another pid' and no changelog fragment exists.

## Out of scope

- The claim hook (plugin/hooks/worktree-claim.mjs) and `standing`/`claim`: unchanged.
- The resumed session's credential: BF-MWOLXJ02K6PY.
- Codex sessions as such: the rule compares the lock's session id (`codex:<native id>` for one), so it holds for them
  with no Codex-specific change.

## Related

Found during EN-MWK1WQUCI4XH's real transfer, with BF-MWOLXJ02K6PY and BF-MWOLXMWFKEW1. No `depends_on`: BF-MWOLXMWFKEW1
also writes lib/morse/transfer.mjs (the writer reader, `writersIn`, :100-123, not `releaseTransfer`'s lock move) and
another paragraph of docs/MORSE.md's 'Transfers' (the writer-check paragraph, not this one); whichever lands second
rebases.

## Reproduction evidence (2026-11-23)

Parent: f38b66e8ce78d3a7f9ad33aced2b3722e250c037, with only the new regression test added.
Command: `node --test --test-name-pattern="a release accepts the predecessor's own lock at another pid" tests/morse-transfer.test.mjs`.
Exit 1; tests 1, pass 0, fail 1. Assertion: expected `assigned`, actual `aborted`;
reason: "the worktree's lock changed (orbit:session=pred-session@111) since the transfer was requested".

This confirms the hypothesis above: releaseTransfer's exact compare at lib/morse/transfer.mjs:206
still uses the request-time pid. The same session's new lock must first become the journaled
expected lock, so the transition still compares exactly and restoration uses the current incarnation.
A passing release on the parent would have refuted this hypothesis; the observed abort confirms it.

## Implementation and found work

The release now parses both locks with owner(), records the same session's current lock while
the ticket remains pausing, and uses that exact expected value for the existing compareAndLock.
The regression also covers pid-less locks, post-move snapshot failures, assigned aborts and
mid-release aborts. Other session, launch, foreign and absent locks remain rejected.

Sibling review: acknowledgeTransfer compares only this ticket's transfer lock, which claim hooks
cannot take, so it needs no change. abortTransfer already reads the ticket's recorded expected
value, so it restores the newly recorded lock without a second implementation. The probe's
abort-mid-release leg exercises this same path and remains unchanged. No additional task needed.

Agent decision (2026-11-23, yolo): keep session identity comparison in releaseTransfer and journal the exact current lock before the existing transition. Why: this follows the task's rule while preserving exact restore and race checks. Alternatives: change the claim hook to preserve the old pid (rejected: it couples SessionStart to Morse and leaves stale ownership); accept a changed lock without recording it (rejected: abort would restore the obsolete pid).

Lesson: none; the ownership invariant is captured in regression tests and the transfer documentation.

## Local verification and proposed closure

AC1: pass, grep and node --test tests/morse-transfer.test.mjs (29 tests).
AC2: pass, grep plus node --test tests/morse-transfer.test.mjs tests/morse-rehearsal.test.mjs
(33 tests, including the unchanged rehearsal's abort-mid-release leg).
AC3: pass, documentation phrase and changelog fragment checks.
Affected selection: 18 files, 317 tests passed. Backlog lint and git diff --check passed.
AC4: pending final-head ci-ok; no local full-suite run. This DONE status proposes closure
conditional on green CI and merge; suite-green remains locally unset.
