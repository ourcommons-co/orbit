---
id: BF-MWSO8RVYBVTR
title: End orbit einstein run and a Beam (Mirror) tab dispatch cleanly when their terminal closes (SIGHUP)
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-23
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "An `orbit einstein run` that receives SIGHUP (its terminal closed) ends as it does on SIGTERM: the provider's whole process group is ended, the ledger gains one row with `outcome: capped` and a reason naming SIGHUP, live.json and live.lock are gone, and the next run is not skipped. It holds in preflight as well as in the model turn. The case 'a closed terminal (SIGHUP) ends the run, its provider group and its lock' in tests/einstein.test.mjs holds it and fails on the code before the fix, where the process dies by the signal, the provider lives on, and live.lock stays."
    check:
      command: "grep -q 'a closed terminal (SIGHUP) ends the run, its provider group and its lock' tests/einstein.test.mjs && node --test tests/einstein.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    done: true
    covers: regression-test
    text: "A Beam (Mirror) tab dispatch that receives SIGHUP during its unattended turn cancels the turn as Ctrl-C does: Mirror's process group ends, the dispatch record has `pid: null`, an `exec` with its state and end time, and a phase that is not `exec`, and `status` does not read it as running. No interactive view opens on the closed terminal. The case 'a closed terminal (SIGHUP) ends the unattended turn and settles the record' in tests/mirror-dispatch.test.mjs holds it and fails on the code before the fix, where Mirror (detached, in a group of its own) runs on and the record stays `phase: exec` with its pid."
    check:
      command: "grep -q 'a closed terminal (SIGHUP) ends the unattended turn and settles the record' tests/mirror-dispatch.test.mjs && node --test tests/mirror-dispatch.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    done: true
    text: "docs/EINSTEIN.md ('Following a run') and docs/OPS-MENU.md (the Beam (Mirror) dispatch, where it says Ctrl-C ends the turn early) say what a closed terminal does."
    check:
      command: "grep -q 'SIGHUP' docs/EINSTEIN.md && awk '/Runs the brief as one unattended turn/{f=1} /The feed is in this tab only/{exit} f' docs/OPS-MENU.md | grep -q 'SIGHUP'"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/einstein.mjs" }
    - { kind: path, ref: "ops/mirror_dispatch.mjs" }
    - { kind: path, ref: "lib/mirror-adapter.mjs" }
    - { kind: path, ref: "tests/einstein.test.mjs" }
    - { kind: path, ref: "tests/mirror-dispatch.test.mjs" }
    - { kind: doc, ref: "docs/EINSTEIN.md" }
    - { kind: doc, ref: "docs/OPS-MENU.md" }
  outputs:
    - { kind: interface, ref: "orbit einstein run on SIGHUP: the provider group, the ledger row, live.json and live.lock", ac: [AC1] }
    - { kind: interface, ref: "the Mirror tab dispatch on SIGHUP: the turn and the dispatch record", ac: [AC2] }
    - { kind: doc, ref: "docs/EINSTEIN.md and docs/OPS-MENU.md", ac: [AC3] }
  effects:
    writes: ["ops/einstein.mjs", "ops/mirror_dispatch.mjs", "tests/einstein.test.mjs", "tests/mirror-dispatch.test.mjs", "docs/EINSTEIN.md", "docs/OPS-MENU.md", "backlog/bf-mwso8rvybvtr.md", "changelog.d/bf-mwso8rvybvtr.md", "tests/fixtures/review-coverage-extra/test-module-imports.json"]
    changes: [run-log]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2071e-8401-7133-a433-de95db2c4c5c, usage: { input: 99416, cache_read: 2708224, output: 13025 }, context_pct: 22.4 }
---

