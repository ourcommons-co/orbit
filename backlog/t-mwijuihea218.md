---
id: T-MWIJUIHEA218
title: Enforce read-only native Router children with a tool-restricted subagent type
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A native child contract with `readOnly: true` is launched only as a read-only subagent: the delegation guard (lib/router/delegation-guard.mjs) rewrites the Agent call's `subagent_type` to `orbit:read-only-child`, the plugin agent plugin/agents/read-only-child.md whose tools are only Read, Grep and Glob (no Edit, Write, NotebookEdit or Bash), whatever type was asked for, and records it as the child's native type. If the agent is unavailable, Claude Code refuses the unknown type, so the call fails closed (the live re-qualification confirms it). tests/router-child-guard.test.mjs drives the real guard and asserts the rewrite; it fails before the change (today `nativeChild` accepts any subagent_type)."
    check: { command: "node --test tests/router-child-guard.test.mjs tests/router-delegation-guard.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Once AC1 holds, a read-only native child is no longer held under a writable parent: children.mjs holds a native child only when it is writable, which the qualified boundary does not cover. tests/router-child-request.test.mjs, using practicalFixture's existing readOnly option for the writable parent, covers: read-only under writable allowed, writable native held under a writable parent, and under a read-only parent."
    check: { command: "node --test tests/router-child-request.test.mjs tests/router-child-guard.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md's child coverage section says how a read-only native child is enforced and that a native child's permission may be narrower than its parent's, never wider."
    check: { command: "grep -q -i 'narrower' docs/ROUTER.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/children.mjs }
    - { kind: path, ref: lib/router/delegation-guard.mjs }
  outputs:
    - { kind: path, ref: lib/router/delegation-guard.mjs, ac: [AC1] }
    - { kind: path, ref: lib/router/children.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC3] }
  effects:
    writes: [lib/router/children.mjs, lib/router/delegation-guard.mjs, plugin/agents/read-only-child.md, docs/ROUTER.md, tests/router-child-request.test.mjs, tests/router-child-guard.test.mjs]
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 37.149415, session: 8dfafb1d-12a9-45c9-a339-0bced79f9f0e, usage: { input: 714, cache_creation: 1216652, cache_read: 113239817, output: 238269 }, context_pct: 57.6 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md).

Headless parents are registered writable (ops/dispatch_headless.mjs:328 passes no `readOnly`, default false at
lib/router/children.mjs:60), and BATCH parents too (chain/launch-agent.sh:208 always passes `--writable`).
children.mjs:213 holds a native child whose `readOnly` differs from its parent's, so the one Claude child type the
activation qualifies, native read-only (~/.orbit/router/requal-2026-11-10/claude-native-evidence.json), is held under
every real parent with `child-permission-boundary`.

That check can't simply be relaxed. The 2026-11-16 Socrates critique found read-only is not enforced for native
children: the guard rewrites only model, effort and prompt (delegation-guard.mjs:37), and `nativeChild` accepts any
`subagent_type`, default general-purpose. So a "read-only" child under a writable parent would get Edit and Bash, and
the :213 match is the only enforcement there is. Enforce read-only first (AC1), then allow narrower children (AC2).

The qualification covers native read-only children on Claude Code 2.1.311. This changes how they are launched, so
re-run that qualification under T-MW8JQAKLWJ1P and re-record the boundary before relying on it; until then the
activation's record is stale for this mechanism.

Agent decision (2026-11-16, yolo): enforce read-only with an Orbit plugin agent, `orbit:read-only-child` (tools Read, Grep, Glob), that the guard assigns to every read-only native child. Why: the agent definition removes the write tools at the source, so no prompt or requested type can restore them, and plugin agents are addressable as plugin:name in every session with the Orbit plugin. Alternatives: the built-in Explore type (rejected: it keeps Bash, which writes); a PreToolUse filter on the child's own tool calls by agent_id (rejected: depends on subagent ids reaching every PreToolUse payload, unverified on 2.1.311)

Agent decision (2026-11-16, yolo): hold every writable native child rather than only one wider than its parent. Why: the native boundary is qualified for read-only children only (requal-2026-11-10 claude-native-evidence scope), so a writable native child under a writable parent was allowed without qualification. Alternatives: keep allowing equal-permission writable children (rejected: unqualified); hold read-only children too until requalified (rejected: leaves the qualified type unusable under every real parent)

Operator follow-up: the plugin agent reaches sessions only after `orbit update` refreshes the plugin, and the native-children qualification must be re-run on the installed build, confirming that SubagentStart reports `agent_type: orbit:read-only-child` (nativeLifecycle correlates on it) and that an absent agent fails the call. Until then a routed Claude parent's read-only native child may be held at reconciliation instead of running.
