# Combined retrieval candidates

RS-MVNG4HEFDNUH. Protocol registered on 2026-10-25 before any experiment run.
Registration takes effect at this document's first commit, recorded with the results.

## Registered materials and arms

Use the unchanged 300 questions in `design-map-dev/queries.json`, the original
10,991-entry design map (`c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`)
and its existing E5 vectors. Validate the map, target bytes, seeded sample and split
with the existing dev evaluator. All entries remain candidates; no domain filter.
Never read or run the separate forty-question design-map held-out benchmark.
Do not run BGE-v2-m3; that model remains with RS-MVIX286BB6JA.

Use the unchanged 40 `project-knowledge-value/questions.json` questions and the
original 5,448-entry training copy, hash
`f542afb86bcbd4b288a34395f170b8bb9c52e21e9828308530bd747d2ac56f6b`.
Validate its entry hash, count and exclusion of every question's held-out code.
Build E5 vectors for these training entries only in this worktree's ignored scratch,
using production embedding text and the existing registered offline runtime.
Reuse this one scratch vector set across arms. Write no live map, configuration,
index, model or runtime assets. Hash source files/indexes and model assets before
and after; any refusal stops the run and is reported without a fallback.

| Arm | Lexical fields | Fusion | MiniLM top-50 input |
|---|---|---|---|
| baseline | production short fields | equal weights, k=60 | production stub |
| long-0.75 | landed long-0.75 | equal weights, k=60 | production stub |
| weighted | production short fields | BM25 0.3, dense 0.7, k=10 | production stub |
| five-field | production short fields | equal weights, k=60 | five-field |
| combined | landed long-0.75 | BM25 0.3, dense 0.7, k=10 | five-field |

The long fields and analyzer are exactly `compare-lexical.mjs`'s long-0.75 arm.
Five-field is title, directive, problem, applies_when, does_not_apply_when, joined
with newlines including empty slots, as in `compare-rerank-inputs.mjs`.
Keep E5 (`intfloat/e5-base-v2`), MiniLM (`cross-encoder/ms-marco-MiniLM-L-6-v2`),
50 candidates, score ties preserving fused order and the unchanged unscored tail.
No other combinations, windows, cutoffs, domain filters or settings will be tried.
The baseline is the existing hybrid-plus-rerank pipeline, not the old lexical-only
project pilot. Also reproduce that pilot's lexical top-five source count as an
ungated bridge diagnostic; do not reuse its answers as the new hybrid baseline.

## Measurements

Run each corpus in table order, each query in its frozen order, serially on the
same resident, OS-confined, one-thread CPU providers. Warm each arm once on its
first query and discard that timing. Measure every query from before query
encoding through lexical, dense, fusion and reranking; encode again per arm.
Report nearest-rank p50/p95 in milliseconds, retaining every sample and component
timing. Exclude model/index startup and project document embedding, report those
separately. These are warm retrieval timings, not cold CLI or answer-generation
latency. Record CPU, OS, Node, runtime/model digests, input hashes and script hashes.

For the design-map dev set, report target hit@10, full-rank MRR and target-in-top-5.
The target entry is its labelled source; other useful entries remain unjudged.
There are no frozen answer keys or answer-quality rubric in this retrieval dev set,
so do not rename hit@10 as answer accuracy or invent a new 300-question answer test.

For the project set, the relevance unit is a source segment: match the held-out
entry's source identity, revision and segment prefix. Any training sibling from
that segment is a source hit. Report source-in-top-5, first-source hit@10 and
full-rank first-source MRR (missing sources contribute zero). Preserve the full
relevant-code list, top tens, first-stage ranks and scored windows for audit.

Answer all 40 project questions for each of the five arms. Reuse the original
pilot's context rendering, 80-word answer instruction and grading rubric. Pin
answer model `claude-haiku-5-5` and judge `claude-sonnet-5-5`; record actual model IDs.
Use fresh isolated, tool-free CLI turns, at most four concurrently, after confirming
provider headroom. Judge blind to arm, shuffled by SHA-256 of `[20261025,id,arm]`.
Retain the raw answer, verdict, reason, cost, latency, retrieved codes and prompt hash.
Do not reuse answers across arms or retry a completed answer. Checkpoint each turn;
resume only missing turns after a transport failure, preserving failed attempts.
Stop at USD 10 reported answer/judge cost or a provider/headroom refusal and report
incomplete evidence; no substitution of model, proxy accuracy or manual verdicts.

