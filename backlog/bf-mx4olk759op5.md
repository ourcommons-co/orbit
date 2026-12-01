---
id: BF-MX4OLK759OP5
title: Resolve a monitored Claude unit to its child process when nesting chain agents
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: agent
  via: drain
  drain: en-mx4lohg465om
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: With an actual-shaped monitor node PID and its Claude child PID, the agent view labels the child unit N
      and nests it under the live supervisor; after the supervisor exits, use a present chain:<run> parent.
      Cover session identity/PID reuse so an unrelated child cannot inherit chain ownership.
    check:
      command: grep -qF 'D5 monitored Claude units retain chain nesting' tests/ops-tooling-agent-holds.test.mjs &&
        node --test tests/ops-tooling-agent-holds.test.mjs
      expected_exit: 0
      timeout_s: 120
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: doc
      ref: docs/research/router-d5-results.md
    - kind: path
      ref: ops/agent_holds.mjs
  outputs:
    - kind: path
      ref: ops/agent_holds.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/agent_holds.mjs
      - tests/ops-tooling-agent-holds.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a231d5-cd19-7b52-986d-98e651e0f65e, usage: { input: 66981, cache_read: 547072, output: 4377 }, context_pct: 16.1 }
---

Found during T-MW2B00DOWRNF by reading the frozen D5 packet b80fc945, its review and verifier, against the merged contract for NF-MUYXRBZOQL5H. See docs/research/router-d5-results.md for the merge SHA and verdict.

chain/launch-agent.sh logs the PID that execs chain/claude-agent.mjs, which spawns Claude as a child. ops/agent_holds.mjs:337 looks for claude:<logged monitor PID>, so it never finds the actual Claude unit and omits its chain parent and unit name.

Root-cause hypothesis before implementation: chain/launch-agent.sh logs the PID that execs chain/claude-agent.mjs, which spawns Claude as a child. ops/agent_holds.mjs:337 looks for claude:<logged monitor PID>, so it never finds the actual Claude unit and omits its chain parent and unit name. Confirm or refute it with the smallest fixture through the real exported function or CLI before changing runtime code.

Tests that prove it: add the named case "D5 monitored Claude units retain chain nesting" in tests/ops-tooling-agent-holds.test.mjs next to existing coverage, and run it against the parent before the fix and after. Use a temporary HOME and fixture repository, with no live providers. The grep deliberately fails until that missing named regression exists. Preserve existing failure-path assertions and add no model calls.

Investigation before runtime changes: the hypothesis is confirmed if the exported collect fixture leaves claude:41 unnamed with no parent while log PID 40 is a node monitor and session-matched child 41 is present. It is refuted if that fixture already nests correctly. The current lookup is ops/agent_holds.mjs:729; launch-agent.sh:248 starts the monitor and claude-agent.mjs spawns its child.

Reproduction against unchanged parent runtime: `node --test --test-name-pattern='D5 monitored Claude units retain chain nesting' tests/ops-tooling-agent-holds.test.mjs` failed with `'' !== 'unit 7'` at the child name assertion. This confirms the monitor/child PID mismatch at the collector's direct lookup. Fix: retain launch session identity and resolve only a unique direct Claude child of the matching node monitor, using the existing validated session record to reject PID reuse. Legacy direct Claude launches remain supported.

Agent decision (2026-12-02, yolo): resolve monitored children in the collector using launch identity and validated session records. Why: preserves the monitor PID lifecycle contract and existing scan behavior. Alternatives: log the child PID instead (rejected: changes monitor lifecycle consumers); choose any Claude descendant (rejected: unrelated children could inherit chain ownership).

Sibling search: ops/chain_watch.mjs lockHeldByRun already accepts descendants of launch PIDs, so monitor indirection is supported there. Recovery events in liveChains share this lookup; retain agent_session_id (not the supervisor's session_id) and cover recovery in the regression. No separate confirmed out-of-scope sibling defect was found.

Validation: the named regression now passes, including live/exited supervisors, legacy direct launch, recovery identity, unrelated and ambiguous siblings, replaced monitor identity, missing monitor/session records, and stale records after PID reuse. Existing unreadable-source failure assertions are preserved. Full-suite acceptance remains conditional on final-head ci-ok.
