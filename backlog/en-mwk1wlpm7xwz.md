---
id: EN-MWK1WLPM7XWZ
title: "Morse: a scripted transfer rehearsal on a scratch worktree, orbit morse probe transfer"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - EN-MWK1WK3VX0R0
  - EN-MWK1WL0D7XVX
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit morse probe transfer` creates a scratch worktree and two throwaway sessions and runs, in order: Claude to Claude, Claude to Codex, Codex to Claude, an abort mid-release, and a request refused for a live writer. A leg passes only if the lock ends as the successor's, the worktree snapshots are equal, the predecessor's later write is refused and clean-up leaves the worktree alone; any failure aborts the ticket, restores the lock and exits 1. It prints a pass or fail line per leg and removes the scratch worktree. The test 'the transfer rehearsal passes each leg and restores on failure' in tests/morse-rehearsal.test.mjs runs it over fixtures, with an injected failure per leg."
    check:
      command: "grep -q 'the transfer rehearsal passes each leg and restores on failure' tests/morse-rehearsal.test.mjs && node --test tests/morse-rehearsal.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/MORSE.md's Transfers section gives the switch-on ladder: fixture tests, the rehearsal, then the grant with --transfer and the stage; and the rollback: transfer abort, grant revoke, stage back to coordinate."
    check:
      command: "grep -q 'orbit morse probe transfer' docs/MORSE.md && grep -q 'grant revoke' docs/MORSE.md"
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
    - { kind: path, ref: lib/morse/probe.mjs }
    - { kind: path, ref: lib/morse/transfer.mjs }
  outputs:
    - { kind: interface, ref: "orbit morse probe transfer", ac: [AC1] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC2] }
  effects:
    writes: ["lib/morse/probe.mjs", "docs/MORSE.md", "tests/morse-rehearsal.test.mjs"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.279148, session: 1d6f4a2e-1a0c-4b29-b787-7d6c52323799, usage: { input: 130, cache_creation: 215277, cache_read: 10076158, output: 77059 }, context_pct: 22.9 }
---

A transfer moves a worktree between live sessions, next to clean-up's move to trash, so it is rehearsed before any project raises its stage to `transfer`. A project switches the stage on only after this rehearsal passes there; an adopter also waits for one real transfer to have completed in a project already at the stage.

## Agent decisions

- Agent decision (2026-11-18, yolo): the rehearsal enrolls three throwaway sessions (two Claude, one Codex app-server) in a scratch journal, under a scratch grant and scratch-home pause qualifications. Why: Claude to Claude needs two Claude sessions and the Codex legs a Codex one, and a rehearsal that runs before the grant has --transfer must not write the project's journal. Alternatives: exactly two sessions (rejected: Claude to Claude and Claude to Codex cannot both run with one Claude and one Codex session); the project's own journal and grant (rejected: it would need the transfer grant the ladder only grants after the rehearsal, and leave throwaway sessions behind).
- Agent decision (2026-11-18, yolo): the Codex predecessor is paused by Orbit's real launcher (runManagedSession) over the installed `codex app-server`, with one thread and no turn. Why: it rehearses the launcher's pause proof and release exactly as a Codex transfer runs, and starts no model turn. Alternatives: a stand-in child released by the rehearsal itself (rejected: it would skip the launcher's own pause and release code); the probe's app-server driver (rejected: that qualifies the client, not the transfer path).
- Agent decision (2026-11-18, yolo): "a request refused for a live writer" is the release refused (left pending naming the writer's pid) while a process works in the worktree, then aborted. Why: requestTransfer does not look at writers; the writer check is part of every release (lib/morse/transfer.mjs). Alternatives: add a writer check to requestTransfer (rejected: outside this task's writes, and the owner may still be working when asked to pause); skip the leg (rejected: the criterion names it).
- Agent decision (2026-11-18, yolo): clean-up is judged by running its own removal step (ops/agents.zsh `_wt_transition _wt_retire`) while the ticket holds the lock; the abort and live-writer legs, which never hand over, pass on the lock staying the predecessor's and the successor's write being refused. Why: the transfer lock is the window where nobody's session holds the worktree, and a second removal rule would drift from clean-up's (design map: route clean-up through the existing shell function). Alternatives: run the whole `wt clean` (rejected: it judges every worktree of the project, reads GitHub and could end other sessions); reimplement clean-up's lock judgement in JS (rejected: a second implementation).
- Agent decision (2026-11-18, yolo): the first failing leg ends the run; the remaining legs print `skip`. Why: each leg starts from the lock the one before left, and after a failure the operator should look before anything moves again. Alternatives: run every leg regardless (rejected: a leg after a failed restore would move a lock in an unknown state); run legs from independent locks (rejected: the chain is what shows a lock passing Claude to Codex to Claude).
