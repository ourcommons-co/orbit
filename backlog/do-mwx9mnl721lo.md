---
id: DO-MWX9MNL721LO
title: "Say in the adapter guide how a project's hooks and scripts share Orbit's heavy slot, and what stays outside it"
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/ADAPTER.md, where it says to keep manual full suites inside `orbit load run`, has a short passage for a project's own git hooks and scripts: wrap a step that holds gigabytes (a whole test suite, a type-check of the whole project) in `orbit load run --priority side -- <command>` so it queues with every other checkout's heavy work on the machine; what happens when the wait expires (exit 3, 'load run: wait expired') and how to set `--wait`; and that a targeted check is left outside the slot on purpose, with the reason. Every command and exit code it names matches `orbit load run --help`. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "grep -q 'hook' docs/ADAPTER.md && grep -q 'wait expired' docs/ADAPTER.md && grep -q 'wait expired' ops/load.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/ADAPTER.md }
    - { kind: path, ref: ops/load.mjs }
    - { kind: doc, ref: docs/research/harness-memory.md }
  outputs:
    - { kind: doc, ref: docs/ADAPTER.md, ac: [AC1] }
  effects:
    writes: ["docs/ADAPTER.md"]
    changes: []
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a21c71-4dee-7f91-b68b-b3fe57453006, usage: { input: 43642, cache_read: 346240, output: 1886 }, context_pct: 10.7 }
---

Minted by BF-MWX7469EX092 (docs/research/harness-memory.md, finding F8). The opening report saw an adopting project's
pre-push test run (2.0 GB) and pre-commit type-check (2.7 GB) run at once under two of that project's own locks,
with a lane's targeted test run (347 MB) beside them under none. Orbit has one user-wide heavy slot,
`orbit load run`, and none of the three went through it.

## What was found (2026-11-26)

- The slot is opt-in. `runLoadCommand` (`ops/load.mjs:211`) holds it only for a command a caller passes it, and
  nothing in Orbit passes it a project's hook. That project's three hook files name `orbit load` nowhere; its heavy
  steps queue on the project's own lock.
- A lane's targeted tests stay outside the slot by design: `ops/task_brief.mjs:148` tells the agent "Run targeted
  test files outside the slot", and `orbit load run --help` says "Targeted test files stay outside the slot."
- docs/ADAPTER.md:80 to 82 tells an adopter to keep manual full suites in the slot and that it "does not serialize
  every targeted check or other heavy process". It does not mention hooks.
- Measured on Orbit's own backlog the same day: a lane's `node --test` run of 34 processes held 349 MB by top's MEM
  column outside the slot while another command held it.

## Decision this task carries

Agent decision (2026-11-26, yolo): document the slot for a project's hooks; do not make it a default. Why: the hooks are the project's files, so Orbit cannot route them, and a single slot that also took every lane's targeted run would queue each lane behind a 12 to 15 minute suite. Alternatives: route every lane's test command through the slot by default (rejected: it serialises lanes, and Orbit's own targeted runs measured 349 MB, not gigabytes); add a memory-budget admission class to `orbit load run` (rejected: it needs a reservation design, and the only overlap measured was between two hooks a project can wrap today).

## Tests that prove it

A docs change. The grep for the claim is paired with a grep of the code it describes (AC1's check reads the
'wait expired' text from ops/load.mjs). tests/operator-docs.test.mjs pins docs/ADAPTER.md's operator-facing claims:
extend it if the new passage states a command an operator runs.
