---
id: BF-MWOLXMWFKEW1
title: "Morse: a release reads the worktree's processes again before refusing, so a short-lived status-line command does not block it"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - BF-MWOLXM7X45WK
blocked_reason: null
created: 2026-11-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A process that is gone a moment later does not refuse a release. `writersIn` (lib/morse/transfer.mjs:100), given a holder reader a test can inject (its `ps` and `lsof` read, :101-119, behind an option) and an injected wait, judges a first read; when that read counts any writer it waits once, for a bounded time (two seconds by default, the wait injectable), reads and judges again, and returns the second read's writers, with the second read's helpers. With a first read holding a status-line script and a usage tool under it (both counted by `judgeWriters`, :64-82) and a second read without them, it returns no writer and the wait was called once with the bound; `releaseTransfer` then assigns the ticket. With no writer in the first read it does not wait. The case 'a writer gone on the second read does not refuse the release' in tests/morse-writer-settle.test.mjs holds it and fails on the code before the fix, where the first read's two processes are returned."
    check:
      command: "grep -q 'a writer gone on the second read does not refuse the release' tests/morse-writer-settle.test.mjs && node --test tests/morse-writer-settle.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "The recheck weakens nothing. A writer in both reads (a background command the session left running, an editor, another session's client) is counted, and the release stays pending naming it as `<pid> <name>` from the second read; a writer that appears only in the second read is counted too (the second read is judged in full, not intersected with the first); a second read that fails fails the check (`the writer check failed`). An injected `writers` function (the tests, the rehearsal, the Codex launcher) is called once, as today, with no wait. tests/morse-transfer.test.mjs, tests/morse-probe.test.mjs and tests/morse-rehearsal.test.mjs pass unchanged, the rehearsal's live-writer leg still refused. The case 'a writer still there on the second read is counted' in tests/morse-writer-settle.test.mjs holds it."
    check:
      command: "grep -q 'a writer still there on the second read is counted' tests/morse-writer-settle.test.mjs && node --test tests/morse-writer-settle.test.mjs tests/morse-transfer.test.mjs tests/morse-probe.test.mjs tests/morse-rehearsal.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    done: true
    text: "docs/MORSE.md's 'Transfers' paragraph on the writer check (the one beginning 'The release excludes the checker') says that a check that finds a holder reads the worktree's processes once more after a short wait and judges that read, so a short-lived command the client runs in the worktree, such as a status-line command, does not refuse the release or the pause probe, while a holder still there is counted. changelog.d/bf-mwolxmwfkew1.md says what the next `orbit update` changes: a release or a pause probe refused only for a short-lived process (a status-line refresh) now goes through, after up to two seconds."
    check:
      command: "grep -q 'once more after a short wait' docs/MORSE.md && test -f changelog.d/bf-mwolxmwfkew1.md"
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
    - { kind: path, ref: lib/morse/probe.mjs }
    - { kind: path, ref: lib/morse/codex-client.mjs }
    - { kind: path, ref: plugin/lib/worktree-owner.mjs }
    - { kind: path, ref: tests/morse-transfer.test.mjs }
    - { kind: path, ref: tests/morse-probe.test.mjs }
    - { kind: path, ref: tests/morse-rehearsal.test.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "writersIn: a first read with a counted writer is followed by one bounded wait and a second read, whose judgement is returned; an injected writers function is called once as before", ac: [AC1, AC2] }
    - { kind: doc, ref: "docs/MORSE.md, 'Transfers' (the writer check); changelog.d/bf-mwolxmwfkew1.md", ac: [AC3] }
  effects:
    writes: ["lib/morse/transfer.mjs", "tests/morse-writer-settle.test.mjs", "tests/fixtures/review-coverage-extra/morse-writer-settle.json", "docs/MORSE.md", "changelog.d/bf-mwolxmwfkew1.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a20587-bd87-7202-be09-9fdc533a040f, usage: { input: 76347, cache_read: 1172096, output: 8534 }, context_pct: 31.5 }
---

A Claude session's status-line command runs, with the session's working directory, every time the client refreshes its
status line. When a refresh coincides with `orbit morse transfer release`, the writer check counts the status-line
command and the tool it runs as two other writers and refuses the release. A retry a few minutes later passes. The same
check runs in the pause probe, so a probe can fail the same way. Found on EN-MWK1WQUCI4XH's real transfer (its
'## Evidence').

## What was seen

2026-11-20, Claude Code 2.1.311, installed Orbit 2026.11.20-1, ticket `tr-658997ac-1a16-410d-bae3-c26965d5b213`. The
predecessor's first release, 24 seconds after the request, left the ticket pending (journal seq 3373, 06:25:44Z): "2
other process(es) still work in the worktree (41626 bash <status-line script>, 41634 node <usage tool>): stop them, then
release again (helpers set aside: <three stdio MCP servers>, ... caffeinate -i)". The two counted processes are the
operator's status-line script, which the client's `statusLine` setting runs under `bash`, and a usage tool it runs. The same
release three and a half minutes later passed (seq 3382, 06:29:12Z, `writer_stop.others: 0`, the same four helpers set
aside), and the successor acknowledged (seq 3387).

## What is wrong

Confirmed in the code on origin/main (0917fc27):

- `writersIn` (lib/morse/transfer.mjs:100-123) reads the process table and `lsof`'s working directories once and judges
  that one read (`judgeWriters`, :64-82). `releaseTransfer` refuses on any writer it returns (:198-200), and the pause
  probe's `pauseCheck` (lib/morse/probe.mjs:95-105) records it the same way through `checkWriters` (:126-130).
- `judgeWriters` sets a process aside only when the checker's client was found, the tool call running the check is
  outside the client's process group, and the process descends from the client in the client's group (:66-78), the
  line BF-MWN4V8NY4RJP drew. In seq 3373 the client was found and its four helpers were set aside, so the status-line
  processes failed the last test: either the client starts its status-line command in a process group of its own, as it
  starts each tool call's shell, or the command was not the session's client's descendant (an attached client renders
  the status line in the operator's terminal). The pids are gone, so which one is not known; step 1 tells them apart.
  Either way the group line puts the status-line command on the writers' side, and the line is right to do so for a
  tool call's shell.
- The status-line command is short-lived: it ran to completion between the two releases. One read cannot tell it from a
  writer that stays.

## Root-cause hypothesis

The writer check judges a single instant, and a client runs short-lived commands of its own in the session's working
directory that the group rule cannot set aside. Confirming evidence: on the code before the fix, AC1's case (a first
read with the two status-line rows, a second without) returns the two rows; and on the operator's machine, `ps -o
pid=,ppid=,pgid=,args=` captured during a status-line refresh shows the status-line command outside the client's group or
under another client. Refuting evidence would be a status-line command in the client's group under the session's client,
which `judgeWriters` would already set aside (then the fault is in `judgeWriters`, and this task's fix changes).

## The rule

In `writersIn`, the real reader:

1. Read and judge, as today.
2. No writer: return.
3. Otherwise wait once, bounded (2000 ms; injectable, synchronous like `pauseCheck`'s `Atomics.wait`,
   lib/morse/probe.mjs:100, since `releaseTransfer` and `pauseCheck` are synchronous), then read and judge again, in
   full, and return that second judgement's writers and helpers. A failed second read throws, as a failed first read does.

An injected `writers` function keeps its contract and is called once (`checkWriters`, :126-130; the tests, the rehearsal
at lib/morse/probe.mjs:551-603 and the Codex launcher, lib/morse/codex-client.mjs:128). The two snapshots around the lock
move are unchanged and still follow the check.

Agent decision (2026-11-20, yolo): read again once after a bounded wait and judge the second read, rather than recognising the status-line command as a helper. Why: the status-line command is the client's to start, in whatever group and under whichever client process it chooses, and the group line BF-MWN4V8NY4RJP drew is what keeps a tool call's background command counted, so bending that line for one more kind of child would weaken it; a second full read weakens nothing, since every process in it is judged as before, and it gives any short-lived process of the client's, not only this one, time to go. Alternatives: set aside the command named by the client's `statusLine` setting (rejected: the client reads its settings from several files and scopes, a script's process title need not match the configured command, and Orbit would have to follow the client's settings format, the reason BF-MWN4V8NY4RJP rejected reading the MCP configuration); count only processes present in both reads (rejected: a writer started during the wait would be missed); retry several times or for longer (rejected: a refresh is short, a refusal names what blocked it and the session releases again by hand, so a longer wait only delays a refusal that is real).

## How

Follow templates/kinds/bugfix.md: write AC1's case first and run it on the parent commit.

1. Reproduce and localise. tests/morse-writer-settle.test.mjs: `writersIn` with an injected holder reader returning
   process rows (`{ pid, ppid, pgid, command, cwd }`, the shape `judgeWriters` reads; the table in tests/morse-transfer.test.mjs
   `processTable`, :46-63, is the model: a client, its tool call's shell in its own group, the checker) plus a status-line
   script and a usage tool under it in a group of their own, then the same table without them; and an injected wait that
   records its argument. On the parent commit the option does not exist and the two rows are returned; record the command
   and output in this file. If the operator can, capture `ps -o pid=,ppid=,pgid=,args=` during a status-line refresh in a
   Claude session and record which of the two shapes above it is.
2. In lib/morse/transfer.mjs, split `writersIn`'s read (:101-119) into a reader it calls, put the rule above in
   `writersIn`, and keep `writersIn(worktree, { helpers })` working for its callers.
3. AC2's cases: a writer in both reads, a writer only in the second, a second read that throws, and an injected `writers`
   in `releaseTransfer` called once with no wait.
4. docs/MORSE.md and the changelog fragment (AC3); tests/fixtures/review-coverage-extra/morse-writer-settle.json maps
   every module the new test imports (lib/morse/transfer.mjs and what the release case needs: broker.mjs, grant.mjs,
   store.mjs, plugin/lib/worktree-owner.mjs, tests/helpers files) to it; run tests/review-inventory.test.mjs.
5. Search for siblings and list them under Found work: other single-instant process checks over a worktree (the hold
   scan, ops/agent_holds.mjs; clean-up's recheck, ops/agents.zsh) answer other questions and are not this task's.

## Tests that prove it

- tests/morse-writer-settle.test.mjs, 'a writer gone on the second read does not refuse the release': the two reads
  above: `writersIn` returns `[]`, the wait was called once with 2000; a first read with no writer: no wait; a
  `releaseTransfer` whose real reader is replaced by the injected one assigns the ticket.
- The same file, 'a writer still there on the second read is counted': a background shell in both reads; a writer only
  in the second; a second read that throws (`the writer check failed`); an injected `writers` called once.
- tests/morse-transfer.test.mjs, tests/morse-probe.test.mjs and tests/morse-rehearsal.test.mjs, unchanged.

## Checks

AC1 and AC2 fail today: tests/morse-writer-settle.test.mjs does not exist. AC3 fails: docs/MORSE.md does not say 'once
more after a short wait' and no changelog fragment exists.

## Out of scope

- `judgeWriters`'s group rule, unless step 1 refutes the hypothesis (then say so here and change the fix, not the scope).
- The client's status-line setting, and any list of commands to set aside.
- The transfer's lock check after a resume (BF-MWOLXM7X45WK) and the resumed session's credential (BF-MWOLXJ02K6PY).

## Related

Found during EN-MWK1WQUCI4XH's real transfer, with BF-MWOLXJ02K6PY and BF-MWOLXM7X45WK. Follows BF-MWN4V8NY4RJP (DONE),
which set aside the client's own helpers. It needs none of BF-MWOLXM7X45WK's behaviour: that task also writes
lib/morse/transfer.mjs (`releaseTransfer`'s lock move, :202-208, not the writer reader) and another paragraph of
docs/MORSE.md's 'Transfers', and this task's tests are in a file of their own.

Sequenced in EN-MWRSKKN0XYKY (2026-11-22): depends on BF-MWOLXM7X45WK for ordering only (both write lib/morse/transfer.mjs and neighbouring paragraphs of docs/MORSE.md's 'Transfers'; this task's AC2 runs tests/morse-transfer.test.mjs, which that task edits). It needs none of that task's behaviour. The lib/morse/transfer.mjs lines cited above are origin/main's at 0917fc27 and will have moved once it lands: find `writersIn`, `judgeWriters` and `checkWriters` by name.

## Reproduction evidence (2026-11-23)

Parent: c6a1c02dd8fdf6a22779d2d3e3171379caab1074, with only the regression test added.
Command: `node --test tests/morse-writer-settle.test.mjs`.
Exit 1: tests 1, pass 0, fail 1. Expected `[]`; actual
`[{ pid: 50, cwd: '/fixture', command: 'bash status-line' }, { pid: 51, cwd: '/fixture', command: 'node usage' }]`.
The test supplies two process snapshots through mocked ps/lsof responses; the parent reads only the first.

Hypothesis before the fix: writersIn's single read at lib/morse/transfer.mjs:100-123
cannot distinguish a transient counted process from one that remains. The observed two rows confirm
this software failure; returning no rows on the parent would refute it. The group judgment is correct
for the synthetic separate-group status-line case and is left intact. No live Claude status-line
capture is available in this unattended Codex session, so the original process ancestry remains unknown.

## Implementation and found work

The holder read is now a separable readHoldersIn function. writersIn keeps the existing
judgeWriters group rule, waits once for 2000 ms only when the first judgment finds writers,
and returns the entire second judgment, including only that read's helpers. Read errors
still fail the check. checkWriters and the two snapshots around the lock move are unchanged.
The new regression uses real transfer locks and journal state with injected reads and waits.

Found work: ops/agent_holds.mjs liveProcs reads current agent folders to establish holds;
ops/agents.zsh _wt_recheck takes a fresh hold scan immediately before cleanup. They answer
ownership and deletion-safety questions, not cooperative release readiness, and remain
outside this task. The pause probe and Codex launcher both use checkWriters already, so
no duplicate settle logic is needed. No initiative work requiring a new task was found.

Agent decision (2026-11-23, yolo): keep the wait fixed at 2000 ms with an injectable synchronous wait and holder reader in writersIn. Why: one full fresh judgment handles transient holders without weakening the process-group rule or the injected writers contract. Alternatives: intersect the two process lists (rejected: newly started writers would be missed); exempt status-line commands by name (rejected: client settings and titles vary and the group safety rule would weaken).

Design consultation: project PH6DEC12BEBAFD0185B892-S1-SHARED_BINDING_HOLDS_HELPER
applied through the shared writersIn path for release and pause; POSD-09-EXTRACT_SUBTASK_SPLIT
applied to readHoldersIn; SEAG-13B-REALISM_OVER_ISOLATION applied to real transfer locks and
journal fixtures; SDAE-22-SPECIFY_RETRY_RULES applied to one bounded read-only recheck with
explicit refusal or failure. The full queries and records are in the pull request body.

Lesson: none; the invariant is recorded in regression tests and the transfer documentation.

## Local verification and proposed closure

AC1: pass, named regression check and node --test tests/morse-writer-settle.test.mjs (8 tests).
AC2: pass, named regression check and node --test tests/morse-writer-settle.test.mjs
 tests/morse-transfer.test.mjs tests/morse-probe.test.mjs tests/morse-rehearsal.test.mjs
(48 tests, unchanged existing files and live-writer rehearsal refusal).
AC3: pass, documentation phrase and changelog existence checks.
Review inventory: pass, 25 tests; all imported repository modules are mapped to the new file.
AC4: pending final-head ci-ok; no local full-suite run. The DONE status proposes closure
conditional on green CI and merge; suite-green remains locally unset.
