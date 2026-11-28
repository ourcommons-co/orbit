---
id: RS-MWYV87MXLJXH
title: "Run two live checks for project memory: Claude Code's autoMemoryDirectory per launch and a Codex session-start hook"
type: RS
kind: docs
status: DONE
owner: agent
stream: plan
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "A committed script runs both checks against the synthetic fixture and a committed record holds one bounded run: for Claude Code, which index is in context and which lesson file is opened, with and without the setting; for Codex, whether the hook ran and what the session read, with and without the hook-trust bypass. The note reports the results with their limits and says what they change in the design. The check pairs the note's claim with the script and the record."
    check:
      command: >-
        d=docs/research/project-memory-delivery &&
        test -s $d/live-carriers.mjs && node --check $d/live-carriers.mjs &&
        node -e "const r=require('./$d/live-carriers.json'); if(!r.rows.some(x=>x.harness==='claude')||!r.rows.some(x=>x.harness==='codex')) process.exit(1)" &&
        grep -Fq 'live-carriers.json' docs/research/project-memory-delivery.md &&
        grep -Fq 'autoMemoryDirectory' docs/research/project-memory-delivery.md
      expected_exit: 0
    done: true
  - id: AC2
    covers: suite-green
    text: The repository suite passes; final-head ci-ok is the evidence.
    check: { command: npm test, expected_exit: 0 }
    done: false
spec:
  inputs:
    - { kind: doc, ref: docs/research/project-memory-delivery.md }
    - { kind: path, ref: docs/research/project-memory-delivery/fixture.mjs }
  outputs:
    - { kind: path, ref: docs/research/project-memory-delivery/live-carriers.mjs, ac: [AC1] }
    - { kind: path, ref: docs/research/project-memory-delivery/live-carriers.json, ac: [AC1] }
    - { kind: doc, ref: docs/research/project-memory-delivery.md, ac: [AC1] }
  effects:
    writes: [docs/research/project-memory-delivery.md, "docs/research/project-memory-delivery/**", backlog/rs-mwyv87mxljxh.md]
    changes: []
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: low
  complexity: small
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 38.13391899999999, session: e012219f-b7ad-4b22-877b-4c7a28ab8724, usage: { input: 91, cache_creation: 55966, cache_read: 34898939, output: 42295 }, context_pct: 79.2 }
---

The operator asked for the two live checks the note listed as still needed, before deciding whether a first slice
may land ahead of outcome evidence (docs/research/project-memory-delivery.md, open decision 0).

1. **Claude Code's `autoMemoryDirectory`, set per launch.** If `--settings` can point Claude Code's own loader at
   the approved copy, Claude Code needs no pointer, and an Orbit launch reads approved lesson bodies without any
   change to the memory writer.
2. **A Codex `SessionStart` hook under `codex exec`.** If a hook given per launch injects the pointer on an
   unattended run, a hook becomes the common carrier for Claude Code and Codex.

Synthetic lessons, disposable homes and checkouts, a fixed number of turns. No runtime code changes.

Agent decision (2026-11-27, yolo): give the Codex hook as a per-launch `-c` override under the operator's own Codex home. Why: it writes nothing into that home, touches no credential, and is the form an Orbit launch would use. Alternatives: a disposable Codex home with the sign-in file linked in (rejected: it puts a link to a credential in a temporary folder); a hooks file in the fixture worktree (rejected: Codex loads project hooks only from a trusted project, which would mean editing the operator's Codex config).

Agent decision (2026-11-27, yolo): leave `claude --bg` and a reviewed, trusted Codex hook unrun and name them as still needed. Why: a background session is handed to a daemon process that a script under a disposable home cannot drive, and hook trust needs an interactive review. Alternatives: start a daemon under the disposable home (rejected: untested machinery for one observation, with a risk of leaving a daemon running); trust the hook in the operator's real Codex home (rejected: it would persist a trust record the operator did not make).
