# Growth-tolerant design-map evaluation

Spec: backlog/archive/nf-mvix27fwbwqc.md. Execute inline in the dispatched worktree.

Keep the frozen research evaluator and its published results unchanged. Use the existing map reader,
lexical index and resident hybrid/reranked search. Entry identity is its code plus SHA-256 of the complete
Markdown bytes, matching the development manifest's source hashes. No new dependencies.

1. Add `ops/design_map_eval.mjs` with judgment validation, original/pooled scoring, known-item selection,
   top-five pooling and append validation. JSON format: version 1 and judgments containing query text,
   code, binary grade, content_sha256, optional origin (original by default), and reason for pooled rows.
   Keep changed targets in scoring; missing codes are misses. Re-judgments override the corresponding
   pair only in the pooled score. Append must match current bytes and an existing query, and must not
   destroy the original labels. Reject malformed inputs and invalid maps before writing anything.
2. Route `orbit design-map eval` to that module. Support explicit/configured directory, queries,
   known-item/batch, pool/append, JSON, and lexical or resident hybrid/reranked retrieval. Hybrid warnings
   are errors for evaluation so fallback cannot masquerade as the requested retriever. MRR uses full ranks.
3. Request two distinct situation queries in each distill turn, validate them, retain them through raw,
   merge and front matter. Existing raw/maps without queries remain valid. Query 1 is development;
   query 2 is synthetic known-item evaluation. Neither query enters search or embedding text.
4. Write fixture module and child-process tests first for hash matches/changes/missing, validation,
   exact metrics, top-five pooling, re-judging/idempotent append, batch selection and no query leakage.
   Extend the existing stub-provider tests for distill and canonical merge preservation.
5. Convert the 300 development judgments using their recorded hashes. Run the production evaluator on
   saved pre-batch-4 and current served snapshots, record immutable reports and scope limitations, and
   document the command/schema/protocol. Do not generate synthetic labels retroactively.
6. Run affected tests and local AC checks; mark AC1–4 and propose closure conditional on CI. Review the
   whole diff, commit explicit paths, push/open PR and queue merge under the YOLO grant. AC5 is discharged
   by final-head ci-ok, with every run recorded in the PR body. No local full suite.

Review focus: old raw compatibility; current-hash re-judging of an already known code; negative judgments;
multiple targets per query; missing targets in the denominator; preventing output aliases from overwriting
map/label inputs; malformed known-item queries; hybrid fallback; preserving original scores after append.


Verification record: evaluator/known-item and distill tests went RED→GREEN. Review reproduced a snapshot
handoff race; the retriever now accepts the evaluator's captured map, with a RED→GREEN regression test.
All three measurement artifacts were checked against the unchanged source snapshot hashes, the 300
original labels and independently recalculated rank metrics. AC1–4 are local; AC5 awaits PR ci-ok.

Main integration: preserve the newly landed publication-refusal behavior in raw loading; omit eval_queries
from the new shortening provider prompt while retaining them in its raw output (RED→GREEN regression).
