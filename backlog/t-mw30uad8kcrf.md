---
id: T-MW30UAD8KCRF
title: "Cap concurrent child agents on every launch path, per harness"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW30UA5A22JX
  - T-MWA9SW8PYMAF
blocked_reason: null
created: 2026-11-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-05-when-should-a-parent-agent-hand-work-to-a-child.md", session: 1bad4e94-a63b-40ff-ac24-59cfbb7a4792 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Interactive and headless launches that have a native child route start with a concurrent-child cap and depth cap from chain.launch, as a BATCH launch does: the environment or argv is asserted over stub harness binaries, with a project override honoured."
    check: { command: "node --test tests/launch-child-caps.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A launch the operator passes through unchanged (for example a version or help command) and a harness with no child route stay byte-identical, and a malformed chain.launch value refuses as config validation does today."
    check: { command: "node --test tests/launch-child-caps.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md's chain.launch row says which launch paths it now caps, and a changelog fragment (changelog.d/t-mw30uad8kcrf.md) says what the next orbit update changes and how to opt out."
    check: { command: "grep -q 'chain.launch' changelog.d/t-mw30uad8kcrf.md && grep -E 'chain.launch' docs/CONFIG.md | grep -qi 'interactive'", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: doc, ref: docs/ROUTER.md, from: T-MW30UA5A22JX }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: chain/launch-agent.sh }
    - { kind: path, ref: plugin/lib/config.mjs }
    - { kind: path, ref: lib/router/launch.mjs }
  outputs:
    - { kind: interface, ref: "chain.launch child caps on interactive and headless launches", ac: [AC1, AC2] }
    - { kind: doc, ref: docs/CONFIG.md, ac: [AC3] }
    - { kind: doc, ref: changelog.d/t-mw30uad8kcrf.md, ac: [AC3] }
  effects:
    writes: [ops/agents.zsh, ops/dispatch_headless.mjs, lib/launch-caps.mjs, chain/harnesses.mjs, plugin/lib/config.mjs, lib/router/unattended.mjs, docs/CONFIG.md, changelog.d/t-mw30uad8kcrf.md, tests/launch-child-caps.test.mjs, tests/dispatch-headless.test.mjs, tests/harnesses.test.mjs, tests/config.test.mjs]
    changes: [config-schema]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a1fe70-7cb1-74b3-9abb-670771a0a6c2, usage: { input: 148246, cache_read: 6654208, output: 27646 }, context_pct: 68.8 }
---

The guidance says "one child at a time unless independent", but a sentence is no limit, and the operator's concern
includes local CPU. Caps belong in the launcher (PH7D158585DA3BC5D88CF5-S1-LAUNCHER_CAPS_HELPER_FANOUT). `chain.launch`
caps BATCH agents only. A search of ops/agents.zsh, ops/*.zsh, lib/*.mjs, ops/dispatch_headless.mjs and install.sh found
no subagent cap, so interactive and headless launches appear uncapped by Orbit. Confirm that first; if a cap exists
elsewhere, narrow this task and say so in the pull request.

Scope: read the same config keys (`subagents`, `subagentDepth`) at `_agent_launch` in ops/agents.zsh and in
ops/dispatch_headless.mjs. Claude takes `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` and `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`.
For Codex, check what `agents.max_threads` does on an unrouted launch before using it. Routed launches keep their own
contract. Whether an interactive default of 5 is right is a starting value: the project override stays. No process is
ever killed by this task.

Operator decision (2026-11-05): whatever guidance approach is chosen must translate across Codex, Claude and Mirror (Beam), and ideally be ready for others. The text's cost (about $0.36 a fortnight) is acceptable; the operator's concern is latency, context rot and local CPU.

Tests that prove it: tests/launch-child-caps.test.mjs drives each launch path with stub harness binaries on PATH under a
temporary HOME, as tests/router-launch-codex.test.mjs does, asserting what the stub received, including the refusal case.

## Practical-routing amendment (2026-11-09)

Include all unattended entries and permitted children in practical activation coverage. Caps are enforcement, not prompt advice; keep engine snapshots and authorized role restrictions.

See docs/plans/model-routing.md. No comparative research or shadow waiting quota gates activation. Technical compatibility, launch authority and normal acceptance remain required. Existing completion marks describe earlier scope; this amendment needs its own evidence.

## Reconciliation, 2026-11-17

The changelog criterion now names the fragment under changelog.d/: CI refuses a direct edit to CHANGELOG.md's [Unreleased].

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on T-MWA9SW8PYMAF for ordering only (both write ops/agents.zsh, ops/dispatch_headless.mjs and tests/dispatch-headless.test.mjs). It needs none of that task's behaviour.

Operator decision (2026-11-22): a third repair round is authorised for #1433, after the first run and both yolo fix rounds failed CI on tests/launch-agent.test.mjs. That round makes the two EN-MVHRENGU7JFE argv snapshots there end with `CODEX_CONTRACT` (lib/router/launch.mjs), the Codex child caps this task adds to every unattended Codex launch, and maps chain/codex-agent.mjs and lib/router/launch.mjs to that test so `orbit test affected` selects it; no runtime code changes.
