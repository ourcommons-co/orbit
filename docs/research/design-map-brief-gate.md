# Jev gate for brief-time retrieval

[Documentation index](../README.md). T-MVQBNM05YQEK. Research only; no brief injection is implemented.

## Pre-registered

Registered on 2026-10-28, effective at this section's first commit, before any provider request. The predecessor
[brief retrieval study](design-map-brief-retrieval.md) (RS-MVNHYCNVVTMR) supplies the **only labels**, its
[seeded sample](design-map-brief-retrieval/sample.json) and [retrieval results](design-map-brief-retrieval/results.json).
The frozen sample contains 24 real tasks, ordered by SHA-256 of `[20261027, task id]`. We reuse its BM25
production arm and hybrid comparison: **top 3 per map**, thus six slots per task/mode, 288 slots in total.
There is no new retrieval, query shortening, candidate substitution or relabelling. This keeps the gate paired
with the host study. The live maps still match its hashes before capture:

- Design: `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12` (17,072 entries).
- Project: `2d06589ef85e363f8712240e04da90f98d97f46caa5c65766bc81eab4c8b26ff` (6,053 entries).

[inputs.json](design-map-brief-gate/inputs.json) freezes each task's title, summary and acceptance-criterion text
from the host's pre-merge revision, and every candidate's original code, title, directive, problem, applies_when
and does_not_apply_when fields. Historical query hashes must equal the host's; the runner verifies the frozen
file hash, source file hashes, maps, seeded split and candidate text hashes. Input file sha256: `3dc007a3886fe736c1b5780f0795921860dcbb3d1adbfcb5636ba3585970dd87`.

**Label interpretation.** A recorded `applied` entry is the positive proxy; a recorded `not-applicable` entry is
the negative proxy. An unrecorded entry is **unjudged, not irrelevant**, exactly as in the host report. These are
agent-use records, not exhaustive relevance judgments. No extra judge is permitted. Counts in the 288 slots are
six positives, three negatives and 279 unjudged. The sparse labels limit what a positive result could establish.

**Split, fixed before scoring.** The first 12 tasks in the existing seeded order are development; the last 12
are held-out. Every slot from a task, in either mode and map, stays in the same half. There is one seed,
`20261027`; the table lists its task assignments. No resampling or stratification follows label inspection.

| Development (seeded ranks 1–12) | Held-out (seeded ranks 13–24) |
|---|---|
| EN-MVOFH45QHRNO | T-MVP6HLRJ45LB |
| EN-MVOFH50MV0LE | NF-MVOFH4FU2X33 |
| T-MVNF9MQ53O29 | BF-MVOJTWXUUT3B |
| EN-MVPY9810IFI4 | T-MVOQ597P4KA1 |
| EN-MVOFH5ALM0M1 | BF-MVOB4CL1FNYB |
| T-MVOORT34MAGE | T-MVOJH3U2TSXU |
| T-MVQAUW6U1FIL | EN-MVPY984P6XUS |
| T-MVP2VB9D7743 | T-MVP0WDNLFNWW |
| T-MVOC83S8KFZ0 | RS-MVNHYCNWB8M8 |
| BF-MVLIG1Q261YW | EN-MVOFH4QCJVDX |
| T-MVNM3OW5DXBU | T-MVP5ADEIURL5 |
| T-MVQ5MDSUCZAU | T-MVP7ZHS4YRQQ |

Before measurement, development has two positive and three negative slots; held-out has four positive and **no
negative** slots. Therefore this fixed split cannot demonstrate held-out irrelevant rejection. Do not turn a
zero denominator into success, move tasks between halves, or borrow negatives from development.

**Arms**, independently for BM25 and hybrid:

1. Always: hypothetically inject all six slots (the top 3 from each map).
2. Gate: hypothetically inject only slots whose probability is at least the development threshold.
3. Nothing: inject zero entries, today's R0. Its incremental retrieval and gate cost is zero.

All are measured policies; none changes the brief. Gate selects whole original entries and keeps retrieval
order. It neither generates a replacement entry nor fills an empty selection.

