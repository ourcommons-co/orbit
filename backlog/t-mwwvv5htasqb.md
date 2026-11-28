---
id: T-MWWVV5HTASQB
title: Run a BATCH unit on Antigravity
type: EN
kind: feature
status: DONE
owner: agent
stream: implement
points: 5
depends_on: [T-MWWVV57PZYIT]
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A BATCH plan with engine { provider: antigravity, model: gemini-4-carbon-medium, model_provider: google } passes plan-check (HARNESSES.antigravity.batch is true), and chain/launch-agent.sh starts the unit through a new chain/antigravity-agent.mjs monitor that runs one lib/antigravity-adapter.mjs turn on the handover, publishes the conversation id as the unit's session, logs the priced usage at unit-end and refuses before anything is held when the worker home, key or checked build is missing. The case 'an Antigravity BATCH unit runs one agy turn and logs its usage' in tests/antigravity-workers.test.mjs drives the real launcher with a stub agy."
    check:
      command: "grep -q 'an Antigravity BATCH unit runs one agy turn and logs its usage' tests/antigravity-workers.test.mjs && node --test tests/antigravity-workers.test.mjs tests/plan-check.test.mjs tests/harnesses.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/BATCH.md has an 'Antigravity workers' section describing the unit, its time cap and its unknown-cost accounting, and docs/PROVIDERS.md's launch table has the unit's launch-site row."
    check:
      command: "grep -q 'Antigravity workers' docs/BATCH.md && grep -q 'chain/antigravity-agent.mjs' docs/PROVIDERS.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/antigravity-adapter.mjs }
    - { kind: path, ref: chain/mirror-agent.mjs }
    - { kind: path, ref: chain/launch-agent.sh }
  outputs:
    - { kind: path, ref: chain/antigravity-agent.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/BATCH.md, ac: [AC2] }
  effects:
    writes: [chain/antigravity-agent.mjs, chain/launch-agent.sh, chain/harnesses.mjs, chain/run.mjs, chain/usage.mjs, tests/antigravity-workers.test.mjs, docs/BATCH.md, docs/PROVIDERS.md]
    changes: [run-log]
  capabilities: { required: [node-tests], tier_hint: frontier }
  consequence: high
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2180b-ca7a-7243-b529-f7430839c5f8, usage: { input: 128529, cache_read: 3212544, output: 14121 }, context_pct: 59 }
---

NF-MWWRKC0OCHUR added Antigravity as a fourth harness for a pinned headless dispatch only. Its registry row says
`batch: false`, so plan-check refuses it as a plan's engine: chain/launch-agent.sh has no branch for it and would start
`claude --model <gemini slug>`. This task adds the BATCH unit, modelled on the Mirror unit (chain/mirror-agent.mjs):
one unattended `agy -p` turn on the handover through lib/antigravity-adapter.mjs, the conversation id as the unit's
session, the time cap (`limits.agent_minutes`, with `--print-timeout`), and usage from the stream priced by
chain/antigravity.mjs, null when unknown. It also extends `orbit chain usage` to read an Antigravity run. Then flip
`batch` to true. It waits on the live qualification so the unit is built on observed stream facts.

Agent decision (2026-11-27, yolo): keep the final agy reading as a cumulative agent-usage event under the conversation ID. Why: the qualified stream emits its result after the worker can log unit-end, and the existing run totals use the last reading for each session. Alternatives: sum step updates (rejected: the adapter qualifies only the result as cumulative usage); rewrite unit-end after exit (rejected: the run log is append-only).
