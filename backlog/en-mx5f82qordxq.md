---
id: EN-MX5F82QORDXQ
title: Admit and recover isolated Seedling children through the host launcher
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - EN-MW1GTT08VOEV
  - EN-MX5F7YKAI9AZ
blocked_reason: null
created: 2026-12-02
origin: { by: agent, via: drain, drain: en-mx5em9pgiuc7 }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: Run two host admission callers against one project. Count active, uncertain and reserved slots, recheck fresh machine/provider headroom and preflight the whole approved set before starting any. With the feature disabled, stale consent, insufficient capacity or unavailable provider, show the reason and zero starts. Replay cannot start a child twice. Confirmed counts and actual counts are visible.
    check:
      command: test -f tests/seedling-split-launch.test.mjs && grep -q 'concurrent host admission reserves the exact roster' tests/seedling-split-launch.test.mjs && node --test tests/seedling-split-launch.test.mjs
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: With each supported provider drive the existing command and tab boundary from the host, preserving effective policy and credential walls. Bind immutable context and pinned SHA to stable child/attempt identity and private result directory. Prevent shared ideas, sibling or repo writes, saved-note backlog acquisition, child mint/landing or an operator control channel. Preserve provider-specific subagent restrictions. Crash before and after tab creation, decline, missing session and failed policy leave explicit status. Never reopen an ambiguous attempt. Renaming reuses its original binding.
    check:
      command: test -f tests/seedling-split-launch.test.mjs && grep -q 'both child launches isolate writes and recover by identity' tests/seedling-split-launch.test.mjs && node --test tests/seedling-split-launch.test.mjs
      expected_exit: 0
  - id: AC3
    covers: docs-updated
    text: Document the proposed brainstorm.splitMaxChildren setting, default zero and capacity holds in docs/CONFIG.md, plus launch counts, safe recovery and how to disable in docs/OPS-MENU.md. Add the adopter changelog fragment with opt-out.
    check:
      command: test -f changelog.d/en-mx5f82qordxq.md && grep -Fiq 'brainstorm.splitMaxChildren' docs/CONFIG.md && node --test tests/operator-docs.test.mjs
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
      ref: ops/seedling_split_review.mjs
      from: EN-MX5F7YKAI9AZ
    - kind: path
      ref: ops/brainstorm.mjs
    - kind: path
      ref: ops/seedling.mjs
    - kind: path
      ref: lib/admission.mjs
    - kind: path
      ref: chain/headroom.mjs
  outputs:
    - kind: path
      ref: ops/seedling_split_launch.mjs
      ac:
        - AC1
        - AC2
    - kind: path
      ref: tests/seedling-split-launch.test.mjs
      ac:
        - AC1
        - AC2
    - kind: doc
      ref: docs/OPS-MENU.md
      ac:
        - AC3
  effects:
    writes:
      - ops/seedling_split_launch.mjs
      - tests/seedling-split-launch.test.mjs
      - ops/agents.zsh
      - ops/brainstorm.mjs
      - ops/brainstorm_brief.mjs
      - ops/seedling.mjs
      - plugin/lib/config.mjs
      - docs/CONFIG.md
      - docs/OPS-MENU.md
      - changelog.d/en-mx5f82qordxq.md
    changes:
      - config-schema
      - ops-view
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: frontier
  consequence: high
  complexity: complex
unblock:
  kind: build
  effort: hard
---

Consume a confirmed split at the existing Seedling host boundary. Add disabled-by-default project admission, isolated child result roots and durable at-most-once launch claims. Preserve the ordinary single-parent opener and provider policies.

ops/agents.zsh:770–786 ordinarily cuts a mint tree, while ops/brainstorm.mjs:784–805 can recover one from a saved note. Its command builder at lines 819–858 checks policy, writes metadata and appends a host landing tail. Child preparation must bypass both paths to a backlog grant. lib/admission.mjs:48–71 serializes headless task admission. It does not count Seedling tabs.

The host module and focused test named in the spec are proposed outputs. Use the contract in docs/research/seedling-splits.md.

## Tests that prove it

Run the host opener against scratch git trees with fake tab/provider executables at the external boundary. Inspect effective roots and command, emitted tabs/IDs, result files and absence of a backlog tree or landing tail for each child. Include shared-space refresh, symlink escape, unavailable provider before and after reservation, a capacity race between parents, missing Codex notification, unverifiable resume and both sides of the write-ahead crash window. Preserve existing tests/ops-brainstorm.test.mjs and tests/brainstorm-codex-walls.test.mjs. Review isolation before enabling any nonzero cap. Build fixtures with tests/helpers/ops-fixture.mjs and strip inherited Orbit state. No paid provider calls.

## Decisions carried from the Seedling

Operator decision (2026-11-04): Session splitting must be proposed for explicit approval, with the matters assigned to each proposed session shown first. Prefer running the approved sessions concurrently. Prevent recursive uncontrolled spawning; further subdivision must remain under a manual check rather than inheriting blanket approval from the first split. The operator used two or three sessions as an example, not a fixed concurrency cap.

Operator decision (2026-11-04): Accept the proposed adaptive Seedling stages and agent-maintained intent coverage, visible host progress through verified merge with safe background handoff, and a flat set of explicitly approved concurrent child sessions whose further splits require fresh approval. Finalize this note and mint the work now; no further operator input is needed for the scoped implementation and bounded investigation tasks.
