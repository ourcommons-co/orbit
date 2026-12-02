---
id: EN-MX5F870DQCSN
title: Reconcile Seedling child questions and results in the parent
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - EN-MW1GTT08VOEV
  - EN-MX5F82QORDXQ
blocked_reason: null
created: 2026-12-02
origin: { by: agent, via: drain, drain: en-mx5em9pgiuc7 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: Through the parent review/resume entry, list every approved ID with revision, attempt and result state. Queue one unanswered parent question at a time, coalesce equivalent questions with their sources, deliver attributed in-scope answers only to affected children and retain unresolved questions across restart. Separate declined, missing, stale and failed results from confirmed evidence. New scope requires a new parent review.
    check:
      command: test -f tests/seedling-split-results.test.mjs && grep -q 'the parent serializes questions and preserves unknowns' tests/seedling-split-results.test.mjs && node --test tests/seedling-split-results.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: Compare overlapping findings by evidence and symptom, preserve disagreement and existing task links, and persist disposition and task ID with recoverable mint intent before landing. Replay after a crash cannot allocate a second task or PR for the same finding. Partial closure names remaining unknowns and prerequisites. Only the parent writes its backlog tree and uses its existing host lander, or the custom-backlog draft path.
    check:
      command: test -f tests/seedling-split-results.test.mjs && grep -q 'reconciliation replay reuses the parent task' tests/seedling-split-results.test.mjs && node --test tests/seedling-split-results.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: Document child result reconciliation in docs/OPS-MENU.md, including pending questions, unknown outputs, parent-only minting and resuming a partial review. Add the adopter changelog fragment with opt-out.
    check:
      command: test -f changelog.d/en-mx5f870dqcsn.md && grep -Fiq 'child result reconciliation' docs/OPS-MENU.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: Final-head ci-ok passes. Record run ID, SHA and result in the pull request.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: lib/seedling-intake.mjs
      from: EN-MW1GTT08VOEV
    - kind: path
      ref: ops/seedling_split_launch.mjs
      from: EN-MX5F82QORDXQ
    - kind: path
      ref: ops/seedling_land.mjs
    - kind: path
      ref: ops/brainstorm_brief.mjs
  outputs:
    - kind: path
      ref: ops/seedling_split_results.mjs
      ac:
        - AC1
        - AC2
    - kind: path
      ref: tests/seedling-split-results.test.mjs
      ac:
        - AC1
        - AC2
    - kind: doc
      ref: docs/OPS-MENU.md
      ac:
        - AC3
  effects:
    writes:
      - ops/seedling_split_results.mjs
      - tests/seedling-split-results.test.mjs
      - ops/agents.zsh
      - ops/seedling_land.mjs
      - ops/seedling_split_launch.mjs
      - ops/seedling_split_review.mjs
      - ops/backlog_cli.mjs
      - tests/ops-ui.test.mjs
      - ops/brainstorm.mjs
      - ops/brainstorm_brief.mjs
      - docs/OPS-MENU.md
      - changelog.d/en-mx5f870dqcsn.md
    changes:
      - ops-view
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2349a-008e-7c02-ba58-b187dc005f8a, usage: { input: 127405, cache_read: 4958464, output: 31871 }, context_pct: 65.3 }
---

Return questions and evidence to a single parent. Restore its approved ledger on resume, compare results with the existing backlog, and hand qualified findings to the ordinary parent mint/landing path exactly once.

ops/seedling.mjs:74–83 selects conversation, note or fresh context. ops/brainstorm_brief.mjs:155–162 distinguishes the locked built-in backlog from the custom-backlog draft. ops/brainstorm.mjs:844–855 attaches landing to a host-owned tree. Independent child landing would introduce competing write owners.

The host module and focused test named in the spec are proposed outputs. Use the contract in docs/research/seedling-splits.md.

## Tests that prove it

Use the real parent host review and resume with private fixture result roots and a scratch built-in backlog. Feed repeated/mismatched deliveries, contradictory evidence, an existing archived task and two children asking the same question. Interrupt between task allocation and disposition recording, then rerun and inspect task IDs, provenance and the one parent landing handoff. Cover the custom-backlog draft with no git handoff. Stub only external process boundaries, including remote landing. Build fixtures with tests/helpers/ops-fixture.mjs and strip inherited Orbit state. No paid provider calls.

## Decisions carried from the Seedling

Operator decision (2026-11-04): Session splitting must be proposed for explicit approval, with the matters assigned to each proposed session shown first. Prefer running the approved sessions concurrently. Prevent recursive uncontrolled spawning; further subdivision must remain under a manual check rather than inheriting blanket approval from the first split. The operator used two or three sessions as an example, not a fixed concurrency cap.

Operator decision (2026-11-04): Accept the proposed adaptive Seedling stages and agent-maintained intent coverage, visible host progress through verified merge with safe background handoff, and a flat set of explicitly approved concurrent child sessions whose further splits require fresh approval. Finalize this note and mint the work now; no further operator input is needed for the scoped implementation and bounded investigation tasks.

## Agent decisions

Agent decision (2026-12-02, yolo): Reserve the built-in task ID in the host mint intent and let the parent allocate it through the ordinary backlog writer. Why: Exclusive creation and the finding marker recover the same task after a lost acknowledgement. Alternatives: Allocate by title on retry (rejected: overlapping symptoms can share titles); let each child mint its own task (rejected: separate write owners cannot reconcile the evidence before publication).