Report correct/partly/wrong/unsupported, correct-answer accuracy and its Wilson 95%
interval, alongside source-in-top-5 for each arm. Show the source-hit/source-miss
accuracy split. Retrieval latency excludes these provider turns. Single-model
judgments are fallible; this reused development evidence is not held-out validation.

## Adoption rule

An arm passes only if all measurements are complete and all of the following hold
relative to the newly measured hybrid baseline:

1. Design-map target hit@10 improves by at least 0.03 and MRR does not decrease.
2. Project source-in-top-5 and correct-answer count both strictly increase;
   project first-source hit@10 and MRR do not decrease.
3. Project wrong-answer count increases by no more than two (5 percentage points).
4. Warm retrieval p95 is strictly below 2,000 ms on each corpus.

Among passing arms select greatest project correct count, then greatest design-map
hit@10, then lowest sum of the two p95 values, then table order. If no arm passes,
retain production defaults. No threshold adjustment after viewing results.
Intervals are descriptive; this gate does not claim statistical significance.
It selects retrieval defaults, not project-first consumer routing or dispatch-time
injection. The earlier project-value keep rule governs that separate question.

If an arm passes, implement exactly its settings with compatibility/regression
tests and invalidate any lexical cache whose indexed fields change. Confirm the
production path reproduces its measured rankings before adoption. The pinned-module
digest dependency T-MVNF9L6UL7WG is already DONE in this branch's base. Historical
research artifacts retain their original measurements. Record the adopted change,
or explicitly say none passes; never infer combination quality by adding prior gains.

## Execution and verification plan

1. Commit this registration and the task's decision record before measurement.
2. Add a research runner and focused tests for arm isolation, source relevance,
   missing ranks, score ties, selection thresholds, stale inputs and answer-key leaks.
3. Measure the five arms; retain raw evidence and verify baseline parity against
   the prior design-map ranks and the lexical project diagnostic before interpretation.
4. Collect and blindly grade the five project answer sets, then apply the rule.
5. Implement any passing production change; recompute report tables from evidence,
   test documentation claims against code/evidence, and run affected tests plus
   operator-docs, operator-help and scan. Use PR ci-ok for suite-green evidence.
6. Mark local AC1 only when its substantive evidence and check pass; propose task
   closure conditional on CI, push the PR and queue its merge under the YOLO grant.

## Run provenance and reproduction

Registration commit: `0c7ed38`. Retrieval implementation at launch: `7b62758`.
The retrieval runner and its imported measurement inputs are kept unchanged while
it runs. Its end-of-run digests are checked against that executed revision, so
later answer-harness edits cannot be mistaken for the code used for retrieval.
The separate answer harness is committed before its first provider turn.

With the existing frozen inputs and registered runtime, from the repository root:

```sh
mkdir -p .orbit/combined
node docs/research/design-map-combined/measure.mjs \
  "$FROZEN_MAP_DIR" "$PROJECT_TRAINING_DIR" "$RUNTIME_MANIFEST" \
  .orbit/combined/fresh-run
node docs/research/design-map-combined/answers.mjs \
  .orbit/combined/fresh-run/retrieval.json "$PROJECT_TRAINING_DIR" \
  .orbit/combined/fresh-answers
```

Use fresh retrieval scratch; the answer harness checks its retrieval/script identity
on resume, reuses completed checkpoints and refuses an ambiguous prior turn.
An empty answer working directory is created outside the repository so ancestor
repository instructions cannot enter its context. Completed answers are never retried.

Instrumentation deviation: project embedding preparation includes E5 startup;
the first dev baseline warmup includes MiniLM startup. Index construction and each
arm's warmup are recorded, but there is no separate cold model-load estimate. This
does not enter warm p95: every scored query follows its arm's discarded warmup.
No cold CLI/MCP latency claim follows. The USD 10 answer/judge ceiling is enforced
conservatively by stopping new calls at USD 9, reserving USD 1 for in-flight turns.

