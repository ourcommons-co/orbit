---
id: EN-MV6CIQ5VHRPR
title: Record the CLI version on agent-launched
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`agent-launched` carries an optional `cli_version` (string): the launcher reads the provider CLI's version once at launch (`claude --version` or `codex --version`, trimmed) and logs it; when the read fails the field is absent, never empty or zero. A test launches a dry-run unit with a stubbed CLI on PATH that prints a version and asserts the field on the `agent-launched` line, and one with a stub that fails and asserts the field is absent; old run logs without the field still validate."
    check:
      command: "node --test tests/run.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/BATCH.md's run-log event contract lists `cli_version` on `agent-launched` as optional, with absent meaning unknown."
    check:
      command: "grep -q 'cli_version' docs/BATCH.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-program-runtime-0-1, unit: 7, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 645, cycle_minutes: 36, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Two research reports name the same hole: `agent-launched` records the model and budget but not the CLI version
(docs/research/delivery-evaluation-baseline.md:76 and :271; docs/research/prefix-stability-follow-up.md:253). The
version changes the prompt-cache key and provider behaviour, so no cost or cache figure from two runs can be compared
without it, and the delivery baseline RS-MV6CIPWHJBYB has to read it from transcripts by hand (prefix-stability
read 2.1.285 that way). The launcher already runs the CLI it launches, so the version is one more read at launch.

## What to do

- In the launcher path that writes `agent-launched` (chain/run.mjs:87 defines the event; chain/launch-agent.sh and
  the Claude and Codex monitors supply its fields), read the CLI's version once, with a short timeout, and log it as
  `cli_version`. A failed read logs nothing for the field.
- Extend the event's optional fields (chain/run.mjs:87) so old logs stay valid: absent means unknown.
- Tests as AC1: the dry-run launch over a stubbed CLI on PATH (tests use stubbed tools and a temporary HOME; see
  tests/run.test.mjs and tests/helpers/chain-project.mjs), one stub that prints a version and one that fails.
- docs/BATCH.md: the field in the event contract.

## Decisions

- Agent decision (2026-10-24, yolo): probe once in the shared launcher with a two-second deadline and pass its JSON-encoded result to each publisher. Why: every launch path records the same fact without invoking the CLI again. Alternatives: probe separately in each publisher (rejected: duplicates logic and can read a different version); recover the version from transcripts (rejected: leaves launch-time comparisons dependent on later manual extraction).
- Agent decision (2026-10-13, yolo): one optional string field on `agent-launched`, not a new event. Why: the two reports asked for exactly this, and old logs stay valid. Alternatives: a `cli` event per run (rejected: a second record for one fact); reading the version from the transcript later (rejected: the baseline had to do that by hand, which is the problem).

## Related

- RS-MV6CIPWHJBYB (TODO): the delivery baseline, whose next capture needs this.
- docs/research/delivery-evaluation-baseline.md and docs/research/prefix-stability-follow-up.md: the reports that named it.