Two foreground runs handle SIGINT and SIGTERM and not SIGHUP, so closing the terminal they run in kills Orbit's half and
leaves the provider running. BF-MWN35U9WXXBP (#1450) fixed this for `orbit drain` and `orbit land` and named these two
as the siblings that an operator does run in a terminal.

## What is wrong

Verified on origin/main 520756af. Node's default for SIGHUP ends the process at once, with no `finally`.

- **ops/einstein.mjs:150** registers SIGINT and SIGTERM. The abort they raise is what kills the provider (`agentTurn`
  starts it `detached: true`, in its own group), and the `finally` is what writes the ledger row, removes live.json and
  releases live.lock. So a closed tab leaves the provider spending, no ledger row, and live.lock on disk. docs/EINSTEIN.md
  says an abandoned lock is not stolen, so every later run, the scheduled ones included, is `skipped` until the operator
  removes it.
- **ops/mirror_dispatch.mjs:258** registers the same two around the unattended turn. The adapter starts Mirror
  `detached: true` with its own group (lib/mirror-adapter.mjs `launch`), so it outlives the tab, and the record stays
  `phase: exec` with a live pid and no outcome. Nothing is watching the turn by then.

`DRAIN_SIGNALS` in ops/drain.mjs and `LAND_SIGNALS` in ops/land.mjs are the model: one list of the three signals, used
to register and to remove.

## Root-cause hypothesis

Each file lists its signals by hand and predates the closed-tab case. Confirming evidence: the two named cases on the
parent commit. It is refuted if the provider group ends by itself when the tab closes: it is in a session group of its
own, so a terminal's SIGHUP does not reach it.

## How

Follow templates/kinds/bugfix.md; run both cases on the parent commit first.

1. One list of three signals per file. Einstein's reason names the signal, as it does now.
2. Mirror: after a SIGHUP the record is settled as for a cancelled turn, and the interactive view is not opened (its
   terminal is gone). SIGINT and SIGTERM keep opening it, as today.
3. Mirror's interactive phase inherits the terminal, so Mirror gets the SIGHUP itself; check whether the record's
   `phase: interactive` is settled when this process dies first, and settle it if it is a small change here. If not,
   say so under Found work: `status` already reads that record as exited from its pid.
4. Writing to a closed terminal fails (EIO, EPIPE): the settlement must not depend on a line reaching stderr.

## Tests that prove it

tests/einstein.test.mjs: as 'interrupted ... preflight records its outcome and releases the lock' and the hang mode do,
with SIGHUP. tests/mirror-dispatch.test.mjs: the fixture mirror in a mode that holds its exec turn, the dispatch run
as a child, then SIGHUP; assert the stub's process is gone and read the record.

Related: BF-MWN35U9WXXBP, BF-MWK1WI5BV220 (the Morse host, the first of these).

## Reproduction and cause

Parent 2550e1cb5621d6ee89971fdd5d618349d2ba2c2a: before runtime edits,
`node --test --test-name-pattern='a closed terminal' tests/einstein.test.mjs tests/mirror-dispatch.test.mjs`
failed all four cases (Einstein turn, headroom and inventory; Mirror unattended turn): the provider still answered
kill(pid, 0) after Orbit exited. Test teardown ended the orphan groups.
Hypothesis: missing SIGHUP listeners bypass cancellation and settlement. Confirmed by these surviving detached
providers and the SIGINT/SIGTERM-only registrations in ops/einstein.mjs:148-150 and ops/mirror_dispatch.mjs:258.
Refutation would be providers ending without cancellation; the reproductions show they survive.

## Implementation

The shared signal list in each runner now includes SIGHUP for setup and removal. Einstein uses its existing
abort path during both preflights and the model turn. Mirror cancels before any progress write, records the
interrupted exec outcome and ends without opening the interactive view after SIGHUP. Its interactive phase now
forwards a parent-first SIGHUP to the inherited TUI and waits to settle the record. CLI output streams tolerate
EIO/EPIPE so a closed terminal cannot prevent durable cleanup. Regressions also close output pipes and preserve
SIGINT/SIGTERM's interactive continuation.

Agent decision (2026-11-23, yolo): settle Mirror's interactive phase here by forwarding SIGHUP and awaiting its exit. Why: it is a small extension of the same lifecycle and prevents an orphaned interactive record. Alternatives: leave interactive records to status (rejected: durable settlement is cheap here); add a detached supervisor (rejected: unnecessary machinery for an inherited terminal process).

## Found work

The sibling search found SIGINT/SIGTERM-only handlers in dispatch_headless.mjs's Mirror and app-server monitors;
these are detached headless monitors without the foreground terminal relationship, so this does not establish the
same closed-tab defect. No additional task minted. Drain and land already handle all three signals.

Lesson: none