## Retrieval results

Measured 2026-10-25T11:50:22.590Z–2026-10-25T12:18:29.141Z. All 1,700 timed query-arm rows completed;
no fallback or runtime refusal occurred. Source entries, indexes, runtime and model
assets were unchanged. Every recorded script digest matches the executed revision
`7b62758`. The baseline reproduces all prior dev fused/reranked ranks and top tens.

The [retrieval artifact](design-map-combined/retrieval.json) retains all scored
windows, full target/source ranks, top tens, relevance code sets and timing samples.

| Dev arm | Target in top 5 | Hit@10 | MRR | Warm p95 ms |
|---|---:|---:|---:|---:|
| baseline | 0.5767 | 0.6300 | 0.4466 | 1025.29 |
| long-0.75 | 0.5767 | 0.6433 | 0.4479 | 761.58 |
| weighted | 0.5700 | 0.6367 | 0.4441 | 511.31 |
| five-field | 0.5633 | 0.6600 | 0.4643 | 598.01 |
| combined | 0.5900 | 0.6933 | 0.4831 | 563.60 |

Long-0.75 adds four dev hits, weighted fusion adds two, five-field adds nine, and
combined adds nineteen versus baseline’s 189/300. Weighted fusion lowers dev MRR.
Five-field and combined clear the dev quality gate; the other single candidates do not.

The project lexical-only bridge reproduces **14/40** source-in-top-5, versus **9/40**
for the newly measured hybrid baseline. Five-field and combined reach **11/40**,
while project hit@10 and MRR decline. These are source-segment retrieval scores,
not answer correctness. The project answer results below complete the comparison.

Environment: Apple M1 Pro, darwin 25.3.0, Node v26.3.0,
one thread per confined offline provider. Project embedding preparation, including
E5 startup, took 522.8 seconds. This is one serial pass on a live workstation;
background load can vary between arms, so these timings do not establish a causal
speed ranking. Every arm stays below the fixed 2,000 ms gate on both corpora.

**Retrieval gate outcome:** none passes. Five-field reduces project hit@10 from
0.4250 to 0.3500 and MRR from 0.2406 to 0.1971; combined reduces them to 0.4000
and 0.2069. Answer accuracy cannot rescue an arm that fails these registered
nonregression conditions. Production defaults remain unchanged.

### Judgment interruption and continuation

After 65 valid judgments, combined Q03 returned `structured_output_retry_exhausted`
without a verdict: the CLI exhausted five attempts to satisfy the unchanged JSON
schema. The saved response reports zero safety stops and no permission denials;
this was invalid output, not an access or safety refusal. In-flight turns drained
and no further turns were scheduled. All 200 answers and 65 judgments were preserved.

**Protocol deviation:** permit one retry of that missing judgment with the exact
same prompt, schema and pinned Sonnet model, then continue only missing judgments.
The original rule named transport failures only; invalid structured output was not
explicitly covered. No completed answer or judgment is rerun, no model or grading
rubric is substituted, and all failed-attempt costs count toward the original cap.
The original [answer runner](design-map-combined/answers-registered.mjs) is retained
byte-for-byte; the continuation pins both runner digests and the unchanged retrieval
identity. The explicit continuation refuses ambiguous outcomes, any permission or
safety denial, an existing verdict, and a second invalid attempt for the same item.

## Project answers and final decision

All 200 answers and 200 valid judgments completed with the pinned models. The continuation retried only the one missing judgment, using the identical prompt hash.
Total reported spend: **USD 2.9289**, including USD 0.0286 for the failed judge session.

