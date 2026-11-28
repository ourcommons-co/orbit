---
id: BF-MWNFX5O4QDLP
title: "Morse: a start straight after a stop attaches to the exiting host and leaves no host running"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`orbit morse stop` followed at once by `orbit morse start` starts a new host. With the journal's host stopped (`stopHost`) and the launch record (host-launch.json) still naming that host's process, alive, `startBackground` (lib/morse/service.mjs) does not attach to it: it waits for that process to exit, then launches a new host, which it waits for as today, and resolves `{ attached: false, ready: true }` with the new host's pid; host-launch.json then names the new host, the injected `launch` was called once, and no 'stopped during startup' error is raised. The case 'a start straight after a stop waits for the stopped host to exit and starts a new one' in tests/morse-service.test.mjs holds it, with real child processes standing for the two hosts and the old one ended at a handshake, never a sleep. It fails on the code before the fix, where the start attaches to the exiting host and then throws."
    check:
      command: "grep -q 'a start straight after a stop waits for the stopped host to exit and starts a new one' tests/morse-service.test.mjs && node --test tests/morse-service.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "The wait is bounded and a second start still attaches. A stopped host whose process outlives the wait (the injected `now` past the bound) makes the start launch nothing, leave host-launch.json as it was, and fail with a message that names the stopped host's pid, says it is still finishing its last tick after the stop, and says to start again once it has exited; the message contains neither 'stopped during startup' nor 'Inspect host.log'. A launch record whose process is alive and which the journal does not record as a stopped host (a host still starting) is attached to as today (`attached: true`, `launch` not called), and so is a running host. The case 'a start refuses, naming the stopped host, when it outlives the wait' in tests/morse-service.test.mjs holds it, and the existing case 'background host starts empty, acknowledges readiness, duplicate start attaches and stop preserves worker records' in tests/morse-operator.test.mjs passes unchanged."
    check:
      command: "grep -q 'a start refuses, naming the stopped host, when it outlives the wait' tests/morse-service.test.mjs && node --test tests/morse-service.test.mjs tests/morse-operator.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    done: true
    covers: regression-test
    text: "Where a host does exit before it is ready, the message says which host and where its output is: a host this start launched says that it (with its pid) exited before acknowledging readiness and that its output is in host.log; a still-starting host another start launched, which this start attached to, says that host (with its pid) exited before it was ready. Both keep 'configuration and grant are saved'. The case 'a host that exits before readiness is named in the start failure' in tests/morse-service.test.mjs holds both, with an injected `launch` whose process exits without recording a host start."
    check:
      command: "grep -q 'a host that exits before readiness is named in the start failure' tests/morse-service.test.mjs && node --test tests/morse-service.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    text: "docs/MORSE.md's stop paragraph ('Stopping Morse (`orbit morse stop`) ends new decisions ...') says that a stopped host finishes its current tick before it exits, and that `orbit morse start` straight after a stop waits for the stopped host to exit, then starts a new one, or says the stopped host is still exiting; the restart instruction in 'Turning it on' (`orbit morse stop`, then `orbit morse start`) stays as it is and is now accurate. changelog.d/bf-mwnfx5o4qdlp.md says what the next `orbit update` changes: a start straight after a stop starts a new host instead of failing with 'Morse stopped during startup'."
    check:
      command: "grep -q 'waits for the stopped host to exit' docs/MORSE.md && test -f changelog.d/bf-mwnfx5o4qdlp.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/service.mjs }
    - { kind: path, ref: lib/morse/host.mjs }
    - { kind: path, ref: lib/morse/process.mjs }
    - { kind: path, ref: lib/morse/store.mjs }
    - { kind: path, ref: ops/morse.mjs }
    - { kind: path, ref: ops/morse_panel.mjs }
    - { kind: path, ref: tests/morse-operator.test.mjs }
    - { kind: path, ref: tests/helpers/owned-processes.mjs }
    - { kind: fixture, ref: tests/fixtures/review-coverage-extra/morse-operator.json }
    - { kind: doc, ref: docs/MORSE.md }
    - { kind: doc, ref: docs/research/test-reliability.md }
  outputs:
    - { kind: interface, ref: "startBackground with a launch record naming a host the journal records as stopped: a bounded wait for its process to exit, then a new host; past the bound a refusal naming it; a running or still-starting host attached to as before", ac: [AC1, AC2] }
    - { kind: interface, ref: "the failure text of orbit morse start (and the panel's Start Morse) when a host exits before it is ready", ac: [AC3] }
    - { kind: doc, ref: "docs/MORSE.md, the stop paragraph; changelog.d/bf-mwnfx5o4qdlp.md", ac: [AC4] }
  effects:
    writes: ["lib/morse/service.mjs", "tests/morse-service.test.mjs", "tests/fixtures/review-coverage-extra/morse-service.json", "docs/MORSE.md", "changelog.d/bf-mwnfx5o4qdlp.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f6a9-0b2f-7682-ba68-37ec475f61a2, usage: { input: 78532, cache_read: 2290048, output: 10804 }, context_pct: 33.7 }
---

An operator who runs `orbit morse stop` and then `orbit morse start` at once, as `orbit update` tells them to after an update (lib/status.mjs:196) and as docs/MORSE.md's 'Turning it on' says, is left with no host and a message pointing at a host.log that holds nothing. The start finds the stopped host's process still exiting, attaches to it instead of launching a new one, and reports its exit as a failed startup.

## What was seen

2026-11-19, installed Orbit 2026.11.19-2, the two commands pasted together:

```
Morse stopped; 0 question(s) returned to the operator
orbit morse: Morse stopped during startup; configuration and grant are saved. Inspect host.log and retry.
```

Afterwards `orbit status` said `morse: host not running; start it with orbit morse start`. host.log held no line from a new host and no error, and host-launch.json still carried the stopped host's record (its mtime hours old). The same `orbit morse start --stage answer` run alone about twenty minutes later printed "Morse is ready" (generation 4).

## What is wrong

Confirmed in the code on origin/main (c312d3a1):

- `stopBackground` (lib/morse/service.mjs:52-61) records the stop in the journal first (`stopHost`, lib/morse/host.mjs:81-92, `host.stopped`, which keeps the host's pid and identity and sets its state to `stopped`, lib/morse/store.mjs:95), then sends SIGTERM to the owned host (:58) and returns. It neither waits for the process to exit nor touches host-launch.json.
- The host does not exit on the signal: its handler only sets `stopping` (ops/morse.mjs:198, :205), and the loop breaks after the current tick or within the 500 ms idle pause (ops/morse.mjs:235-237). A tick in a reasoning turn runs up to `TURN_TIMEOUT_MS`, five minutes (lib/morse/reasoning.mjs:15).
- `startBackground` (lib/morse/service.mjs:17-50), under start.lock: the journal's host is stopped, so `hostHealth` reads `Stopped` (lib/morse/process.mjs:14) and the running-host attach at :24 is skipped. Then `const prior = readLaunch(dir); if (prior && prior.identity && processBirth(prior.pid) === prior.identity) return { attached: true, pid: prior.pid, ready: false };` (:25-26): the stopped host's process is still alive, so the start attaches to it, launching nothing.
- The readiness loop (:42-48) waits for `state.host.pid === receipt.pid` with health `Running`, which a stopped host never reaches, and when the process exits it throws 'Morse stopped during startup; configuration and grant are saved. Inspect host.log and retry.' (:46). Had it outlived the 15 s bound, the message would have been 'Morse has not acknowledged readiness' (:49). Neither is true: nothing was starting, and host.log has nothing about it.

The attach at :26 exists for a host that is still starting: launched by an earlier start, alive, but not yet recorded by its own `startHost` (lib/morse/host.mjs:57-66, which writes `host.started` with the process's pid and identity). That is what a second start must keep attaching to. A process the journal already records as its host, with state `stopped`, is not starting: it has stopped and is exiting.

The existing case 'background host starts empty, acknowledges readiness, duplicate start attaches and stop preserves worker records' (tests/morse-operator.test.mjs:199-208) stops and then waits for the process to end; it never starts again before the process is gone.

## Root-cause hypothesis

`startBackground` treats every live process named by host-launch.json as a host still starting, and a stop leaves that record naming a process that is still exiting. Confirming evidence: on the code before the fix, AC1's case (a stopped journal host, a launch record naming its live process) gets `launch` called zero times and the start rejects with 'Morse stopped during startup' once that process ends (or 'has not acknowledged readiness' once the injected `now` passes the bound). Refuting evidence would be a start that launches a new host while the stopped process is alive.

Reproduced on parent `b0752c35` with `node --test tests/morse-service.test.mjs` (exit 1, one test failed). With the journal stopped and the identified process held alive, the live-launch branch at lib/morse/service.mjs:26 returned an attachment before reaching the injected launcher. The fake clock exhausted the readiness loop at line 49:

```text
Error: Morse has not acknowledged readiness; inspect host.log. Start again to attach or retry after it exits.
```

The fix matches the launch pid and birth identity to the stopped journal host. The waiter releases the start lock while that process finishes, then reads the journal and launch record again under the lock. The same regression now observes the old pid gone before the one replacement launches and acknowledges readiness.

## The rule

In `startBackground`, a launch record is a **stopped host** when its pid and identity equal the journal's `host.pid` and `host.identity` and the journal's host state is not `running`. For a stopped host whose process is alive:

1. Leave start.lock, wait for that process to exit, polling `processBirth` with an injectable pause, bounded by the start's `timeout` (counted on the injected `now`).
2. Once it has exited, take start.lock again and decide afresh, as at the top: another start may have launched a host in the meantime, which this start then attaches to.
3. Past the bound, launch nothing, leave host-launch.json as it is, and fail with the stopped host's pid, that it is still finishing its last tick after the stop (up to five minutes when a reasoning turn is running), and that the operator starts again once it has exited.

Everything else is as today: a running host is attached to (:24); a live launch record the journal does not record as a stopped host is a host still starting and is attached to (:26); a dead one is replaced.

Agent decision (2026-11-19, yolo): fix this in `start`, which waits, bounded, for a host the journal records as stopped to exit and then launches a new one, and leave `stop` as it is. Why: the journal already tells a stopped host from a starting one (its pid and identity are in `host.stopped`'s record, lib/morse/store.mjs:95), so `start` can decide alone, and it covers every way a host is stopped and still exiting, not only `orbit morse stop` (the panel's Stop Morse, ops/morse_panel.mjs:215; a superseded or failed host). Alternatives: (a) `stop` waits, bounded, for the host to exit and clears host-launch.json before it returns (rejected: `stopBackground` is synchronous and called by the CLI, the panel and a test teardown; a stopped host finishes its tick first, up to a five-minute reasoning turn, so a bounded stop either holds the operator's terminal for minutes or returns with the host alive and `start` meets the same record; and clearing the record of a live process loses the identity a second stop signals it by); (c) both (rejected: once `start` waits, a wait in `stop` covers no further case and changes three callers); launch the new host at once beside the exiting one, relying on the generation fence (rejected: the fence stops the old host's results from deciding, not its in-flight reasoning turn or launch from running, so two hosts would run and spend together).

Agent decision (2026-11-19, yolo): the regression cases go in a new file, tests/morse-service.test.mjs, with its coverage map tests/fixtures/review-coverage-extra/morse-service.json, not in tests/morse-operator.test.mjs. Why: two members of EN-MWN36015LQNW (T-MWLSIY4OZLO2 and EN-MWN35T0VC0OC) write tests/morse-operator.test.mjs, and this task is outside that initiative with no `depends_on`, so a case there would conflict with whichever lands second. Alternatives: add the cases to tests/morse-operator.test.mjs and wait on those members in `depends_on` (rejected: a two-point fix held behind a drain for one shared test file); add them there with no sequencing (rejected: a rebase conflict for one side).

## How

Follow templates/kinds/bugfix.md: write AC1's case first and run it on the parent commit.

1. Reproduce. tests/morse-service.test.mjs with a fixture like tests/morse-operator.test.mjs's (`fixture`, lines 34-43: a temporary git repository and `hermeticEnv`; then `setupMorse`, as the background-host case at :199 does), whose folder is removed by `ownedProcesses` (tests/helpers/owned-processes.mjs) rather than its own `rmSync` hook, as R3 and tests/static-safety.test.mjs require of a test that starts processes. The stopped host is a real child (`node -e` that ignores SIGTERM and exits when its stdin closes), spawned detached and tracked by that helper. Record it as the journal's host (`startHost(dir, { pid, identity: processBirth(pid) })`), write host-launch.json as `startBackground` writes it (`{ key, pid, identity, at }`, lib/morse/service.mjs:36), then `stopBackground(dir)`, whose SIGTERM the child ignores, standing for a host finishing its tick. Call `startBackground(main, dir, { env, launch, now, pause })`: the injected pause is the handshake that closes the old child's stdin and awaits its `exit` event the first time it is called; the injected `launch` spawns a second real long-lived child, tracked the same way, records it with `startHost`, and returns it. On the parent commit, with no `pause` seam and `now` advancing a second a call, the start attaches and rejects; record the command and the output in this file.
2. In lib/morse/service.mjs, put the rule above in `startBackground`, with `pause = (ms) => new Promise((r) => setTimeout(r, ms))` beside the existing `launch`, `now` and `timeout` options. Return the stopped host's pid from the locked section as a distinct receipt, wait outside the lock, then run the locked section again. No change to `stopBackground`, to ops/morse.mjs (its `start` prints `r.attached` and `orbit morse: <message>` as today) or to ops/morse_panel.mjs.
3. Name the real cause in the two readiness failures (AC3): the receipt says whether this start launched the host or attached to one another start launched.
4. AC2's cases: the stopped child kept alive and `now` past the bound; a live launch record the journal does not name (`startHost` never called for it): attached, `launch` not called.
5. docs/MORSE.md's stop paragraph and changelog.d/bf-mwnfx5o4qdlp.md (AC4); tests/fixtures/review-coverage-extra/morse-service.json maps every module the new test imports (lib/morse/service.mjs, host.mjs, process.mjs, settings.mjs, store.mjs and the tests/helpers files) to tests/morse-service.test.mjs, then run tests/review-inventory.test.mjs.
6. Search for siblings and list them under Found work. One is known: `stopBackground` signals only when the launch record's pid is the journal's host pid (:57), so a stop while a host is still starting (launched, not yet recorded by `startHost`) records the stop, signals nothing, and that host then comes up running. Verify it and mint it as found work; it is not this task's scope.

No wall-clock sleep coordinates the test (R4 in docs/research/test-reliability.md): the bound is reached on the injected `now`, the old host ends at the pause handshake, and readiness is the second child's `startHost` record.

## Checks

AC1 to AC4 fail today: tests/morse-service.test.mjs does not exist, docs/MORSE.md does not contain 'waits for the stopped host to exit', and no changelog fragment exists.

## Out of scope

- `stopBackground`'s own behaviour, including the starting-window sibling above.
- Making a stopped host exit sooner (ending its in-flight reasoning turn on the signal).
- `orbit update`'s advice: it stays advice; restarting is the operator's (T-MWLSIY4OZLO2's first decision).

## Related

Found work: BF-MWOBYKDCKG41, Morse: honor a stop issued before the owned host registers. A temporary launch record remained authorized after `stopBackground` returned and its owner could still record a running generation.

Related to EN-MWN36015LQNW's restart flow (T-MWLSIY4OZLO2, open as PR #1393), not a member of it. PR #1393 does not touch lib/morse/service.mjs: it makes a host that meets a newer journal write host-exit.json, folds that note into the next `startHost`, and reads it in `hostHealth` (keeping its `birth` option), all for a journal host still recorded as `running`, where this task's case is one already recorded as `stopped`. The two share only docs/MORSE.md, in other paragraphs ('Turning it on' and 'Broker and state' there, the stop paragraph here), so no `depends_on`; whichever lands second rebases.
