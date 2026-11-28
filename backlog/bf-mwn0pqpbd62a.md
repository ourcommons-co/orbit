---
id: BF-MWN0PQPBD62A
title: "Morse never retires a session that ended, so ended sessions stay connected"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on:
  - T-MWLSIY4OZLO2
  - T-MWLSMRIA5VR4
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A session that ends is retired (lib/morse/broker.mjs `retire`, a `session.retired` record with its reason): a headless dispatch (claude headless, codex exec, under lib/morse/launch.mjs) when its run exits, whatever the exit code; an interactive Claude session when its SessionEnd hook runs (the plugin's Morse hook, the same credential it enrolled with); and, for any that slipped through (a crash, a killed terminal), an operator sweep `orbit morse sessions --prune` that retires an active session whose worktree is gone, or whose provider process (found by its native id or terminal, as ops/agent_holds.mjs finds agents) is not running, printing each retired session and why, and writing nothing for a live one. A test 'an ended session is retired, a live one stays' in tests/morse-sessions.test.mjs covers the three paths over a fixture journal with stubbed process probes, and shows a live session survives the sweep."
    check:
      command: "grep -q 'an ended session is retired, a live one stays' tests/morse-sessions.test.mjs && node --test tests/morse-sessions.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: regression-test
    text: "`orbit morse status` and HOME's MORSE block say `<n> live` from the retirement state (not every enrollment ever made), and docs/MORSE.md's session section says when a session is retired and names `orbit morse sessions --prune`. The same test file pins the count."
    check:
      command: "grep -q 'sessions --prune' docs/MORSE.md && node --test tests/morse-sessions.test.mjs"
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
    - { kind: path, ref: lib/morse/broker.mjs }
    - { kind: path, ref: lib/morse/launch.mjs }
    - { kind: path, ref: lib/morse/claude.mjs }
    - { kind: path, ref: lib/morse/wake.mjs }
    - { kind: path, ref: lib/morse/attention.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: plugin/hooks/hooks.json }
    - { kind: path, ref: ops/agent_holds.mjs }
    - { kind: doc, ref: docs/MORSE.md }
  outputs:
    - { kind: interface, ref: "session retirement: a headless run's exit, the plugin's SessionEnd hook, and `orbit morse sessions --prune`", ac: [AC1] }
    - { kind: interface, ref: "the live-session count in `orbit morse status` and HOME's MORSE block, and docs/MORSE.md's session section", ac: [AC2] }
  effects:
    writes: ["lib/morse/broker.mjs", "lib/morse/launch.mjs", "lib/morse/claude.mjs", "ops/dispatch_headless.mjs", "plugin/hooks/morse.mjs", "plugin/hooks/hooks.json", "ops/morse.mjs", "ops/morse_home.mjs", "docs/MORSE.md", "docs/OPS-MENU.md", "tests/morse-sessions.test.mjs", "tests/fixtures/review-coverage-extra/*.json"]
    changes: [cli-surface, plugin-hook, ops-view]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a1f37f-caa1-7d11-92c9-364105ee589f, usage: { input: 161726, cache_read: 4321152, output: 18617 }, context_pct: 66 }
---

Seen on 2026-11-19 in Orbit's own repository: `orbit morse status` said `55 connected sessions` while HOME's AGENTS line counted 4 live agent sessions. The journal (`<main>/.orbit/morse`) held 55 sessions with `status: active` and 4 `retired`, enrolled from 2026-11-16 to 2026-11-19. They included 18 headless Claude and 8 Codex exec dispatches for tasks whose pull requests merged days earlier (for example BF-MWK1WI5BV220, #1315), and 19 interactive Claude sessions in the main checkout. Nothing retires a session when it ends: `retire` is called only when the same native session enrolls again (a new incarnation retires the old one, lib/morse/broker.mjs `enroll`), so every ended dispatch and closed Claude window stays active for good. That inflates the console's sessions view (`s`) and the status count. At the answer, coordinate and transfer stages it also leaves Morse addressing sessions that no longer exist: deliveries, wakes and transfer candidates.

## Agent decisions

Agent decision (2026-11-19, yolo): mint this as a bugfix found while checking the operator's question, and leave the live journal as it is until the fix ships its sweep. Why: the cause is confirmed (no caller retires an ended session), and retiring 51 records by hand would bypass the broker and could retire a live session. Alternatives: retire them now with a one-off script (rejected: no liveness check, and it writes the shared journal outside the broker); only report it (rejected: it grows with every dispatch and matters once Morse answers and launches).

Agent decision (2026-11-19, yolo): this task waits on T-MWLSIY4OZLO2 and T-MWLSMRIA5VR4 (`depends_on`). Why: the dependency is for file-overlap sequencing only, not a need for their behaviour: all three write ops/morse.mjs, lib/morse/launch.mjs, ops/dispatch_headless.mjs or docs/MORSE.md, and `orbit drain` (EN-MWN36015LQNW) does not check file overlap between the runs it launches together. Alternatives: no dependency (rejected: two members could run at once and conflict in the same functions); one pull request for all three (rejected: three causes, three reviews).

Where the code is today (read 2026-11-19, for `spec.effects.writes`): `retire` is lib/morse/broker.mjs:54 and has no caller; a headless run enrolls in `morseLaunch` (lib/morse/launch.mjs:43), called at ops/dispatch_headless.mjs:560, and the run's end is the monitor's in the same file; the plugin hook's events are registered in plugin/hooks/hooks.json (SessionStart, PreToolUse, PostToolUse, PostToolUseFailure, Stop: no SessionEnd) and handled in `handleMorseHook` (lib/morse/claude.mjs:139); the counts are printed at ops/morse.mjs:370 (`connected sessions`) and ops/morse_home.mjs:186 and :388 (`connected`), which docs/OPS-MENU.md quotes. The host's wake finds an exited app-server run by its active session (lib/morse/wake.mjs:67), so retiring a run at exit must leave a wake able to re-enroll it (`reenroll`, lib/morse/launch.mjs:64) or record why it cannot: check that path before choosing where the retirement goes.

## Reproduction and hypothesis

On parent e6494894, `node --test tests/morse-sessions.test.mjs` failed after a fixture Claude SessionEnd with actual `active`, expected `retired`. The hook falls through at lib/morse/claude.mjs:151 and the dispatch monitor writes its exit at ops/dispatch_headless.mjs:597 without calling the broker. Hypothesis: the count reflects the journal correctly but neither lifecycle owner records the end. A retirement event for the exact incarnation on each end, with the other fixture session still active and counted, would confirm it. A retirement already present for the ended incarnation with the wrong count would refute it.

The fixture confirms the missing lifecycle writes. Each monitor now retires the incarnation it launched, and Claude SessionEnd authenticates its interactive enrollment. A late run-inbox entry reuses the run's historical session. The prune command scans after reading the active incarnations and keeps ambiguous provider identities. The fixture leaves one live session in status and HOME after exercising all three paths.

Agent decision (2026-11-19, yolo): retain the mailbox for an exited app-server with a recorded thread. Why: the host must still be able to wake that thread with a new credential when a message arrives. Alternatives: leave the incarnation active (rejected: the live count and sender credential would outlast the process); refuse all mail after exit (rejected: this breaks the documented post-exit wake).
