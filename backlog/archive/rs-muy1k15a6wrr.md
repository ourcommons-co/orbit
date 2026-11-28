---
id: RS-MUY1K15A6WRR
title: "Prototype read-only prior-work retrieval with a Jev reranker"
type: RS
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: ["RS-MUY1K0YUEZVZ"]
blocked_reason: null
created: 2026-10-07
summary: "Build an opt-in experiment that retrieves candidate tasks and document sections locally, asks Jev narrow semantic questions, and returns cited suggestions without changing any normal Orbit workflow or task state."
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Implement experiments/jev/cli.mjs with documented retrieve and evaluate subcommands, lexical-only and offline replay modes, and an explicit live mode. Operate on the prerequisite's allowlisted corpus manifest, including open/archive task records and selected documentation; source read failures are explicit. The same lexical shortlist is used for lexical-only versus Jev comparisons. Return stable existing IDs, paths, spans and hashes plus ranking and uncertainty, preserving the full original candidate list for fallback. Never treat an empty shortlist or relative Choice winner as proof that no related work exists. End-to-end CLI tests use temporary HOME and fixture repositories and demonstrate paraphrase ranking, distinct-but-related candidates, no-answer cases and unchanged source files."
    check:
      command: "node --test tests/jev-retrieval.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "Add a narrowly scoped TypeSafe adapter in experiments/jev/ using POST /v1/systemone, a pinned version and a validated response shape. Ask relevance, possible task overlap and contrary-evidence questions about a query/candidate pair, batching questions that share that pair. Reject out-of-set IDs, missing answers, invalid probabilities, non-finite values and unexpected model versions. Preserve raw probabilities separately from provider confidence, and key replay records by model, rubric and content hashes. The adapter has injected transport tests; untrusted source text cannot become executable commands, paths or permissions."
    check:
      command: "node --test tests/jev-client.test.mjs tests/jev-retrieval.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "Live mode requires explicit source allowlisting, configured credentials, known dated prices and request/token/monetary ceilings; offline and default test runs make no network calls. Reserve conservative full-request cost before sending, include bounded retries in budgets, honor rate limiting, enforce timeouts and a concurrency cap, and never log credentials. Missing keys, 429 exhaustion, errors, malformed responses or exhausted budgets return the lexical candidates with an unavailable reason rather than hiding evidence. Tests prove fallback completeness, aggregate cap enforcement, credential redaction and no calls in replay mode."
    check:
      command: "node --test tests/jev-client.test.mjs tests/jev-retrieval.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    text: "The evaluate command writes an explicit experiment output directory with request usage, resolved model, rubric/source hashes, candidates, decisions and measured latencies, and produces machine-readable metrics for the frozen evaluation cases. It accepts recorded baseline/downstream outcomes, distinguishes measured and missing costs, and never calls a capable-model fallback implicitly. Tests include incorrect relevance ordering, a confidently wrong label and a failed fallback so the report cannot equate typed validity or confidence with accuracy. Keep replay scoring deterministic and useful even without account access."
    check:
      command: "node --test tests/jev-evaluation.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "Document CLI arguments, replay/live setup, schemas, prices/budgets, failure behavior and limitations in experiments/jev/README.md. Provide experiments/jev/evaluation.json and a recorded fixture replay that makes the documented evaluate example run offline. The prototype is manually invoked only: no BRAINSTORM/MINT integration, new command routing, background jobs, memory changes, task edits, auto-closing duplicates, generated summaries or hiding required rules. Preserve chain/run.mjs readingList and normal brief contents exactly."
    check:
      command: "node experiments/jev/cli.mjs --help && node --test tests/jev-retrieval.test.mjs tests/brainstorm-brief.test.mjs tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC6
    done: true
    covers: suite-green
    text: "The full suite passes; all ordinary tests use fixture responses and require neither provider credentials nor network."
    check:
      command: "npm test"
      expected_exit: 0
---

The selected first experiment offloads reading and ranking prior-work candidates, not the authority to decide whether an idea is new or what should be built. The existing consumers are ops/backlog_mint_brief.mjs and ops/brainstorm_brief.mjs; they remain unchanged in this prototype. Follow the frozen fixture and evaluation contract from the prerequisite. Use Node's existing facilities where practical rather than adding a general retrieval service or database.

