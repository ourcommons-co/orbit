# Socrates (codex) on PROGRAM.md

Profile: default. SHA-256: a1b837fe59230cf0004d469ed20697138f4b99b6832113328f270d5368e6a718. Skipped parts: none.

One critique turn, 2026-10-21 11:27 UTC, 1.8 min, read-only in <worktrees>/program-2026-10-21-3.

1. **The problem is real, primarily for Orbit’s operator and unattended unit agents.** Discovery review currently launches boundary sessions mid-stage; affected-test omissions cause avoidable CI rounds; status hides actionable distinctions. These are documented implementation gaps, not just aspirations: [boundary runtime](<worktrees>/program-2026-10-21-3/chain/program-runtime.mjs:237), [T-MVHYZZDWNKQQ](<worktrees>/program-2026-10-21-3/backlog/t-mvhyzzdwnkqq.md), [EN-MVHR832WI81B](<worktrees>/program-2026-10-21-3/backlog/en-mvhr832wi81b.md). Keeping agents occupied overnight is a scheduling preference, however, not evidence of product benefit.

2. **Much already exists in part.** The program extends existing metrics, lane admission, actuals and PROGRAMS rendering. The throughput proposal already received a substantive review addressing atomic freezes, missing cost telemetry and benefit measurement; preserve those resolutions rather than reopening the design implicitly. See [prior dispositions](<worktrees>/program-2026-10-21-3/docs/plans/program-throughput/DISPOSITIONS.md). The referenced tasks generally provide concrete regression cases and sensible within-stage ordering.

3. **Several claims and dependencies need correction before landing.**

   **Routing has an unspecified prerequisite.** EN-MVHRENGU7JFE requires registry **model rows** with provider IDs, but EN-MVHPYZ2OF657 specifies only **harness rows**, `model_pattern` and `default_model`. Assign ownership of the model catalogue, compatibility policy and tests explicitly; the dependency edge alone does not deliver them. Sources: [registry task](<worktrees>/program-2026-10-21-3/backlog/en-mvhpyz2of657.md), [door task](<worktrees>/program-2026-10-21-3/backlog/en-mvhrengu7jfe.md).

   **Stage 3 overpromises immediate activation.** T-MVHZZWJZPAE1 explicitly requires content-sensitive selection that a path row cannot express. Its implementation may therefore require the next installed-runtime update, contrary to “each selection gap … is a row the installed reader selects.” Separate landed regression coverage from operational selection coverage. [Task evidence](<worktrees>/program-2026-10-21-3/backlog/t-mvhzzwjzpae1.md:36).

   **Read-only acceptance has a missing dependency.** Stage 4 promises status writes nothing, while stage 5 fixes expired-HOLD deletion. Move BF-MVHR4ZHST9PG before that acceptance and include an expired-HOLD fixture; otherwise a clean fixture can conceal the known violation. [Status criterion](<worktrees>/program-2026-10-21-3/backlog/en-mvhr832wi81b.md:17), [existing reader](<worktrees>/program-2026-10-21-3/chain/program.mjs:36).

   **The forecast is internally inconsistent.** Nine Fable plus five Opus units means **14 Claude units**, not eleven. The stated component ranges total approximately **$120–375**, not $120–300, before Codex dollars or retries. Ten boundary sessions also needs justification against the unchanged mid-stage discovery behavior. [Forecast](<worktrees>/program-2026-10-21-3/batches/2026-10-21-3/PROGRAM.md:196).

4. **The biggest risk is ambiguous completion under the old runtime.** The stage-5 outcome promises this program’s report gains relative paths only after another update, yet the boundary brief requires the report to land **before settlement**. The current exporter embeds status paths unchanged. Specify a completion procedure that works before updating, including report sanitization and scan verification. [Exporter](<worktrees>/program-2026-10-21-3/chain/program-records.mjs:86), [settlement requirement](<worktrees>/program-2026-10-21-3/chain/briefs/PROGRAM.md:193).

   The smallest useful delivery is metrics, discovery deferral and the planning brief changes, followed by observation on the updated runtime. Other stages can remain separately justified backlog work.

5. **Revise before declaring ready.** The operator’s stated scope supports a larger program, but overnight duration does not validate this forecast or its completion contract. Keeping the provider trial operator-owned and grant widening conditional is justified. Make the lane-ceiling acceptance explicitly exempt unmet conditional checks: its blanket “every … check … passes” conflicts with routing AC3 while the grant remains at one. [Lane-ceiling acceptance](<worktrees>/program-2026-10-21-3/batches/p11-throughput/PLAN.md:91).
