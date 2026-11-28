---
id: T-MWLSIY4OZLO2
title: "Keep Morse running across orbit update: name a live host, and stop it with a reason on a newer journal"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-18
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A host started on this code (journal version 2) that meets, on a later tick, a journal record of version 3 appended by another writer, a record type it does not know, or a version-3 checkpoint.json, no longer dies silently: `orbit morse run` exits 1, prints on stderr (host.log for a background host) one line naming the newer version and saying `Orbit was updated; restart Morse with orbit morse start`, leaves journal.jsonl byte for byte as it found it, and writes `<main checkout>/.orbit/morse/host-exit.json` atomically with its generation, pid, process identity, time, `code: version` and that reason. tests/morse-host.test.mjs holds it as a named case on the real host (the `host` helper in 'the host records stopped on hang-up and after --once', line 146): the case fails on the code before the fix, where the stop in the finally block throws the same version error and nothing is written."
    check:
      command: "node --test tests/morse-host.test.mjs && grep -q 'host-exit.json' tests/morse-host.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "When the journal says generation G is running, G's process is gone, and host-exit.json names generation G (and its pid), every reader says why it stopped instead of calling it a host that went without stopping: hostHealth (lib/morse/process.mjs:11) returns `Stopped` with the note's reason, so `orbit morse status` and the Ops MORSE pane print it; the Ops MORSE row (ops/morse_row.mjs:43) says the host stopped for an update, not `dead: the host went without stopping`; `orbit status`'s morse: line (lib/status.mjs:154-157) names the reason and `orbit morse start`. A note naming another generation, or a pid that is still alive, changes nothing. The next `startHost` records `host.stopped` for G with the note's reason before its own `host.started`, so the journal carries the cause after a restart. tests/morse-operator.test.mjs and tests/orbit-status.test.mjs hold each as a named case."
    check:
      command: "node --test tests/morse-operator.test.mjs tests/orbit-status.test.mjs && grep -q 'host-exit' tests/morse-operator.test.mjs && grep -q 'host-exit' tests/orbit-status.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: regression-test
    text: "With a registered project whose Morse host is running (the journal says running and its recorded process is alive), `orbit update --check` prints a `warn morse` step naming the project, generation and pid: `would update under the Morse host (generation G, pid P): restart it after the update (orbit morse stop, then orbit morse start)`. The real update's existing restart warning (lib/status.mjs:195) names a host whose recorded process is alive even when its heartbeat is stale or it recorded none (a host started from a version that journaled no heartbeat), not only one hostLive calls live. Neither changes the journal, and neither stops or starts the host. tests/update.test.mjs holds both as named cases beside 'update reports a stale Morse host and lapsed qualifications' (line 88)."
    check:
      command: "node --test tests/update.test.mjs && grep -q 'would update under the Morse host' lib/status.mjs && grep -q 'would update under the Morse host' tests/update.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC4
    done: true
    covers: regression-test
    text: "`orbit morse status --details` for a running generation that recorded no `host.heartbeat` (its beat is its start, lib/morse/store.mjs:91) says `it recorded no heartbeat since it started at <start>`, not `its last heartbeat <start> is stale`; and when its process is gone it says so, rather than `its process is gone or its last heartbeat ... is stale` (ops/morse.mjs:114). A named case in tests/morse-claude.test.mjs (the dead-host status cases, line 174) or tests/morse-operator.test.mjs."
    check:
      command: "node --test tests/morse-claude.test.mjs tests/morse-operator.test.mjs && grep -q 'recorded no heartbeat' ops/morse.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC5
    done: true
    text: "docs/MORSE.md says, in 'Broker and state', what host-exit.json is (written by a host that stops on a journal or checkpoint newer than it reads, read by every host-state reader, folded into the journal by the next start), and in 'Turning it on', beside the existing `orbit update` paragraph, that `orbit update --check` names a running host and that only hosts started from this version onward leave the note. A changelog fragment, changelog.d/t-mwlsiy4ozlo2.md, says what the next `orbit update` changes."
    check:
      command: "grep -q 'host-exit.json' docs/MORSE.md && test -f changelog.d/t-mwlsiy4ozlo2.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/store.mjs }
    - { kind: path, ref: lib/morse/host.mjs }
    - { kind: path, ref: lib/morse/process.mjs }
    - { kind: path, ref: lib/morse/service.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: ops/morse_row.mjs }
    - { kind: path, ref: lib/status.mjs }
    - { kind: path, ref: ops/status.mjs }
    - { kind: path, ref: ops/update.mjs }
  outputs:
    - { kind: interface, ref: "orbit morse run's exit on a journal record or checkpoint newer than it reads: stderr line and <main checkout>/.orbit/morse/host-exit.json", ac: [AC1] }
    - { kind: interface, ref: "the host-state readers (hostHealth, the MORSE row, orbit status's morse: line, startHost's takeover) reading host-exit.json", ac: [AC2] }
    - { kind: interface, ref: "orbit update --check's and orbit update's Morse host steps", ac: [AC3] }
    - { kind: interface, ref: "orbit morse status --details' line for a host that ended without recording its stop", ac: [AC4] }
    - { kind: doc, ref: "docs/MORSE.md, 'Broker and state' and 'Turning it on'; changelog.d/t-mwlsiy4ozlo2.md", ac: [AC5] }
  effects:
    writes: ["ops/morse.mjs", "lib/morse/host.mjs", "lib/morse/store.mjs", "lib/morse/process.mjs", "lib/morse/session.mjs", "ops/menu_state.mjs", "ops/morse_row.mjs", "lib/status.mjs", "ops/status.mjs", "ops/update.mjs", "docs/MORSE.md", "changelog.d/t-mwlsiy4ozlo2.md", "tests/morse-host.test.mjs", "tests/morse-operator.test.mjs", "tests/morse-claude.test.mjs", "tests/orbit-status.test.mjs", "tests/update.test.mjs", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [cli-surface, ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f351-f9fb-74b1-99f5-2bad6781d2e5, usage: { input: 139410, cache_read: 4192000, output: 18923 }, context_pct: 57.3 }
---

## What is wrong

An `orbit update` silently killed a running Morse host, and nothing told the operator. Observed 2026-11-16 to
2026-11-18 on one project's shared journal (`<main checkout>/.orbit/morse/journal.jsonl`):

- A host was running as `node <installed copy>/ops/morse.mjs run`, started 2026-11-16T02:44Z from installed version
  2026.11.16-1. In that version `lib/morse/store.mjs:59`, `:64` and `:144` throw `MorseStateError('version', ...)` for
  any journal record whose `v` is not the single CONTRACT_VERSION (1), and the host did not record `host.stopped`
  when its loop threw.
- The operator ran `orbit update` to 2026.11.18-1 at 2026-11-18T04:54Z. There `lib/morse/store.mjs` has
  `JOURNAL_VERSION = 2` and `supportedVersion = v => v === 1 || v === 2` (lines 15-16) and writes v2 records
  (line 237).
- The journal holds v1 records until 2026-11-18T04:42:29Z, then its first v2 record, a `session.enrolled` at
  05:31:28Z written by a session on the new code. The old host's next tick read it, threw, and the process exited
  with no `host.stopped`. Questions opened at 06:04, 06:09, 06:11, 06:17, 07:03 and 07:08Z were each closed
  `by: observed` with no `question.attempted` or `question.proposed`: Morse was gone. Its last action was escalating a
  question at 2026-11-17T23:47Z.
- `orbit update --check` at the time warned `live-work` for a drain and two headless dispatches, and said nothing of
  the running Morse host.
- The journal holds no `host.heartbeat` records (that host version journaled none), so the new
  `orbit morse status --details` said `last heartbeat 2026-11-16T02:44:47Z is stale`, the start time, which misled the
  operator about when it stopped.

The same silent death still happens on today's code, the next time the journal format moves (2 to 3):

- ops/morse.mjs:199-203: the host's loop calls `load` and `tick`; any of the version throws in lib/morse/store.mjs
  (line 61 a newer line, 66 a newer record in a batch, 152 an unknown record type, 181 a newer checkpoint) ends the loop.
- ops/morse.mjs:220-229: the catch records `failed`, and the finally calls `stopHost` (lib/morse/host.mjs:78), which
  is a `transact` (lib/morse/store.mjs:231-234) and so `load`s the same journal and throws the same error. The
  finally's throw replaces the first; `main`'s catch (ops/morse.mjs:401-404) prints `orbit morse: <message>` and
  returns 1. For a background host that line goes to host.log (lib/morse/service.mjs:28-32), which no operator
  surface reads. The `uncaughtException` path (ops/morse.mjs:182-186) swallows the same failure.
- Readers then see generation G `running` with a dead pid: hostHealth says `The recorded host process has exited`
  (lib/morse/process.mjs:17), the MORSE row `dead: the host went without stopping` (ops/morse_row.mjs:43), and
  `orbit status` `host not running (it ended without recording its stop)` (lib/status.mjs:157). None says why.

What is already on main, and is not asked for again:

- BF-MWK1WI5BV220 (commit 2c23ae53): the host records `host.stopped` on `--once`, SIGHUP, SIGINT, SIGTERM, an error in
  its loop and an uncaught exception, and readers use `hostLive` (lib/morse/host.mjs:42), so a dead host is not
  waited on. It cannot record a stop when the journal itself is what it cannot read; that is this task.
- Commit 0faa07ff: the host beats once a tick (`host.heartbeat`), and host status reads that heartbeat and the
  recorded process birth.
- EN-MWK1WNFZTTPD (commit 42550b66, today): `orbit update` ends with Morse's state for each project that enables it
  (ops/update.mjs:30-38, ops/status.mjs:86-103, lib/status.mjs:186-203). After an update that moved the checkout it
  names a live host that started before the update and says to restart it (`orbit morse stop`, then
  `orbit morse start`). Two gaps remain: it needs `moved`, so `orbit update --check` names nothing; and it needs
  `hostLive`, so a host whose process is alive but whose heartbeat is stale or absent (the incident's host) is not
  named.

The hard constraint: a host binary already running cannot be fixed retroactively. The exit note and its message work
for hosts started from the version that ships this task onward. The update-side change (AC3) runs from the newly
installed code, so it also names an older host whose process is alive.

## Root-cause hypothesis

The host has one way out for a failure, and that way out writes through the store that just failed. A journal or
checkpoint newer than the host reads makes `load` throw; the stop in the finally block reloads the same journal, throws
again, and nothing is recorded anywhere a reader looks. Confirming evidence: on the code before the fix, start a host
with the `host` helper in tests/morse-host.test.mjs, append a `{"v":3,...}` record with the next seq to journal.jsonl,
and the child exits 1 with the version message on stderr, the journal unchanged, and no other file in the Morse folder
changed. Refuting evidence would be a `host.stopped` or any other record of the cause after the exit.

Confirmed on parent `b9ff9e8` with `node --test --test-name-pattern='a running host records its exit' tests/morse-host.test.mjs`.
After the version 3 append the child exited 1 and the journal bytes matched. The stderr assertion failed with
`line 3 is version 3; this Morse reads version 2` and no restart instruction. The loop's finally in
`ops/morse.mjs` calls `stopHost`, whose transaction fails at the same version check before it can emit a stop.

Version failures now write the generation's exit reason outside that transaction. Readers project the note only
after confirming the matching process has gone, and the next start journals the stop and start together. Startup
also propagates the settings read's version error, which otherwise appeared as disabled Morse before a generation
was allocated.

## How

Follow templates/kinds/bugfix.md: write the AC1 case first and run it on the parent commit.

1. In `runCommand` (ops/morse.mjs:166-230) and its `crashed` handler, tell a `MorseStateError` with `code: 'version'`
   apart from other failures. For it, do not call `stopHost` (it cannot load the journal) and do not write the journal
   at all; write the exit note with `writeAtomic` (plugin/lib/state.mjs) into the Morse folder, print the one stderr
   line, exit 1. A version error before `startHost` returns a generation (a host started from older code on a newer
   journal) prints the same line and writes no note, since it holds no generation. Keep every other failure's path as
   it is.
2. Put the note's read in one place in lib/morse (for example `hostExit(dir)` beside `hostLive`), and a pure way to
   apply it to a state copy that readers use: the journal's running generation G, a note for G whose pid is not alive
   (process identity differs or is gone), reads as stopped with the note's reason. Apply it in the readers only
   (hostHealth's callers, `orbit morse status`, ops/morse_row.mjs, ops/status.mjs `readMorse`), never inside `load` or
   `transact`.
3. In `startHost` (lib/morse/host.mjs:54-62), when it takes over a dead generation that a note names, emit
   `host.stopped` for that generation with the note's reason before `host.started`, in the same transaction, then
   remove the note.
4. In lib/status.mjs `morseStatus`/`morseUpdateSteps`, carry whether the host's recorded process is alive beside
   `live`, take a `check` flag (ops/update.mjs:36 passes it), and in check mode name any running host whose process is
   alive with the `would update under the Morse host` line. After a moved update, name a host whose process is alive,
   whatever its heartbeat, as today's line does for a live one. Keep it advice: no Morse state changes.
5. In `printStatus` (ops/morse.mjs:111-115), say `it recorded no heartbeat since it started at <start>` when the
   generation's beat is its start, and name a gone process as gone.
6. docs/MORSE.md and the changelog fragment (AC5). Search for siblings: any other reader of `state.host` that would
   still call a noted host dead (ops/morse_home.mjs `pureHealth`, line 35) goes in this change if it is the same
   one-line read, otherwise under Found work.

Agent decision (2026-11-18, yolo): `orbit update` tells the operator to restart a running Morse host (in `--check` and after the pull) and never stops or starts it itself. Why: `start`, `stop` and `run` are operator verbs (ops/morse.mjs:248, refused without a terminal by `notOperator`, ops/morse.mjs:76-81), EN-MWK1WNFZTTPD already made update's Morse report advice that changes no Morse state (docs/MORSE.md, 'Turning it on'), and a stop hands every waiting question back to the operator (lib/morse/host.mjs:84-86). Alternatives: restart an Orbit-owned background host after the pull with `stopBackground` then `startBackground` (lib/morse/service.mjs:17, 52) (rejected: update would run operator verbs unasked, including under `orbit update --automatic`, and escalate the waiting questions); stop the host before the pull (rejected: the same hand-back, and Morse stays off until the operator notices).

Agent decision (2026-11-18, yolo): a host that meets a newer journal writes a side note, host-exit.json, and appends nothing to the journal. Why: the journal it cannot read belongs to a newer format, `transact` loads it first (lib/morse/store.mjs:234) and so cannot append, and a record written past records it cannot validate could break the numbering a newer reader checks. Alternatives: append a raw `host.stopped` line with the seq taken from the last line (rejected: it writes into a journal this code cannot validate, and a newer format may change what a record holds); stderr only (rejected: a background host's stderr is host.log, which no operator surface reads).

Agent decision (2026-11-18, yolo): the reason shows where host state already shows (hostHealth, so `orbit morse status` and the MORSE pane; the MORSE row; `orbit status`), with no new FOR YOU row. Why: FOR YOU already turns every waiting question the operator's when the host is not live (lib/morse/attention.mjs:15-16), and the MORSE row is the attention mechanism for the host itself (ops/morse_row.mjs:50 marks a dead host `needs`). Alternatives: a FOR YOU `morse-attention` row for a stopped host (rejected: a new row kind in ops/for_you.mjs for one cause, beside a MORSE row that already flags it); leave it to host.log (rejected: nobody reads it unprompted).

Agent decision (2026-11-18, yolo): keep the `--details` heartbeat wording (AC4) in this task. Why: it is one line in `printStatus` and its test sits beside the status cases AC2 changes, and the total stays at 5 points. Alternatives: a separate task (rejected: a second pull request and CI run for one line on the same surface); drop it (rejected: it is what misled the operator about when the host stopped).

## Tests that prove it

- tests/morse-host.test.mjs: on the real host child (the `host` helper, line 157), append a `v: 3` record with the
  next seq: the child exits 1, its stderr has the restart line, journal.jsonl is byte for byte unchanged, and
  host-exit.json names the generation, pid and `code: version`. The same for a record of an unknown type and for a
  version-3 checkpoint.json. A plain error in the loop (the existing EPIPE case, line 151) still records
  `host.stopped` and writes no note.
- tests/morse-operator.test.mjs: hostHealth on a running journal with a dead pid and a note for that generation is
  `Stopped` with the note's reason; a note for another generation, or a live pid, is ignored; `startHost` after it
  records `host.stopped` with the reason, then `host.started`, and removes the note. The MORSE row case for the same
  journal.
- tests/orbit-status.test.mjs: the morse: line for the noted host (beside the line 444 and 474 cases).
- tests/update.test.mjs: in the `w.update` fixture (line 25 onward), `--check` with a host started by `startHost` under
  a live pid prints the `would update under the Morse host` step; a moved update names a host whose pid is alive and
  whose heartbeat is an hour old (as the 'a stale heartbeat' case in tests/morse-claude.test.mjs:174 builds one); the
  journal bytes are unchanged in both.
- tests/morse-claude.test.mjs or tests/morse-operator.test.mjs: `status --details` on a generation with no heartbeat
  says `recorded no heartbeat since it started at`.

## Checks

AC1 to AC5 fail today: no test file, lib/status.mjs, ops/morse.mjs or docs/MORSE.md contains `host-exit`,
`would update under the Morse host` or `recorded no heartbeat`, and no changelog fragment exists.

## Out of scope

- Restarting or stopping Morse from `orbit update` (the first decision above).
- Fixing a host already running from an older version: it cannot be changed after it started.
- Other Morse writers on old code after an update (an enrolled session's hook, `orbit morse ask`): they fail with
  their own error message and are not the host.
- Changing the journal format or what `supportedVersion` accepts.

## Related

BF-MWK1WI5BV220 (the host records its stop on every other exit; commit 2c23ae53). EN-MWK1WNFZTTPD (orbit status and
orbit update say what state Morse is in; commit 42550b66): this extends its update report to `--check` and to a host
alive without a fresh heartbeat. Neither must land first; both are on main.
