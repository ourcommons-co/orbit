---
id: RS-MUY1K1GV4H14
title: "Probe Jev citation-support checks against source-grounded fixtures"
type: RS
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: ["RS-MUY1K15A6WRR"]
blocked_reason: null
created: 2026-10-07
summary: "Test a second narrow use of the same experiment adapter: checking whether a supplied source passage supports an explicit claim. Keep it an offline/replay-first advisory probe, with no automatic document approval or full-review replacement."
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Add a citations subcommand to experiments/jev/cli.mjs that accepts explicit claim/source-span pairs with stable source hashes. Local code first checks source availability and normalized literal quote presence. Distinguish unavailable-source and quote-not-found from a fabricated claim; an unmatched or paraphrased quote is not automatically a lie. Jev classifies semantic support as supported, contradicted or insufficient-evidence, retaining probabilities and the exact source reference. Invalid/missing responses remain uncertain and cannot certify a claim. CLI tests cover missing source, a real quote supporting the wrong claim, paraphrase, contradictory context and invented source IDs."
    check:
      command: "node --test tests/jev-citations.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Create tests/fixtures/jev/citations.json with at least 60 independently source-reviewed claim/passage pairs, split by source/topic family into at least 20 development and 40 held-out cases. Include genuine report/backlog-derived claims plus clearly marked mutations: changed quantities or versions, overbroad claims, missing qualifiers, context reversal, non-supporting but topical citations, unavailable sources and attempts to instruct the checker. Expected outcomes and rationales are set before seeing Jev responses; the tested model never supplies its own gold labels. Do not imply code behavior has been verified solely because documentation says so."
    check:
      command: "node --test tests/jev-fixtures.test.mjs tests/jev-citations.test.mjs tests/scan.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Produce docs/research/jev-citations.md and a sanitized replay bundle comparing deterministic existence/quote checks alone against the same checks plus Jev. Freeze thresholds on development cases; report false-supported claims, per-class precision/recall, review coverage, calibration limitations and total checking cost on held-out data. Keep document extraction and claim enumeration out of the prototype; measure or explicitly flag that missing cost/coverage before recommending a document-level integration. The provider's eight-citation example is motivation, not an accuracy target. A negative or inconclusive finding is valid."
    check:
      command: "node experiments/jev/cli.mjs citations --replay experiments/jev/results/citations.json --json"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "Document the probe and reproducible offline invocation in experiments/jev/README.md. Any bounded live probe uses the shared adapter, an available pinned model and the prerequisite's USD 2/300-request ceilings across paid calls, with only existing authorized credentials and approved source content. The final report distinguishes demonstration, measured results and unknowns, and recommends reject, more evidence or a separate advisory integration. This task adds no citation rewriting, source fetching service, production review gate, permission checks, automatic approval or Folio implementation dependency."
    check:
      command: "test -f docs/research/jev-citations.md && node experiments/jev/cli.mjs citations --help && node --test tests/jev-citations.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: suite-green
    text: "The whole suite passes with no live requests in CI and no private paths, secrets or model credentials in fixtures or results."
    check:
      command: "npm test"
      expected_exit: 0
---

TypeSafe's citation-check recipe first finds a quote with ordinary code, then asks whether its context supports a claim. This is a closer match to low-hallucination checking than generic task classification, but its eight-example demonstration is far too small to justify bypassing a reviewer. Use the adapter already built for the retrieval experiment and test the narrow entailment signal independently.

Read https://docs.typesafe.ai/cookbooks/citation_check and https://docs.typesafe.ai/model-jaggedness/jev-1.13 . Relevant local context: docs/research/shared-memory.md demonstrates source registers and explicit evidence/inference distinctions; DO-MUXJEOBM19FY contains adjacent document-review design, but building or depending on that separate plugin is out of scope. Existing whole-document reviewers and ops/review_once.mjs remain unchanged.

If live access or reviewed examples are missing, retain the working offline probe and identify the uncompleted empirical criterion; do not synthesize results. Even zero observed false-support decisions in this small set is not a reliability guarantee. A future integration would also need complete claim/source extraction and coverage measurement.

Agent decision (2026-10-08, yolo): no live Jev run; the Jev arm of AC3 stays unmeasured and is reported as such. Why: this environment holds no authorized TYPESAFE_API_KEY, and the task forbids synthesizing results. The bounded run is minted as RS-MUZ4A7WP9P1P, routed ops (access). Alternatives: asking for a key mid-task (only a human can provide it; the probe is complete without it).

Agent decision (2026-10-08, yolo): the shared adapter (experiments/jev/typesafe.mjs) gains an optional `rubric` (questions, hash, state shape) and per-probe hard ceilings (citation probe: 300 requests, USD 2), defaulting to the retrieval rubric and ceilings. Why: AC1 asks for the same adapter, and the retrieval behaviour and its tests stay unchanged. Alternatives: a second client copy (drift), or folding the citation question into the retrieval rubric (changes every retrieval replay key).

Agent decision (2026-10-08, yolo): the fixtures cite sections of the retrieval study's frozen corpus by their manifest IDs and hashes, with the same family split (cache, memory, templates, brainstorm for development; the rest held-out), and add no new snapshots. Why: the sources are already reviewed, allowlisted and hash-pinned, and no source document is cited on both sides of the split. Alternatives: new snapshots of other reports (more review surface, new allowlist).

Agent decision (2026-10-08, yolo): three arms, strict (code only, never certifies), literal (a found quote certifies: the naive baseline) and jev; the Choice puts insufficient-evidence first; thresholds default to a pre-registered 0.8 until development answers exist. Why: the literal arm makes "quote found is not support" measurable, and jev-1.13 leans toward the first option. Alternatives: comparing Jev only with the strict arm (a trivially perfect zero false-support baseline).
