---
id: T-MW4MLLRF9AXA
title: Activate the lander after functional batch and CI-reuse acceptance
type: T
status: DONE
owner: agent
stream: implement
points: 1
depends_on:
  - T-MW4MLLJTIXDQ
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1c035-6a44-79e2-a4ad-ec60119411e6, usage: { input: 648602, cache_read: 41808512, output: 203371 }, context_pct: 85.5 }
---

Trigger (operator rollout decision, 2026-11-09): Two scratch GitHub PRs land as one green tested SHA, main reuses that evidence without suite jobs, and conflict, moving head/base, lease loss, restart, regression and infrastructure fault cases pass.

No calendar delay or minimum production sample blocks activation. Use contract tests, available historical replay,
fault injection and bounded native integration. Keep research measurements as post-activation evaluation goals;
never label missing evidence as passing. Track implementation, functional verification, effective enablement and
operational observation separately in [the rollout checklist](../docs/plans/target-rollout.md).

Original evaluation goal (preserved, no longer an activation prerequisite):

Trigger: the operator's decision that a tool may fast-forward main (changes "merged by" in GitHub's UI) — given on 2026-11-07 (decision 1) — and the shadow lander's record over two weeks shows the would-be batch pass rate, full runs per code landing, and no case where a red PR would have landed. If the lander is not landing by month end, switch main to affected-on-main plus a full run 2–3×/day instead (the options report's hedge). §4 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).


Functional activation evidence (2026-11-10): native repository ID 1451963112; PRs 1 and 2 merged in batch
b-e03ef36b7fe4 at tested SHA a2ce99f3ade35f66d66933a68fa0beeb27dae3bd. Batch run 42719520029 passed
with one permitted retry; main run 42726507898 passed with zero suite execution and a successful reuse proof.
Moving-head rejection and persisted-batch restart were observed. Exhaustive failure cases remain covered by
land-path/land-shadow fixtures. This is a proposed closure in activation PR #1227, conditional on its final-head
CI and the effective production activation receipt there; no economic research threshold is marked passing.
