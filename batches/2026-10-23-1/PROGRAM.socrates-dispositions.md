# Dispositions: Socrates (Codex) on program 2026-10-23-1

The critique is batches/2026-10-23-1/PROGRAM.socrates-codex.md: Codex reviewer, default profile, one turn on
2026-10-23 at 00:56 UTC (2.8 minutes), read-only in the planning worktree, on the first draft of PROGRAM.md with
the twelve plans and the member tasks beside it. One disposition per finding, in its order; each was checked
against the files it cites before it was decided.

1. **The problem is real; reliability repairs and new capabilities carry different risks.** Noted, no change to the
   scope: the operator's words set it (the whole backlog, every BF). The order already puts the repairs first and
   the capabilities last, each stage with its own appetite share and report, so the two risks are read apart.
2. **Some original premises no longer hold; keep the distinction explicit in closure evidence.** Accepted, verified
   against backlog/bf-mv5xypv4losm.md (the same-id promise already holds) and tests/helpers/ci-evidence.mjs:87
   (#523's stated-cause rule). The two plan units now require the pull request's closure evidence to say that the
   originally reported bug is not reproduced and the delivered change is the recovery command (BF-MV5XYPV4LOSM),
   and that #523 already stopped counting unstated republications and this is the classification refinement
   (BF-MVHE11ZMV1D6). The program file says the same under "The BF exclusions".
3a. **Arithmetic.** Accepted, verified by summing the plans: 66 Codex, 7 Opus, 10 Fable units; 193 points. The
   title, outcome, body, candidates, forecast and decisions are corrected.
3b. **Surfaces incomplete for `ops-features`.** Accepted, verified: backlog/nf-mv3iafk5fx90.md names
   assets/mark.svg and assets/wordmark.txt, backlog/en-mv3iafohjg2b.md assets/mark.icns, and
   backlog/nf-mvfzlfhgdp7f.md ghostty/config.ghostty. `assets/**` and `ghostty/**` are added to the stage's
   surfaces.
3c. **NF-MV8S9J43MM98's acceptance reduced to fixtures.** Accepted, verified: the task body says "Build Orbit's own
   project map as the acceptance run and record its size, cost and refused units in the task body." The plan unit
   now requires that run (into the configured location outside the repository, or a scratch location under the
   unit's HOME named in the pull request), within the unit's budget cap, with a route on refusal instead of a
   fixture substitute; the stage outcome and the stage-report list say so.
3d. **The freeze lift conflicts with NF-MV8RZEJAF8X2's AC7.** Accepted, verified at backlog/nf-mv8rzejaf8x2.md:125.
   The unit's note no longer cites the lift; it says AC7 is the task's own restriction and holds, with its
   `git diff --quiet` check. Standing decision 3 now distinguishes the coordination freeze (read as lifted for the
   three units that edit those files for their own criteria) from a restriction written into a task's criteria,
   which stands.
4. **The conflict safeguard this runtime lacks.** Accepted in part, verified: chain/program-model.mjs:60's
   `stageClean` reads no `health` event, chain/program-model.mjs:77's `laneLimit` halves on a conflict `health`
   event, and chain/program.mjs:78 derives the recorded `clean` from `stageClean` whenever `shared` is set, so a
   boundary session cannot record a conflict as unclean; T-MVIBO5MM77QI's fix lands in stage `program-runtime` and
   acts only after the next `orbit update`. Taken: the runtime and Ops-docs pair, the cut with the most hubs and the
   most likely mismatch, becomes two one-lane stages, so only stages two and three hold two lanes; a conflict in
   stage two can be amplified at most into stage three (the most file-disjoint pair), and a conflict in stage three
   has nowhere to go. The Surfaces section states the gap and the bound; both stage reports name any conflict event
   beside the recorded `clean`. Not taken: serial execution of the BF tranche, for the reason under 5.
5. **Scope justified, launch readiness not; reconsider serial execution.** Accepted as to the corrections (3a to
   3d, 4), which are made before landing. The serial-first suggestion is not taken for stages two and three: the
   operator earned the second lane on 2026-10-22 for throughput and asked for the backlog cleared on Codex's
   unused window; those two stages' lanes share no named file and their rehearsals merge clean; and the
   exposure left by 4 is bounded by construction rather than by a safeguard the program cannot activate. The grant's
   prohibition on weakening acceptance is kept: 3c restores the one acceptance the draft had reduced.