**Model and door**, unchanged from [the Jev reranker](design-map-jev-rerank.md) (T-MVQBNLWO24T9):
`typesafe/jev-1.14`, response snapshot `typesafe/jev-1.14-20261014`, through
`POST https://openrouter.ai/api/alpha/decisions`. Reuse `experiments/jev/typesafe.mjs`, its pinned-model validation,
budget, retry policy and `orbit.jev.replay/1` keys. New responses go to
`experiments/jev/replay/design-map-brief-gate.json` (proposed run output), in the predecessor's replay format;
its reranking scores answer a different question and are not reused as gate scores.
`OPENROUTER_API_KEY` is read only from the environment. It never enters the evidence files.

**One typed question per entry**, rubric `design-map-brief-gate/1`:

```json
{"worth_injecting":{"type":"noul","instructions":"The state holds a software task and one retrieved catalog entry. Would including this entry verbatim in the task brief give the implementing agent directly useful guidance for this task?","criteria":{"true":"The entry gives actionable guidance that applies to the task title, summary or acceptance criteria, and its applicability conditions fit this task.","false":"The entry is merely related in topic, concerns a different situation, conflicts with the task constraints, or adds no actionable guidance for this task."}}}
```

State schema string:

```text
{ task: { title, summary, criteria }, candidate: { code, title, directive, problem, applies_when, does_not_apply_when } }
```

Question sha256: `e29041e8bb1bd69d7d4e1c14e876e5dc9a76d606959f3bd57e09c8f7e9374112`, computed as
`sha256(JSON.stringify({ version, questions, state }))` over that version, question object and schema string.
Every replay key includes it and the exact task/candidate hashes. Mode namespaces the replay query hash to keep
repeated candidates in the two measured modes separate; mode and labels are absent from model state.

