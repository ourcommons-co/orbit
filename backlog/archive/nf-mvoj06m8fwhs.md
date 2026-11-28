---
id: NF-MVOJ06M8FWHS
title: "Add a native Mirror process and session adapter for hosted Beam"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: ["EN-MVHPYZ2OF657"]
blocked_reason: null
unblock: { kind: build, effort: hard }
created: 2026-10-26
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-26-i-want-to-add-the-option-of-using-beam-by-reflec.md" }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "An exported adapter launches the native Mirror executable with the task brief, worktree, explicit hosted provider/model and selected permission mode. A process-boundary fixture proves exact argv/cwd, including quotes/spaces; missing executable/configuration, unsupported invocation and native errors fail clearly without launching Claude/Codex or changing the provider. Orbit implements no inference or tool loop."
    check:
      command: "node --test tests/mirror-adapter.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The adapter reads qualified native events or documented session records into identity, progress, completion, failure and known usage. Tests cover partial/malformed records, unknown events, duplicate cumulative usage and absent identity/cost. Missing measurements stay unknown; process exit alone does not establish task success."
    check:
      command: "node --test tests/mirror-adapter.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Resume selects the exact native session/worktree/model/provider; mismatches refuse. Cancellation terminates owned children and releases resources within a bound. Capabilities distinguish supported interactive, unattended, resume, usage and permission interfaces; unverified capabilities are not advertised."
    check:
      command: "node --test tests/mirror-adapter.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/PROVIDERS.md includes Mirror native adapter; docs/PROVIDERS.md names only the launch sites and capabilities actually implemented, checked against the pinned native CLI. Documented commands/paths are paired with fixture and operator-doc checks; proposed later roles are labelled proposed."
    check:
      command: "grep -qF 'Mirror native adapter' docs/PROVIDERS.md && node --test tests/mirror-adapter.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes, including scan and operator documentation checks. Required ci-ok on the final PR head supplies suite-green evidence; record run id, head SHA and result in the PR body. Leave this unmarked until evidence exists and follow AGENTS.md's local test restrictions."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 10.503093, session: 10dc25e8-51ae-4c80-a8fe-c8c9580aac53, usage: { input: 1508, cache_creation: 219317, cache_read: 6579690, output: 89135 } }
---

Build the narrow provider-native boundary needed by dispatch and chain. Mirror owns its toolset, conversation and hosted inference; Orbit supplies work and observes results. First target: Beam through OpenRouter. An environment key alone does not select Mirror's provider, so preserve explicit host/model selection.

Qualify a pinned release's help, official docs and source before choosing flags or record parsers. Sources: https://github.com/reflection-oss/mirror/blob/main/mirror-cli/README.md and https://developers.reflection.ai/coding-agents-quickstart . The README establishes --api openrouter, --model and native resume, but this seedling has not qualified a headless/event contract. Do not invent Codex-shaped Mirror flags. Record fixture provenance: official source, captured no-model behaviour or synthetic failure. Use non-paid isolated evidence when possible. If a required native interface is unavailable, report the specific constraint; do not recreate Mirror or reopen the settled model selection.

Ownership: shared Mirror adapter module (location chosen for ops and chain consumers), tests/mirror-adapter.test.mjs and docs/PROVIDERS.md's Mirror native adapter section. Document checked version/date, source URLs, native instructions/skills, permissions/guard gaps, authentication setup and capability limitations. Mark later consumer integrations proposed; do not globally advertise an executable mode before its consumer is wired.

Evidence: chain/harnesses.mjs:1–9 leaves native launch/readers in code; docs/PROVIDERS.md:96–114 lists contracts. EN-MVHPYZ2OF657 supplies the existing registry. RS-MVHOIHN9S1WO, EN-MVHRENGU7JFE and CH-MVHREO6SD9QN are historical Codex intake/trial work, not a reason to route Mirror through Codex.

Non-goals: general worker framework, service bus, remote state, GPU hosting, inference proxy, Mirror fork, changing Codex config, CLI installation into the operator's live environment. Consumer wiring is in the next two tasks.

## Decisions from the seedling

Operator decision (2026-10-26): the goal is to reduce Codex/OpenAI and Claude/Anthropic token spend, avoiding their model usage where possible. A hosted Beam route must be assessed by which model endpoints actually receive requests, not by the local CLI's name. The operator also requested verification that CH-MVHREO6SD9QN is unfinished; distinguish task status and missing evidence from proof that no run occurred.

Operator decision (2026-10-26): commit to incorporating Mirror as the native Beam harness. Use the provider's own toolset and connect Orbit at its boundaries, with independent components rather than configuring Codex to impersonate the native route. A Beam-in-Codex versus Beam-in-Mirror comparison is not a prerequisite; native Mirror is selected. Hosted inference remains the chosen deployment route. This supersedes the earlier comparison proposal and conditional Mirror preference.

