# p12-design-map cursor

- Run: 2026-10-23-1-design-map-0-1.
- Last unit: 10 (rs-mv8s57i9wi22); final-head CI/merge governs proposed closure.
- Units 1–8 completed and merged. Production retrieval is unchanged; unit 6's lexical candidate remains unadopted and unit 7 retained baseline passage text.
- Unit 8 retained after-fusion filtering and no cutoff; weighted RRF dev winner BM25 0.3/dense 0.7/k=10 is unadopted.
- Unit 8's held-out RRF confirmation ran exactly once. Never repeat or tune on it; answerable recall@10 fell despite higher first-relevant hit@10/MRR.
- Unit 9 RS-MVIX286BB6JA remains open, routed ops, owner operator. Full-input controls are preserved; final choice awaits an approved BGE-v2-m3 source.
- Unit 9 provisional current-stub choice and evidence remain in docs/research/design-map-rerank-inputs.md and design-map-dev/results-rerank-inputs.json. No unapproved model download.
- Unit 10: protocol/test commit 267ff36; forty seeded source-verified RFC questions frozen at 6c14a66 before any answer. Ten pilot questions plus thirty disjoint reserved questions.
- Unit 10 pilot: gpt-6.1-sol, low reasoning, codex-cli 0.160.0, ten fresh ephemeral threads, no observed tool calls, 10/10 exact closed-book answers.
- Registered headroom threshold was below 80%; result is no-headroom. Thirty-question paired comparison was not run; no retrieval-effectiveness claim follows.
- One startup-diagnostic parser repair retained the first response without a repeated question; its original start timestamp is explicitly unknown. Full events/prompts/usage remain committed.
- Unit 10 report/artifacts: docs/research/design-map-rfc-value.md and design-map-rfc-value/{questions.json,results.json,evaluate.mjs,freeze.mjs,pilot.mjs}.
- Original map c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c, live-map entries/indexes/vectors and all RFC source hashes are unchanged. No dev/held-out query or live/runtime/client write.
- Left: unit 9's approved BGE input and found corpus repair; unit 10's accepted terminal result is the registered no-headroom stop. Dropped: none.
- Found: The configured live map has 32 PROCEDURE directives rejected by the current RFC label validator; an operator corpus repair is needed before a future retrieval comparison. Minted T-MVM8EKSDADNQ, routed ops, program slot 14.
- Lesson: none.
