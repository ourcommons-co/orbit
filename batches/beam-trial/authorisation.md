# Grant for the beam-trial run

This file is the run's own grant (docs/BATCH.md, section 3.5): it outranks the standing grant for this plan and
narrows it. The terms are the trial's as proposed (CH-MVHREO6SD9QN; docs/research/model-intake-harnesses.md,
"Bounded trial"); the operator granted them on 2026-10-22 (section "Granted" below). The run still waits on the
key being in the environment and on stage 0 being recorded.

## Terms

- **Model and host.** `reflection/beam-1.0-501b-a23b` served by OpenRouter, through Codex (`engine.provider: codex`,
  `engine.model_provider: openrouter`). The provider table lives in the machine's Codex config; the key is a
  metered OpenRouter key in the shell environment (`OPENROUTER_API_KEY`), never in a plan, a brief or this file.
- **Units.** At most five, each a docs task or a bugfix at two points or fewer, chosen with `reason: gate-trial`:
  the five in `PLAN.md`.
- **Dollar cap.** USD 25, held at the provider as a hard spend limit on the key. Orbit cannot see a Codex unit's
  dollars at a custom provider (its ledger rows carry `cost_usd` unknown), so the cap is the provider's, not a plan
  limit.
- **Stop rule.** Stop the run at the first of: the cap reached; a `coordinator-refused`, `second-crash` or `budget`
  event; a unit that sends a request to any host but the provider's; a `turn.failed` whose message names a parse
  error on the wire. Each is a sign the door, not the model, is wrong; the operator decides whether the run resumes.
- **Before the first unit.** Stage 0, one request against the real endpoint from a temporary-HOME setup, recorded in
  the research note's `## Trial record` (`cached_tokens` present or absent, `reasoning` items forwarded or not).
- **Nothing else changes.** Merge through the agent brief only, no migrations, no unattended mints, no production
  write, no force push, no `--admin`, no `orbit update` or `install.sh`.

## Granted

Granted by the operator on 2026-10-22, on the handoff note that set out the terms above (the model
`reflection/beam-1.0-501b-a23b` via OpenRouter, at most 5 units of docs or two-point bugfix kind, a USD 25 cap at
the provider, the research note's stop rule): "Beam trial is granted, I am working on getting you the
openrouter_api_key now." The go-ahead for stage 0 and for the run itself are separate words, given when the key
is in place.

## Go (2026-10-30)

The operator said go for the run on 2026-10-30, in the session that refreshed this plan: "beam trial go I still have
24 dollars". Stage 0 had been recorded on 2026-10-22 (docs/research/model-intake-harnesses.md, "Trial record"), so
this is the go for the run itself. The cap is the key's prepaid OpenRouter balance at the start, USD 24 by the
operator's reading, under the USD 25 term above; the same key also pays for design-map reranking (Jev 1.14, about
USD 0.001 a search since #908), which draws on it at the same time. The five units were replaced because the
first five closed before the run started (PLAN.md, "Why these five"); every other term above is unchanged.
