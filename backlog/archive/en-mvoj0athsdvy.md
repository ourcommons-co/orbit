---
id: EN-MVOJ0ATHSDVY
title: "Run BATCH workers through the native Mirror adapter"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: ["NF-MVOJ06M8FWHS","EN-MVOJ0ANQA7FO","NF-MV8S57RUSFLF"]
blocked_reason: null
created: 2026-10-26
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-26-i-want-to-add-the-option-of-using-beam-by-reflec.md" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Plans selecting engine.provider mirror with a qualified hosted Beam model/provider validate and launch native Mirror via the shared adapter. Unattended dispatch --provider mirror uses that same boundary. Unknown/unsupported combinations refuse before spawn. The Mirror model identity coexists with the existing Codex Beam row without lookup collisions; existing defaults remain unchanged."
    check:
      command: "node --test tests/mirror-workers.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Launch/usage/completion records preserve native session, model, host and known CLI version. Monitoring handles normal/native-error endings, partial/malformed events, silence, process exit and bounded cancellation/time caps. Existing unit-end and CI evidence govern acceptance; native CLI success alone never closes a unit."
    check:
      command: "node --test tests/mirror-workers.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Budget/headroom/status and actuals/ledger consumers treat Mirror as metered hosted inference, not an OpenAI/Anthropic subscription allowance. Known cost and tokens are attributed; unknown cost stays unknown. Tests prove time/cancellation limits and truthful dollar-cap reporting; no automatic retry through a different harness."
    check:
      command: "node --test tests/mirror-workers.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "Unwired roles, including supervisor/boundary and unqualified review/read-only modes, reject Mirror selection before launch rather than invoking Claude through an else branch. Old run records remain readable and Claude/Codex workers still work; test these at actual consumer entry points."
    check:
      command: "node --test tests/mirror-workers.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "New native Mirror regression cases and existing adjacent provider behaviours pass together; use process-boundary fixtures, not real accounts."
    check:
      command: "node --test tests/mirror-workers.test.mjs tests/plan-check.test.mjs tests/harnesses.test.mjs tests/run.test.mjs tests/dispatch-headless.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: "docs/BATCH.md includes Mirror workers; docs/PROVIDERS.md names only the launch sites and capabilities actually implemented, checked against the pinned native CLI. Documented commands/paths are paired with fixture and operator-doc checks; proposed later roles are labelled proposed."
    check:
      command: "grep -qF 'Mirror workers' docs/BATCH.md && node --test tests/mirror-workers.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs"
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: "The whole suite passes, including scan and operator documentation checks. Required ci-ok on the final PR head supplies suite-green evidence; record run id, head SHA and result in the PR body. Leave this unmarked until evidence exists and follow AGENTS.md's local test restrictions."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a189de-104c-7bc2-8b84-c8a97d9dc16a, usage: { input: 205285, cache_read: 9410560, output: 30218 } }
---

Connect native Mirror to unattended worker boundaries after interactive dispatch. Orbit sends the assigned brief/worktree, observes native process/session events, and keeps unit-end and CI acceptance. Mirror owns inference/tools; supervisors keep their current roles.

Ownership: chain capabilities/model selection, plan validation, launcher/monitor, run event validation and budget/headroom consumers; ops/dispatch_headless.mjs and its shell entry; tests/mirror-workers.test.mjs plus existing worker regressions; docs/BATCH.md, docs/PROVIDERS.md and dispatch docs. Reuse the shared adapter and native identity/actuals work; do not create a second launcher/parser.

Evidence: chain/harnesses.mjs:1–9 holds capabilities, not native execution; chain/launch-agent.sh:189–198 branches on current harnesses; ops/dispatch_headless.mjs:39–52 has two command/event adapters. NF-MV8S57RUSFLF supplies headless dispatch, EN-MVHPYZ2OF657 the registry and NF-MVHPYZ7FAHYF the ledger/gate.

The prerequisite adapter must establish a supported unattended interface. If upstream cannot supply one, report the precise limitation and leave this capability unavailable, not falsely complete. Do not scrape interactive screens into a pretend stable API or rebuild Mirror's agent loop. Model/provider fields and additive record identities are schema-adjacent: preserve old records and never require a database migration. Keep secrets in native/user configuration, out of plans, argv logs and run records; do not implicitly use OpenAI/Anthropic credentials.

Document version, supported launch sites, provider-held spend caps and unavailable capabilities. Out of scope: changing supervisor/reviewer/seedling seats, generic service architecture, GPU hosting and a comparative benchmark. CH-MVHREO6SD9QN remains a distinct Codex trial, not a dependency or Mirror qualification result.

## Decisions from the seedling

Operator decision (2026-10-26): the goal is to reduce Codex/OpenAI and Claude/Anthropic token spend, avoiding their model usage where possible. A hosted Beam route must be assessed by which model endpoints actually receive requests, not by the local CLI's name. The operator also requested verification that CH-MVHREO6SD9QN is unfinished; distinguish task status and missing evidence from proof that no run occurred.

Operator decision (2026-10-26): commit to incorporating Mirror as the native Beam harness. Use the provider's own toolset and connect Orbit at its boundaries, with independent components rather than configuring Codex to impersonate the native route. A Beam-in-Codex versus Beam-in-Mirror comparison is not a prerequisite; native Mirror is selected. Hosted inference remains the chosen deployment route. This supersedes the earlier comparison proposal and conditional Mirror preference.

