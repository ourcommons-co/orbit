---
id: RS-MVIX286BB6JA
title: "Measure reranker inputs and alternatives: full-entry text, no reranker, MiniLM-L-6 and bge-reranker-v2-m3"
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: [EN-MVIX27KK7JXB]
blocked_reason: null
created: 2026-10-22
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/design-map-rerank-inputs.md pre-registers, then reports, on the current live map (its hash, entry count, split and model digests recorded in a new section `## Pre-registered (2026-10-30, current map)` written before any arm runs) and that map's fused top-50 candidates: the current reranker over the embedded stub versus over title + directive + problem + applies_when + does_not_apply_when; no reranker; cross-encoder/ms-marco-MiniLM-L-6-v2; and BAAI/bge-reranker-v2-m3, each with hit@10, MRR and p95 latency on the confined runtime; with fused recall@50/100/200 reported first so a window change is considered before a model change. The decision rule (adopt the cheapest configuration within 0.02 MRR of the best with p95 under 2 s) is written before the run. Its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "grep -q '^## Pre-registered' docs/research/design-map-rerank-inputs.md && grep -q '^## Results' docs/research/design-map-rerank-inputs.md"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18a9e-254b-7050-afef-554d6d855d87, usage: { input: 101913, cache_read: 8399616, output: 25686 } }
---

The reranker scores the same short text the embedder sees, not the entry (ops/design_map_rerank.mjs), although a cross-encoder's whole advantage is reading query and passage together. The NVIDIA table cited in docs/research/design-map-rag-lessons.md 6.2 shows an MS-MARCO MiniLM reranker lowering average retrieval quality (0.610 to 0.577) where bge-reranker-v2-m3 raised it (to 0.659); the earlier reranker comparison (docs/research/design-map-dev.md) rejected BGE on latency, but the input text was never varied. 6.1 and 6.3 add that rerank depth is bounded by first-stage recall, so the recall ladder comes first. Use EN-MVIX27KK7JXB's report when it exists.

Tests that prove it: tests/design-map-dev.test.mjs recomputes the figures from committed rankings for each configuration; the reranker fixtures in tests/design-map.test.mjs pin the text the reranker receives.

Agent decision (2026-10-22, yolo): vary the input text before varying the model. Why: it is a one-line change that the sources predict matters, and it isolates the model comparison. Alternatives: swap to bge-reranker-v2-m3 now (rejected: it failed the latency rule once; measure again with the longer input); drop the reranker (rejected: it added +0.13 MRR on the dev set, so the no-reranker arm is a control, not the default).

Unit 9 availability (2026-10-24): the existing registered confined runtime contains E5 and cross-encoder/ms-marco-MiniLM-L-6-v2 only. The configured current reranker already is the named MiniLM-L-6 alternative. BAAI/bge-reranker-v2-m3 is absent from both the prepared runtime model directories and the local Hub cache. The task names no self-contained v2-m3 source and approves no documented download; the run explicitly restricts alternatives to those sources. The cached bge-reranker-base is a different model and cannot satisfy AC1. No download or installation was attempted. AC1 remains unmet until a v2-m3 source is supplied or a documented scratch-only download is explicitly approved in this task. Available control/text-arm evidence is preserved in docs/research/design-map-rerank-inputs.md; no final adoption decision is claimed.

Operator decision (2026-10-29, at plan review): a documented scratch-only download of BAAI/bge-reranker-v2-m3 into
the local Hugging Face Hub cache (outside the repository) is approved for this measurement. Record the model
revision, file sizes and hashes in the report, leave the registered prepared runtime unchanged, and change no
default configuration from the result alone. Why: it is the one pre-registered arm the cache lacks, and a cache
download is reversible. Alternatives: drop the bge arm (rejected: it would amend the pre-registration after
partial results); a self-contained model folder (rejected: none exists to supply).

Agent decision (2026-10-30, yolo): preserve the historical rankings byte-for-byte and publish the approved BGE source inventory separately, keeping final selection pending until the original frozen inputs are restored. Why: the Jev study hashes the historical artifact, and this machine's expanded corpus lacks 20 original codes affecting 19 frozen windows. Alternatives: replace the artifact with a new-map comparison (rejected: changes pre-registered inputs and breaks Jev provenance); score only surviving original candidates (rejected: drops candidates from the pre-registered top-50 windows).

Follow-up (2026-10-30): the approved scratch-only BGE-v2-m3 download completed in the external Hub cache at revision 953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e. docs/research/design-map-dev/rerank-inputs-availability.json records all six file sizes/hashes and identical registered runtime/model inventories before and after inspection. No model inference, held-out run or configuration change occurred. The new ops route requests the missing original map and E5 vectors; AC1 and final selection remain pending.

