---
id: BF-MVRETG4R1I98
title: "Count only active Claude Code sessions in headroom: skip the daemon's spare and long-idle records"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a registry holding a live record marked `spare: true` (Claude Code's pre-warmed spare, never a conversation), `readSessions` in chain/headroom.mjs does not count it in `count` and reports it in a new `spare` field. A named test in tests/headroom.test.mjs, 'sessions: the daemon spare is not a session', builds the record from the observed shape (`kind: \"bg\"`, `spare: true`, `status: \"idle\"`) and fails on the code before the fix."
    check:
      command: "grep -q 'sessions: the daemon spare is not a session' tests/headroom.test.mjs && node --test tests/headroom.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A live record whose `status` is `idle` and whose `statusUpdatedAt` is older than `chain.headroom.sessionsIdleMinutes` (default 10) is reported in a new `idle` field and not counted in `count`; a record with `status: \"busy\"`, with no `status`, or with a malformed or future `statusUpdatedAt` is counted, so an unknown never lowers the count. `DEFAULT_THRESHOLDS` gains `sessionsIdleMinutes: 10`, docs/CONFIG.md's `chain.headroom` row names it, and the named test 'sessions: a long-idle record is reported, not counted; unknown status counts' in tests/headroom.test.mjs covers busy, idle-recent, idle-old, missing status and a bad timestamp with an injected clock."
    check:
      command: "grep -q 'sessions: a long-idle record is reported, not counted; unknown status counts' tests/headroom.test.mjs && grep -q 'sessionsIdleMinutes' docs/CONFIG.md && node --test tests/headroom.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: regression-test
    text: "`headroom-sessions` still holds a second lane at `sessionsHoldCount` (five) active sessions and never the first, as tests/headroom.test.mjs's 'headroom-sessions: five live Claude sessions hold a second lane, never the first; unknown holds nothing' asserts; `orbit chain headroom --json` and the Ops PROGRAMS pane show `count` with the `idle` and `spare` figures beside it, and docs/PROGRAM.md section 6 and docs/BATCH.md say the hold counts active sessions, naming the spare and idle exclusions. batches/PROGRAM-GRANT.md is unchanged."
    check:
      command: "grep -q 'spare' docs/PROGRAM.md && grep -q 'sessionsIdleMinutes' docs/BATCH.md && grep -q 'five or more Claude Code sessions are live' batches/PROGRAM-GRANT.md && node --test tests/headroom.test.mjs tests/program-boundary.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Program admission holds a second lane while five or more Claude Code sessions are live (`headroom-sessions`,
chain/headroom.mjs:350, `sessionsHoldCount` 5). `readSessions` (chain/headroom.mjs:167-182) counts every record in
`~/.claude/sessions/<pid>.json` whose pid is alive. Two kinds of record send no requests and still count:

- **The daemon's spare.** On 2026-10-28 the registry held `19902.json` with `kind: "bg"`, `spare: true`,
  `status: "idle"`, registered at 00:31:48Z, when the operator opened the agent view. It is a process Claude Code keeps
  warm for the next new session, never a conversation, and it counted as a live session.
- **Long-idle tabs.** Every record carries `status` (`busy` or `idle`) and `statusUpdatedAt`. A tab waiting for the
  operator sends nothing, yet counts the same as a running agent.

The hold exists for the 429 knee: one reporter's Max account saw 429s in 0-0.6% of session-minutes at one to four
concurrent sessions, 2.2% at five and 14% at six or more (docs/research/program-report-resource-limits.md, "Two
throttles"; EN-MVI04POXB495). That is a rate effect of concurrent requests, so an idle tab and a spare do not move
it. On 2026-10-28, with program 2026-10-27-1 about to start two-lane stages, the count read 6 to 7: the program's own
supervisor and unit agent, the planning tab, the design-map session and its distill loop's `claude -p` turns, and
the spare. With the planning tab open and the spare counted, the second lane would be held.

Root-cause hypothesis: the count reads liveness only; the registry's `spare` and `status` fields, which already
distinguish these records, are never read. Confirm by the AC1 and AC2 tests failing on the parent commit.

Fix: in `readSessions`, skip `spare: true` (reported as `spare`), and report a record whose `status` is `idle` for
longer than `sessionsIdleMinutes` as `idle` rather than counting it. An idle tab that wakes counts again at the next
reading, which `next` takes at every boundary. Keep the conservative direction: missing or malformed fields count.
The threshold stays five and the grant text stays as it is; whether to raise the threshold is the operator's call,
separately.

Not in scope: changing `sessionsHoldCount`, counting Codex sessions, reading the account's live 429 rate.

## Tests that prove it

- tests/headroom.test.mjs, beside "sessions: Claude Code's per-process registry, counting only records whose pid is
  alive; unreadable is unknown, never zero": the AC1 spare record and the AC2 table (busy; idle for 2 minutes; idle
  for 30 minutes; no status; `statusUpdatedAt` not a number; `statusUpdatedAt` in the future), each with an injected
  `now`, asserting `count`, `idle` and `spare`.