The [TypeSafe RAG passage cookbook](https://docs.typesafe.ai/cookbooks/classifying_rag_passages) supplies the
pairwise question pattern, not a threshold. [Noul](https://docs.typesafe.ai/primitives/noul) is a probability of
yes, not a separate confidence. The [OpenRouter guide](https://openrouter.ai/docs/guides/community/jev), read
2026-10-28, documents this door. The predecessor's dated price is USD 0.042 per million input tokens and zero
per output token; raw provider USD is retained beside the price-derived amount.

**Threshold procedure.** Pool both modes' development slots, retaining their labels and probabilities. Search
`0, 0.01, …, 1`, with inclusive `probability >= threshold`. Among thresholds retaining at least 90% of the labelled
positives, maximize rejection of labelled negatives; ties take the largest threshold. Unjudged slots do not
enter either objective. If no eligible threshold exists, or no positive is available, threshold is null and
no trial is recommended. With no development negatives, use the same largest-threshold tie rule, explicitly
unvalidated for rejection. The runner's calibration function accepts only development rows internally; held-out
scores and labels cannot change its choice. A single chosen threshold applies to both held-out modes.

**Latency.** Tasks run serially in seeded order, BM25 then hybrid. Each mode's six independent HTTP requests run
at **concurrency six**, a single brief's six slots; no batching across tasks, warm-up, cache reuse or latency
reruns. Time the entire `client.score` fan-out, including queueing, retries, HTTP and response validation.
This is the gate's added wall time; selection comparisons and eventual brief rendering are not timed. Report
nearest-rank p95 (with 12 tasks per half this is the maximum). Keep the host's two-map search time beside it,
and compute the paired sum per task before taking p95. That sum is an estimate combining the host's earlier
search measurements with this run, not a new integrated brief benchmark.

**Ceilings and stopping.** At most **500 requests**, retries included, and **USD 1** at the provider. Planned:
24 × 2 × 6 = 288 requests. Shared budget reserves request-body bytes as a token bound; secondary bound is
20 million input tokens. Two attempts at most per entry, 30-second timeout. Use the predecessor's
`prior-work-rerank/2` stop policy (auth/rejected request, changed snapshot, exhausted rate-limit retry,
four consecutive failures, or budget refusal). Additionally stop after any batch with an unscored slot;
retain partial replay and ledger and report inconclusive. The runner refuses to overwrite an existing run.

**Metrics and decision rule.** For each arm/mode report mean entries injected per task, precision among the
injected **judged** slots, a precision lower bound (labelled positives / all injected slots), and recall both
as retention of retrieved positives and against all the task's recorded applied entries. Unknown labels never
become negatives. Undefined precision/recall/rejection is null (shown as “—”), with denominators alongside.
Report held-out gate p95, paired search-plus-gate p95, provider requests and USD; development is calibration,
not validation. The rule is to **recommend an injection trial only if** the gate drops at least half of the
entries the labels mark irrelevant while keeping at least **nine in ten** marked relevant, and adds **under
one second p95** to the brief path. Apply this per mode; BM25 governs the original R1 question and hybrid is
comparison only. Any observed failed bound gives “do not recommend trial”; incomplete data or an undefined
bound with no observed failure gives “inconclusive”. Neither licenses injection. A passing hybrid arm alone
cannot authorize R1. A recommendation would still require a separate task under
[the consultation study's staged rule](design-map-consultation.md).

**Boundary.** Under [bounded-model-routing.md](bounded-model-routing.md) and
[program-caching.md](program-caching.md#protocolmodel-selection), this gate decides only whether retrieved
entries enter the brief. It never answers, summarises or rewrites them. Entries injected in any future trial
would be the map's own text with their codes. The brief's required reads and the consultation step are **never
filtered** by the gate. This is relevance selection, not a prompt-injection defence, authority to disregard
instructions, or a change to factual-answer model policy. No production module imports this research runner.

## Results

**Inconclusive for both modes; keep R0 and do not start an injection trial.** The gate clears the held-out
retention and latency bounds, but no held-out entry is labelled irrelevant. Its reduction in unjudged entries
cannot prove the required rejection of irrelevant ones. The host study's answer therefore does not change.

Measured 2026-10-28T10:28:08.759Z–10:28:35.184Z at registration commit
`922790790d5e24359c893ea651e4d8c97e46c880`, on Apple M1 Pro, darwin 25.3.0, Node v26.3.0. All 48 task/mode
batches completed with maximum concurrency six. [Raw replay](../../experiments/jev/replay/design-map-brief-gate.json)
and [metrics and ledger](../../experiments/jev/results/design-map-brief-gate.json) preserve the full evidence.
The replay command below verified every stored score-derived metric without network.

### Development threshold (12 tasks; calibration only)

The registered grid chose **0.21**, pooling both modes on the development half only. It retained **2/2**
labelled positives and rejected **2/3** labelled negatives. BM25 retained 31/72 slots (2.58/task), including both
positives and no negative. Hybrid retained 19/72 (1.58/task), including one of its two negatives and no positive
(the hybrid development shortlist had none). Of 50 kept slots across these alternative modes, 47 remain unjudged.
This fits just two positive slots; it does not establish calibration of the probabilities.

### Held-out quality (12 tasks; threshold unchanged)

Precision below is **only among judged injected slots**. Retention is recall of labelled positives already in
the retrieved top 3 per map. Recorded recall instead divides by all 38 applied entries recorded for these tasks,
including those retrieval missed. “—” means an undefined denominator, never perfect quality.

| Mode | Policy | Injected slots / mean per task | Judged precision | Positive retention | Recorded recall | Precision lower bound |
|---|---|---:|---:|---:|---:|---:|
| BM25 | Always | 72 / 6.00 | 3/3 | 3/3 | 3/38 | 3/72 |
| BM25 | Gate | 27 / 2.25 | 3/3 | 3/3 | 3/38 | 3/27 |
| BM25 | Nothing | 0 / 0.00 | — | 0/3 | 0/38 | — |
| Hybrid | Always | 72 / 6.00 | 1/1 | 1/1 | 1/38 | 1/72 |
| Hybrid | Gate | 18 / 1.50 | 1/1 | 1/1 | 1/38 | 1/18 |
| Hybrid | Nothing | 0 / 0.00 | — | 0/1 | 0/38 | — |

Held-out gate **irrelevant rejection is undefined (0/0)** for both modes. BM25 removes 45/72 slots (62.5%);
hybrid removes 54/72 (75%). Every removed slot is unjudged. Of the remaining slots, 24/27 for BM25 and 17/18 for
hybrid are still unjudged. The 3/3 and 1/1 judged precision figures are consequently not overall precision; the
corresponding lower bounds are 11.1% and 5.6%. All four positive slots surviving is descriptive evidence on this
small sample, not a general guarantee of nine-in-ten retention.

### Added time and provider cost

Held-out p95 is the maximum of each mode's 12 observations. “Search” is the paired host sample; “total” takes the
p95 of each task's search-plus-gate sum, rather than adding two p95s. All times are milliseconds. Requests and USD
in these rows cover held-out scoring only. Always and Nothing incur no Jev requests.

| Mode | Policy | Search p95 | Gate p95 | Total added p95 | Requests | USD |
|---|---|---:|---:|---:|---:|---:|
| BM25 | Always | 1320.5 | 0.0 | 1320.5 | 0 | 0.00000000 |
| BM25 | Gate | 1320.5 | 609.6 | 1875.3 | 72 | 0.00407694 |
| BM25 | Nothing | 0.0 | 0.0 | 0.0 | 0 | 0.00000000 |
| Hybrid | Always | 27612.3 | 0.0 | 27612.3 | 0 | 0.00000000 |
| Hybrid | Gate | 27612.3 | 650.5 | 28155.5 | 72 | 0.00410206 |
| Hybrid | Nothing | 0.0 | 0.0 | 0.0 | 0 | 0.00000000 |

The host's full 24-task search-only p95 was **1320.5 ms BM25** and **27782 ms hybrid**. Development gate p95 was
1064.0 ms BM25 and 627.1 ms hybrid; the first BM25 batch included connection startup. The run had no warm-up and
no reruns. Held-out observations came later on the same process/connections, so the sub-second held-out result
does not establish a cold-connection dispatch bound. Production brief rendering and CPU contention were not
measured here. The host used a different OS and Node version, so paired totals are estimates, as registered.

| Gate scoring allocation | Requests | USD |
|---|---:|---:|
| Development BM25 | 72 | 0.00422045 |
| Development hybrid | 72 | 0.00423095 |
| Held-out BM25 | 72 | 0.00407694 |
| Held-out hybrid | 72 | 0.00410206 |
| Entire run | 288 | 0.01663040 |

All 288 attempts returned HTTP 200 with the pinned snapshot; **zero retries**, unscored slots or unmeasured
usage. The ledger records **395,962 input tokens** and **6,624 output tokens**. Provider-reported cost is
USD **0.01663040**, matching the dated input-price calculation to eight decimal places, below both ceilings.
Round each displayed allocation independently; full-precision provider usage is retained in replay.

### Recommendation and limits

No trial is recommended on this evidence. The gate appears cheap and selective, but selectivity among unknown
labels does not satisfy the registered relevance rule. It also cannot recover the applied entries absent from
the shortlist: held-out recorded recall remains 3/38 BM25 and 1/38 hybrid. R0, required reads and the agent's
consultation step stay as they are. EN-MV8S57WOV4AV's discarded static snippet is not restored.

A future decision needs separately authorised labels covering both positive and negative retrieved entries,
then a fresh registered validation; this task neither creates those labels nor changes its sample after seeing
scores. The existing short-query follow-up RS-MVQIICEVFRR7 addresses retrieval dilution separately. Any eventual
injection trial remains a separate task under the consultation study's staged rule. This completed measurement
is not permission for downstream delivery.

## Reproduce

From the repository root, without network, credentials or live maps:

```sh
node experiments/jev/design-map-brief-gate.mjs
node --test tests/jev-design-map-brief-gate.test.mjs
```

The default runner checks frozen inputs, question hash, snapshot, replay keys, labels, split, usage and metrics,
then recomputes the development threshold and held-out figures. Tests mutate replay/question/model/split and
held-out scores to exercise those protections. Input capture used matching live maps and historical task commits
before registration; capture is not part of the scorer. `--live <registration-commit-sha>` spends within the
registered ceilings using those frozen inputs; it refuses existing result files. The scorer cannot launch commands. These are research commands, not operator brief or retrieval interfaces.
