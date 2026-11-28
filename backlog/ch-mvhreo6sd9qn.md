---
id: CH-MVHREO6SD9QN
title: "Run the bounded open-weight trial: Beam 1.0 through the Codex door, at most five units, USD 25 at the provider, under the evaluation gate"
type: CH
status: BLOCKED
owner: operator
stream: implement
kind: docs
points: 2
depends_on:
  - EN-MVHRENGU7JFE
  - NF-MVHPYZ7FAHYF
blocked_reason: "Codex-door Beam trial parked: OpenRouter rejects tool-result continuations for Beam's upstream (RS-MVU7LQEKURME, #941). Unblock with a Reflection API key for a direct-endpoint probe, or an OpenRouter fix re-checked by the same probe."
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Review item: docs/research/model-intake-harnesses.md gains a `## Trial record` section stating the grant the operator signed (the provider, the model id, the prepaid balance or hard spend limit of at most USD 25, the plan and its at most five units of docs or two-point bugfix kind, the stop rule), stage 0's result against the real endpoint (`cached_tokens` present or absent, `reasoning` items forwarded or not, recorded before any unit ran), each unit's ledger row (`ops/backlog_cli.mjs ledger --gate codex/<model>`), the verdict the gate computed, and the operator's admit-or-reject decision with its reason. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/model-intake-harnesses.md; grep -q '^## Trial record' $f && grep -qE '^Codex-door outcome: (admitted|rejected|closed)' $f"
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: "The trial's plan under batches/ names `engine.provider: codex`, `engine.model_provider` and the Beam model id, has at most five units, and its authorisation file records the dollar cap and the stop rule; the plan passes `orbit chain plan-check`."
    check:
      command: "p=$(grep -l 'beam-1.0' batches/*/PLAN.md | head -1); test -n \"$p\" && node chain/plan-check.mjs \"$p\" && test \"$(grep -c '^  - id:' \"$p\")\" -le 5"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) included.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/research/model-intake-harnesses.md }
    - { kind: doc, ref: docs/research/routing-evidence.md }
    - { kind: path, ref: chain/harnesses.mjs }
    - { kind: interface, ref: "ops/backlog_cli.mjs ledger --gate" }
  outputs:
    - { kind: doc, ref: docs/research/model-intake-harnesses.md, ac: [AC1] }
    - { kind: path, ref: batches/beam-trial/PLAN.md, ac: [AC2] }
  effects:
    writes: [docs/research/model-intake-harnesses.md, batches/beam-trial/PLAN.md, batches/beam-trial/authorisation.md]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1582)

Still BLOCKED. The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. A spec block was added and AC1's check was made to fail until
the outcome is recorded.

**The block is real, and the task may be superseded.** Both prerequisites are DONE, and so are all five units of
the trial plan. Since this was written, Beam runs natively through Mirror on Reflection's own API: the operator
admitted it as a standing lane (docs/research/model-intake-harnesses.md), the Router has a `beam-low` profile, and
the Reflection key is in use. So half of unblock route (a), "a Reflection API key", is met. But the probe in (a)
assumes an endpoint that Reflection does not document and Codex no longer supports, so (a) looks unreachable, and
route (b), an OpenRouter fix, has not been re-checked.

**The operator's step:** decide whether this is closed as superseded by the Mirror route. If not, give a new go and
fund the re-probe. An agent can then run the probe, choose the units, re-run the plan check and write the record.

AC1 used to pass with nothing done: the trial-record heading exists and the other words appear in placeholder
text. It now requires a line starting `Codex-door outcome:` with admitted, rejected or closed. AC2 passes early by
design: it is a precondition on the plan, which exists and is within its five units. It spends up to USD 25 at a
provider, hence `consequence: high`.