- The existing hold test still passes unchanged (AC3): five active sessions hold a second lane, never the first.

Agent decision (2026-10-28, yolo): mint the session-count fix as a backlog task for a later program rather than change admission inside program 2026-10-27-1. Why: the operator asked how the cap of five was chosen and was offered three ways to free the second lane; the recommended one, counting only active sessions, is a runtime change to admission, which a running program must not take mid-run (agent mints are never admitted mid-program). Alternatives: raise `sessionsHoldCount` to 6 in .orbit/config.json now (rejected: the grant text says five, so that is the operator's call, and 6 sits at the 14% band with two lanes running); close the operator's tabs instead (rejected: as the fix it works for this program, as the operator was told, but leaves the miscount for every later one).

Agent decision (2026-10-28, yolo): record the origin as `{ by: operator }`, with the program mint slot named here (program 2026-10-27-1, slot 14, reserved by its planning session from the operator's question "how did we end up arriving at 5 cap anyway?"). Why: the origin grammar (ops/backlog_cli.mjs `originErrors`) has no form for a mint by a program's own planning session, an agent origin needs a run and unit, and the question was the operator's. Alternatives: attribute it to an ops-fixes run and unit (rejected: false provenance); extend the origin grammar in this pull request (rejected: a runtime change to the backlog CLI, outside a backlog-only landing). 

## Cause (confirmed)

Reproduced on the parent commit (ac20397) with the two new tests, `node --test tests/headroom.test.mjs`: 'sessions:
the daemon spare is not a session' failed with `count` 2, expected 1 (the `kind: "bg"`, `spare: true`,
`status: "idle"` record counted), and the AC2 table failed with `idle` and `spare` undefined and the 30-minute idle
record counted. `readSessions` (chain/headroom.mjs) branched on `alive(record.pid)` alone and never read `spare`,
`status` or `statusUpdatedAt`, so the hypothesis held. The fix reads them: a live `spare: true` record goes to
`spare`, a live `status: "idle"` record whose numeric `statusUpdatedAt` is in the past and older than
`sessionsIdleMinutes` goes to `idle`, and everything else counts, so an unknown never lowers the count.
`machineReaders` passes the project's `chain.headroom.sessionsIdleMinutes` and its own `now`. A live reading on
2026-10-28 read `sessions 4 (2 idle)` where the old count read 6.

Sibling: plugin/lib/config.mjs's `chain.headroom` allow-list never had `sessionsHoldCount`, so the override
docs/CONFIG.md advertises was refused as unknown; it would have refused `sessionsIdleMinutes` too. Both are in the
list now, as whole numbers from 1.

Agent decision (2026-10-28, yolo): the compact headroom line (the Ops PROGRAMS pane) shows the sessions count with its exclusions, `sessions 4 (2 idle, 1 spare)`, instead of `sessions ok`. Why: AC3 asks the pane to show the count with the idle and spare figures beside it, and the pane passes no occupancy, so the hold never shows there and the count is the only thing the operator can read. Alternatives: keep `sessions ok` and show the figures only on a warn (rejected: the pane never warns on sessions, so the figures would never show); show them in the full line only (rejected: misses the pane the criterion names).

Agent decision (2026-10-28, yolo): add `sessionsHoldCount` to the config loader's `chain.headroom` allow-list in this pull request rather than mint it as found work. Why: the line has to change for `sessionsIdleMinutes` anyway, and the fix is one word with a test on the same row. Alternatives: mint a separate bugfix (rejected: a whole dispatch and CI run for one word on a line this change rewrites); leave it (rejected: docs/CONFIG.md names an override the loader refuses).