| Project arm | Source in top 5 | Hit@10 | MRR | Warm p95 ms | Correct | Wrong | Correct 95% CI |
|---|---:|---:|---:|---:|---:|---:|---|
| baseline | 9/40 | 0.4250 | 0.2406 | 985.24 | 15/40 | 4 | 24.2%–53.0% |
| long-0.75 | 9/40 | 0.4500 | 0.2448 | 989.82 | 14/40 | 4 | 22.1%–50.5% |
| weighted | 9/40 | 0.4250 | 0.2397 | 1060.88 | 14/40 | 4 | 22.1%–50.5% |
| five-field | 11/40 | 0.3500 | 0.1971 | 591.84 | 14/40 | 5 | 22.1%–50.5% |
| combined | 11/40 | 0.4000 | 0.2069 | 646.11 | 17/40 | 6 | 28.5%–57.8% |

| Arm | Correct | Partly | Wrong | Unsupported | Source-hit correct | Source-miss correct |
|---|---:|---:|---:|---:|---:|---:|
| baseline | 15 | 9 | 4 | 12 | 6/9 | 9/31 |
| long-0.75 | 14 | 12 | 4 | 10 | 5/9 | 9/31 |
| weighted | 14 | 11 | 4 | 11 | 4/9 | 10/31 |
| five-field | 14 | 12 | 5 | 9 | 5/11 | 9/29 |
| combined | 17 | 10 | 6 | 7 | 6/11 | 11/29 |

**Production decision: retain the existing defaults. No candidate passes.**

| Candidate | Registered gate failures |
|---|---|
| long-0.75 | Dev hit gain below 0.03; project top-five sources unchanged; correct answers fall from 15 to 14 |
| weighted | Dev hit gain below 0.03 and MRR falls; project top-five sources unchanged, MRR falls, correct answers fall to 14 |
| five-field | Project hit@10 and MRR fall; correct answers fall to 14 |
| combined | Project hit@10 and MRR fall |

Combined raises correct answers from 15/40 (37.5%) to 17/40 (42.5%) and wrong answers from 4 to 6 (within the two-answer ceiling). Its source-in-top-5 increases from 9 to 11. These gains do not override its registered project ranking nonregression requirements: hit@10 loses one question and MRR falls by 0.0337. No production module, default, live map, model, runtime configuration, dispatch brief or consumer routing is changed by this task.

The project source criterion is deliberately narrow: a different segment may contain useful evidence, and the answer model can infer a correct answer without the labelled segment. That explains why correct counts can exceed source-hit counts; it does not justify replacing the registered relevance definition after the run. The original lexical pilot’s 10/40 correct answers are historical context, not a contemporaneous lexical answer arm. There was no new closed-book or lexical-only answer run, so neither comparison supports a fresh causal claim here.

This is repeated development-set selection with single-target/source labels, one answerer, one model judge, one sample per question and arm, and wide uncertainty. Neither answer differences nor workstation timing differences establish statistical significance, generalization, or delivery outcomes. The once-only design-map held-out benchmark and BGE-v2-m3 were not run. T-MVNF9L6UL7WG was already merged; no production adoption needed its dependency gate.

Evidence: [answers](design-map-combined/answers.json), [judgments](design-map-combined/judgments.json), [summary](design-map-combined/summary.json), and [failed attempt](design-map-combined/failed-attempt.json). The executed [continuation runner](design-map-combined/answers-continuation.mjs) is also frozen byte-for-byte. After completion, independent review found and a regression test reproduced an interrupted-retry edge: a retry could be attempted again if it failed before writing a second structured response. The current runner now consumes a retry before spawning. This edge did not occur in the measured continuation; the artifacts pin the actually executed source, not this later repair.

Recompute the decision and metrics from committed evidence without provider calls:

```sh
node docs/research/design-map-combined/answers.mjs report \
  docs/research/design-map-combined/retrieval.json \
  docs/research/design-map-combined/answers.json \
  docs/research/design-map-combined/judgments.json
node --test tests/design-map-combined.test.mjs
```

Tests independently recompute retrieval metrics and nearest-rank percentiles, validate all question identities, scored windows and source labels, pair every answer and blind judgment with its measured context/prompt hash, include the failed attempt in cost, pin executed scripts and frozen inputs, and match both result tables to the evidence. Runtime module hashes are historical provenance; a later production edit does not rewrite this experiment. Operator docs/help and generality scan are checked locally; suite-green is supplied by the final PR head’s ci-ok run.