Agent decision (2026-10-26, yolo): deliver a native Mirror boundary adapter, then BACKLOG dispatch with session lifecycle, then BATCH workers as three dependent implementation tasks. Why: the operator committed to the native harness and identified dispatch as the concrete use; process/session primitives must precede consumers. Mirror keeps its native model/tool loop; Orbit keeps task eligibility, worktree ownership, permissions policy, monitoring and completion evidence. No generic worker framework, remote state service, self-hosted GPU stack or comparison research is introduced. Other seats such as supervisors and read-only brainstorm/review flows are explicitly unsupported by this first cut until individually qualified, rather than silently mapped to another harness. No agent-role replacement is inferred from adding a worker option. Alternatives: one all-provider refactor before adding Mirror (rejected: expands scope beyond the required native connections); one monolithic Mirror rollout across every role (rejected: couples interactive delivery to unqualified headless and read-only interfaces).

Agent decision (2026-10-30, yolo): a BATCH launch on Mirror requires the operator's own trust of the main checkout (the resolved folder in `trusted_directories` of `~/.mirror/config.json`) and refuses otherwise, before anything is held or logged, with "open mirror interactively there once"; Orbit records trust only for the task worktrees it cuts (the Ops dispatch and `orbit dispatch --headless --provider mirror`, which reuse the EN-MVOJ0ANQA7FO decision). Why: the unit starts in the main checkout like a Claude or Codex unit and cuts its worktree itself, and that checkout is the operator's, not a folder Orbit made for the task; one interactive `mirror` there is the same consent Mirror asks for, given once. Alternatives: Orbit writes the main checkout into `trusted_directories` on the first launch (rejected: widens the trust Orbit grants from folders it cut to the operator's own checkout, silently); launch the unit inside a pre-cut worktree Orbit trusts (rejected: a different unit contract from the other harnesses, with the worktree cut before the agent reads the handover).

Agent decision (2026-10-30, yolo): a Mirror plan names its hosted route explicitly (`engine.model_provider: openrouter` beside `engine.model`), as the open-weight door does for Codex: the `mirror` registry row's `model_pattern` matches nothing, so every model enters by a row and plan-check requires the pair. Why: the route decides which endpoint receives the requests and whose dollars they are, and the seedling asked that it be assessed by the endpoint, not the CLI's name; a plan that could omit it would fail open onto a route nobody chose. Alternatives: fill `model_provider` from the row when absent (rejected: an implicit account selection the plan never states); a harness-level `--api` setting in `.orbit/config.json` (rejected: moves the route off the plan snapshot the run keeps).

Agent decision (2026-10-30, yolo): the Mirror monitor records how the CLI ended as a new run-log event, `agent-exited` (the adapter's state, exit code and failure kind), beside `agent-usage`, and the launch and usage events gain an optional `host`; all additive, old records unchanged. Why: Mirror's exec prints no event stream, so the turn's ending has no other record a supervisor or ledger can read, and a `failed` or `answered` turn must stay distinct from the unit's own `unit-end`. Alternatives: fold the state into `agent-usage` (rejected: usage is absent when the store is unreadable, and then the ending would be lost); write it only to the agent log (rejected: unreadable by the run's consumers without a second parser).

## Tests that prove it

Continuation verification (2026-10-30): rebased the inherited staged implementation onto origin/main. The installed
reflection-mirror 0.1.1 source confirms fresh `exec -` turns, stderr session notices, interactive directory consent,
and the absence of unattended resume. Verification uses fixture processes and source-shaped SQLite/protobuf records;
no model requests, credentials, installation or machine configuration were used. CH-MVHREO6SD9QN is still TODO:
docs/research/model-intake-harnesses.md records a successful stage-0 Codex request on 2026-10-22, while its unit ledger,
gate verdict and operator admission remain unfilled. That missing completion evidence does not prove no run occurred,
and neither its grant nor its stage-0 result qualifies Mirror.

New tests/mirror-workers.test.mjs drives the actual exported/CLI entry points against a fixture native executable and source-backed session/event records. Use scratch adopted repositories and temporary HOME with allow-listed environments, following tests/helpers/ops-fixture.mjs and tests/dispatch-headless.test.mjs. Stubs stand in for the external process, never the adapter/consumer under test. Assert observable launch, session, status, usage and failure outcomes; do not merely count calls or inspect private fields. Named negative cases cover the criteria's own failure boundaries. The new file is intentionally absent at mint time, so its check fails before implementation; existing suites supply compatibility coverage.

Run orbit test affected after the final change and its listed tests from the repository root, plus non-suite criterion checks. Run zsh -n on changed zsh and shellcheck -S warning on changed sh/bash. Full suite evidence follows AGENTS.md through CI; do not mark suite-green from fixtures or run npm test as a unit agent. No lifecycle install/update from a dev copy.

No paid model calls, provider signup, credential inspection or live-machine setup is authorised by this task. CH-MVHREO6SD9QN's old grant is Codex-specific and does not transfer. A live Mirror trial needs a separately agreed endpoint, spend cap and run authorisation; fixture integration must not be described as real-model qualification.
