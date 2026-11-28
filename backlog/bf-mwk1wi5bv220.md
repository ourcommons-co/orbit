---
id: BF-MWK1WI5BV220
title: "Morse: the host stops cleanly on hang-up and --once, and readers ignore a dead host"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on:
  - BF-MWK1WHVLQ2HI
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "SIGHUP, an uncaught error and `orbit morse run --once` each leave the journal's host state `stopped`. The test 'the host records stopped on hang-up and after --once' in tests/morse-host.test.mjs fails before the fix."
    check:
      command: "grep -q 'the host records stopped on hang-up and after --once' tests/morse-host.test.mjs && node --test tests/morse-host.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "The host writes a heartbeat each tick, and one `hostLive(state)` helper (pid alive and heartbeat fresh) is what the Claude hook and `orbit morse status` read: with a dead pid or a stale heartbeat the AskUserQuestion hook steps aside at once instead of waiting morse.hookWaitSeconds, and status says the host is not running. The test 'a dead host is not waited on' in tests/morse-claude.test.mjs covers both."
    check:
      command: "grep -q 'a dead host is not waited on' tests/morse-claude.test.mjs && node --test tests/morse-claude.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: lib/morse/host.mjs }
    - { kind: path, ref: lib/morse/claude.mjs }
  outputs:
    - { kind: interface, ref: "orbit morse run", ac: [AC1] }
    - { kind: interface, ref: "lib/morse/host.mjs hostLive", ac: [AC2] }
  effects:
    writes: ["ops/morse.mjs", "lib/morse/host.mjs", "lib/morse/store.mjs", "lib/morse/claude.mjs", "lib/morse/attention.mjs", "docs/MORSE.md", "tests/morse-host.test.mjs", "tests/morse-claude.test.mjs", "tests/fixtures/review-coverage-extra/morse.json"]
    changes: [cli-surface, plugin-hook]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.694373, session: 710e16f4-0b29-4e76-9ff3-90789de6eda7, usage: { input: 92, cache_creation: 134081, cache_read: 5023786, output: 30830 }, context_pct: 14.6 }
---

The host handles only SIGINT and SIGTERM (ops/morse.mjs:158) and `--once` never calls `stopHost` (ops/morse.mjs:168). A closed tab leaves the journal saying `running`; the hook (lib/morse/claude.mjs:92) and status (ops/morse.mjs:92) trust that, so every AskUserQuestion waits 45 s for a host that is gone and FOR YOU says Morse is answering.

## Root cause

Hypothesis (stated before the fix): the journal's `host.state` is the only liveness signal readers have. It turns
`running` on `host.started` and back only on `host.stopped`, which `runCommand` emits on one path alone, a SIGINT or
SIGTERM without `--once` (ops/morse.mjs:158 registers only those two; :168 skips `stopHost` under `--once`; an error
thrown inside the loop leaves through `main`'s catch with no stop). The readers (lib/morse/claude.mjs:94,
ops/morse.mjs:92, lib/morse/attention.mjs:18) trust the record and never look at the process. Confirming evidence: the
new tests fail on the parent at exactly those points; refuting evidence would have been a `host.stopped` in the journal
with the hook still waiting.

Evidence, on the parent commit 08762590:
- `node --test --test-name-pattern='records stopped' tests/morse-host.test.mjs`: fails at its first assertion, the host
  state after `orbit morse run --once` is `['running', 1]`, expected `['stopped', 1]`.
- `node --test --test-name-pattern='dead host' tests/morse-claude.test.mjs`: with a dead pid, and again with a heartbeat
  an hour old, the hook waited and returned the operator's answer that arrived during its wait (allow) instead of
  stepping aside; with the first version of the test it took the full 5 s wait (5019 ms, 5034 ms).

Fix: every exit of `orbit morse run` records the stop (a try/finally over the loop for `--once`, SIGINT, SIGTERM, SIGHUP
and a thrown error; an `uncaughtException` listener for an error no await catches), scoped to its own generation so a
superseded host leaves its successor alone. And since a host can still die without writing anything (SIGKILL, a power
loss), the host beats once per tick (`host.heartbeat` records) and `hostLive(state)` (journal running, pid alive,
heartbeat younger than two intervals and a reasoning turn) is what the hook, `orbit morse status` and FOR YOU read.
Both halves are needed: the stop record keeps the journal true, the liveness check covers the ends that cannot write it
(project map PH2DDE71BD600D34490AD5-S1-LIVENESS_VIEWS_DO_NOT_FIX_RUN_LOG).

## Agent decisions

- Agent decision (2026-11-17, yolo): `--once` records its stop without handing the waiting questions to the operator; an interruption or an error hands them back as `orbit morse stop` does. Why: one tick is a trial run, and escalating would keep the next `orbit morse run` from taking them, while FOR YOU already marks them the operator's once the host is not live. Alternatives: hand questions back after `--once` too (rejected: a second `--once` would find nothing to do); leave `--once` without a stop record (rejected: that is the bug).
- Agent decision (2026-11-17, yolo): the heartbeat is a journal record (`host.heartbeat`), fresh for two intervals plus the reasoning-turn timeout. Why: `hostLive(state)` reads the reduced state every reader already loads, and a tick can hold one five-minute turn; as with every record type added before, an Orbit older than this change refuses the unknown type, so after a rollback past it Morse's surfaces report the journal unreadable until it is folded into the checkpoint. Alternatives: a separate heartbeat file beside the journal (rejected: a second store readers must join, and the AC names `hostLive(state)`); a fixed short staleness bound (rejected: a host in a long reasoning turn would read as dead).
- Agent decision (2026-11-17, yolo): FOR YOU (lib/morse/attention.mjs) also reads `hostLive`, beyond the hook and status the AC names. Why: the task's summary names FOR YOU saying Morse is answering as part of the bug, and it is one line on the same helper. Alternatives: leave FOR YOU on the raw record (rejected: it would keep showing a dead host's decided answers as on their way); a separate task (rejected: a second PR for one line).
- Agent decision (2026-11-17, yolo): the host still exits 0 on a signal. Why: a signal is how the operator stops the host (Ctrl-C), and the existing contract returns 0 for it; the signal's name goes into the recorded reason instead. Alternatives: exit 128+signal (rejected: changes the operator's normal stop into a failure); exit 1 only on SIGHUP (rejected: no caller distinguishes it).