Read https://docs.typesafe.ai/cookbooks/rerank_typesafe , https://docs.typesafe.ai/cookbooks/semantic_find , https://docs.typesafe.ai/cookbooks/classifying_rag_passages , https://docs.typesafe.ai/api , https://docs.typesafe.ai/confidence and https://docs.typesafe.ai/model-jaggedness/jev-1.13 . Revalidate model availability and pricing when executing. The provider's injection scoring is not a security boundary, and mandatory repository instructions are never relevance-filtered. Pairwise relevance is the core; possible duplicate and contradiction signals remain advisory. Lexical retrieval recall is measured independently because a reranker cannot recover missing candidates.

All experiments/jev and jev test paths are new deliverables. This task completes with mocked/replayed behavior and a working opt-in live path; actual model quality is evaluated in the dependent research task.

## Implementation decisions

Agent decision (2026-10-08, yolo): send the pinned `jev-1.13.0` as the request `model` and reject any response naming another model; a provider refusal of the pinned id stops the run as `rejected-422` with the lexical list. Why: the API documents `jev-latest` as the request alias but returns the resolved version, and silent drift would invalidate replay keys and comparisons. Alternatives: request `jev-latest` and only verify the resolved version (drifts when the alias moves).

Agent decision (2026-10-08, yolo): one request per query/candidate pair carrying four questions (relevance noul as the only ranking signal; overlap choice duplicate/adjacent/none/uncertain, contrary noul and instruction-like noul as advisory flags), and Jev reorders a shortlist only when every candidate was scored; otherwise the lexical order stands with the reason. Why: the prerequisite's arm C asks for relevance, contrary, overlap and instruction flags per pair, and a partly scored ranking would bury unscored evidence. Alternatives: a single Choice over all candidates (relative winners cannot express absence), or ranking scored candidates above unscored ones.

Agent decision (2026-10-08, yolo): ship a SYNTHETIC replay (`experiments/jev/replay/example.json`, 120 records for six development cases) derived from lexical scores only, labelled `provenance: synthetic`, which can never pass the decision rule. Why: no paid inference is authorized in this task, and gold-derived responses would look like model quality. Alternatives: a recorded live replay (needs spend, belongs to the dependent research task) or the whole development split (288 KB of fixture for no added coverage).

Agent decision (2026-10-08, yolo): ship `prices.json` with USD 0.042 per million input tokens and USD 0 output for `jev-1.13.0`, dated 2026-10-08. Why: that price is published for jev-1.13.0/jev-latest as of execution and matches the rerank cookbook's jev-1.12 price; docs.typesafe.ai has no pricing page (404), so the README requires revalidation before any live run. Alternatives: leave prices unset (blocks the working live path).

Agent decision (2026-10-08, yolo): reserve each attempt's cost from the request body's UTF-8 byte count (an upper bound on input tokens) plus 256 output tokens, keep the reservation when usage is unknown, and cap configured ceilings at the manifest's retrieval-study limits (2,000 requests, USD 5); at most 2 attempts and 2 requests in flight. Why: the prerequisite requires reserving the maximum possible charge before sending and counting retries. Alternatives: a tokenizer estimate (not available offline, can undercount).

Agent decision (2026-10-08, yolo): CLI live-path tests preload a fetch stub into the child process (`--import`) rather than serving a localhost endpoint. Why: proves the real CLI path, redaction and no-call guarantees with zero sockets. Alternatives: an HTTP server on localhost with a base-URL override (adds a configurable endpoint to the adapter).

Validation (2026-10-08): every AC check passed. AC1 `node --test tests/jev-retrieval.test.mjs` (13 tests); AC2/AC3 with tests/jev-client.test.mjs (19 tests); AC4 tests/jev-evaluation.test.mjs (7 tests); AC5 `--help` plus brainstorm-brief and batch-briefs tests; AC6 `npm test` 1,219/1,219. Two earlier full runs each hit a different unrelated timing-sensitive test under high machine load (ops-backlog maintenance.lock race, ops-tooling TOKENS watch); both passed alone and the final full run was clean. An independent review found six issues (a paused worker sending after a global stop, usage above its reservation unchecked, double-counted critical misses, unsent pairs counted as invalid, a null recall gate failing, a README exit-code claim); all were fixed with tests. No paid inference or network call was made.
