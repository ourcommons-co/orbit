---
id: T-MW1A1XMWX2K8
title: "Router: keep operator gate records (G1-G7) and feed them to the launch sites"
kind: feature
status: DONE
owner: agent
stream: implement
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit router gate record <G1..G7> pass|fail|inconclusive --evidence <ref> --expires <date> [--surface <s>]` appends a record to a private, append-only store under the main checkout's .orbit/router/, refusing inside an agent session (as `orbit review` does) so only the operator records a gate; `orbit router gate show [--json]` prints each gate's latest record and whether modes.gateGaps counts it as current. History is never rewritten."
    check: { command: "node --test tests/router-gates.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The BATCH, interactive and headless launch sites read the store's current records when no run-folder or ORBIT_ROUTER_GATES file names others: an `automatic` launch with a passing, unexpired G1-G4 applies its decision, and an expired or failed record runs the fixed configuration with `automatic-unavailable` naming the gate."
    check: { command: "node --test tests/router-gates.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md ('Operator modes', 'Launch sites') and docs/plans/model-routing.md ('Gates and activation') say where gate records live, who records them and how to withdraw one."
    check: { command: "grep -q 'orbit router gate' docs/ROUTER.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.744982, session: 42a981ba-7576-4917-8a8e-a35351de7148, usage: { input: 30, cache_creation: 162058, cache_read: 2152091, output: 50899 } }
---

Found after EN-MVZ2GQPWX1P7 (PR #1060). `automatic` mode (lib/router/modes.mjs) applies a decision only when G1-G4
each have a passing, unexpired record, but nothing writes or keeps those records: the launch sites read a gates file
only when a run folder or `ORBIT_ROUTER_GATES` names one. The gates' evidence and owners are in
docs/plans/model-routing.md ("Gates and activation"); a record is the operator's statement that a gate's evidence
passed, so recording one stays an operator action, never an agent's.

Tests that prove it: the command as a child process with a temporary HOME and a fixture main checkout, inside and
outside an agent session; expiry and surface mismatch through gateGaps; each launch site reading the store with a
stub harness (tests/helpers/provider-launch.mjs, the interactive zsh harness in tests/router-launch-sites.test.mjs).

## Agent decisions

Agent decision (2026-11-04, yolo): a gate's latest record is chosen per surface: its last record naming the launch's surface or none. Why: G1 is qualified per surface, so recording codex must not cost claude its record. Alternatives: one latest record per gate whatever its surface (rejected: qualifying a second surface would silently drop the first); a separate store per surface (rejected: more state for no extra statement).
Agent decision (2026-11-04, yolo): launch sites pass the harness as the surface to gateGaps. Why: without it, a record scoped to one surface would authorize every surface. Alternatives: leave the surface unset at launch (rejected: --surface would have no effect); add a router.surface config key (rejected: a launch already knows its harness).
Agent decision (2026-11-04, yolo): an unreadable store line hides every record before it until recorded again, and the launch runs fixed. Why: the lost line could have been a withdrawal of any gate, and history is never repaired. Alternatives: skip the line (rejected: could revive a withdrawn pass); stop every launch (rejected: fixed is already the safe configuration).
Agent decision (2026-11-04, yolo): --expires must be in the future for every verdict, and a plain date means 00:00 UTC on it. Why: this matches how gateGaps reads a date, and a past expiry is a typo. Alternatives: valid through the end of the named day (rejected: a second date rule beside gateGaps); make --expires optional on fail (rejected: the criterion's command shape requires it).
Agent decision (2026-11-04, yolo): agentSession also detects Mirror through ORBIT_MIRROR_RECORD, which covers orbit review too. Why: mirror_dispatch strips the caller's markers, so a Mirror session could otherwise record a gate. Alternatives: mint it as found work (rejected: leaves this task's operator-only rule open); a router-only check (rejected: orbit review has the same hole).
