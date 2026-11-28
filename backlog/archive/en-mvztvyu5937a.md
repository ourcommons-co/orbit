---
id: EN-MVZTVYU5937A
title: "Router S3: launch adapters and the qualified delegation boundary"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: ["EN-MVZTVY7P16U3"]
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Adapters build the launch argv for the routed tuple and record requested versus applied settings, labelling defaults (T09, T10). Claude: the fail-closed PreToolUse guard denies forks, isolation remote, Workflow, Skill and SendMessage and rewrites other children to the assignment, run as a subprocess hook over real-shape payloads including crash/timeout (T31, T32). Codex: every routed launch carries the managed contract (agents.enabled=false, features.multi_agent_v2=false) and runs under a dedicated, separately logged-in CODEX_HOME, so a writable sandbox's trust write never reaches the operator's config (T32). Dispatch keys reconcile before retry and only accepted artifact revisions release successors (T37, T38). The fixture-client runners in docs/research reproduce the v2 inventory against the shipped argv."
    check: { command: "node --test tests/router-launch-claude.test.mjs tests/router-launch-codex.test.mjs tests/router-delegation-guard.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROVIDERS.md and docs/ROUTER.md describe the routed launch contract per harness and list the held surfaces."
    check: { command: "grep -q 'agents.enabled=false' docs/PROVIDERS.md && grep -q 'fork' docs/ROUTER.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 70.847122, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 1115, cache_creation: 813477, cache_read: 276025628, output: 456486 } }
---

Slice S3 of the [Router delivery plan](../docs/plans/model-routing.md#s3). Requirements R05, R16, R20; proposed tests T09, T10, T31, T32, T37, T38 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests). The baseline is authoritative; this task implements its
contract for these rows and does not change selection policy, admission or activation.

Scope: Launch sites: `ops/dispatch_headless.mjs` `providerArgs`, `chain/launch-agent.sh`, `chain/codex-agent.mjs`, `_agent_launch` in `ops/agents.zsh`. The guard is active only for a routed launch (a launcher-set assignment), so ordinary sessions are unchanged. Boundary and evidence: [v2 result](../docs/research/model-routing-probes.md#recorded-v2-native-result--2026-11-03).

Gate: G1 per surface; held surfaces stay unavailable until S3b. Rollback: Router mode `fixed` (S7) or revert; unrouted launches never load the guard.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Implementation (2026-11-03)

`lib/router/launch.mjs` (Claude and Codex launch adapters, observed-tuple readers, `launchReceipt`),
`lib/router/delegation-guard.mjs` (the fail-closed PreToolUse hook, per launch) and `lib/router/dispatch-keys.mjs`
(`DispatchController`: launch-once keys, uncertain-launch reconciliation across restarts, parent revocation, fenced
leases, cycle refusal, accepted-artifact release). Headless dispatch takes an optional `route`, writes the Claude
assignment file into the run folder and applies the adapter; nothing passes a route until S7. A fixture-client
case runs the shipped Claude launch against the installed client and a loopback provider: a fork is refused with no
child request. docs/ROUTER.md "Launch adapters" and a docs/PROVIDERS.md row document it.

This PR also carries the one-line `path-allow` reason BF-MVZTXGHN877Y's test needed (static-safety R8); that PR used
its two CI fix rounds and is superseded by this one, which contains its commits.

Agent decision (2026-11-03, yolo): install the guard as a per-launch `--settings` hook rather than in the plugin's hooks.json. Why: only a routed launch loads it, so a guard failure can never block delegation in ordinary sessions; v2 qualified exactly this form. Alternatives: a plugin-wide hook that no-ops without an assignment (rejected: its onFailure: block would reach every session); no guard for headless launches (rejected: forks would inherit the parent tuple).

Agent decision (2026-11-03, yolo): wire only headless dispatch now and mint EN-MW012XHL1P1N for the BATCH and interactive sites. Why: no caller routes those launches until S7 exists. Alternatives: wire all four sites (rejected: dead branches in the busiest launchers before any mode can route them); skip the sites (rejected: S3 named them).

Lesson: none.