Proposed by RS-MVHOIHN9S1WO (docs/research/model-intake-harnesses.md, "Bounded trial"). Stage 2 of the evaluation
gate in docs/research/routing-evidence.md: at most five real units of low-risk kinds on the candidate, chosen by the
planner with `reason: gate-trial`, with the ledger recording them like any unit. The candidate is Reflection's Beam 1.0
501B-A23B (Apache 2.0) on a hosted Responses endpoint (OpenRouter was the one confirmed on 2026-10-21), through
`engine.provider: codex` with the per-plan provider EN-MVHRENGU7JFE adds. The cap is USD 25, held at the provider as
a prepaid balance or a hard spend limit, because Orbit cannot cap a Codex unit's dollars; the stop rule is the
research note's (the cap; a `coordinator-refused`, `second-crash` or `budget` event; a request to any host but the
provider's; a `turn.failed` naming a parse error on the wire). Admit: all five land first time or within one CI
retry, no refusal or crash, median cycle minutes within 1.5× the incumbent's on the same kinds, under USD 2 a unit.
Reject: a stop-rule event attributable to the model, or two of five units failing CI twice.

Operator-owned: the grant, the provider account and its key are the operator's; an agent writes the plan and the
record. Nothing runs before stage 0 (one request against the real endpoint from the temporary-HOME setup the research
used) is recorded. No subscription is bought; the key is a metered one with the cap on it.

