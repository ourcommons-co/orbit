# Socrates (codex) on PROGRAM.md

Profile: default. SHA-256: a1b837fe59230cf0004d469ed20697138f4b99b6832113328f270d5368e6a718. Skipped parts: none.

One critique turn, 2026-10-24 03:43 UTC, 2.4 min, read-only in <worktrees>/program-2026-10-23-1-boundary.

1. **The problem is real; the diagnosis remains open.** Orbit’s BATCH agents lost turns to failed start shells despite a printed green verdict. T-MVIBO5UDCNG2 records two incidents, but explicitly says the transcripts lack per-command exit codes. They establish a failed shell, not conclusively a nonzero exit from `base-verdict`. Keep that distinction in the outcome. [Task evidence](<worktrees>/program-2026-10-23-1-boundary/backlog/t-mvibo5udcng2.md:83)

2. **Part already exists.** The previous unit added child-process coverage for all four status/exit pairs through both `node` and `orbit`, including a large payload. Its investigation also tested late-finalisation rejection and rejected an output-callback fix because it failed AC2. The retry should extend this evidence, not repeat characterisation tests or resurrect that rejected fix without addressing its counterexample. [Existing tests](<worktrees>/program-2026-10-23-1-boundary/tests/base-verdict.test.mjs:261), [investigation](<worktrees>/program-2026-10-23-1-boundary/backlog/t-mvibo5udcng2.md:49)

3. **Three issues need correction before landing.**

   - **Replacement completeness is unverified.** EN-MVIXIGN5E16S and EN-MVIXIGITTPRC remain TODO and unrouted in this checkout, yet the replacement carries only T-MVIBO5UDCNG2. Supply their landed closures or recorded dispositions, or include remaining work. Rebase explicitly rejects a replacement omitting unfinished tasks and requires drained, reconciled lanes. [Original units](<worktrees>/program-2026-10-23-1-boundary/batches/p12-briefs-tooling/PLAN.md:112), [rebase guard](<worktrees>/program-2026-10-23-1-boundary/chain/program.mjs:305)

   - **Acceptance contradicts itself.** The retry requires every criterion to hold, then permits routing when the historical failure cannot be reproduced, while still ordering “AC2 failure-mode hardening.” Define separate completion paths: reproduced defect fixed with regression evidence, or documented investigation routed with unmet criteria retained. Do not require speculative runtime changes to earn a routed outcome. [Retry acceptance](<worktrees>/program-2026-10-23-1-boundary/batches/p12-briefs-tooling-2/PLAN.md:36)

   - **The remaining-work forecast is stale.** NF-MV8S9J43MM98 already records a completed intake and real acceptance build; its six-unit stage still schedules that work. Reconcile completed members before forecasting remaining cost and time. Also distinguish the original 83 distinct tasks from the added retry execution. [Completed intake](<worktrees>/program-2026-10-23-1-boundary/backlog/archive/nf-mv8s9j43mm98.md:65), [scheduled intake](<worktrees>/program-2026-10-23-1-boundary/batches/p12-project-map/PLAN.md:31)

4. **Biggest risk: changing exit behaviour to fit an unproven explanation.** A truncated tool transcript does not prove truncated subprocess output. The smallest worthwhile version is one bounded investigation capturing shell identity, raw stdout/stderr, command-substitution exit, JSON-parser exit and subsequent command exits separately. Exercise the actual one-shell start on the relevant platform; change runtime only after a failing regression identifies its boundary. The consumer performs several independently failing operations after capture. [Start script](<worktrees>/program-2026-10-23-1-boundary/chain/briefs/AGENT.md:132)

5. **The repair decision is justified, but this draft is not ready.** Recovering accessible evidence and inserting a replacement stage preserves started-stage history; the runtime supports that approach. Before landing, reconcile all unfinished tasks, make routed acceptance explicit, and refresh remaining-work accounting. Those are concrete corrections, not reasons to regenerate the whole program. [Replacement semantics](<worktrees>/program-2026-10-23-1-boundary/chain/program.mjs:305)
