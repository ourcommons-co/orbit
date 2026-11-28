---
id: T-MW4MLK56TW53
title: "orbit gates check: one System One client for Jev with visible auth, model-missing and cooldown states"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: lib/gates/systemone-client.mjs serves the design-map rerank unchanged (its tests pass) and takes its door from config, defaulting to TypeSafe direct (/v1/systemone with TYPESAFE_API_KEY) with OpenRouter decisions and local llama.cpp as optional backends; `orbit gates check` sends one known-answer request per configured backend and prints ok | auth | model-missing | model-mismatch | schema | cooldown | timeout and the snapshot, with model-mismatch meaning the answering model differs from the pinned id, exit 0 only when every enabled backend is ok. Tested against a local fake server.
    check:
      command: test -f tests/gates-check.test.mjs && node --test tests/gates-check.test.mjs tests/design-map-jev-production.test.mjs tests/design-map-jev-proxy.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/GATES.md documents `orbit gates check`, the backends and the states; docs/CONFIG.md names the keys.
    check:
      command: grep -q 'orbit gates check' docs/GATES.md && grep -q 'gates' docs/CONFIG.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.310195, session: c69a6a62-4f1c-4fc8-a0e3-3cca799058c5, usage: { input: 40, cache_creation: 151233, cache_read: 2206656, output: 32942 }, context_pct: 16.4 }
---

**Why.** Jev is in production in Orbit (`ops/design_map_jev.mjs`, `typesafe/jev-1.14` via OpenRouter, adopted on
evidence in `docs/research/design-map-jev-rerank-larger.md`), and its failure mode is silent: four failures, a 5-minute
cooldown, then cross-encoder order with nothing in Ops. The operator reports Jev "not firing lately" with suspected
credential issues; an expired key, a missing snapshot or a door change all look the same from outside. Doors differ: Orbit's
OpenRouter client calls `/api/alpha/decisions`, gateways and self-hosted llama.cpp serve `/v1/systemone`. Pinned snapshots
are retired on notice (the provider gives 60 days for jev-1.13.0), and a client that requires the answering model to
equal its pin and swallows errors fails silently when a snapshot moves: the check must name that state, never hide it.
Operator decision, 2026-11-07: Orbit calls TypeSafe directly by default, one key and one pinned snapshot shared with
the adopting projects; OpenRouter adds a hop and no second provider for Jev, so it stays an optional backend only. §3 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** Lift the transport, retry and cooldown from `ops/design_map_jev.mjs` into `lib/gates/systemone-client.mjs`
(design map keeps its behaviour); config chooses the door and key variable per backend. `orbit gates check` runs at
`orbit drain` start (warn, never refuse) and on demand; TOKENS gains a `jev:` line with the last state. Log every
cooldown with its cause. CHANGELOG line.

**Boundaries.** No new gate decisions here (next task).

## Agent decisions

Agent decision (2026-11-07, yolo): a failed connection reads as `timeout`, with cause `network-error`. Why: the criterion's states are closed and both mean no answer came. Alternatives: an `unreachable` state (rejected: outside the criterion's list); `cooldown` (rejected: a dead local server is not the door asking callers to wait).
Agent decision (2026-11-07, yolo): with no `gates` key, only a project with `designMap.rerank.jev` on has a backend (TypeSafe direct), so any other project's drain sends nothing. Why: observation must not start spending on a project that never chose Jev. Alternatives: always check TypeSafe (rejected: a paid request and a false `auth` warning for adopters without a key); require `gates.backends` everywhere (rejected: Jev's current users would see nothing until they edit config).
Agent decision (2026-11-07, yolo): the last state and cooldown log are per machine under `~/.cache/orbit`, and the production rerank writes them. Why: TOKENS is machine-wide and has no project, and a state only checks wrote would stay `ok` after a key expired. Alternatives: `.orbit/` per project (rejected: TOKENS cannot name one); only the check writes (rejected: the silent failure this task exists to end).
Agent decision (2026-11-07, yolo): the TypeSafe door pins `jev-1.14.0`, request and response. Why: the provider's models page lists it as the versioned id of the Jev 1.14 release the rerank study measured through OpenRouter, and each response names the versioned id that answered; no key on this machine, so not confirmed live and a wrong guess reads `model-mismatch`. Alternatives: `jev-1.13.0` from the October prototype (rejected: an older model than the evidence, and the snapshot on retirement notice); `jev-latest` (rejected: an alias moves, so nothing would be pinned).
Agent decision (2026-11-07, yolo): `JEV_*` in `ops/design_map_jev.mjs` and a reranker built with no backend stay on the OpenRouter door the study measured; the new default lives in `rerankBackend`/`jevSettings`, the path the CLI and MCP take, and the CLI fixture of `tests/design-map-jev-production.test.mjs` names `gates.rerank: openrouter`. Why: frozen research scripts and the existing rerank tests read those constants as the measured door, and the rerank's own behaviour stays pinned. Alternatives: flip the constants (rejected: breaks the frozen research scripts' pins); a key fallback from TypeSafe to OpenRouter (rejected: against the operator's decision and hides which door answered).
Agent decision (2026-11-07, yolo): `orbit gates check` always asks the backend the rerank really uses, even when `gates.backends` names only others. Why: otherwise a check could read ok while the rerank fails at an unchecked default door. Alternatives: only named backends (rejected: that silent state); a config error (rejected: refuses a config that works).
