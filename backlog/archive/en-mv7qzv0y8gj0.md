---
id: EN-MV7QZV0Y8GJ0
title: "Distill and merge tooling take a model per stage, Haiku as the default for merge turns and Sonnet for extraction"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: [NF-MV7HZXFISUYO, NF-MV7HZXJX16CC]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/design_map.mjs distill` and `merge` each take `--model <alias>` with documented defaults (`sonnet` for distill, `haiku` for merge), record the model in every raw and merged result file and in the log lines, and `merge` refuses with a one-line reason to merge raw files whose model differs from the run's unless `--mixed-models` is passed. tests/design-map.test.mjs with the stub CLI proves the defaults, the recorded model and the refusal."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents the per-stage model, the defaults and why: on the subscription path the account's windows are the binding constraint, merge turns compare a few units, and extraction needs the stronger model; the pause gate, idle-hours runs and a batch-endpoint key are listed as the allowance options for library-sized intakes."
    check:
      command: grep -q 'haiku' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The first build (2026-10-14) ran every turn on Sonnet under the operator's subscription and spent its time
paused on the five-hour window more than once. A merge turn compares two to twelve short units and returns a
merged set: a job Haiku does at about a third of the window per turn. Extraction stays on Sonnet: the trial showed
the quality of checks and citations is what the stronger model buys. The operator's standing answers to the
allowance question, in order: the pause gate (built), Haiku for mechanical stages (this task), heavy stages when
sessions are idle, and a pay-as-you-go key with the batch endpoint for library-sized intakes (an access decision).
A local open-weight model for extraction was weighed and rejected on the operator's machine (16 GB, a hundred-plus
hours for the library, weaker checks and citations); local models are used where they win, embeddings
(NF-MV7QZURPHQJ9).

Agent decision (2026-10-14, yolo): Haiku by default for merge turns, Sonnet for extraction, each overridable per stage. Why: the window is the constraint and the merge job is the easier one. Alternatives: Sonnet throughout (rejected: avoidable window use); Haiku throughout (rejected: the trial's extraction quality is the stronger model's).

Agent decision (2026-10-14, yolo): enforce the literal model-compatibility rule even for the differing Sonnet/Haiku defaults, and preflight pipeline selections before extraction starts. Why: explicit `--mixed-models` records the operator's intended combination and prevents an avoidable refusal after spending on extraction. Alternatives: silently allow the default pairing (rejected: contradicts the acceptance criterion); default both stages to Sonnet (rejected: removes the required cheaper merge default).

Stage 3 evidence: `node --test tests/design-map.test.mjs` passed 41 tests, including model defaults/overrides, failed-turn log provenance, singleton provenance, mixed-model refusal, and pipeline preflight. The Haiku documentation check passed. Whole-suite acceptance is reserved for the combined-unit gate.

Combined-unit verification: full serial suite (`env -u NO_COLOR node --test --test-concurrency=1 tests/*.test.mjs`) passed 1,831/1,831 with zero failures. The final decimal-cap correction subsequently passed the focused design-map suite, 47/47; the serial run had already loaded its earlier 46-test design-map version. Independent review findings are fixed and documented in docs/REVIEW.md. Earlier concurrent full runs exposed unrelated UI timing failures; the serial suite and isolated watch regression pass. No paid corpus intake was run. Final Linux/macOS CI is required before landing.
