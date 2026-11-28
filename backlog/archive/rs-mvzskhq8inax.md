---
id: RS-MVZSKHQ8INAX
title: Qualify a trusted Router delegation boundary (v2) and write the combined delivery plan
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/model-routing-probes.md records a delegation route inventory per pinned build (route, owner able to deny it before effects, mechanism, evidence class, verdict) and a bounded protocol v2 with pins, caps, case order (hook-load witness, then denial controls, then positive controls), stop conditions and the operator grant. The live v2 result is recorded with usage and manifest hash. The heading check establishes structure only; the substance is reviewed in the PR."
    check: { command: "grep -q '^## Delegation route inventory' docs/research/model-routing-probes.md && grep -q '^## Protocol v2' docs/research/model-routing-probes.md", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-accurate
    text: "docs/plans/model-routing.md is the single combined delivery plan: selected launch boundary per harness and unsupported surfaces, slices with validation/rollback, a dependency graph on the existing foundation tasks, R01–R21/T01–T46 traceability and separate G1–G7 gates. It is written only after the revised boundary qualifies, and the Router design baseline is updated to match. Proposed interfaces are marked proposed."
    check: { command: "test -f docs/plans/model-routing.md && for i in $(seq -w 1 21); do grep -q \"R$i\" docs/plans/model-routing.md || exit 1; done && for i in $(seq -w 1 46); do grep -q \"T$i\" docs/plans/model-routing.md || exit 1; done", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 17.042459, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 387, cache_creation: 383536, cache_read: 50897717, output: 189654 } }
---

The v1 Router architecture probes (run `router-live-v1`, 2026-11-02) reached the plan's stop condition. Claude
forks ignored the assigned low effort. The tested Codex configurations still exposed and ran
`collaboration.spawn_agent`, including with native multi-agent features disabled, and hook loading/trust was
never established. The [probe protocol](../../docs/research/model-routing-probes.md#required-architecture-revision-and-exit)
records the required revision. The [Router design baseline](../../docs/superpowers/specs/2026-11-02-model-routing-design.md)
holds architecture commitment until trusted control covers every exposed delegation route.

Work, in order:

1. Inventory every exposed delegation route without model calls: pinned versions/hashes and help, tool schemas,
   and the real clients against a local fake Responses server (the
   [Aristotle Codex probe](../../docs/research/aristotle-session-codex-probe.mjs) pattern). For Codex, test
   `agents.enabled=false` alongside the v1 flags and a trusted benign hook-load witness, with and without
   `--ignore-user-config`. For Claude, cover `Agent` fork/non-fork, nested and `SendMessage` resume, and design a
   PreToolUse guard that denies incompatible forks before effects.
2. Write protocol v2 and extend `docs/research/model-routing-probes.mjs` with per-case evidence classes,
   including `fixture-client` (real client, fake server, no model call).
3. Run the live v2 matrix under the grant below, after a capacity and model preflight.
4. Integrate results into the probe protocol and the design baseline. If the boundary qualifies, write
   `docs/plans/model-routing.md` and mint its slice tasks behind gating dependencies. If a harness still fails,
   hold that harness's child routing; narrowing the child requirement is an operator decision.

No production dispatch, roster change, model promotion or routing activation follows from this task.

## Operator decisions (2026-11-03)

- Operator decision (2026-11-03): v2 native probes are granted with caps no larger than v1: 32 root invocations,
  64 child turns, 90 minutes, at most one active root and two children, depth two, 120 seconds per turn, existing
  subscriptions, scratch repositories only.
- Operator decision (2026-11-03): before running, confirm the right models and sufficient capacity. Beam or Jev
  would need OpenRouter credit; Claude and Codex need plan tokens. v2 uses neither Beam nor Jev.
- Operator decision (2026-11-03): if Codex hook trust is required, the agent is authorised to grant it.
- Operator decision (2026-11-03): plan tokens may be exhausted; any number of the account's banked Codex credits
  (about 15,000) may be used.

Agent decision (2026-11-03, yolo): if a harness cannot be confined, hold that harness's child path and keep child routing as a requirement. Why: the design baseline makes narrowing an operator decision, and holding is reversible. Alternatives: narrow that harness to parent-only routing (rejected: changes the agreed requirement without approval); adopt the marker-passing managed launch anyway (rejected: v1 showed it does not confine delegation).

## Dispatch coordination

Foundation tasks proceed under operator dispatch. Do not change Codex hook trust or global Codex configuration
while T-MVYYJSM9XOZF is running, and run no other Codex dispatch on the machine during the live v2 window. Give
T-MVYYJSM9XOZF the hook-load/trust inventory once it lands; EN-MVZ2GQPWX1P7's dispatch application follows
the boundary the delivery plan selects.
