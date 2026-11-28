# Jev prior-work retrieval experiment

A manually run prototype for RS-MUY1K15A6WRR. It ranks prior-work candidates (task records and documentation
sections) for an idea, and can optionally ask TypeSafe's Jev model narrow questions about each candidate. It
only reads and ranks. Deciding whether an idea is new, or what to build, stays with the agent and the operator.

It is not wired into anything. BRAINSTORM, MINT, `orbit`, the chain, memory and backlog do not call it, and it
never edits a task, closes a duplicate, writes a summary or filters required reading. `chain/run.mjs`
`readingList()`, `ops/backlog_mint_brief.mjs` and `ops/brainstorm_brief.mjs` are unchanged. Mandatory repository
instructions (AGENTS.md, briefs) are never relevance-filtered: what this tool returns adds to them and replaces
nothing.

The cases, metrics, decision rule and budgets come from the prerequisite, RS-MUY1K0YUEZVZ:
[docs/research/jev-evaluation.md](../../docs/research/jev-evaluation.md) and
[tests/fixtures/jev/](../../tests/fixtures/jev/manifest.json). The live comparison and any judgment of model
quality belong to the dependent research task. Nothing here measures Jev.

The same adapter also runs a second, separate probe: [citation-support checks](#citation-support-probe)
(RS-MUY1K1GV4H14), reported in [docs/research/jev-citations.md](../../docs/research/jev-citations.md).

## Files

| File | Purpose |
| --- | --- |
| `cli.mjs` | The `retrieve`, `evaluate` and `citations` commands. |
| `corpus.mjs` | Loads the allowlisted corpus manifest: only the snapshots it names, each checked against its SHA-256. |
| `lexical.mjs` | Arm B's frozen lexical recipe, which is also the shortlist every Jev run scores. |
| `rubric.mjs` | The four pair questions and their hash (`RUBRIC_SHA256`). |
| `typesafe.mjs` | The adapter: request building, response validation, replay keys, budget, retries and the live client. |
| `retrieve.mjs` | One query: the lexical candidates, then Jev scores, the shortlist, advisory flags and the absence statement. |
| `evaluate.mjs` | Runs the frozen cases, computes metrics, aggregates recorded outcomes and applies the decision gates. |
| `evaluation.json` | The frozen evaluation contract: corpus, manifest and gold hashes, model, rubric hash, limits. |
| `recipe.mjs`, `evaluation-v2.json` | The separately versioned hardened ranking/failure policy and its evaluation contract. |
| `compare-recipes.mjs`, `results/hardening.json` | Reproducible offline comparison of both recipes over recorded responses and fault transports. |
| `hardening.test.mjs` | Experiment-local regression tests; run explicitly with `node --test experiments/jev/hardening.test.mjs`. |
| `prices.json` | Dated prices for the pinned model. Live mode needs them. |
| `replay/example.json` | A **synthetic** replay for six development cases, so the evaluate example runs offline. |
| `make-synthetic-replay.mjs` | Regenerates that replay from lexical scores alone (never from gold labels). |
| `citation-rubric.mjs` | The citation probe's one support question and its hash (`CITATION_RUBRIC`). |
| `citations.mjs` | The citation probe: source register, literal quote matching, decisions per arm, threshold freeze, metrics. |
| `citations-cli.mjs` | The `citations` subcommand: check claims, evaluate the fixtures into a bundle, replay a bundle. |
| `citations-evaluation.json` | The citation probe's frozen contract: fixtures and label hashes, model, rubric hash, threshold rule, budget. |
| `results/citations.json` | The citation probe's replay bundle (code-only run; no Jev response exists yet). |
| `listwise.mjs` | RS-MUY1K1B03Y5Y's inexpensive-model comparison: the frozen listwise prompt, its input builder and policy. |
| `results.mjs` | The result bundle (`orbit.jev.results/1`): validation, metrics, intervals, coverage curve and offline fault replays. |
| `downstream.mjs` | RS-MUY1K1B03Y5Y's downstream comparison: the predeclared cases, isolated corpus copies, the three arms' briefs and the mechanical scorer. |
| `build-results.mjs` | Rebuilds `results/retrieval.json` from the recorded files in `results/` (Jev replays, listwise and downstream outputs). |
| `results/retrieval.json`, `results/listwise/` | The recorded results of RS-MUY1K1B03Y5Y, reported in [jev-results.md](../../docs/research/jev-results.md). |

## Commands

```bash
node experiments/jev/cli.mjs --help

# Lexical only: the frozen recipe over the allowlisted corpus (default tests/fixtures/jev).
node experiments/jev/cli.mjs retrieve --query "Should agents share a memory store across sessions?"

# Replay: score the same lexical list from recorded responses; never touches the network.
node experiments/jev/cli.mjs retrieve --mode replay --replay <file> --query "..." [--exclude-task <ID>]

# The documented offline evaluation (synthetic replay; exercises the pipeline only):
node experiments/jev/cli.mjs evaluate --replay experiments/jev/replay/example.json \
  --cases cache-1,cache-4,cache-5,memory-3,memory-4,templates-3 \
  --prices experiments/jev/prices.json --out /tmp/jev-example

# Every frozen case, lexical only:
node experiments/jev/cli.mjs evaluate --split all --out /tmp/jev-lexical

# Reproduce the recorded results offline (a result bundle needs no --out):
node experiments/jev/cli.mjs evaluate --config experiments/jev/evaluation.json --replay experiments/jev/results/retrieval.json --json
```

| Option | Applies to | Meaning |
| --- | --- | --- |
| `--mode lexical\|replay\|live` | both | `lexical` is the default, except that `evaluate --replay` implies `replay`. `live` must be asked for explicitly. |
| `--corpus <dir>` | both | A directory with `manifest.json` and `corpus/`. `retrieve` defaults to `tests/fixtures/jev`. `evaluate` uses the contract's `corpus`. |
| `--replay <file>` | replay | Replay records (schema below). |
| `--query <text>` / `--query-file <file>` | retrieve | Exactly one. |
| `--exclude-task <ID>` | retrieve | Leaves out a task, for example the query's own task. Repeatable. The manifest's `excluded_task_ids` are always left out. |
| `--limit <n>`, `--k <n>` | retrieve | Candidate limit (default 20) and shortlist size (default 5). `evaluate` takes both from the contract. |
| `--evaluation <file>`, `--config <file>` | evaluate | The contract (default `experiments/jev/evaluation.json`). |
| `--out <dir>` | evaluate | Required, except for a result bundle. Must be new or empty. |
| `--json` | evaluate | Print the full metrics, or a bundle's reproduction, on stdout. |
| `--split development\|held-out\|all`, `--cases a,b` | evaluate | Case selection (default `all`). |
| `--outcomes <file>` | evaluate | Recorded baseline and downstream outcomes to aggregate. |
| `--prices <file>` | both | Needed for live runs. In replay, it prices the replayed usage as an API-equivalent figure. |
| `--allow-send`, `--max-requests`, `--max-input-tokens`, `--max-usd`, `--timeout-ms`, `--concurrency`, `--record` | live | See [Live setup](#live-setup). |

Exit status: `0` done; `1` done, but a corpus source failed to load (each failure is listed in `source_errors`
and its sections are absent); `2` a usage or setup error. When the provider is unavailable, the command still
exits `0` and returns the lexical candidates (see [Failure behavior](#failure-behavior)).

## Retrieval

1. **Corpus.** Only the documents in the manifest are read. Each must be a regular file at
   `corpus/<name>.txt`, not a symbolic link, and its SHA-256 must match. Every section is re-hashed. Task records
   are marked `open` or `archived` from their frozen source path. A failure is recorded per document. Nothing
   outside the manifest is crawled.
2. **Lexical shortlist** (`lexical-distinct-terms/1`): lowercase ASCII alphanumeric terms, unique query terms
   minus the frozen stopwords. The score is the number of distinct query terms a section contains, ties go to the
   lower section ID, zero scores are dropped, and at most 20 are kept. The lexical arm and the Jev arm both use
   this list, so any difference between them comes from ranking alone. A reranker cannot add a missing
   candidate, so candidate recall is measured separately.
3. **Jev scores** (replay or live): one request for each query/candidate pair, carrying all four rubric
   questions. Jev reorders the list only when **every** candidate was scored. With `prior-work-rerank/2`, relevance
   ties preserve lexical rank, and identical relevance scores keep lexical order with `no-ranking-information`.
   A partly scored list stays in
   lexical order, with the reason, because mixing scored and unscored candidates would push the unscored ones
   down.
4. **Absence is never claimed.** An empty shortlist means no allowlisted section shares a query term. Low scores
   are low relative to this corpus. A Choice winner is only relative, since its probabilities always sum to 1.
   `absence.claimed` is always `false`, and its `reason` says to search further.

### Result schema (`orbit.jev.retrieve/1`)

```jsonc
{
  "schema": "orbit.jev.retrieve/1", "mode": "replay",
  "query": { "text": "...", "sha256": "..." },
  "corpus": { "manifest_sha256": "...", "repository_revision": "...", "complete": true, "source_errors": [], "eligible_sections": 33 },
  "excluded_task_ids": ["..."],
  "lexical": { "recipe": "lexical-distinct-terms/1", "candidate_limit": 20, "candidates": [
    { "lexical_rank": 1, "section_id": "memory.authority", "document_id": "memory", "task_id": null, "task_state": null,
      "document_kind": "document", "path": "docs/research/shared-memory.md", "snapshot": "corpus/memory.txt",
      "start_line": 245, "end_line": 263, "sha256": "...", "lexical_score": 4, "matched_terms": ["..."] } ] },
  "jev": { "model": "jev-1.13.0", "rubric_version": "prior-work-pair/1", "rubric_sha256": "...",
    "status": "available | partial | unavailable | nothing-to-score", "unavailable_reason": null,
    "ranking": [ { "jev_rank": 1, "section_id": "...", "relevance": 0.91, "relevance_margin": 0.82,
      "contrary": 0.86, "instruction_like": 0.05,
      "overlap": { "label": "adjacent", "probabilities": { "duplicate": 0.1, "adjacent": 0.7, "none": 0.1, "uncertain": 0.1 },
                   "provider_confidence": 0.6, "normalized_entropy": 0.68 },
      "latency_ms": 40, "attempts": 1, "replayed": true } ],
    "unscored": [ { "section_id": "...", "reason": "replay-miss" } ] },
  "shortlist": { "source": "jev | lexical", "k": 5, "fallback_reason": null, "items": [ { "rank": 1, "section_id": "...", "lexical_rank": 2, "relevance": 0.91 } ] },
  "advisory": { "possible_overlap": [], "possible_contrary": [], "instruction_like": [], "note": "..." },
  "absence": { "claimed": false, "reason": "..." },
  "timing": { "retrieval_ms": 1.6 },
  "usage": { "...": "the client's ledger, or null in lexical mode" }
}
```

`lexical.candidates` is always the complete original list. IDs, paths, line spans (original, one-based,
inclusive) and hashes all come from the manifest. None is ever derived from source text or from a response.
Shortlist items carry the same locator fields as candidates.

## The rubric and the adapter

`POST https://api.typesafe.ai/v1/systemone`, `Authorization: Bearer $TYPESAFE_API_KEY`, model pinned to
**`jev-1.13.0`**. The state is `{ query, candidate: { id, text } }`. The query and the source text are data
inside `state`. Nothing from them becomes a command, path or permission: the experiment imports no
`child_process` and evaluates no text, and a test checks both. The questions are in `rubric.mjs`:

| Question | Type | Role |
| --- | --- | --- |
| `relevance` | noul | **Core.** Must someone pursuing the query read this candidate (including when it argues against the query)? Ranks the list. |
| `overlap` | choice: duplicate / adjacent / none / uncertain | Advisory. Never merges or closes anything. |
| `contrary` | noul | Advisory. Surfaces contrary decisions so they are not dropped. |
| `instruction_like` | noul | Advisory. TypeSafe's injection scoring is **not a security boundary**. The text stays untrusted whatever this says. |

A response is rejected unless `model` is exactly `jev-1.13.0`, every question has exactly one answer of its type,
no answer is unasked, every noul is a finite number in [0, 1], and the choice is one of the four options. The
choice also needs a complete four-option distribution of finite probabilities that sums to 1 (±0.01), and an
optional `confidence` in [0, 1]. `usage`, if present, must hold non-negative integer token counts. The raw
`probabilities` are kept apart from the provider's `confidence`, which is only a statistic of that distribution,
and `normalized_entropy` is our own measure. Neither is accuracy.

### Replay schema

```jsonc
{ "version": 1, "provenance": "recorded | synthetic", "note": "...",
  "records": [ { "key": "...", "model": "jev-1.13.0", "rubric_sha256": "...", "query_sha256": "...",
                 "candidate_sha256": "...", "response": { /* the provider's JSON */ }, "latency_ms": 412 } ] }
```

`key = sha256(["orbit.jev.replay/1", model, rubric_sha256, query_sha256, candidate_sha256])`, and a record whose
key does not match its fields is refused. Changing the model, a rubric word, the query or the candidate bytes
therefore misses the replay. A miss is `replay-miss`: replay never falls through to a provider. A replayed
response goes through the same validation as a live one.

## Live setup

Live mode is opt-in. It refuses to start (exit 2) without `--allow-send`, a dated `--prices` file and all three
ceilings. Without `TYPESAFE_API_KEY` it starts but makes no call: every pair is `missing-credentials` and the
lexical list is returned (exit 0).

```bash
# An existing, authorized key: never logged or written. --allow-send takes `manifest` or doc-id,doc-id.
export TYPESAFE_API_KEY=...
node experiments/jev/cli.mjs retrieve --mode live --query "..." \
  --allow-send manifest --prices experiments/jev/prices.json \
  --max-requests 40 --max-input-tokens 200000 --max-usd 0.05 \
  --record new-replay.json      # optional, as are --timeout-ms 120000 and --concurrency 2
```

- **Allowlist.** Candidates from documents not on `--allow-send` are never sent. They stay listed as
  `not-allowlisted`, and the shortlist then stays in lexical order.
- **Prices.** `prices.json` must give the pinned model a dated (`as_of`) price and a `source`. An unknown price
  stops the run. Shipped price: **USD 0.042 per million input tokens, output USD 0**, as published for
  `jev-1.13.0` (and the `jev-latest` alias) on 2026-10-08. The rerank cookbook quotes the same input price for
  jev-1.12. **Revalidate before every live run** and update `as_of`. The price is an input, not authorization.
- **Ceilings.** `--max-requests`, `--max-input-tokens` and `--max-usd` are aggregate across all pairs, queries
  and retries. They cannot exceed the study limits in the manifest: 2,000 requests and USD 5 for the retrieval
  study. Use far less for a pilot.
- **Reservation.** Before each attempt, including a retry, the full possible cost is reserved: the request body's
  UTF-8 byte count as an upper bound on input tokens, plus 256 output tokens, at the dated prices. A request is
  sent only if it fits under all three ceilings. Reported `usage` then replaces the reservation. When usage is
  unknown (an error, a malformed body), the reservation stands. If reported usage ever exceeds its reservation
  and pushes a total past a ceiling, the run stops with `budget-exceeded` (the snapshot's `underestimated` counts
  such requests).
- **Retries and rate limits.** At most 2 attempts per pair. A 429 or 529 honors `Retry-After`, and every worker
  pauses until then. A wait longer than 30 s, or a second 429, stops the run with `rate-limited` (or
  `overloaded`). Other 5xx errors, timeouts and network errors retry once after a backoff, subject to the
  `prior-work-rerank/2` consecutive-failure stop below.
- **Timeouts and concurrency.** Each request times out after 120 s by default, aborting the transport, and at
  most 2 requests are in flight.
- **Credentials.** The key is read from `TYPESAFE_API_KEY` only. It is sent only in the `Authorization` header,
  and every message and output is redacted against it.
- `--record` writes the successful responses as a new `provenance: "recorded"` replay file, which later runs
  can replay offline.

## Failure behavior

Every failure below still returns the **complete lexical candidate list**, with `jev.status` set to
`unavailable`, `partial` or `uninformative`, `jev.unavailable_reason` explaining why, and `shortlist.source: "lexical"`. Nothing
falls back silently and no evidence is hidden.

| Reason | Cause | Scope |
| --- | --- | --- |
| `missing-credentials` | live mode without `TYPESAFE_API_KEY`. No call is made. | all pairs |
| `budget-exhausted` | the next reservation would cross a ceiling | the rest of the run |
| `budget-exceeded` | reported usage beyond its reservation pushed a total past a ceiling | the rest of the run |
| `rate-limited` / `overloaded` | 429 / 529 after its retry, or `Retry-After` > 30 s | the rest of the run |
| `unauthorized` | 401 / 403 | the rest of the run |
| `rejected-<status>` | another 4xx, such as a 422 shape rejection | the rest of the run |
| `unexpected-model` | the response named another model | the rest of the run |
| `consecutive-failures` | v2: four consecutive failed request attempts, including retries and invalid responses | the rest of the run |
| `no-ranking-information` | v2: every candidate was scored, but all relevance scores are identical | that query; status `uninformative` |
| `http-<status>`, `timeout`, `network-error` | after the second attempt | that pair |
| `malformed-response`, `missing-answer`, `out-of-set-answer`, `out-of-set-choice`, `invalid-probability` | validation failed | that pair |
| `replay-miss`, `malformed-replay:<code>` | replay only | that pair |
| `not-allowlisted` | the document is not on `--allow-send` | that pair |

## Hardened recipe comparison

EN-MUZ4ALB2RK16 adds **`prior-work-rerank/2`** as a new comparison. The old `evaluation.json`, recorded
responses, rubric, lexical candidate generator and `results/retrieval.json` remain frozen. The new recipe
does not change the questions, so existing response replay keys remain valid. `evaluation-v2.json` pins the
new policy hash, and run/case records include the policy version and hash.

`retrieve` defaults to v2. Use `--recipe prior-work-rerank/1` only for offline historical comparison.
`evaluate` defaults to the original frozen contract for reproducibility; select `--evaluation
experiments/jev/evaluation-v2.json` for v2. Live retrieval refuses v1, and live evaluation requires the new
contract. Low-level `retrieve()` and `createJevClient()` retain v1 defaults for the historical result builders
and the separate citation probe; programmatic v2 comparisons pass `recipe: HARDENED_RECIPE` to both.

The v2 rules are fixed before any new live inference:

- Sort relevance descending, breaking ties by original lexical rank.
- When all successfully scored candidates have exactly equal relevance, keep the lexical shortlist and
  report `no-ranking-information`. This includes a singleton. An empty list remains `nothing-to-score`;
  a partly scored list retains its original failure reasons. No epsilon or confidence threshold is tuned.
  Valid scores and overlap/contrary/instruction flags remain available for inspection. The evaluator counts
  this as lexical fallback, with valid responses, and cannot credit it as successful Jev reranking.
- Stop the client after **four consecutive failed request attempts**, across pairs and queries. Retries,
  HTTP errors, transport errors, timeouts and invalid responses count; only a validated response resets the
  count. Existing credential, rate-limit, model and budget stops still apply. Once stopped, no queued pair,
  sleeping retry or later query sends another request. Requests already in flight finish and their usage
  stays accounted for; their success cannot reopen the client. With two workers a persistent outage sends
  at most **five** requests (four plus one in flight), or four with one worker. `usage.failure_stop` records
  the limit, current and peak streak, triggering error and stop reason. Create a new client only for a new run.

Reproduce the comparison and the original bundle without a credential or provider connection:

```bash
node experiments/jev/compare-recipes.mjs --check
node --test experiments/jev/hardening.test.mjs

# Replay recorded held-out responses using the new policy, into a fresh output directory.
node experiments/jev/cli.mjs evaluate \
  --evaluation experiments/jev/evaluation-v2.json \
  --replay experiments/jev/results/jev/held-out.json --split held-out \
  --out /tmp/jev-v2-held-out
```

The committed `results/hardening.json` names input hashes and both policies, and reports development and
held-out results separately, including every historical fault scenario with one and two workers. Identical
scores now preserve lexical held-out recall **34/40**, compared with **3/40** under v1. Persistent 5xx and
timeouts take **4** requests in serial instead of **1,550**; the two-worker runs stay within five. These are
offline fault measurements. Reusing recorded model responses is a post-study comparison, not a fresh held-out
quality estimate, proof of useful scores, or production adoption. No live Jev run is part of this hardening task.
To write a comparison to a new file, use `node experiments/jev/compare-recipes.mjs --out <file>`.

## Result bundles

`evaluate --replay <file>` treats a file with `"schema": "orbit.jev.results/1"` as a result bundle rather than a
replay. It refuses (exit 2) a bundle whose repository revision, manifest, gold, rubric, lexical recipe, Jev model
or listwise prompt differs from the frozen contract, that lacks any expected development or held-out case or any
case's model output, or that has an undated price. It then recomputes every metric with no network and no
credential (a measured Jev arm replays the files `runs.jev.replays` names, each checked by SHA-256 relative to the
bundle; fault scenarios run the live client against scripted offline transports; downstream outputs are rescored
and their briefs and shortlists rebuilt and compared) and exits 1 if any reported value differs. It also refuses a
mismatched resolved Jev model, downstream brief version, or a missing downstream case or arm. Rebuild the
bundle with `node experiments/jev/build-results.mjs` after changing a recorded input.

## Evaluation

`evaluate` checks that the selected contract still names the corpus manifest, the gold-file hash, the
rubric hash and the pinned model (and the v2 recipe hash when selected). It then runs `retrieve` per case, leaving out each case's originating task, and
writes four files to `--out`:

| File | Contents |
| --- | --- |
| `run.json` | Mode, case IDs, pinned and resolved model, recipe policy/hash, rubric/manifest/gold hashes, repository revision, source errors, limits, replay provenance and hash, prices, outcomes provenance, and a statement that no capable-model fallback is ever invoked. |
| `cases.json` | Per case: recipe policy/hash, the full lexical candidates, Jev ranking and unscored pairs, delivered shortlist, advisory flags, absence statement and retrieval time. |
| `usage.json` | The client ledger: attempts, retries, statuses, measured tokens, unmeasured requests, per-request latencies, in-flight peak, replay hits/misses and the budget; v2 also records the consecutive-failure stop. |
| `metrics.json` | `orbit.jev.metrics/1`, below. |

Metrics: candidate recall@20 (micro and macro, before reranking) and critical contrary units missing from the
candidates. Per arm: evidence recall@1 and @5, recall@5 among the included candidates, critical contrary units
missed from the top 5, and judged-pair ordering, meaning the share of judged relevant/irrelevant pairs in the
right order. For Jev labels, typed validity (valid responses among pairs that got a response) is reported **apart from** accuracy on judged pairs for relevance,
contrary and overlap. Confidently wrong labels are counted separately, by margin for nouls and by provider
confidence and by entropy for the choice. False duplicate suggestions count only judged pairs, with unjudged
ones counted beside them. Also reported: no-match cases, empty shortlists and absence claims (always 0); latency
p50/p95 by nearest rank, with `n` and `missing`; and usage with an API-equivalent USD figure. In replay, that
figure prices replayed usage and nothing was charged. `cash_charged_usd` is always `null`, because the provider
bill is the only source for it.

`--outcomes` adds recorded baseline and downstream results, which this tool never produces:

```jsonc
{ "version": 1, "provenance": "who recorded these, how",
  "cases": { "<case id>": { "agent|lexical|jev": {
    "accepted": true, "material_errors": 0, "reading_input_tokens": 3000, "corrective_reads": 1, "cost_usd": 0.01,
    "fallback": { "invoked": true, "model": "...", "status": "ok | failed | not-run", "cost_usd": null } } } } }
```

Every number may be `null` (missing). Missing values are counted as missing, never as zero. An outcome
marked `accepted` with a failed fallback is rejected. Decision gates follow the manifest's `decision_rule`: gold
recall, zero critical misses, no added material errors, and a ≥25% reading **or** cost reduction against every
recorded baseline. Each gate is `pass`, `fail` or `inconclusive`. Anything unmeasured is inconclusive, and a
synthetic replay can never pass. A run that includes development cases reports `overall: "not-applicable"`,
since the rule applies only to held-out cases. Replay scoring is deterministic: two runs differ only in local
wall time.

## Limitations

- `replay/example.json` is synthetic, derived from lexical scores, and its metrics say nothing about Jev. The live
  measurement is RS-MUY1K1B03Y5Y's: recorded `jev-1.13.0` responses in `results/jev/`, replayed by the result
  bundle, with the decision in [jev-results.md](../../docs/research/jev-results.md) (reject an integration).
- The rubric wording is a first draft. Freeze it after development cases and before any held-out call: changing
  it changes `RUBRIC_SHA256`, every replay key and `evaluation.json`.
- `jev-1.13.0` is sent as the request's `model`. The public API documents `jev-latest` as the request alias and
  returns a resolved version such as `jev-1.13.0`. If the provider will not accept a pinned version, the run
  stops with `rejected-422` rather than silently drifting to another model.
- The documented Jev weaknesses apply: literal reading, option order in a choice, large irrelevant state,
  adversarial text. Candidate text is up to about 10 KB per section, within the published 32k-token context.
- Byte-count reservation overestimates tokens, so ceilings bind early. Provider rate limits are unpublished.
- Lexical candidate recall bounds everything: a paraphrase that shares no term with its evidence never reaches
  Jev. The corpus is the bounded frozen snapshot, not the live backlog.

## Citation-support probe

RS-MUY1K1GV4H14. Given explicit claims, each citing one source section by ID and SHA-256 with an optional quote,
code checks the citation and Jev, optionally, judges support. Findings, the fixtures' review and the open
empirical criterion are in [docs/research/jev-citations.md](../../docs/research/jev-citations.md). It is a manual
experiment: nothing calls it, it rewrites no citation, fetches no source, gates and approves nothing, and
`ops/review_once.mjs` and the document reviewers are unchanged. Claim and source extraction from a real document is
out of scope: claims come in already explicit.

```bash
node experiments/jev/cli.mjs citations --help

# Check explicit claims, code only (no request):
node experiments/jev/cli.mjs citations --claims tests/fixtures/jev/citations.json

# Replay the committed bundle: re-run the frozen fixtures, confirm the stored decisions reproduce, print the report.
node experiments/jev/cli.mjs citations --replay experiments/jev/results/citations.json [--json]

# Regenerate the code-only bundle (the --out file must not exist):
node experiments/jev/cli.mjs citations --evaluate --out /tmp/citations.json

# Check claims with Jev answers from a replay file or bundle (never networks):
node experiments/jev/cli.mjs citations --claims <file> --mode replay --replay <file>
```

**Claims file.** `{ "version": 1, "corpus": "<dir with manifest.json, relative to this file>",
"unavailable_sources": [{ "id", "path", "reason" }], "claims": [{ "id", "claim", "source_id", "source_sha256",
"quote" }] }`. `source_id` is a manifest section ID; `source_sha256` is the SHA-256 of the cited section text;
`quote` may be null. The fixtures file is a claims file with expectations added, which the checker never reads.

**What it does**, per claim, in order:

1. Source, by code: `available`; `changed` (the cited hash is not the register's: not vouched for); `unavailable`
   (declared in `unavailable_sources`, or its snapshot failed to load); `unknown` (no such ID). Locators (path,
   lines, hash) come from the manifest, never from claim text or a response.
2. Quote, by code: normalized (NFKC, curly quotes and dashes folded, `*` and `` ` `` dropped, whitespace collapsed;
   case kept) and searched literally: `found` (with original lines), `found-elsewhere` (in another section, listed),
   `not-found`, `not-given`, `not-checked` (source not available).
3. Support, by Jev, only for an available source: one Choice over state `{ claim, section: { id, text } }`, options
   `insufficient-evidence`, `contradicted`, `supported` (the conservative one first: jev-1.13 leans toward the first
   option). A response is validated as in retrieval; the probabilities and provider confidence are kept. A missing,
   invalid or out-of-set answer makes `support: "uncertain"`.
4. Decision, per arm. **strict**: code only, never certifies. **literal**: a found quote certifies (the naive
   baseline). **jev**: certifies only when the quote is found, Jev says `supported`, and p(supported) reaches the frozen
   threshold; `flagged-contradicted` at p(contradicted) ≥ its threshold; anything else is `review`. An unavailable or
   changed source is `unverifiable`, an invented ID `unknown-source`. Nothing is ever called fabricated
   (`fabrication_claimed: false`): a citation problem is not proof the claim is false.

**Thresholds** freeze on development claims only (`citations-evaluation.json`): p(supported) is the smallest grid
value at which no development claim not labeled `supported` would be certified (certification off if none); with no
development answers both stay at the pre-registered 0.8. `--claims` uses a bundle's frozen thresholds when given one
with `--replay`, else the contract's defaults.

**Evaluate and the bundle.** `--evaluate` checks the contract (fixtures, labels, manifest, rubric, model and budget
hashes), validates the fixtures, runs development claims and freezes thresholds before requesting held-out
answers, then writes `orbit.jev.citations-bundle/1`:
run provenance and hashes, thresholds, per-claim results (claim text only as its SHA-256), metrics for development
and held-out apart, and `records`: every valid Jev response used, so the bundle doubles as a replay file. It holds
no key, no claim or source text, and no machine path. `--replay <bundle>` alone
re-runs it from those records and exits 1 if any check, answer or decision differs.
Live runs also record `run.freeze`: the thresholds, time, attempt count and valid-record count at the boundary
before held-out inference. An invalid answer is not recorded; replay preserves its uncertain support and decision
as a missing record, while the original failure reason and budget reservation remain in the live bundle.

Metrics per split: citation-integrity counts; per arm, decisions, certified, false-supported (with ids and a
Wilson interval), supported recall, per-class precision and recall, and review coverage; for Jev, asked, valid,
uncertain by reason, a calibration table, measured usage and an API-equivalent figure (`cash_charged_usd` is always
null); and a projected upper-bound cost for the pairs Jev would be sent.

**Live** (`--mode live`) takes the retrieval options (`--allow-send`, `--prices`, the three ceilings, `--timeout-ms`,
`--concurrency`, and `--record` with `--claims`) and the same adapter, with the citation probe's own ceilings: at
most **300 requests and USD 2** across every paid call of the probe, retries included (manifest
`budgets.citation_probe`). Use only an existing, authorized `TYPESAFE_API_KEY` and the allowlisted snapshot. The
bounded run used by the [report](../../docs/research/jev-citations.md):

```bash
node experiments/jev/cli.mjs citations --evaluate --mode live --allow-send manifest \
  --prices experiments/jev/prices.json --max-requests 160 --max-input-tokens 500000 --max-usd 0.10 \
  --out experiments/jev/results/citations-live.json
```

Exit status: `0` done; `1` done but a corpus source failed to load, the fixtures broke their contract, or a replay
did not reproduce; `2` a usage or setup error. A missing key or an unavailable provider is not an error: those
claims are `uncertain` and go to review.

The fixtures (`tests/fixtures/jev/citations.json`, 80 claims, 29 development and 51 held-out by family) are
checked by `tests/jev-fixtures.test.mjs`; the probe by `tests/jev-citations.test.mjs`, which also requires the
committed bundle to equal a fresh code-only run.
The live bundle is verified offline by `tests/jev-citations-live.test.mjs`; CI never needs credentials or live calls.
