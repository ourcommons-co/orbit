---
id: EN-MWL92PYHU6X2
title: "Morse: the host wakes an idle app-server Codex session that has unread messages"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - EN-MWK1WJSTM602
blocked_reason: null
created: 2026-11-17
origin: { by: agent, via: drain, drain: en-mwk1wquci4xh }
spec:
  inputs:
    - { kind: interface, ref: "runManagedSession (lib/morse/codex-client.mjs)", from: EN-MWK1WJSTM602 }
    - { kind: path, ref: lib/morse/host.mjs }
    - { kind: path, ref: lib/morse/admission.mjs }
    - { kind: path, ref: lib/morse/launch.mjs }
    - { kind: fixture, ref: tests/fixtures/morse-codex-server.mjs }
    - { kind: doc, ref: docs/research/morse-codex-app-server.md }
  outputs:
    - { kind: interface, ref: "the Morse host's wake of an idle app-server Codex session", ac: [AC1] }
    - { kind: doc, ref: docs/MORSE.md, ac: [AC2] }
  effects:
    writes: ["lib/morse/host.mjs", "lib/morse/launch.mjs", "lib/morse/admission.mjs", "docs/MORSE.md", "tests/morse-host.test.mjs", "tests/fixtures/morse-codex-server.mjs"]
    changes: [run-log]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "At the coordinate stage, with a grant that allows launch, a host tick that finds unread messages for an active app-server Codex session whose run has exited (its exit.json written, its thread recorded in run.json's session) re-enrolls a replacement incarnation and runs runManagedSession with thread set to that thread id and no brief, so the messages arrive on the same thread and are marked delivered; an exec session, a session with no recorded thread, or a run still live is left alone, and a wake whose turn/start fails leaves the messages pending. The test 'the host wakes an idle codex session for its messages' in tests/morse-host.test.mjs drives it over tests/fixtures/morse-codex-server.mjs."
    check:
      command: "grep -q 'the host wakes an idle codex session for its messages' tests/morse-host.test.mjs && node --test tests/morse-host.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/MORSE.md's Codex section says when the host wakes a session, what it costs (one paid turn per wake) and that the worker ceiling counts it."
    check:
      command: "grep -q 'the host wakes' docs/MORSE.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 4.431784, session: 122a8f1b-3851-4518-9290-418f30aabf62, usage: { input: 126, cache_creation: 186465, cache_read: 9214202, output: 54836 }, context_pct: 20 }
---

A message to an app-server Codex session whose run has ended waits forever: runManagedSession can resume the thread in a replacement child, but nothing in production starts one.

EN-MWK1WJSTM602 made a headless app-server Codex run a managed session (lib/morse/codex-client.mjs
`runManagedSession`): messages sent during its turns arrive at the next turn boundary, and the function can resume a
recorded thread in a replacement child (`thread`, no `brief`). The headless monitor ends at its first idle boundary,
so a message sent after the run ended stays pending in the journal until something wakes the session; today nothing
does. The research note (docs/research/morse-codex-app-server.md, "Resume after exit") observed resume after a handled
SIGTERM only, with the same Codex state directory and cwd: keep both, and re-enroll the session (a new incarnation)
before the replacement starts, as the existing ownership fences require.

A wake is a paid turn and a worker: it should go through the same admission as a launch (lib/morse/admission.mjs) and
count against the grant's workers; it is the host's, not `orbit morse send`'s, so a sender never spends a turn.

## Tests that prove it

- The host's tick over a fixture Morse journal, a fixture run folder (run.json with codex_mode app-server and a session
  thread id, exit.json written) and the fixture app-server, asserting the server received thread/resume with that id
  and a turn/start whose text carries the message id, and the message's delivery in the journal.
- A failure mode: the fixture's `refuse-turn` scenario leaves the message pending and the tick reports it.
- A stub stands in only for the process boundary (the fixture server), never for the host or the session runner.
- Never the operator's real HOME or checkout: hermetic env and a temporary journal.

## Agent decisions

- Agent decision (2026-11-18, yolo): the wake runs as a detached process (lib/morse/wake.mjs) that the tick starts under the admission lock, not a turn the tick awaits. Why: a Codex turn has no bound, and an awaited one would stall every question and stale the host's heartbeat; a detached worker also survives a host stop, as a launch does. Alternatives: await runManagedSession inside the tick (rejected: unbounded, blocks the host); a background promise in the host process (rejected: invisible to another launcher's admission and dies with the host).
- Agent decision (2026-11-18, yolo): a live wake is recorded in its run folder (wake.json from the host, wake-exit.json from the wake) and liveRuns counts an exited run whose wake process lives. Why: admission is read from the dispatch folder by every launcher, Morse and drain alike, so the ceiling holds for both. Alternatives: a new run folder per wake (rejected: splits one session across folders and the launch lineage); tracking wakes only in the Morse journal (rejected: a drain's admission never reads it).
- Agent decision (2026-11-18, yolo): a wake that does not complete holds the session for 15 minutes (WAKE_RETRY_MS, as RELAUNCH_AFTER_MS holds a launch) and each tick reports it as wake-failed. Why: a server that refuses turns would otherwise cost a paid wake every tick. Alternatives: retry every tick (rejected: a paid turn per tick); never retry (rejected: a transient failure strands the messages).
- Agent decision (2026-11-18, yolo): a worktree gone, or under an Orbit lock other than the session's own, holds the wake (wake-held). Why: after a transfer the worktree has another writer. Alternatives: require the session's own lock (rejected: the monitor's adoption can fail without failing the run, so a normal run may not hold it); no lock check (rejected: two writers in one worktree).
