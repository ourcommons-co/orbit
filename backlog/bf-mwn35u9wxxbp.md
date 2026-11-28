---
id: BF-MWN35U9WXXBP
title: orbit drain and orbit land end cleanly when their terminal closes (SIGHUP)
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A running `orbit drain <EN-id>` loop that receives SIGHUP (its terminal tab closed) ends as it does on SIGINT and SIGTERM: it starts nothing more, writes report.json and REPORT.md with `ended_by: signal`, writes drain.json with `ended`, `ended_by: signal` and `pid: null`, and logs `end`; the runs it launched carry on. The case 'a closed terminal (SIGHUP) ends the loop with its report' in tests/drain.test.mjs sends SIGHUP to the loop the 'a signal starts no refresh' case builds (line 378) and fails on the code before the fix, where the process dies with no report."
    check:
      command: "grep -q 'a closed terminal (SIGHUP) ends the loop with its report' tests/drain.test.mjs && node --test tests/drain.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "A running `orbit land` loop that receives SIGHUP ends as it does on SIGTERM: it exits 0, deletes `refs/orbit/land-lease` on origin, and logs `end` with `ended_by: signal`. The case 'a closed terminal (SIGHUP) ends the lander, releasing the lease' in tests/land-shadow.test.mjs, beside 'a signal ends the loop, releasing the lease' (line 722), fails on the code before the fix, where the lease stays on origin until it expires."
    check:
      command: "grep -q 'a closed terminal (SIGHUP) ends the lander, releasing the lease' tests/land-shadow.test.mjs && node --test tests/land-shadow.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    done: true
    text: "docs/DRAIN.md (where it says 'Ctrl-C or SIGTERM ends the loop at once and writes the report') and docs/LAND.md (where it says a clean end by a signal deletes the lease) name SIGHUP, a closed terminal, with the other two."
    check:
      command: "grep -q 'SIGHUP' docs/DRAIN.md && grep -q 'SIGHUP' docs/LAND.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: ops/land.mjs }
    - { kind: path, ref: tests/drain.test.mjs }
    - { kind: path, ref: tests/land-shadow.test.mjs }
    - { kind: doc, ref: docs/DRAIN.md }
    - { kind: doc, ref: docs/LAND.md }
  outputs:
    - { kind: interface, ref: "orbit drain's end on SIGHUP: the report, drain.json and the end log row", ac: [AC1] }
    - { kind: interface, ref: "orbit land's end on SIGHUP: the lease released and the end log row", ac: [AC2] }
    - { kind: doc, ref: "docs/DRAIN.md and docs/LAND.md, the signals that end each loop", ac: [AC3] }
  effects:
    writes: ["ops/drain.mjs", "ops/land.mjs", "docs/DRAIN.md", "docs/LAND.md", "tests/drain.test.mjs", "tests/land-shadow.test.mjs"]
    changes: [run-log]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2054c-a832-7fd2-a504-53baf2aa0393, usage: { input: 75631, cache_read: 2578048, output: 8013 }, context_pct: 18.6 }
---

Both loops handle SIGINT and SIGTERM but not SIGHUP, so closing the terminal tab a loop runs in kills it with no report, no end record and, for the lander, the lease still held. Found by BF-MWK1WI5BV220 (the drain report of EN-MWK1WQUCI4XH, "Found work"), which fixed the same gap for the Morse host and did not mint its siblings.

## What is wrong

