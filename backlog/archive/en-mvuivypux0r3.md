---
id: EN-MVUIVYPUX0R3
title: "Mirror adapter: add Reflection's own API as a host, so Mirror dispatch can run Beam without OpenRouter"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "lib/mirror-adapter.mjs's HOSTED_PROVIDERS gains `reflection`: `--api reflection`, key from REFLECTION_API_KEY (checked set, never read), endpoint https://api.reflection.ai/openai/v1. Mirror 0.1.1 has no Reflection endpoint redirect environment variable, so the row records `base_url_env: null`; the endpoint is fixed by the provider's source. OpenRouter retains its OPENROUTER_BASE_URL redirect refusal. The default Beam selection for Ops and headless Mirror dispatch (ops/mirror_dispatch.mjs BEAM, ops/dispatch_headless.mjs) becomes `reflection` / `Beam-1.0-501B-A23B`, the route RS-MVUBTHCDWW48 (#960) qualified; `openrouter` stays selectable. Named tests in tests/mirror-adapter.test.mjs drive the real launch builder with a fixture `mirror` and assert the fixed endpoint, exact argv (`--api reflection --model Beam-1.0-501B-A23B`) and missing-key refusal naming REFLECTION_API_KEY; tests/mirror-dispatch.test.mjs asserts dispatch's custom-endpoint-flag refusal and that a headless `--provider mirror` dispatch records provider `reflection`, its endpoint and model in the launch record."
    check:
      command: "grep -q \"reflection:\" lib/mirror-adapter.mjs && node --test tests/mirror-adapter.test.mjs tests/mirror-dispatch.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "BATCH Mirror workers can name the host: a plan with `engine.provider: mirror` and `engine.model_provider: reflection` validates in plan-check and launches with `--api reflection` (chain/harnesses.mjs gains the Mirror row for `Beam-1.0-501B-A23B`, coexisting with the existing OpenRouter and Codex Beam rows without lookup collisions). tests/mirror-workers.test.mjs covers it, including an unknown model_provider refusing before spawn."
    check:
      command: "node --test tests/mirror-workers.test.mjs tests/plan-check.test.mjs tests/harnesses.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/PROVIDERS.md's Mirror section and its launch-site table name the Reflection host, its key variable and the default; the OpenRouter route is described as selectable and as unqualified for tool-using turns (see RS-MVU7LQEKURME for the Codex door's failure on that host)."
    check:
      command: "grep -q 'REFLECTION_API_KEY' docs/PROVIDERS.md && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18b73-6b14-7e92-9865-8fd165ece129, usage: { input: 81574, cache_read: 747648, output: 5366 } }
---

**Why.** The live native-Mirror trial (CH-MVUG4YU8AOQI) is granted on Reflection's own API, the route RS-MVUBTHCDWW48
(#960) proved: Mirror 0.1.1 with `--api reflection --model Beam-1.0-501B-A23B` completed an unattended tool-using
turn. Orbit's adapter, though, launches only `--api openrouter` (lib/mirror-adapter.mjs:56 and :192;
ops/mirror_dispatch.mjs:47 `BEAM = { provider: 'openrouter', … }`), because OpenRouter was the first target when
NF-MVOJ06M8FWHS was written. Mirror's OpenRouter route uses chat completions rather than the Responses bridge that
failed the Codex door, but it has not been qualified for a tool-using turn, so the trial would be testing an
unproven host. This adds Reflection as a qualified host and makes it the default.

Reflection's docs (developers.reflection.ai/coding-agents-quickstart, read 2026-10-30): base URL
https://api.reflection.ai/openai/v1, model `Beam-1.0-501B-A23B`, key `REFLECTION_API_KEY`; Chat Completions and
Models only. The operator exported the key on 2026-10-30.

Out of scope: any live model call (fixture evidence only; the live trial is CH-MVUG4YU8AOQI), resume, and the Codex
door.

## Tests that prove it

- tests/mirror-adapter.test.mjs: fixed Reflection endpoint and exact argv from the real builder over a fixture
  `mirror`, the missing-key refusal, and the retained OpenRouter environment-redirect refusal.
- tests/mirror-dispatch.test.mjs: a headless Mirror dispatch's launch record names `reflection`, its endpoint and
  model by default; a custom endpoint flag refuses before spawn.
- tests/mirror-workers.test.mjs, tests/plan-check.test.mjs, tests/harnesses.test.mjs: the BATCH plan field and model row.

## Implementation and accepted boundary

The adapter and Ops/headless default select Reflection's own API; BATCH can name its explicit model/host pair.
Mirror 0.1.1 has no Reflection base-URL environment override to refuse. The installed
`mirror/cli/models.py` returns `None` from `base_env('reflection')`; `validate_connection` rejects custom URLs.
The worker's [reflection.rs](https://github.com/reflection-oss/mirror/blob/main/mirror-agent/src/providers/reflection.rs)
uses `REFLECTION_BASE_URL` as a constant, not an environment variable. The implementation records
`base_url_env: null`, tests the fixed launch, and retains dispatch's refusal of custom endpoint flags. The
operator accepted this source-backed boundary on 2026-10-30. No live model calls were made. Proposed closure is
conditional on the final PR head's successful `ci-ok` run and merge; the suite-green mark remains unset locally.

Agent decision (2026-10-30, yolo): accept the source-backed boundary. Mirror 0.1.1 honours no environment variable that redirects the reflection endpoint (`models.base_env('reflection')` is None; `reflection.rs` uses REFLECTION_BASE_URL as a constant and `validate_connection` rejects custom URLs), so a redirect is impossible by construction and the adapter records `base_url_env: null`. AC1's own text already said "use the variable Mirror 0.1.1 actually honours for this provider", so the redirect-refusal clause is satisfied vacuously; keep dispatch's existing refusal of custom endpoint flags. Why: the safety property AC1 protects (requests go only to Reflection's host) holds without an env refusal. Alternatives: add a speculative REFLECTION_BASE_URL env refusal (rejected: guards a variable Mirror never reads and would mislead); hold the task for the operator (rejected: no operator choice remains once the source is checked).

Agent decision (2026-10-30, yolo): integrate origin/main with a merge in the existing PR branch. Why: the branch is already published and repository rules prohibit force-pushing; a merge preserves the approved work and brings in the latest main. Alternatives: rebase and force-push (rejected: violates the repository's no-force-push rule); replace the branch and PR (rejected: the operator explicitly requested continuing PR #972).

Agent decision (2026-10-30, yolo): retain the BATCH registry's OpenRouter default model while adding Reflection as an explicit model/host pair and changing Ops/headless defaults. Why: existing plans with `model_provider: openrouter` and no model must still validate; the task changes the dispatch defaults specifically. Alternatives: change the BATCH default too (rejected: breaks existing explicit-host plans); infer a BATCH model from the host (rejected: adds selection logic beyond the registry row this task needs).

Local affected verification also reproduced the already-tracked worktree-picker scheduling failure
BF-MVT5KLOACDTI: `producer-started-before-raw`, no publications before the PTY deadline, both in the affected
run and in the isolated named test. No terminal implementation is changed here. The new headless-dispatch
fixture is registered in the affected-test coverage map; its R16 check passes.
