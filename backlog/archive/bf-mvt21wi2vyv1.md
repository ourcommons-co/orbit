---
id: BF-MVT21WI2VYV1
title: Ops dispatch of a Claude session records no actuals when done closes the task
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`operatorSession` (plugin/lib/worktree-owner.mjs) identifies a background Claude session whose record pid sits under a retitled process. With a fixture `ps` on PATH (as tests/backlog-cli.test.mjs builds at its `bin/ps`) reporting the ancestor chain node ← zsh ← `claude bg-spare` (the pid whose record is in OPS_CLAUDE_SESSIONS) ← `claude bg-pty-host` ← `/…/claude` (the daemon, no record), it returns that record's sessionId and pid. With no ancestor holding a record it still returns null: it never borrows an outer session's identity. A named test 'operatorSession: a background session's retitled process holds the record' in tests/worktree-owner.test.mjs returns null on the parent commit and the record after the fix."
    check:
      command: "grep -q 'retitled process holds the record' tests/worktree-owner.test.mjs && node --test tests/worktree-owner.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "`backlog_cli.mjs done <id>`, run under that fixture tree with no ORBIT_DISPATCH_RUN and no CODEX_THREAD_ID, writes `actuals: { harness: claude, session: <id>, usage: … }` read from the transcript the record names, where today it writes no actuals line. A named case 'done records a background Claude session's actuals' beside the existing dispatched-actuals cases in tests/backlog-cli.test.mjs."
    check:
      command: "grep -q \"background Claude session's actuals\" tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.207301, session: 3da8934b-165a-4d6c-97ea-3791c505f4ab, usage: { input: 104, cache_creation: 136263, cache_read: 6606803, output: 39771 } }
---

Every task an Ops `task` dispatch closed from a background Claude session on 2026-10-29 archived with no
`actuals` line (BF-MV60OAWALZ9T, DO-MVR13ES5NCCV, BF-MVRMU9S32943, RS-MV7VMKP250RA, BF-MVR13ELFL3MI), while every
Codex dispatch the same hour recorded `{ model, harness: codex, session, usage }` (BF-MVRUA1UY3XNE,
BF-MVR13EYWQXTI, DO-MVRU3BQL6UMO, BF-MVSZAR3IB9RF). backlog/README.md promises both: "Ops identifies Claude
through the calling process's ancestor session record (`~/.claude/sessions/<pid>.json`)". Without the record the
routing ledger has no Claude rows for Ops dispatch, so cost and cycle comparisons between harnesses are blind.

Reproduced from a background session (kind `bg`) on 2026-10-29: the shell's ancestor chain was
`zsh ← 84609 "claude bg-spare" (sessions/84609.json present, sessionId of this session) ← 84598 "claude bg-pty-host"
(no record) ← 72928 "/opt/homebrew/…/claude" daemon (no record)`, and `operatorSession(process.env)` returned
`null`. The Codex path takes `CODEX_THREAD_ID` from the environment and never walks the tree.

Root-cause hypothesis: `operatorSession` (plugin/lib/worktree-owner.mjs:123-142) walks ancestors with
`ps -o ppid=,comm=` and reads a record only for the first ancestor whose `basename(comm) === "claude"`. A
background session retitles its processes (`claude bg-spare`, `claude bg-pty-host`), so the pid that holds the
record never matches, the walk continues to the daemon, whose comm is the plain executable path, finds no
`sessions/72928.json`, and returns null. Confirmed if the fixture chain in AC1 returns null on the parent and the
record once the match covers a retitled comm (its first word is `claude`) or once the walk prefers the first
ancestor pid that has a record at all, still stopping at the first plain `claude` ancestor so an outer session's
identity is never borrowed. Refuted if the fixture chain already returns the record on the parent.

Siblings, not in scope: `! orbit wt claim <path>` (operatorClaim, same function) fails the same way inside a
background session; `operatorSession` spawns a raw `ps` without `LC_ALL=C` (the production side of
BF-MVRU3BTRVF7N's test rule). Related: BF-MVT0K4WO5EWA (agent_holds reads, a different scan).

## Tests that prove it

- tests/worktree-owner.test.mjs: 'operatorSession: a background session's retitled process holds the record', a
  fixture `ps` on PATH that answers `-o ppid=,comm= -p <pid>` from a table of fake pids, a temporary
  OPS_CLAUDE_SESSIONS folder with one `<pid>.json`, and two chains: the retitled one above (returns the record) and
  one where only the daemon has a record for a different session (returns null). Run on the parent once: the first
  case returns null there.
- tests/backlog-cli.test.mjs: 'done records a background Claude session's actuals', the CLI as a child process in a
  scratch repository with a temporary HOME, the same fixture `ps` and session folder, and a fixture transcript
  under the Claude projects folder the record's cwd maps to; asserts the archived task's `actuals` line, and that
  a run without a record still closes the task with no actuals and the existing warning.

## Cause

Confirmed. `operatorSession` recognised a Claude ancestor only by `basename(comm) === "claude"`. A background
session's process reports a retitled comm, so the walk passed the `claude bg-spare` pid that holds the record and
went on to the daemon, whose plain executable path matched, and read the daemon's (absent) record. Evidence, from
this session (kind `bg`) on 2026-10-29: the chain `zsh ← 14743 "claude bg-spare" (sessions/14743.json, this
session's id) ← 14601 "claude bg-pty-host" ← 72928 "/opt/homebrew/…/claude"`, and `operatorSession(process.env)`
printing `null`. On the parent, the new fixture tests failed the same way: the retitled chain gave `null` and
`done` wrote no actuals. A daemon-only record also gave `{"session":"outer","pid":90004}`, so the old walk could
take an identity that was not its own. The fix (`claudeComm`, plugin/lib/worktree-owner.mjs) also counts a comm
whose first word is `claude` as a Claude process. The walk still stops at the first one, so the background
session's own record is read and the pty host and daemon above it are never consulted. After the fix the same
live probe returns `{"session":"3da8934b-…","pid":14743}`.

`operatorClaim` (`! orbit wt claim`) calls the same function, so it is fixed for background sessions too; its own
regression case was not added (out of this task's scope). Found work: BF-MVT5MPZBNU6J (the `LC_ALL=C` sibling).

Agent decision (2026-10-29, yolo): widen the first-Claude-ancestor match to a retitled comm whose first word is `claude`. Why: the smallest change, and it keeps the rule that the first Claude ancestor decides, so no outer identity is borrowed. Alternatives: return the first ancestor pid with any record, stopping at a plain `claude` (rejected: reads a file at every level and changes which process decides); match `/claude` anywhere in the comm (rejected: a folder named `claude …` in a shell's path would match).
Agent decision (2026-10-29, yolo): AC2's no-record run asserts no actuals and no warning, and the existing "session usage unavailable" warning is asserted where the record is found but its transcript is missing. Why: with no record, no session is identified, and `done` has never warned there (an operator's close by hand stays silent). Alternatives: add a new warning for an unidentified session (rejected: every close outside a session would warn, beyond a bugfix's smallest change); expect the usage warning with no record (rejected: that warning names a session, and none is known).
