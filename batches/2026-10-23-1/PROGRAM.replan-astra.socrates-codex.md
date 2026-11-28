# Socrates (codex) on PROGRAM.md

Profile: default. SHA-256: a1b837fe59230cf0004d469ed20697138f4b99b6832113328f270d5368e6a718. Skipped parts: none.

One critique turn, 2026-10-25 05:30 UTC, 1.7 min, read-only in <worktree>.

1. **The problem is real, for Orbit’s operator and adopting projects.** Backlog defects already consumed operator attention: the [bf-ops report](<worktree>/batches/2026-10-23-1/report-bf-ops.md) records nine closures and one product route. The immediate re-plan addresses five remaining units, rather than a fresh 83-unit programme. [NF-MV5XYNR84HIN](<worktree>/backlog/nf-mv5xynr84hin.md) also records a concrete failure: the operator’s session-only scheduler died with its session.

2. **Much already exists; preserve the completed work.** The [project-map cursor](<worktree>/batches/p12-project-map/CURSOR.md) records units 1–5 as dropped or completed, supporting a one-unit replacement. The replacement preserves NF-MV5XYNR84HIN’s acceptance. Aristotle’s design is already settled by [RS-MVFZNDSK9SZE](<worktree>/backlog/archive/rs-mvfzndsk9sze.md); its voice → session → teaching → Ops dependency order is appropriate. Reopening that design would expand this engine-switch re-plan unnecessarily.

3. **Correct these claims and omissions before landing.**

   - **Missing surface:** NF-MVK74LDR6TKU explicitly requires `workers/aristotle-kokoro/`, but Aristotle’s [surface declaration](<worktree>/batches/2026-10-23-1/PROGRAM.md:95) excludes `workers/**`. A compliant implementation therefore produces an avoidable surface mismatch. Add the specific worker directory.
   - **Supervisor protection is overstated:** installed [ready.mjs](<installed copy>/chain/ready.mjs:345) checks the unit provider’s quota while retaining a Claude supervisor. It does not establish the claimed separate Claude-block admission guard. Moving units to Codex leaves a Claude control-plane dependency.
   - **Cooldown enforcement is overstated:** cooldown lives in [`gateReplan`](<worktree>/chain/program-model.mjs:409). The direct attempt/rebase paths check counters and attempt identity, but do not generally repeat that gate. Record evidence that this intervention satisfies cooldown rather than claiming bypassing `next` preserves automatic enforcement.
   - **The current summary is stale:** it still promises 66 Codex/10 Fable units and says every member is TODO. The [Ops report](<worktree>/batches/2026-10-23-1/report-ops-features.md) already records six accepted units and one skipped task. Label original forecasts historical and add a current five-unit execution summary.

4. **The biggest remaining risk is false acceptance of Aristotle’s security and audio boundary.** [Voice AC4](<worktree>/backlog/nf-mvk74ldr6tku.md:59) requires actual Mac playback; [session AC2–3](<worktree>/backlog/nf-mvk74o9grdit.md:38) require real provider permissions and live audio qualification. Stub tests and green CI cannot discharge these. Name the qualification environment, evidence, and blocked/routed disposition if unavailable. The smallest useful next delivery is the single chaining unit, followed by Aristotle’s independently testable components without exposing an incomplete Ops entry.

5. **The engine-switch decision is justified; unconditional readiness is not.** The recorded operator instruction supports Astra/high, and the replacement avoids editing a started stage. However, the harness’s [`gpt-*` pattern](<worktree>/chain/harnesses.mjs:45) proves syntax acceptance, not model availability. Correct the surfaces and enforcement claims, record model/effort launch evidence, and make live qualification explicit before treating the revised programme as ready.
