# Socrates dispositions: PR closure evidence reuse

The [Codex critique](pr-closure-evidence-reuse.socrates-codex.md) reviewed Claude's draft in one read-only turn
on 2026-10-19, with the default profile. Its header records the provider, the profile hash and the hash of the
draft it reviewed. The [final study](pr-closure-evidence-reuse.md) differs from that draft in the ways set out
below. This does not claim that the reviewer saw the revision or approved any implementation.

| Finding | Disposition |
|---|---|
| 1. The problem is real but narrow: the whole-PR diff classifies a closing head, so it affects Orbit's latency and CI cost, not every adopting project. | **Accepted.** The study is about Orbit's own workflow and recorded runs. It claims nothing about adopting projects. |
| 2. The overlap study, EN-MV9GSKJYWB8L and main-side reuse already exist; cross-head PR reuse would be new. | **Accepted.** "Current proof" pairs each mechanism with its source and says none carries across PR heads. tests/operator-docs.test.mjs pins those claims. |
| 3a. "A looser rule would still have saved no matrix" does not follow: #412's intermediate closure publication, run 39095087890, could have skipped its own matrix. | **Accepted; the claim was wrong.** The study now separates intermediate reuse from final-head reuse. The loose rule could have saved at most one execution (#412, its other conditions unverified, in the exception PR), and the later full run would have kept main's reuse. "Zero strict-rule candidates" stays. The zero-saving claim for the loose rule is withdrawn. |
| 3b. The proposed boundary does not establish safety: unchanged tests can depend on the task's path or status, and the closing audit covers only that task's criteria. BF-MVF5W26G1LBN bears on the candidate's safety. | **Accepted.** Rule (9) makes "no suite test reads a repository task file" a prerequisite of the boundary, and the summary, Authority and Recommendation sections name BF-MVF5W26G1LBN as that prerequisite. |
| 3c. Audit-step success is not enough, because `ops/acceptance_evidence.mjs` exits 0 whatever the checks say; gating on dispositions is a further authority change. | **Accepted.** Rule (7) now requires the proposed path to read the record and require an `accepted` disposition. Authority adds question 6: making the audit gate a run, against docs/BATCH.md's "gates nothing until twenty accepted units". tests/operator-docs.test.mjs pins the exit-0 behaviour beside the claim. |
| 3d. The completion claims were premature: the critique and dispositions files were absent, and operator-docs tests covered only the overlap study. | **Accepted as a sequencing note.** The draft was reviewed before those deliverables were written. This file, the saved critique and the new claim checks in tests/operator-docs.test.mjs now exist, and the AC1 heading check is still treated as structure only. |
| 4. Biggest risk: certifying changed test inputs as equivalent. A metadata-only predicate does not prove suite equivalence. The smallest worthwhile step is BF-MVF5W26G1LBN; keep reuse parked. | **Accepted.** Reuse stays parked. BF-MVF5W26G1LBN is the only task minted, and it stands on its own merits for today's backlog-only path. |
| 5. Deferral is justified, and the two-publication arithmetic supports rejecting overlap under the preserved metric. But distinguish final-head from intermediate reuse, repair the claims, and frame the outcome as a bounded deferral. | **Accepted.** The opening and the Recommendation now say "bounded deferral", state that the study does not prove reuse cannot save hosted work, and leave intermediate reuse as an open question. |

No finding blocks landing the study after these changes. No implementation, workflow change, audit gate,
metric change or evidence-policy release is authorised here. Questions 1–6 in the study's Authority section stay
with the operator.