Agent decision (2026-10-26, yolo): deliver a native Mirror boundary adapter, then BACKLOG dispatch with session lifecycle, then BATCH workers as three dependent implementation tasks. Why: the operator committed to the native harness and identified dispatch as the concrete use; process/session primitives must precede consumers. Mirror keeps its native model/tool loop; Orbit keeps task eligibility, worktree ownership, permissions policy, monitoring and completion evidence. No generic worker framework, remote state service, self-hosted GPU stack or comparison research is introduced. Other seats such as supervisors and read-only brainstorm/review flows are explicitly unsupported by this first cut until individually qualified, rather than silently mapped to another harness. No agent-role replacement is inferred from adding a worker option. Alternatives: one all-provider refactor before adding Mirror (rejected: expands scope beyond the required native connections); one monolithic Mirror rollout across every role (rejected: couples interactive delivery to unqualified headless and read-only interfaces).

## Tests that prove it

New tests/mirror-adapter.test.mjs drives the actual exported/CLI entry points against a fixture native executable and source-backed session/event records. Use scratch adopted repositories and temporary HOME with allow-listed environments, following tests/helpers/ops-fixture.mjs and tests/dispatch-headless.test.mjs. Stubs stand in for the external process, never the adapter/consumer under test. Assert observable launch, session, status, usage and failure outcomes; do not merely count calls or inspect private fields. Named negative cases cover the criteria's own failure boundaries. The new file is intentionally absent at mint time, so its check fails before implementation; existing suites supply compatibility coverage.

Run orbit test affected after the final change and its listed tests from the repository root, plus non-suite criterion checks. Run zsh -n on changed zsh and shellcheck -S warning on changed sh/bash. Full suite evidence follows AGENTS.md through CI; do not mark suite-green from fixtures or run npm test as a unit agent. No lifecycle install/update from a dev copy.

No paid model calls, provider signup, credential inspection or live-machine setup is authorised by this task. CH-MVHREO6SD9QN's old grant is Codex-specific and does not transfer. A live Mirror trial needs a separately agreed endpoint, spend cap and run authorisation; fixture integration must not be described as real-model qualification.

Operator decision (2026-10-29, at plan review): the Mirror CLI is not installed on the dev machine; the operator installs and authenticates a pinned release on 2026-10-29. Until then this task and its two consumers (EN-MVOJ0ANQA7FO, EN-MVOJ0ATHSDVY) stay TODO and are candidates for the second night program, not the first. A unit that finds no executable reports that constraint rather than stubbing the install.

## Agent decisions

Agent decision (2026-10-30, yolo): deliver the brief to `mirror exec -` on stdin rather than as a prompt argument. Why: exec reads `-` from stdin to EOF (noninteractive.read_prompt), which carries any brief byte for byte, including a leading dash the intermixed parser would read as a flag, and keeps the argv short; the fixture still proves the exact argv, cwd and the stdin bytes. Alternatives: the brief as the positional prompt (rejected: a leading-dash or very long brief trips argparse and ARG_MAX, which the release's own comment warns about); a brief file Mirror reads itself (rejected: no such flag in 0.1.1).
Agent decision (2026-10-30, yolo): read usage from Mirror's agent store (`state.db` AgentMessage protobufs) with a minimal wire decoder, pinned to the release's field numbers and checked against payloads its own descriptors encoded. Why: exec prints no usage, and the per-request Usage records are the only native measurement; the decoder reports unknown for anything it cannot normalise. Alternatives: leave usage always unknown (rejected: AC2's duplicate and absent-usage rules would be vacuous and the consumer would meter nothing); parse the worker's text logs (rejected: unversioned free text, and `debug` logs would carry the key).
Agent decision (2026-10-30, yolo): the adapter reads Mirror's per-directory consent and never writes it, and offers no registry row, plan key or launch site. Why: trust is the operator's grant in their own config, and advertising an executable mode before a consumer is wired is what the task forbids; both are easy to add in the consumer tasks. Alternatives: write `trusted_directories` for a fresh worktree at launch (rejected: it edits the operator's Mirror config from a unit, which the operator's note forbids); add a `mirror` harness row now (rejected: run-log and plan validation would accept a provider nothing launches).
Agent decision (2026-10-30, yolo): the module lives in `lib/mirror-adapter.mjs`. Why: `lib/` already holds modules both ops and chain import (codex-agents, task-claims), and the consumers are one of each. Alternatives: `chain/mirror.mjs` beside `chain/codex.mjs` (rejected: ops' dispatch consumer would import from chain); `ops/mirror_adapter.mjs` (rejected: the BATCH worker consumer lives in chain).
