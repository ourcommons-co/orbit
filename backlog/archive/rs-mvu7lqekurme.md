---
id: RS-MVU7LQEKURME
title: Find which replayed item OpenRouter rejects in Codex's second Responses request for Beam
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/model-intake-harnesses.md's `## Trial record` gains a `### Second-request probe (2026-10-30)` subsection that reproduces the beam-trial-2 failure with the smallest tool-using Codex turn against the real endpoint (temporary CODEX_HOME carrying only `[model_providers.openrouter]`, model `reflection/beam-1.0-501b-a23b`, one trivial tool call so a second request must replay `reasoning` and `function_call_output` items), then isolates the cause: which replayed item type (reasoning, function_call_output, or both) makes OpenRouter return 400 `invalid_prompt`, with the request shape and response body excerpt for each variant, and whether any Codex setting (for example a reasoning or summary option, or `wire_api`) avoids it. It ends with a one-line verdict: a setting that fixes the door (named), or no fix in Codex's configuration (so the door is unusable for Beam until upstream changes). Spend stays under USD 1; record the requests made."
    check:
      command: "grep -q '^### Second-request probe (2026-10-30)' docs/research/model-intake-harnesses.md"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (no key, no account name, no home folder in the record) included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18a3c-b4f9-7190-96aa-068dea06e217, usage: { input: 100533, cache_read: 2689920, output: 19032 } }
---

Found by the supervisor of run `2026-10-30-beam-trial-2` (CH-MVHREO6SD9QN, batches/beam-trial/), which could not mint
it under the run's `mint: none`. Unit 1 (BF-MVTEXCPRUDP7) launched on Beam through Codex and OpenRouter. The first
model request, about 140k input tokens with no tool output yet, was accepted; the agent read two files; the second
request, the first to send back the model's `reasoning` items and its `function_call_output` items, failed with
`Model call failed: invalid request (400)`, which Codex records as `invalid_prompt`. Not a context overflow (Beam's
window is about 1M tokens). Stage 0 (2026-10-22) was a single request with no tools, so a multi-request turn had never
been tested. The supervisor stopped the run under the authorisation's stop rule (a door fault, not the model's) and
left resumption to the operator; `next` still offers one recovery of unit 1. Spend so far: 140,567 input and 85
output tokens.

Root-cause hypothesis: OpenRouter's Responses endpoint rejects one of the item types Codex replays on the second
request, most likely the `reasoning` item (the stage-0 rollout showed Beam returns plain-text `reasoning_text` with
`encrypted_content: null`, a shape OpenAI's own replay does not use). Confirm or refute by sending the same second
request with each item type removed in turn.

The operator has not decided whether the trial resumes; this task gives that decision its evidence. If a setting fixes
the door, the trial resumes with `orbit chain start batches/beam-trial/PLAN.md <new run id> --first-unit 1`; if not,
the Codex-door trial closes on this record and Beam runs through the native Mirror route (NF-MVOJ06M8FWHS,
EN-MVOJ0ANQA7FO, EN-MVOJ0ATHSDVY, landed 2026-10-29/30).

## Tests that prove it

- The probe's requests and responses recorded in the subsection (shapes and excerpts, never the key), and AC1's
  heading check; tests/scan.test.mjs over the record.

## Result

The isolated Codex 0.165.0 turn reproduces the failure after one `printf READY` tool call. Removing reasoning
still fails; removing `function_call_output` succeeds but asks for the tool again. None of the tested Codex
settings fixes the continuation. The research note and sanitized JSON record preserve all 20 inference requests,
reported successful-call cost USD 0.00842552 and a conservative all-request bound USD 0.646144. The trial was not
resumed; its operator-owned decision remains with CH-MVHREO6SD9QN.

Agent decision (2026-10-30, yolo): use a bounded loopback capture relay and exact captured-body ablations. Why: this preserves Codex's replay while enforcing the probe's spend authority. Alternatives: uncaptured direct CLI calls (rejected: they cannot establish equality of the compared request bodies); synthetic-only requests (rejected: they do not reproduce the actual Codex continuation).

Design map: not applicable (empirical research record; no design rationale).
Lesson: none.

AC1's heading and offline evidence checks pass. AC2 remains pending the final PR head's ci-ok; closure is proposed
conditional on that evidence and merge. The full suite is not run locally.
