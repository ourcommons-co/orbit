---
id: EN-MVHRENGU7JFE
title: "Open-weight door: a per-plan Codex model provider reaches the launch, and plan-check's codex model pattern becomes an allow-list"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - EN-MVHPYZ2OF657
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A plan may name `engine.model_provider: <id>` beside `engine.provider: codex`; chain/plan-check.mjs validates the id against the harness registry's model rows (a model row names its provider id, and a codex model id not on the rows is refused, so `claude-opus-5-5` under codex is still refused and the shipped `gpt-` ids still pass with no `model_provider`); chain/launch-agent.sh passes the id to chain/codex-agent.mjs, which adds `-c model_provider=\"<id>\"` to the `codex exec` arguments and never reads the machine's `model_provider`. A test over a fixture plan asserts the accepted and refused ids and the launched argument list; a dry launch of the fixture plan reaches `agent-launched` with the provider id on the event."
    check:
      command: node --test tests/plan-check.test.mjs tests/launch-agent.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "With `engine.model_provider` set, the run log's `agent-launched` and `agent-usage` events carry it, chain/program-model.mjs marks the unit `metering: metered-dollars` (not `token_only`) and the program's dollar forecast counts it as unknown rather than zero; `orbit chain headroom --provider codex` says the plan limits it reads do not cover a metered provider. A test fixes each."
    check:
      command: node --test tests/run.test.mjs tests/program.test.mjs tests/headroom.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md's engine section documents `engine.model_provider`, says the provider table itself lives in the machine's Codex config (never in the plan), that the unit's dollars are capped at the provider and not by Orbit, and names docs/research/model-intake-harnesses.md for the verification; docs/CONFIG.md's harness registry section lists the model-row field it validates against."
    check:
      command: grep -q 'model_provider' docs/BATCH.md && grep -q 'model-intake-harnesses' docs/BATCH.md && grep -q 'model_provider' docs/CONFIG.md
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-routing-0-1, unit: 3, model: "claude-fable-5-1[1m]", harness: claude, pr: 555, cost_usd: 16.22, cycle_minutes: 35, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Follow-on from RS-MVHOIHN9S1WO (docs/research/model-intake-harnesses.md, "Open-weight door"). On 2026-10-21 under a
temporary HOME, `codex-cli 0.163.0` ran a thread against a custom `[model_providers.<id>]` Responses endpoint with
the launch chain/codex-agent.mjs:28 uses (`exec --json -s danger-full-access -c approval_policy="never" --model`),
and chain/codex.mjs read the rollout unchanged. Two things in Orbit stand between that and a unit: chain/plan-check.mjs:217
accepts only `/^gpt-[A-Za-z0-9.-]+$/` under codex, and nothing in chain/codex-agent.mjs or chain/launch-agent.sh
selects a provider, so Codex falls back to the machine's `model_provider`, which is global (setting it sends every
Codex session on the machine, `gpt-` plans included, to the custom endpoint; leaving it unset sends a plan with a
non-OpenAI model id to OpenAI: observed as `wss://api.openai.com/v1/responses` 401 without auth). The research also
showed that widening the pattern to any id lets a Claude id through under codex, so the widening is an allow-list:
the harness registry's model rows (EN-MVHPYZ2OF657), each naming its provider id.

The provider table (`base_url`, `env_key`, `wire_api = "responses"`) stays in the machine's Codex config, under the
rails rule: a plan names a provider id, never an endpoint or a key. The unit's dollars are capped at the provider;
Orbit records them as unknown, not zero, until the registry's `metering` field prices tokens from a rate card.

Out of scope: a dollar cap enforced by Orbit for metered units, the context-window correction for models Codex does
not know (its fallback window is 258,400 tokens; the research left the config key unverified), any new harness, and
the trial itself (CH-MVHREO6SD9QN).

## Tests that prove it

- tests/plan-check.test.mjs: a fixture plan with `engine.provider: codex` and `engine.model_provider`, with a model
  id on the rows (accepted), a Claude id (refused), a `gpt-` id with no `model_provider` (accepted as before).
- tests/launch-agent.test.mjs: the argument list chain/codex-agent.mjs builds, with and without the field, through
  the dry launch's recorded command.
- tests/run.test.mjs, tests/program.test.mjs, tests/headroom.test.mjs: the event fields, the metering mark and the
  headroom caveat.

## Agent decisions

Agent decision (2026-10-21, yolo): the model rows widen each harness's `model_pattern` rather than replace it (`acceptsModel`: pattern or a row of that harness), the Claude rows carry `provider: null`, and `gpt-6.1-sol` names Codex's reserved `openai`; plan-check accepts `engine.model_provider` only when it equals the model's row provider. Why: keeps every plan on main and every `gpt-fixture` test passing unchanged, keeps a Claude id out of a Codex plan by the pattern as the research showed, and refuses the key for a harness that selects no provider without a `=== 'codex'` fork or a new harness-row field (the plan says the harness rows are unchanged). Alternatives: rows replace the Codex pattern (rejected: changes the harness row the plan freezes and breaks the shipped `gpt-fixture` fixtures for no gain); a `provider: anthropic` label on Claude rows (rejected: a plan could then name it and nothing in the Claude launch would carry it); rows in `.orbit/config.json` (rejected: the research's rails rule keeps the allow-list in code, and a project config naming a model is not a registry).
Agent decision (2026-10-21, yolo): any named `engine.model_provider` is metered at the provider (`engineMetering` returns `metered-dollars`; the launch has no allowance, `cost_unknown` true, the forecast counts its units as unknown), `openai` included. Why: AC2 says "with engine.model_provider set", the plan limits headroom reads are the account's own and a named provider is by definition a selection away from the default, and unknown is never understated; a plan on the account's own Codex leaves the field out. Alternatives: treat `openai` as the account's own (rejected: hard-codes a provider id in the budget and headroom, which the registry unit removed); price metered tokens from chain/prices.json (rejected: no rate card for another provider; the task leaves the dollar cap at the provider).
Agent decision (2026-10-21, yolo): docs/CONFIG.md has no harness registry section (unit 2 documented the registry under docs/BATCH.md "Unit providers"), so the model-row field a plan validates against is named in CONFIG.md's `chain.defaultProvider` row, pointing at BATCH.md. Why: the nearest place a reader of CONFIG.md meets the provider id; AC3's check passes. Alternatives: a new CONFIG.md section for the registry (rejected: the registry is not configuration, and two descriptions drift); leave CONFIG.md alone (rejected: AC3 names it).
Agent decision (2026-10-21, yolo): CH-MVHREO6SD9QN gets one paragraph saying the door has landed and what its plan must name. Why: the stage plan's acceptance permits exactly that note and nothing more. Alternatives: no note (rejected: the trial's AC2 cannot pass without a Beam row, which the note says); edit its criteria (rejected: beyond the note the plan allows).
