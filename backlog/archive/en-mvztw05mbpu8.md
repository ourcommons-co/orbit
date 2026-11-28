---
id: EN-MVZTW05MBPU8
title: "Router S6: independent supervisor, guarded fallback and failure packets"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: ["EN-MVZTVY7P16U3", "EN-MVZTVYU5937A"]
blocked_reason: null
created: 2026-11-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A predictor timeout or malformed answer yields a trusted eligible fallback or a refusal with reasons (T11) and cannot add a host, permission or budget (T12); a crashed scorer still renders a local packet with executable choices (T41); a controller exit, a missing interception event or a failed evidence store makes the separate supervisor process write a durable hold with scope and known/unknown applied tuple, run as real processes (T42); a revoked fallback or tampered tuple never launches and no receipt precedes launch (T45, T46)."
    check: { command: "node --test tests/router-supervisor.test.mjs tests/router-fallback.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md describes the supervisor, fallback qualification and the operator failure packet."
    check: { command: "grep -q 'supervisor' docs/ROUTER.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, including scan and operator docs."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 74.721429, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 1149, cache_creation: 852483, cache_read: 290734245, output: 487506 } }
---

Slice S6 of the [Router delivery plan](../docs/plans/model-routing.md#s6). Requirements R06, R21; proposed tests T11, T12, T41, T42, T45, T46 in the
[Router design baseline](../docs/superpowers/specs/2026-11-02-model-routing-design.md#proposed-verification-tests). The baseline is authoritative; this task implements its
contract for these rows and does not change selection policy, admission or activation.

Scope: The supervisor survives controller failure and owns failure reporting; it never depends on predictor or worker success (D6).

Gate: G1. Rollback: Revert; without it routed launches stay unavailable.

No production routing, model promotion or automatic dispatch follows from completing this task.

## Implementation (2026-11-03)

`lib/router/fallback.mjs` (`validFallback`, `boundedPredict`, `launchGuard`, `tupleHash`) and `lib/router/supervisor.mjs`
(`failurePacket`, `check`, `writeHold`, and an executable supervisor process), documented in docs/ROUTER.md
"Supervisor, fallback and failure packets". tests/router-supervisor.test.mjs runs the supervisor and a controller as
real processes: a crash, a missing guard-loaded event and a corrupt evidence store each leave a durable hold.

Agent decision (2026-11-03, yolo): make the supervisor a polling process with its own inputs (controller pid, events file, evidence file) rather than a callback inside the controller. Why: D6 requires failure reporting that survives the controller, which only a separate process can show. Alternatives: an exit handler in the controller (rejected: dies with it on SIGKILL); a model-backed watcher (rejected: the packet must need no model).

Lesson: none.
