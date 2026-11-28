---
id: T-MVTDP8C3CBRK
title: Rerank design-map searches with Jev 1.14 at window 50, falling back to MiniLM
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: [T-MVSRHPC595QM]
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "With the design map's Jev reranker enabled in config and OPENROUTER_API_KEY set, a design-map search through createMapSearcher (and so the CLI and the MCP search) reranks the fused, filtered first 50 by Jev 1.14 Nouls through OpenRouter, asking design-map-jev-rerank.md's question unchanged (sha256 5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b) with all 50 pairs in flight, ties in fused order and an unscored pair below every scored one; a project-map search keeps the MiniLM reranker and sends nothing. A test over a stubbed transport and a fixture map asserts the order returned and the requests sent."
    check:
      command: "node --test tests/design-map-jev-production.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "When the key is missing, a request times out, the provider answers 401/403/429/5xx, or a response names a snapshot other than typesafe/jev-1.14-20261014, the search returns the MiniLM order instead, says so in notices(), and never fails; the key appears only in the bearer header, never in the query log, a notice or an error. Tests cover each case over the stubbed transport."
    check:
      command: "node --test tests/design-map-jev-production.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md describes the Jev reranker: how to enable it, the OPENROUTER_API_KEY variable, that only design-map queries and candidate passages leave the machine, the MiniLM fallback, and the evidence in docs/research/design-map-jev-rerank-larger.md."
    check:
      command: "grep -q 'design-map-jev-rerank-larger.md' docs/DESIGN-MAP.md && grep -q 'OPENROUTER_API_KEY' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 13.14493, session: 003cc6ec-2027-462f-be1a-eec825ddb233, usage: { input: 1098, cache_creation: 357932, cache_read: 9920013, output: 103550 } }
---

Found in T-MVSRHPC595QM (docs/research/design-map-jev-rerank-larger.md). On 160 fresh design-scoped agent queries,
power-sized and pre-registered, Jev 1.14 pointwise at window 50 raised hit@5 from 70 to 101 of 160 (36 gained, 5
lost, exact McNemar p = 7.8e-7; session-clustered p = 8.2e-6) and nDCG@5 from 0.468 to 0.803 over the production
hybrid + MiniLM stub, with an end-to-end p95 of 928 ms at 50 in flight and USD 0.00096 per query. Every registered
condition held, so the study's rule adopts Jev for design-map searches, and this task implements it. The study
changed no production code.

What to build: a Jev reranking leg for the design map in the resident searcher, reusing the research client's
contract (experiments/jev/typesafe.mjs: OpenRouter's Decisions API, model typesafe/jev-1.14, responses required to
name typesafe/jev-1.14-20261014, recipe prior-work-rerank/2's stops, at most two attempts and 30 s per attempt) and
the question and passage of experiments/jev/design-map-rerank.mjs (title, directive, problem, applies-when,
does-not-apply-when). Production code must not import from experiments/: move or copy what it needs into ops/, and
keep tests/jev-retrieval.test.mjs's manual-only guard true for the experiment itself. Enabling is per project, in
config (the key's name and shape are the implementer's choice, recorded in docs/CONFIG.md); Orbit's own
.orbit/config.json turns it on for the design map. A search must stay fast and never fail because of Jev: a missing
key, a timeout or a provider error falls back to the MiniLM order with a notice. The query log should record which
reranker ranked each search, so a later study can compare them on real traffic.

Out of scope: the project map (its queries need their own decision before they leave the machine), window 100
(level with 50 in T-MVRUOQDU6TZU at twice the requests), and any change to the first stage.

## Tests that prove it

- tests/design-map-jev-production.test.mjs: a fixture design map and project map built with
  tests/helpers/ops-fixture.mjs, a stubbed transport standing in for OpenRouter, and createMapSearcher with the
  reranker enabled: the returned order matches Noul order with fused-order ties; the request bodies carry the
  registered question, model and passage; 50 pairs are in flight together; a project-map search sends nothing.
- The same file: each fallback case (no key, timeout, 401, 429 after its retry, 5xx, wrong snapshot) returns the
  MiniLM order with a notice and no error, and the key never appears outside the Authorization header.
- The query log row names the reranker used.

## Agent decisions

- Agent decision (2026-10-29, yolo): the switch is `designMap.rerank.jev: true|false` (default false). Why: it sits beside the reranker it replaces, is one boolean to undo, and the MCP can read it without executing anything. Alternatives: a `designMap.jev` object with endpoint and model (rejected: the endpoint, model and snapshot are the study's contract, not configuration); a `designMap.rerank.provider` enum (rejected: Jev is a leg over the cross-encoder, not a replacement of it, since the cross-encoder is the fallback).
- Agent decision (2026-10-29, yolo): the resident searcher scores the window with the cross-encoder while the Jev requests are in flight, so the fallback order is ready at no extra wait. Why: a search must stay fast on fallback, and the cross-encoder's CPU cost is small beside Jev's 928 ms p95. Alternatives: Jev first, cross-encoder only on fallback (rejected: a fallback would cost Jev's failure time plus a cross-encoder pass); skip the cross-encoder when Jev is on (rejected: there would be no fallback order).
- Agent decision (2026-10-29, yolo): a 401, 403 or wrong snapshot stops the leg for the session; any other search in which no pair scored rests the leg for five minutes; a partly scored search uses its scores. Why: those three cannot mend without the operator, while a timeout or 5xx is transient and an MCP session is long-lived. Alternatives: latch off on the first failure like the cross-encoder (rejected: one network blip would silence Jev for a whole MCP session); try every search regardless (rejected: a dead provider would cost each search its timeout).
- Agent decision (2026-10-29, yolo): a 429's Retry-After is honoured up to 5 s, and the two-attempt, 30 s, four-consecutive-failure policy is the research client's. Why: the contract named the attempts, the timeout and the recipe's stops; a 30 s pause inside a search would break "stay fast". Alternatives: the research client's 30 s cap (rejected: a search is not a batch run); no retry on 429 (rejected: the task names "429 after its retry").
- Agent decision (2026-10-29, yolo): the query log row carries `reranker` and `jev_fallback` keyed by map label, and two maps fuse by rank when their rerankers differ. Why: `--map all` and `source: all` rank two maps with two rerankers, and a Noul in [0, 1] is not a cross-encoder logit. Alternatives: one string field (rejected: it cannot say which map Jev ranked); sort Nouls against logits (rejected: Jev rows would always sink below positive logits).
