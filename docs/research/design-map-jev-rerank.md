# Jev 1.14 as a design-map reranker

T-MVQBNLWO24T9. Protocol registered on 2026-10-28, before any measured request.
Research only: production retrieval stays unchanged. RS-MVIX286BB6JA's decision rule governs any production
change, and that would be a separate task.

## Why

[design-map-rerank-inputs.md](design-map-rerank-inputs.md) (RS-MVIX286BB6JA) compares reranker inputs and models over
the design map's frozen fused top-50 candidates. Its BGE-v2-m3 arm waits on an approved model source. A decision model
reached over HTTP needs no download and no change to the confined runtime. So this arm can run now on the same
frozen inputs, and the two can be compared pairwise once that task's report is complete.

[jev-results.md](jev-results.md) rejected Jev for prior-work retrieval. Its reopen clause is a corpus too large to grep,
with passage-level output. The design map is that kind of corpus. This measurement tests whether Jev pays as a reranker
there. arXiv 2610.28435 reports a zero-shot decision model matching an 8B reranker. It argues that a decision model is
a competitive reranker, not a better one, so the prior is "about as good as a dedicated reranker, at an HTTP cost".

## Pre-registered

**Inputs, unchanged from the host comparison.** The original 10,991-entry map
`c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`. The
[300 development questions](design-map-dev/queries.json) (sha256
`71bdc8e2ffc5568c8a6525d8dd1ae71c9f54e9d9f7aebdb24099b43bfc9d1abd`). Each question's fused top-50 candidates, read
from the host's committed `none` arm in [results-rerank-inputs.json](design-map-dev/results-rerank-inputs.json)
(sha256 `5efb01480839b9b9333532615ca8020ad1847b8e16353612e1252a5fb49ff14f`). Equal-weight RRF(k=60) over BM25 and
E5, with no domain filter. The runner refuses any other map, question set or candidate file. Fused retrieval is not
re-run: the candidate lists, fused ranks and first-stage timings are the host's committed values.

**The held-out forty-question set** ([design-map-retrieval/queries.json](design-map-retrieval/queries.json)) is
never run, read or tuned on. The runner reads only the development set.

**Arms.** The host's three measured arms are reused, and their figures are recomputed from its committed per-query
rows. The fourth arm is new.

| Arm | Model | Candidate passage |
|---|---|---|
| none | none | Fused order, no scoring |
| current-stub | cross-encoder/ms-marco-MiniLM-L-6-v2 | Production embedded stub |
| current-full | cross-encoder/ms-marco-MiniLM-L-6-v2 | title + directive + problem + applies_when + does_not_apply_when |
| jev | `typesafe/jev-1.14` (pointwise) | The same five-field passage, one typed question per query-candidate pair, over the same 50 candidates |