Operator decision (2026-10-30, at Juncture 3): re-register on the current live map. The original 10,991-entry frozen
map and its E5 vectors cannot be restored on this machine (the route above), so the comparison is pre-registered
afresh on today's live map (17,072 entries, hash 92c315dd… at the time of writing; record the hash the unit reads)
with the same arms, metrics and decision rule, in a new pre-registration section written before any arm runs; the
historical rankings stay byte-for-byte as they are. Since #908 production reranks with Jev 1.14 and falls back to
the local cross-encoder, so this measurement decides the fallback configuration; the report says so. Why: the old
inputs are gone and the question is still worth answering for the fallback. Alternatives: keep waiting for the
frozen map (rejected: no copy exists); close without measuring (rejected: the fallback runs whenever OpenRouter
fails, and its input text was never varied).

Agent decision (2026-10-30, yolo): re-register the 298 original development questions whose targets exist outside the current held-out split, retaining question text and order, and record the two exclusions before inference. Why: the new map lacks d084's target and now holds out d117's target, while this preserves the rest of the existing cohort. Alternatives: score all 300 (rejected: queries a current held-out target and includes an absent target); author replacement questions (rejected: changes the cohort unnecessarily and adds new labeling choices).

Follow-up (2026-10-30, current map): pre-registration committed at 003cbf9ffaf19965f649344b9fa579febc942ff1 before inference. All three 298-query control/text arms completed; BGE failed its first confined warmup with a loader error reporting no weights in the approved snapshot despite matching preflight and postflight file hashes. The protocol requires stopping and routing this refusal. No bypass or manual retry was attempted. docs/research/design-map-dev/results-rerank-inputs-current.json preserves 894 measured rows with unchanged before/after inputs, complete: false and selected: null. AC1 remains unmet; the new ops route asks for an approved loadable confined source or runtime repair. Historical rankings and both pre-registration sections remain intact.

Operator decision (2026-10-30, after #940): fetch the missing weights. The 2026-10-29 approval of a documented
scratch-only download of BAAI/bge-reranker-v2-m3 covers the model's weights file (model.safetensors, or
pytorch_model.bin if that is what the revision ships), which the cached snapshot lacks; fetch it into the same local
Hub cache snapshot, record its size and SHA-256 beside the six already inventoried, re-run the confined preflight
and warmup, then run only the remaining bge arm on the 2026-10-30 current-map registration and apply the
pre-registered decision rule across all four arms. No confinement bypass and no runtime or default-configuration
change. Why: the arm is pre-registered and the approval already covers this model. Alternatives: close on three arms
with the MiniLM stub (rejected: it drops a pre-registered arm); approve a different reranker source (rejected: none
is needed).

Agent decision (2026-10-30, yolo): publish the BGE continuation separately and pin the completed control artifact by SHA-256. Why: this preserves all 894 completed rows and their original provenance byte-for-byte. Alternatives: rerun the controls (rejected: the operator authorizes only the remaining BGE arm); rewrite the original artifact with a fourth arm (rejected: preserving the entire existing file makes the continuity independently verifiable).

Follow-up (2026-10-30, after approved weights refetch): model.safetensors already existed at the registered size/hash. The explicit pinned Hub force-download completed with identical bytes and the same additional blob symlink. The unchanged confined preflight passed, but BGE again failed its first warmup with the same missing-weights diagnostic. Postflight matches every registered input/model/manifest hash. The separate results-rerank-inputs-bge-current.json records zero measured BGE rows, complete: false and selected: null; the historical and 894-row current-map artifacts remain byte-identical. No manual retry, confinement bypass, runtime/default change or held-out evaluation occurred. AC1 remains unmet and the task is routed ops for an approved loadable confined source or runtime repair.

Agent decision (2026-10-30, yolo): load bge-reranker-v2-m3 from a self-contained scratch copy rather than the Hub cache. Copy the verified snapshot with symlinks dereferenced (`cp -RL`) into a new scratch folder outside the repository and outside the registered runtime, check every copied file's size and SHA-256 against the inventory (the weights: 2,271,071,852 bytes, d9e3e081…5286), and run the bge arm under a scratch copy of the runtime manifest whose only change is that model's path, as RS-MVROX0P4GQBJ did with its scratch manifest; the machine's registered manifest and runtime stay untouched and no default changes. Why: the weights are present and verified, and the confined loader fails only because the Hub snapshot's weights file is a symlink into the shared blob store that the confinement does not grant. Alternatives: widen the confinement to the shared Hub blob store (rejected: a runtime and sandbox change for one measurement); close on the three completed arms with the MiniLM stub (rejected: drops a pre-registered arm when a scratch-only fix exists).

Follow-up (2026-10-30, self-contained scratch source): the approved `cp -RL` copy loaded under the unchanged confinement and completed all 298 BGE queries. All six copied files match their registered sizes/hashes; the scratch manifest changes only `rerank.path`. Preflight and postflight match all registered map/index/model/manifest hashes and scratch assets. The separate results-rerank-inputs-bge-scratch.json preserves every prior artifact byte-for-byte. BGE hit@10 is 0.6443, MRR 0.4932 and warm p95 11972.15 ms. The pre-registered four-arm rule selects **none eligible**: BGE fails latency and all faster arms miss the 0.4732 MRR floor. AC1 is complete; closure is proposed conditional on final-head CI. No default/runtime change, confinement expansion, download retry or held-out evaluation occurred.
