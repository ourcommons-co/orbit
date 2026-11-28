# Socrates (codex) on PROGRAM.md

Profile: default. SHA-256: 4492a7900dfa6aa19ed3b22180a0254d52e6a7d45bc6fc9bca10ec735d492680. Skipped parts: none.

One critique turn, 2026-10-27 11:40 UTC, 2.4 min, read-only in <worktree>.

1. **The problem is real, primarily for Orbit operators and implementation agents.** Runtime failures interrupt unattended delivery; fixture races waste CI attempts. BF-MVNDHDIGBEV5 records a program stalled by an unknown config key, while T-MVQDHN20F4NJ records a concrete PTY publication race. Bug fixes first is justified, although “clear the backlog” measures disposition, not restored reliability. ([Runtime incident](<worktree>/backlog/bf-mvndhdigbev5.md), [PTY incident](<worktree>/backlog/t-mvqdhn20f4nj.md))

2. **Some work already exists.** T-MVNF9LEZUQLE’s missing selection row is already present in [design-map-routing.json](<worktree>/tests/fixtures/review-coverage-extra/design-map-routing.json:5); invoking `selectAffected` confirms it selects `tests/design-map-dev.test.mjs`. Its named regression remains absent. Reconcile this as existing implementation plus missing evidence, rather than promising another selection fix. More generally, test selection already has reader maps and walk rules; these are incremental repairs. ([Selector](<worktree>/ops/test_affected.mjs:34))

3. **Several execution claims need correction.**

   - **Runtime activation is not secured.** Pulling merged main does not update the installed CLI: `orbit test` and chain commands execute through `ORBIT_HOME`. Extra-map rows can take effect from the worktree, but selector-code and engine fixes require installation. The grant expressly forbids programs running `orbit update`; this plan supplies no operator update gate. ([CLI](<worktree>/bin/orbit:85), [Grant](<worktree>/batches/PROGRAM-GRANT.md))
   - **Routing contradicts unconditional acceptance.** Mirror and Jev units permit routing while demanding every criterion pass, including nonexistent implementation tests or result reports. Specify separate implemented and routed acceptance paths without marking unfinished criteria satisfied. Also, successors with unfinished dependencies are dropped at refresh—not automatically routed as promised. ([Features](<worktree>/batches/p13-features/PLAN.md), [Research](<worktree>/batches/p13-research/PLAN.md), [Refresh rules](<worktree>/chain/briefs/AGENT.md:77))
   - **Appetite shares are not a completion forecast.** $1,200 allows about $32.43 per task before overhead; 37 separate launches at the plans’ $50 allowance would total $1,850 before supervisors or boundaries. That is not predicted spend, but the note provides no historical estimate supporting completion. Initial forecasting can also be unknown. ([Plan limits](<worktree>/batches/p13-chain-fixes/PLAN.md:21), [Forecast implementation](<worktree>/chain/program-model.mjs:216))
   - Jev’s heading greps do not establish preregistration timing or reproducible results. Add an explicit offline replay check and review evidence, as the underlying tasks require. ([T-MVQBNLWO24T9](<worktree>/backlog/t-mvqbnlwo24t9.md:95))

4. **The biggest risk is relying on fixes that the running program never loads.** The smallest useful execution tranche is the chain-reliability stage, followed by an explicit operator update checkpoint and verification of the runtime revision. Keep the remaining backlog planned, but make advancement conditional on that checkpoint wherever it depends on the new runtime.

5. **Revise before execution; retain the overall ordering.** The local program check passes and reports the grant satisfied. Claude selection follows the current program brief, so rejecting Codex is procedurally supported—not evidence that Claude is cheaper or sufficient for all 37 units. Fix activation, routed acceptance, stale task scope and forecast evidence before treating this as execution-ready. ([Provider rule](<worktree>/chain/briefs/PROGRAM.md:52))