**Door and model.** OpenRouter's Decisions API, `POST https://openrouter.ai/api/alpha/decisions`, with the model
pinned to `typesafe/jev-1.14`. Every response must name the snapshot `typesafe/jev-1.14-20261014`. Any other
snapshot stops the run (`unexpected-model`). OpenRouter's documentation, read on 2026-10-28 before the run, gives
the request and answer shapes for typed questions. The guide (https://openrouter.ai/docs/guides/community/jev) says:

> | Decisions API | `POST https://openrouter.ai/api/alpha/decisions` | You are calling Jev from any language with plain HTTP, [...] |

The API reference (`createApiAlphaDecisions`) gives the body's required fields as `model`, `state` and `questions`.
It defines `state` as "The content to evaluate: a plain string, or a JSON object or array of related context". A
`noul` question carries `type`, `instructions` and `criteria`, with `'true'` and `'false'` keys. Its answer is
`{ type: noul, noul: <number> }`, and `usage` holds `input_tokens`, `output_tokens` and `cost`. The guide also says
that "Output tokens are free. You pay per input token at the price on the model page."

The model's endpoint listing (`/api/v1/models/typesafe/jev-1.14/endpoints`, read 2026-10-28) shows one provider,
TypeSafe, at `typesafe/jev-1.14-20261014`. It lists a 262,144-token context, a prompt price of USD 0.000000042 per
token (USD 0.042 per million input tokens) and a completion price of 0.

**Shape probe.** Before registration, one request with a toy state (not a development question) confirmed the
shape. It returned 200 in 776 ms, with model `typesafe/jev-1.14-20261014`, a `noul` answer and usage of 345 input
and 22 output tokens at cost USD 0.00001449, which is 345 × 0.042 / 10^6. It is not part of any figure below.

**The question, fixed before the run.** Rubric `design-map-rerank/1`, a single Noul:

```json
{"relevant":{"type":"noul","instructions":"The state holds a developer's question and one candidate entry from a catalog of software design guidance. Does this entry give the guidance that answers the question?","criteria":{"true":"The entry's advice directly answers what the question asks, even when it uses different words.","false":"The entry is only on a related topic, answers a different question, or does not bear on the question."}}}
```

The state is `{ query: <question>, candidate: <passage> }`, where the passage joins title, directive, problem,
applies_when and does_not_apply_when with newlines, exactly as the host's current-full arm does. The question sha256
is `5d6998af0ce0d9b39c81af6a1ef10ad0a0934954afe19d296c1fb70d983a2a2b`: the SHA-256 of
`JSON.stringify({ version, questions, state })` in `design-map-rerank.mjs`. That sha256 is part of every replay
key, and the recompute refuses results or replay records carrying another. The candidate's map code is not sent.

**Ranking.** Sort the 50 candidates by Noul, descending, with the production rerank sort (`rerankCandidates`):
ties keep fused order. A pair that ends unscored sorts below every scored pair and is counted. A target outside the
window keeps its fused rank, so MRR is full-rank, as in the host.

**Latency and concurrency.** Queries run one at a time in manifest order. Each query's 50 requests are in flight
together, at **concurrency 50**: the fan-out a brief-time lookup would need to rerank one query. Brief-time lookups
are one query at a time, and a serial or two-wide Jev rerank would be 25 to 50 round trips long. The Jev arm's
end-to-end time per query is the host's committed first-stage time for that question, plus the measured wall time
of its 50-request fan-out. Its p95 is a fan-out figure that depends on concurrency, and is reported as such.
Per-request p50/p95 are reported apart from it. There is no warm-up query. This is a single pass from one machine
over the public internet, not cold-start, MCP or cross-region latency.

**Ceilings.** Over the development set, at most **20,000 requests** (retries included) and **USD 5** at the
provider. That is 300 questions × 50 candidates, or 15,000 requests, at about 1,500 input tokens each: about USD
0.95 at the listed price. The client's budget reserves each request's body bytes as an input-token bound before
sending, then settles to the reported usage. The input-token ceiling is 100,000,000, which the USD ceiling already
implies. The client stops the run on any ceiling, on a 401/403 or another 4xx, on an unexpected snapshot, on 429/529
after its retry and on four consecutive failed attempts (recipe `prior-work-rerank/2`). The report then gives the
partial results and the reason, with a verdict of inconclusive. Each request is tried at most twice and times out
after 30 s.

**Credential.** The key is read from the environment variable `OPENROUTER_API_KEY` only. It is sent only in the
`Authorization: Bearer` header, and appears in no committed file. Only sanitised, public text is sent: design-map
entries distilled from published sources, and development questions written from them. The project map is not part
of this measurement.

**Replay.** Every 200 response is written, raw, to a replay file. Each one is keyed by model, question sha256 and the
sha256 of the exact query and passage bytes, with its latency. The results file records each candidate's passage
sha256, each per-query score, rank, top ten, fan-out time and unscored pair, and the client's ledger. Without network
or the map, the default run of the runner recomputes from those two files every score (validated against the pinned
snapshot and the question), rank, metric, token and USD total and the verdict. Given the frozen map with `--map`, it
also checks every passage hash.

**Report order.** Fused recall@50/100/200 first. Then hit@10, MRR and p50/p95 per arm. Then Jev requests, retries,
input tokens and USD from the client ledger (the provider-reported cost and the price-derived figure). Then the
verdict.

**Decision rule** (copied from design-map-rerank-inputs.md): adopt the cheapest configuration within 0.02 MRR of
the best, with p95 strictly under 2,000 ms. Here cheapest means lowest measured end-to-end p95, with ties broken in
arm order (none, stub, full, jev). The best MRR is over all four arms, including arms that fail latency. The rule is
the host runner's own `chooseInput`, applied to the four arms. The verdict takes one of three values:

- **adopt**: the rule selects Jev from a complete run. This can happen only if Jev is within 0.02 MRR of the best,
  under 2 s, and cheaper, by the registered p95, than the arm it would replace, HTTP round trips included. Jev also
  costs USD per query, where MiniLM costs local CPU, and the report states that cost.
- **keep MiniLM**: the rule selects a MiniLM arm.
- **inconclusive**: the run stopped before all 300 questions. The reason is stated.

A negative result is a valid outcome. No verdict changes production retrieval defaults.

**Limits known before the run.** The host's MiniLM timings were measured on 2026-10-24 on local CPU. Jev's are HTTP
fan-out times from this run, added to the same host first-stage samples. Labels have a single target per question,
and the questions were written from their target entries
([design-map-test-validity.md](design-map-test-validity.md), findings 21, 23 and 24). A Jev rank that puts an equally
good non-target entry first is scored as a miss, as it is for every other arm.

Reproduction from the repository root:

```sh
# Recompute every figure below from the committed results and replay; no network, no map.
node experiments/jev/design-map-rerank.mjs
# Also check each recorded passage hash against the frozen map.
node experiments/jev/design-map-rerank.mjs --map "$FROZEN_MAP_DIR"
# The live run (spends; needs OPENROUTER_API_KEY).
node experiments/jev/design-map-rerank.mjs --live --map "$FROZEN_MAP_DIR"
node --test tests/jev-design-map-rerank.test.mjs
```

## Results

Registered in commit `8ca1248` at 2026-10-28T08:20:50Z. Measured 2026-10-28T08:20:56Z to 08:24:27Z: all 300
development questions, nothing stopped. The [results](../../experiments/jev/results/design-map-rerank.json) hold
every score, rank, top ten, fan-out time and passage hash, and the client ledger. The
[replay](../../experiments/jev/replay/design-map-rerank.json) holds all 15,000 raw responses. Every figure here
is recomputed from those two files and the host's committed rows by `node experiments/jev/design-map-rerank.mjs`,
without network. The tests check each table row against that recomputation. The held-out forty-question set was
not run, read or tuned on: every replayed query hashes to a development question.

### First-stage recall, unchanged

| Fused depth | Recall | Targets |
|---|---:|---:|
| recall@50 | 0.7700 | 231/300 |
| recall@100 | 0.8500 | 255/300 |
| recall@200 | 0.9000 | 270/300 |

These are the host's figures, and the Jev arm sees the same 50 candidates. 69 targets are outside the window, and no
reranker of the window can reach them.

### Arms

The host's three arms are recomputed from its committed per-query rows. Their latency is warm confined CPU, measured
2026-10-24. Jev's is the host first stage plus this run's 50-wide HTTP fan-out.

| Arm | Hit@10 | MRR | p50 ms | p95 ms | Hit@1 |
|---|---:|---:|---:|---:|---:|
| none | 0.5000 | 0.3159 | 47.68 | 52.42 | 67 |
| current-stub | 0.6300 | 0.4466 | 350.22 | 400.05 | 104 |
| current-full | 0.6600 | 0.4643 | 425.98 | 517.15 | 115 |
| jev | 0.7667 | 0.6757 | 630.24 | 1409.03 | 184 |

Jev puts 230 of the 231 in-window targets in its top ten. Against current-full on the same questions, it gains
33 top-ten hits and loses 1. It raises MRR by 0.2115, with a 95% interval of 0.1692 to 0.2537 (seeded percentile
bootstrap, 2,000 resamples, descriptive and not part of the rule). Against current-stub it gains 42 and loses 1
(+0.2292, 0.1894 to 0.2722). The ceiling is now first-stage recall: hit@10 0.7667 against recall@50 0.7700.

Jev's Nouls come in steps of 0.01: 98 distinct values over 15,000 pairs. In 22 questions the target shares its
score with another candidate, and fused order breaks the tie, as registered. The median target scores 0.93; 2.6% of
all pairs score 0.90 or more.

**Latency, at concurrency 50.** The fan-out of one query's 50 requests took p50 582.27 ms and p95 1358.30 ms. With
the host first stage added, the Jev arm's end-to-end time is p50 630.24 ms and p95 1409.03 ms. Single requests took
p50 470.07 ms and p95 582.91 ms. The per-query p95 is set by the slowest of 50 parallel requests, so it depends on
the fan-out and is not a per-request figure. It is one pass from one machine (Apple M1 Pro, darwin 25.3.0, Node
v26.3.0) over the public internet, with no warm-up. All 50 requests were in flight at once (ledger `max_in_flight`
50).

**Client ledger.** 15,000 requests, all HTTP 200, with 0 retries, 0 refused by the budget and 0 usage
underestimates. They used 6,943,531 input tokens (about 463 per request) and 330,000 output tokens. OpenRouter
reported USD 0.2916 in `usage.cost`, the same figure as the listed price × the reported tokens (USD 0.2916283). That
is about USD 0.00097 per query, with the request ceiling 75% used and the USD ceiling 5.8% used. The door was
OpenRouter's Decisions API, and every response named `typesafe/jev-1.14-20261014`.

### Verdict against the rule

The best MRR is Jev's, 0.6757. Only Jev is within 0.02 of it: current-full is 0.2115 below. Jev's p95 of
1,409 ms is under 2,000 ms. The host's `chooseInput`, applied to the four arms, selects jev.

Verdict: **adopt**, as a research candidate. Under the registered rule, Jev is the only configuration within 0.02
MRR of the best and under 2 s, so it is the cheapest qualifying one.

A correction to the registration. The registration said a rule-selected Jev would be "cheaper, by the registered
p95, than the arm it would replace". That does not follow from the rule, and here it is false. Jev qualifies because
every MiniLM arm falls outside the MRR margin, not because it is faster. Against the production stub it replaces, it
is slower and costs more:

| | current-stub | jev |
|---|---:|---:|
| p95 end to end | 400.05 ms | 1409.03 ms |
| Money per query | local CPU | about USD 0.00097 |
| Network | none | 50 HTTPS requests to OpenRouter |

The brief's adopt shape asked for Jev to be cheaper than the arm it replaces, and that third condition is not met.
The trade measured is +0.23 MRR and +42 top-ten hits for about 1 s more p95, about USD 0.001 per lookup and a
network dependency. Whether to buy it is the production decision RS-MVIX286BB6JA's rule governs, in a separate
change. Nothing in production changed here.

### Limits

- The latencies do not compose cleanly. MiniLM is warm local CPU, measured on another day; Jev is internet fan-out
  measured once. A slower network or provider, a smaller fan-out, or OpenRouter rate limits at real traffic would
  move Jev's p95 toward or past the 2 s gate. Its margin is 591 ms.
- The 300 development questions were written from their target entries and carry a single target each
  ([design-map-test-validity.md](design-map-test-validity.md), findings 21, 23 and 24). A model that reads the whole
  passage may gain more from that idiom than a cross-encoder over a short passage. All four arms were also chosen and
  compared on this set. This is a development result, not a held-out estimate.
- The BGE-v2-m3 arm is still unmeasured (RS-MVIX286BB6JA). The pairwise comparison with it waits on that task.
- The window stays at 50, as registered. Hit@10 now sits on recall@50, so a deeper window is the next lever for
  quality, and this run did not measure it.
- Sending queries to OpenRouter is fine for the public design map. It is not, without a separate decision, for the
  project map, whose entries carry project data.