- ops/drain.mjs:1061-1062: `const onSignal = () => { interrupted = true; wake.abort(); }; process.on('SIGINT', onSignal); process.on('SIGTERM', onSignal);` (removed again at :1179). The loop checks `interrupted` (:1139) and leaves through the code after it, which writes report.json and REPORT.md (:1183-1184), drain.json with `ended`, `ended_by` and `pid: null` (:1190) and the `end` log row (:1191).
- ops/land.mjs:495-496 has the same two handlers (removed at :562). Its `finally` (:561-565) releases the lease (`releaseLease`, :563) and calls `end(endedBy)`, which writes the meta file with `pid: null`, `ended` and `ended_by` and logs `end` (:450).
- Neither registers SIGHUP. Node's default for SIGHUP ends the process at once, with no `finally` and none of the code after the loop. A terminal that closes sends SIGHUP to the processes it ran.
- So after a closed tab: a drain has no report for the tasks it worked, and drain.json keeps `ended: null` and the dead `pid`. Readers do not take it for a live loop (`liveLoop`, ops/drain.mjs:961, and `loopAlive`, ops/drain_view.mjs:70, both test the pid's own command line), but the operator has only attempts.jsonl and log.jsonl to say what happened until the drain is run again. A lander leaves `refs/orbit/land-lease` on origin: docs/LAND.md:89 says "After a crash it stands until it expires", and the lease lasts 10 minutes (`LEASE_TTL_MS`, ops/land.mjs:47), during which another lander is refused (ops/land.mjs:459).
- docs/DRAIN.md:434 ("Ctrl-C or SIGTERM ends the loop at once and writes the report") and docs/LAND.md:20 and :89 name no SIGHUP.

The Morse host is the model: `HOST_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP']` (ops/morse.mjs:84-85, "SIGHUP is a closed terminal tab"), registered and removed as one list (:237, :276), with its case in tests/morse-host.test.mjs:177-182.

## Root-cause hypothesis

Each loop lists its signals by hand, twice (on and off), and the list predates the closed-tab case. Confirming evidence: on the code before the fix, the drain test's loop child killed with `SIGHUP` instead of `SIGTERM` exits by the signal, `report(r)` has nothing to read, and drain.json still holds its pid; the land test's child leaves a line starting with `LEASE_REF` in `p.originRefs()`. Refuting evidence would be a report or a released lease.

## How

Follow templates/kinds/bugfix.md: write the two SIGHUP cases first and run them on the parent commit.

1. In each file, one list of the three signals, used for both `process.on` and `process.off`, so the two cannot drift.
2. Keep what a signal means: `ended_by: signal` for all three (docs/DRAIN.md:500 lists the values; a new value would change the report's contract and the refresh rule at :541-546).
3. docs/DRAIN.md and docs/LAND.md (AC3).
4. Search for siblings and list them under Found work without fixing them here: the other loops that register SIGINT and SIGTERM only are ops/dispatch_headless.mjs:509 and :536, ops/mirror_dispatch.mjs:258, lib/morse/wake.mjs:145, ops/einstein.mjs:150 and chain/claude-agent.mjs, chain/codex-agent.mjs and chain/mirror-agent.mjs. Most are monitors started detached in a session of their own, which a closing terminal does not signal; say for each whether it can be run from a terminal before proposing anything.

Agent decision (2026-11-19, yolo): this task covers `orbit drain` and `orbit land` only. Why: they are the two long-running loops an operator starts in a terminal tab and the two the found-work note names; the others are detached monitors where a closed terminal sends nothing. Alternatives: one helper for every loop in the repository (rejected: eight more files for a signal most of them never receive, and no longer a one-point change); only the drain (rejected: the lander's stale lease is the costlier of the two, it refuses the next lander for up to 10 minutes).

## Tests that prove it

- tests/drain.test.mjs: as 'a signal starts no refresh, schedule on: a signal is the restart path' (line 378) does, start the loop with a held task, wait for the launch, then `loop.child.kill('SIGHUP')`: `report(r).ended_by` is `signal`, drain.json's `pid` is null and `ended` is set, and the log's last row is `end`.
- tests/land-shadow.test.mjs: as 'a signal ends the loop, releasing the lease' (line 722), with `SIGHUP`: status 0, no origin ref starting with `LEASE_REF`, and the last `end` row says `signal`.

## Checks

AC1 to AC3 fail today: neither test file has the named cases, and docs/DRAIN.md and docs/LAND.md do not contain `SIGHUP`.

## Out of scope

- The other loops listed under step 4.
- Keeping a loop alive after its terminal closes (`nohup`, a detached start): a closed tab still ends it; this task makes that end a recorded one.

## Related

BF-MWK1WI5BV220 (DONE, commit 2c23ae53): the Morse host records its stop on SIGHUP. Independent of every other open task: no `depends_on`.

References re-read on 2026-11-22 at origin/main 1718a637, when EN-MWRSKKN0XYKY took this task as a member: BF-MWQBKRR9BC0O (commit e337460f) had moved ops/drain.mjs, docs/DRAIN.md and tests/drain.test.mjs, and the line numbers above are that commit's now. It changed neither loop's signal handling, so the defect, the criteria and the scope are as minted.

## Reproduction evidence (2026-11-23)

Before changing runtime code, `node --test --test-name-pattern='a closed terminal' tests/drain.test.mjs tests/land-shadow.test.mjs` failed both new cases on the parent runtime: each child returned status null after SIGHUP rather than status 0. The only registered signals at ops/drain.mjs:1062 and ops/land.mjs:496 are SIGINT and SIGTERM; SIGHUP therefore takes Node's default termination path, bypassing the drain report/end writes and lander's finally cleanup. This confirms the hypothesis above. A clean report or released lease on the parent would refute it.

The final parent-code regression run failed with `Unexpected end of JSON input` for the drain's empty report and status null rather than 0 for the lander. The drain's normal signal end retains status 1 while a task is pending; the fix preserves this contract. Each loop now uses one three-signal list for both registration and removal, routing SIGHUP through its existing interruption and cleanup path.

## Found work

- `ops/dispatch_headless.mjs` (Mirror and Codex app-server monitors): launched detached with ignored stdio at line 434; internal `monitor` subcommand can technically be invoked manually with a run directory, but the supported headless launch does not receive terminal closure. No follow-up proposed.
- `lib/morse/wake.mjs`: internal wake runner launches detached with ignored stdio at line 116; technically executable with a run directory, not a supported foreground terminal flow. No follow-up proposed.
- `chain/claude-agent.mjs`, `chain/codex-agent.mjs`, `chain/mirror-agent.mjs`: internal unit monitors launched by `chain/launch-agent.sh` under `nohup`, stdin /dev/null and redirected output (lines 279–283). They can technically be invoked with internal unit arguments from a terminal, but supported BATCH launches ignore terminal SIGHUP. No follow-up proposed.
- `ops/mirror_dispatch.mjs`: runs the initial exec turn in the foreground before opening the interactive view; its SIGINT/SIGTERM-only handlers at line 258 can receive terminal closure. Potential follow-up: verify exec cancellation and record finalisation on SIGHUP. Outside this initiative's two-loop scope; recorded without minting.
- `ops/einstein.mjs`: `orbit einstein run` can run in a terminal as well as from a scheduler; its SIGINT/SIGTERM-only cancellation listeners at line 150 can receive terminal closure. Potential follow-up: verify provider-group cancellation and ledger/live-record finalisation on SIGHUP. Outside this initiative's two-loop scope; recorded without minting.

Lesson: none; the violated shutdown invariant is captured by the regression tests.
