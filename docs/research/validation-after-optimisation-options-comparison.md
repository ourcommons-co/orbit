# Predictions scored

This note compares the independent 18 October report, `2026-10-18-ci-delays-and-merge-speed-options-review.md` (SHA-256 `e8d2a703207df51019ad5615e3f540fb5a73918c69e90df3b28b2a11cf1b530d`), with [#14's report](validation-after-optimisation.md) and [source data](validation-after-optimisation.json). The outside report is evidence, not authority. No option is started or minted.

1. **Not measurable on the specified push basis:** most push timestamps are absent. The run-created proxy holds: landed C3's 12 original and 14 closeout publications span 589–780 s, within 9–13 minutes, none below 300 s. #413's measured final push span is 723.778 s. F2's candidate configuration is excluded from this score (39175329428; JSON `statistics`/`closeout_supplement`; §8.1).
2. **Not measurable independently as a decision prediction:** the assessment agrees in part—insufficient evidence, shard execution and repeated validation, no capacity purchase. Measured support includes queues of median 2 s/maximum 5 s and program files taking 38.5–40.6% of serial Ubuntu time. The assessment itself is not an independent experiment (39025312548, 39027681524, 39031089836, 39100992661; §8.2).
3. **Not measurable:** dispatch/claim/operator-response timestamps are incomplete, so gaps cannot be ranked or attributed to operator reaction. Known overnight breaks remain breaks. The earlier program's recorded boundary holds are a separate baseline, not manual-window attribution (batches/2026-10-15-1/REPORT.md:23; §8.3).
4. **Fails on attempts:** latest ten accepted implementation PRs require 17 publications, **1.70** at closeout (original cutoff: 15/10), versus the predicted near-1.2 and gate 1.35. Earlier #389/#391 platform defects support that part of the prediction; zero GitHub reruns does not erase fix-up/closure publications (38859645986, 38871265822; JSON `quality`/`closeout_supplement`; §8.4).
5. **Fails as a conjunction:** verified reuse holds—eleven C2-onward main runs take 25–34 s from merge to ci-ok—but no post-C2 macOS red appears in this selected window. The observed slot JSON race was **before** C2 (39001493041), not evidence of a post-trial flake (§8.5; JSON `main_runs`).
6. **Not measurable causally:** serial totals vary from 976.4 to 1344.3 s among C3 final samples (latest #411/#413 are 18.0%/22.4% above #402’s 1097.9 s), but changed revisions and runner variability prevent assigning that difference to #6–#13. No controlled unchanged-environment counterfactual establishes a ≤10% effect (39025312548/39031089836; §8.6).

Only predictions 4 and 5 fail; §8’s three-failure revision trigger is not met.

There are **zero merge_group runs among all 81 window runs**. The collection-time effective-rules API lists only `required_status_checks`; classic protection returns “Branch not protected” (404). This requires correcting §2/§6’s assumed PR-plus-queue path before using their estimates; it cannot date historical enablement elsewhere (JSON `merge_queue`, source `main-rules.json`).

# Agreements and contradictions

§2 correctly identifies slow suites, and §5's CLI dry-run call is present at chain/program.mjs:621–624. The two long files contribute 525.5/1295.7 s in #411 (39100992661). Its **13 s/59-process** microbenchmark remains outside evidence, not a replicated #14 result; dividing 10.7 s CPU by 59 does not isolate startup from other CPU work.

§6's A1/A3 savings and A4/A5/E forecasts remain estimates. A3 covers an explicit environment-isolation contract over **three** files (tests/chain-isolation.test.mjs:14,24–41), so “pure duplicate removed” understates the coverage obligation. F2 final's actual push span was 830.170 s, not the earlier 716.548 s (§2; 39022647769/39021687420).

The observed post-C2 main cost is 25–34 s, not a second twelve-minute queue run plus possible full main run. C3/C4 may matter if queue usage is established; their proposed current savings are unsupported here. Audit overhead is also variable: 77 s on #404's critical path, 16 s hidden behind shard 2 on #405 (39022647769/39025312548). These constrain §6's arithmetic. The completed prior program’s 15 PR runs have median 663 s versus landed-C3’s 729 s (+10.0%); changed workloads prevent a causal interpretation (JSON `baseline_PR_runs`/`statistics`).

# Decision (#14)

**Insufficient-evidence for release qualification.** Execution and repeated validation dominate; no measured full-suite PR meets five minutes. The latest ten accepted units span configurations and average **1.70** attempts at closeout; homogeneous C3 has five accepted units, nine publications. No complete post-change program stage or twenty-unit audit sample exists. Keep local full suites, platform proof and downstream gates. No capacity purchase. Bounded immediate action: final S2 is recorded; finish #14/#15 validation; qualification is explicitly deferred by the operator's 19 October decision, with release gates intact; no blind suite retries (PR #413; #14 Decision; runbook qualification section).

# Next steps by option id

Recommendations only; sizes below are **relative effort**, not delivery-time promises (§6).

- **D — delegable, medium, existing BF-MV99IN272TUE:** prioritize before the next unattended program if the known stage-boundary issue remains; baseline recorded 10 h 6 min in holds. No promise that every held hour is recoverable (program report:23–27).
- **A1 — delegable, medium:** first execution-speed experiment; preserve CLI refusal/no-side-effect coverage and measure files plus gate latency. **A3 — delegable, small:** separate change only after equivalent isolation proof is specified (program.mjs:621; chain-isolation.test.mjs:24–41).
- **F — delegable, small:** follow a measured A1 baseline; no minutes saved by the ratchet itself. Who may raise its ceiling remains an operator question (§6 F; §8 data).
- **C3/C4 — delegable, medium/small:** defer behind verified queue demand. Preserve exact tested-tree provenance and combined-group coverage; “backlog-only” must describe the entire judged group (base-verdict.mjs:74; workflow scope).
- **A5/A4 — delegable, small each, existing unminted proposals F7/F5 (A3 is F6):** only one experiment at a time after #13; preserve coverage and inspect flake/recovery costs. Current long-file floor remains material (39100992661).
- **B — operator's call, large:** change PR acceptance and remove local suites? Recommend defer pending measured suite-shape work and verified queue prerequisites (§6 B; #14 gates).
- **E — operator's call, small–medium implementation plus spending:** buy larger runners? Recommend no purchase on this sample; low queueing does not settle per-job CPU benefit (§6 E).
- **macOS placement — operator's call:** retain PR coverage? Recommend retain the current trial after final S2; observed main reuse is fast and Ubuntu bounds these PRs (JSON jobs/main runs).
- **A2 receipt variant — operator's call, medium:** may init trust ready's receipt? Recommend preserve the current gate until separately reviewed; cheaper execution is distinct from trusting cached readiness (§5; program.mjs:621–624).

Relative to §6's order, move **C4/C3 later until queue usage is evidenced**, and separate A3's coverage design from A1. Keep D before unattended qualification and A1 before concurrency. This does not reorder the runbook or authorize those options.

# Open questions answered

1. Already instructed: wait for the combined report and critique; mint nothing.
2. Answerable only for this window: no queue runs; present rules lack a queue. Historical activation date remains unknown.
3. B remains the operator's acceptance decision; recommend defer.
4. macOS remains the operator's call; recommend retain after final S2.
5. Ceiling-change authority cannot be inferred from timings; operator decision remains.
6. Receipt semantics cannot be decided by this sample; operator decision remains.

# Housekeeping

The report flags conditional queue wording in test.yml:8, AGENTS.md:69, docs/BATCH.md:30 and docs/PROGRAM.md:154. Verify actual policy before calling it stale; this API snapshot does not justify declaring a queue enabled. Separately, base-verdict.mjs:74 **does** accept only pull_request evidence, so queue-proof reuse is unsupported. Record that limitation without implementing C3 here. The combined Socrates critique and [dispositions](../plans/validation-delivery/validation-decision/SOCRATES-S2-DISPOSITIONS.md) are recorded; final S2 reviews the approved qualification deferral; #13 merged with its separate holder finding unresolved.
