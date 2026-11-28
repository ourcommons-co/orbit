# Socrates dispositions: local-suite overlap

The [Claude critique](overlap-local-suite.socrates-claude.md) reviewed Codex's draft in one read-only turn on
2026-10-19, using the default profile. Its header records the provider, profile hash and reviewed draft hash.
The [final study](overlap-local-suite.md) changes that draft as described below; this is not a claim that the
reviewer saw the revision or approved an implementation.

| Finding | Disposition |
|---|---|
| 1. Serial local and hosted validation imposes a real wall-time cost. | **Accepted.** Retain the recorded durations and distinguish waiting from compute. No correctness defect is asserted from slowness alone. |
| 2. Overlap is not shipped; main tested-tree reuse and the blocked local-removal task are related, not duplicates. | **Accepted.** Keep both scopes distinct; no brief or release gate changes. |
| 3a. The whole-PR diff, backlog-only predicate, cancellation policy and non-gating audit support the closure counterexample. | **Accepted.** Source-paired checks in tests/operator-docs.test.mjs pin those current claims. |
| 3b. A1's closing commit already demonstrates the extra hosted run. | **Accepted.** Add its Measured section as a direct observation alongside the workflow-source argument. Do not mislabel its first failing hosted run as green. |
| 3c. The stored 17/10 total could not be found. | **Refuted with evidence.** docs/research/validation-after-optimisation.json has closeout_supplement.quality.latest_ten_publications = 17, latest_ten_ratio = 1.7 and the ten PR IDs. The older quality object is 15/10; it is not the closeout. Add the exact selectors and pin the closeout fields in the claim check. |
| 3d. The meaning of 1.70 and whether 1.35 has already fired are ambiguous. | **Accepted.** Name quality.definition and docs/research/delivery-baseline.md's non-cancelled-publication definition. The historical cohort has zero reruns, so it equals the brief's attempt sum there. Preserve the future attempt sum and publication/rerun/cancellation breakdown. State explicitly that neither rollout has happened: the post-rollout reversal has not fired, and this mixed serial cohort is a warning, not a trial sample. No metric threshold is amended. |
| 3e. The 589/734-second hosted values need exact provenance. | **Accepted.** Name pr_runs, select by PR and run ID, and read run_to_ci_ok_s. The claim check reads those very rows. They are not PR-open-to-merge spans. |
| 3f. Early hosted failure feedback can have value even if green-path overlap saves nothing. | **Accepted.** Add the possible earlier discovery and cancellation/fix benefit, and explain that the records do not measure its net value. Retain real local and hosted reds; do not estimate failure probabilities from the mixed sample. |
| 4a. Draft and head matching do not provide an immutable local-proof gate. | **Accepted limitation.** Retain one-owner/cooperating-writers assumptions, hold on red/unknown/recovery and evidence invalidation. A stronger required check would need a separate design. |
| 4b. Cross-head reuse might be the smallest useful next step. | **Accepted as a study, not an implementation endorsement.** Mint RS-MVEWYU4JVWKT to test that premise, including final-head audit, changed base/workflow/backlog semantics, source trust, the remaining extra publication and fallback. “C2 almost nothing” remains unproved; the audit itself has measured cost. |
| 5a. Deferral is justified, but the merge-hold detail buries the reason. | **Accepted in part.** The recommendation and closure counterexample lead the document. Keep the hold design because the assigned task explicitly requires it; label it proposed throughout. |
| 5b. Park the lead as operator-owned instead of ending with nothing. | **Accepted in purpose, adjusted in ownership.** RS-MVEWYU4JVWKT preserves the lead as agent-owned technical analysis under yolo. Its acceptance criteria require identifying operator-reserved trust/policy decisions before implementation. Merely needing a design review is not grounds to route the research to the operator. |

No finding blocks landing the study after these dispositions. Whether safe cross-head reuse is feasible and
worth its publication/audit cost remains unresolved by design and is the follow-up study's question. No
implementation, overlap trial, local-suite removal or evidence-policy release is authorised here.

## Refresh after PR #429

On the operator's resumption, the study was refreshed against #429's three-shard workflow and proof verifier.
The existing hosted run 39217699345 took 476 s to ci-ok, with functional shards 355/388/295 s; the last green
two-shard run 39210119207 took 681 s. The adjacent overlap-local-suite-ci-refresh.json preserves the source
timestamps. This is one three-shard observation; the 205 s / 30.1% difference is not a controlled causal estimate.

Findings 1 and 3e now distinguish the old paired unit records from the current configuration. Their historical
589/734 s values remain correct, but the old 9.8–11.7 minute potential saving is not a current forecast. At
476 s of hosted time, the ideal overlap bound is 476 s. Findings 3a, 3b, 4b and 5 remain applicable: whole-PR
classification and truthful closure still require another final-head run, even when that run is shorter.
The 26 s acceptance audit observed on shard 1 also supports retaining its cost in the evidence-reuse study.

The defer recommendation and RS-MVEWYU4JVWKT follow-up are unchanged. The original critique is preserved as the
review of its recorded draft; it did not review this refresh. No new protocol or trust-boundary design was added.
