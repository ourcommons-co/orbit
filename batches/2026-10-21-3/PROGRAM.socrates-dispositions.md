# Dispositions: Socrates (Codex) on program 2026-10-21-3

The critique is batches/2026-10-21-3/PROGRAM.socrates-codex.md: Codex reviewer, default profile, one turn on
2026-10-21 at 11:27 UTC, read-only in the planning worktree, on the first draft of PROGRAM.md with the five plans
and the member tasks beside it. One disposition per finding, in its order; each was checked against the files it
cites before it was decided.

1. **The problem is real; overnight occupancy is a preference, not evidence.** Noted, no change. The duration is
   the operator's request, and the file justifies each stage by its tasks, not by the night (Why).
2. **Preserve the throughput plan's prior dispositions.** Accepted. Units 4 and 5 of `p11-throughput` carry a line
   that docs/plans/program-throughput/DISPOSITIONS.md's accepted findings are the tasks' design and are not
   reopened.
3a. **The door needs registry model rows the registry task does not specify.** Accepted, verified:
   backlog/en-mvhpyz2of657.md AC1 lists harness rows only; backlog/en-mvhrengu7jfe.md AC1 validates against "the
   harness registry's model rows". The door unit (`p11-routing` unit 3) owns adding them, with tests, if the
   registry has none when it starts.
3b. **The jev gap cannot be a path row.** Accepted, verified: backlog/t-mvhzzwjzpae1.md says the trigger is the
   changed text. Its unit is a content rule in ops/test_affected.mjs that acts after the next `orbit update`, and
   the stage outcome now says which gaps are rows and which wait.
3c. **Status's "writes nothing" criterion depends on the expired-HOLD fix.** Accepted, verified:
   backlog/en-mvhr832wi81b.md requires `status` to write nothing, and backlog/bf-mvhr4zhst9pg.md says status paths
   delete expired holds. BF-MVHR4ZHST9PG moves from stage 5 to stage 4, before EN-MVHR832WI81B, whose no-write test
   fixture includes an expired HOLD.
3d. **The forecast's arithmetic.** Accepted: fifteen Claude units after 3c (nine Fable, six Opus), components summed
   to USD 123 to 384 before retries, and the boundary count derived from the last four programs' sessions per unit
   under the unchanged per-unit-end review.
4. **The final report may embed absolute paths under the installed exporter.** Accepted, verified:
   chain/program-records.mjs embeds `program status --json`, and the brief lands the report before settle. The
   stage reports section now has the final boundary run tests/scan.test.mjs and replace absolute paths with their
   `<worktrees>/<name>` form before landing, as batches/2026-10-21-1/REPORT.md shows. The suggested smaller first
   delivery is rejected: the operator set the scope and the engines.
5. **The lane-ceiling unit's blanket acceptance conflicts with conditional AC3.** Accepted: its first acceptance
   line now exempts AC3 and its check when the condition is unmet, reported unmet in the pull request, and its
   second says closed or routed.
