# Socrates (codex) on PROGRAM.md

Profile: default. SHA-256: 4492a7900dfa6aa19ed3b22180a0254d52e6a7d45bc6fc9bca10ec735d492680. Skipped parts: none.

One critique turn, 2026-10-27 23:13 UTC, 1.7 min, read-only in <worktree>.

1. **The problem is real for Orbit’s operator and unit agents.** Serial CI waits limit throughput, and fixture failures consume agent time. The [chain-fixes report](<worktree>/batches/2026-10-27-1/report-chain-fixes.md) records repeated CI attempts and slow transitions; [T-MVNF9MAJRL1D](<worktree>/backlog/t-mvnf9majrl1d.md) ties its probe guard to eight recorded failures. However, the specific 3.9-hour recoverable-wait estimate needs reproducible log references; historical idle time is not automatically removable.

2. **The mechanisms already exist; this is chiefly a planning change.** [chain/run.mjs:526](<worktree>/chain/run.mjs:526) implements successor-path and dependency checks for queued PRs. The [program grant](<worktree>/batches/PROGRAM-GRANT.md) already permits two lanes. Twelve fixes are already reported landed across the [chain](<worktree>/batches/2026-10-27-1/report-chain-fixes.md) and [affected-loop](<worktree>/batches/2026-10-27-1/report-affected-loop.md) stages, including T-MVNF9LEZUQLE. Preserve those completed stages and avoid implying this re-plan creates their capabilities.

3. **Several claims and acceptance paths need correction.**

   - The governing outcome promises all 28 fixes before research starts, but [p14-research-audit](<worktree>/batches/p14-research-audit/PLAN.md) runs two research tasks beside seven remaining fixes. Record this as an intentional sequencing change under the later operator direction. Update the stale “six one-lane stages,” appetite table, “six plans,” and same-plan dependency claims.
   - Narrow paths do not unlock most remaining transitions: five guards declare `tests/**`, both audit-lane units declare `docs/README.md`, and Mirror successors have explicit dependencies. The [guard](<worktree>/batches/p14-test-guards/PLAN.md), [audit](<worktree>/batches/p14-research-audit/PLAN.md) and [feature](<worktree>/batches/p14-features/PLAN.md) plans therefore need a transition-level estimate of actual overlap opportunities.
   - The promise that out-of-scope changes remain safely gated is too broad: [queuedOverlap](<worktree>/chain/run.mjs:533) compares the predecessor’s diff against the successor’s **declared** paths. It cannot establish independence for omitted successor files.
   - The [Jev gate plan](<worktree>/batches/p14-research-jev-gate/PLAN.md) conditionally permits routing without specifying an independent missing-key route, and its executable checks remain heading greps. Explicitly require the offline replay, question-hash verification and development/held-out split demanded by [T-MVQBNM05YQEK](<worktree>/backlog/t-mvqbnm05yqek.md).
   - “Never slower” is unproven. [Headroom admission](<worktree>/chain/headroom.mjs:350) limits session concurrency; it does not guarantee throughput or eliminate CI contention.

4. **The biggest risk is mistaking disjoint write paths for independent work.** Research also reads changing code and reports; the prescribed rehearsal explicitly proves only that two representative edits merge ([surface rules](<worktree>/docs/PROGRAM.md:444)). The smallest worthwhile change is conservative per-unit scopes plus one two-lane stage, with pinned research inputs and measured CI wait, conflicts and accepted units/hour before expanding the claim.

5. **Revise before landing, rather than reject.** Local program validation passed and reported the grant satisfied. The scheduling direction is justified, and keeping Mirror dependent units serial is sound. Readiness still requires consistent sequencing promises, complete routing/replay acceptance, and evidence-based throughput expectations.