Out of scope: a second candidate (Muse Spark Open, or Muse Wonder through Meta's published Codex recipe) and any
change to the gate's thresholds, which live in routing-evidence.md.

Door landed (EN-MVHRENGU7JFE, routing unit 3): a plan names `engine.model_provider: <id>` beside `engine.provider:
codex` and `engine.model`, the id being the `provider` of the model's row in chain/harnesses.mjs `MODELS`; the Beam
id needs its row there (harness `codex`, the trial's provider id) before AC2's plan-check passes. The provider table
stays in the machine's Codex config (docs/BATCH.md, "The open-weight door").

## Agent decisions

Agent decision (2026-10-22, yolo): `engine.reason` becomes a plan field with the routing-evidence note's enum, kept on the run snapshot. Why: the units are chosen with `reason: gate-trial` and the ledger reads the snapshot's `engine.reason`, which no plan schema carried. Alternatives: prose only in the plan body (rejected: the ledger rows would still show `?`); a separate routing file beside the plan (rejected: a second file for one word, and the snapshot is what the ledger reads).

Agent decision (2026-10-22, yolo): a row-only model id whose row names a provider requires `engine.model_provider` in plan-check. Why: the research verified a launch without the selection goes to OpenAI with the Beam id; refusing the plan is earlier than the stop rule. Alternatives: keep the fail-open shape and rely on the stop rule (rejected: a paid, misrouted request before the stop); a `default_provider` field on each harness row (rejected: the pattern already says which ids are the harness's own).

Agent decision (2026-10-22, yolo): the model id keeps OpenRouter's slug with its `/`; plan-check's id check and the gate's `<harness>/<model>` parser accept one. Why: Codex passes `--model` through unchanged, so the id must be the slug the host serves. Alternatives: an alias id without the vendor prefix (rejected: the launch would send an id OpenRouter does not serve); a separate `host_model` field mapped at launch (rejected: two names for one model in every reader).

Agent decision (2026-10-22, yolo): `batches/beam-trial/authorisation.md` lands with the terms and a "Granted" section quoting the operator (first drafted as "Not yet granted"; the operator granted it the same day: "Beam trial is granted"). Why: AC2 asks for the authorisation file to record the cap and the stop rule, and the words are the operator's to add. Alternatives: omit the file until the grant (rejected: the plan would fall inside the standing grant and carry no cap or stop rule); a draft under another name (rejected: a start would read the standing grant instead of the trial's terms).

## Operator approval

Granted by the operator on 2026-10-22, on the handoff note that set out the terms (the model `reflection/beam-1.0-501b-a23b` via OpenRouter, at most 5 units of docs or two-point bugfix kind, a USD 25 cap at the provider, the research note's stop rule): "Beam trial is granted, I am working on getting you the openrouter_api_key now." Quoted in batches/beam-trial/authorisation.md. The go for stage 0 and for the run are separate words, given once the key is in the environment.

Agent decision (2026-10-22, yolo): the five units are DO-MV4DWZQNE2IM, DO-MV8PXAKBYIK7, BF-MV60OAWALZ9T, T-MVI3YB5ZDS78 and T-MVIAADD8LA9H. Why: the smallest open docs and one-point bugfix tasks on disjoint surfaces, none operator-owned, none depending on another. Alternatives: five docs tasks (rejected: only three open docs tasks are at most two points, one of them this task); include DO-MVFY8EB7VJZI (rejected: its AC1 is already done on main, only suite-green remains).

Operator decision (2026-10-29, at plan review): the OpenRouter key is in the environment with a prepaid balance of
USD 24.52 remaining; that balance also funds the Jev re-test T-MVSRHPC595QM, in flight. The trial runs after that
re-test finishes, re-reading the balance then; the cap is the balance at start, at most USD 25. BF-MV60OAWALZ9T,
one of the five planned units, closes on 2026-10-29 outside the trial, so the plan picks a replacement one-point
task of the allowed kinds. The go for stage 0 and for the run remain the operator's separate words.

## Tests that prove it

- The plan-check run in AC2 and the record's greps in AC1; the ledger rows are read by the gate runner
  NF-MVHPYZ7FAHYF builds, whose own tests fix the arithmetic.
- tests/scan.test.mjs over the record: no key, no account name, no home folder.

Operator decision (2026-10-30, at Juncture 3): "beam trial go I still have 24 dollars". Stage 0 was recorded on
2026-10-22 (docs/research/model-intake-harnesses.md, Trial record), so this is the go for the run. The five units
in batches/beam-trial/PLAN.md, all closed before the run could start, are replaced by BF-MVTEXCPRUDP7,
BF-MVTHOF42T3CB, BF-MVTFBPFS5XYS, BF-MVTHB3NU2BYH and T-MVTP1RMMMNKM (open bugfixes of one or two points that no
other lane holds); the cap is the key's balance at start, about USD 24, which the design-map Jev reranker also draws
on. The run is started from the installed copy once this plan lands; its supervisor is Claude (`chain.supervisorModel`).
Why: the grant's terms are unchanged and only the unit list was stale. Alternatives: wait for the original five to
reopen (rejected: they are done); let the run's planner pick at start (rejected: the plan must name its units to pass
plan-check and the gate's reason field).

Trial result (2026-10-30): run `2026-10-30-beam-trial-2` stopped under the stop rule at unit 1's second model
request (HTTP 200 stream carrying `invalid_prompt`, 400). RS-MVU7LQEKURME (#941) isolated it: the failure follows the
replayed `function_call_output` whether or not the `reasoning` item is present, every Codex 0.165 setting fails,
`wire_api = "chat"` is no longer supported, and a minimal control drew the upstream (CoreWeave) error that the
assistant turn is missing its reasoning (`reasoning_content` or `allow_missing_thinking=true`). So Codex sends a
standard Responses continuation and the fault is most likely OpenRouter's Responses-to-upstream translation for
Beam's current upstream, not Codex and not the model. The gate's admit-or-reject question was never reached.

Agent decision (2026-10-30, yolo): park this trial BLOCKED rather than close it, release its five units to the lanes, and draft an OpenRouter bug report for the operator to send. Why: the blocker is most likely OpenRouter's translation, two Codex routes remain untested (Reflection's own OpenAI-compatible endpoint, and an OpenRouter-side fix or another upstream), and holding five small bugfixes for a stopped run wastes lane time. Alternatives: close the trial as "Codex cannot run Beam" (rejected: the evidence points at OpenRouter, so that would record the wrong cause); resume the run now (rejected: the same 400 would recur on every unit); move straight to the Mirror route (rejected: another untested third party while a direct Codex route is still open).

Unblock when either: (a) a Reflection API key is in the environment and a two-request probe of Codex against
Reflection's own endpoint (Responses API, one tool call) completes, then point the plan's provider there; or (b)
OpenRouter fixes reasoning preservation on tool continuations for this model, re-checked with RS-MVU7LQEKURME's
probe. Resume with `orbit chain start batches/beam-trial/PLAN.md <new run id> --first-unit 1` after re-choosing units.
