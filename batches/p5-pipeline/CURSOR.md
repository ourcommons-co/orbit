# p5-pipeline cursor

Run: 2026-10-15-1-pipeline-0-1
Last unit done: 4 (time-cap-recovery).

- BF-MV6A8E55ZZS4: closed in unit 1; BF-MV5ILF35PXD3: closed in unit 2; all criteria verified.
- NF-MV6MG0V3W85G: closed in unit 3; queued member handovers, path/dependency gates, ejection recovery and successor holds verified.
- Optional unit-end.queued_files signals queued execution; old unit-end writers and this running plan remain compatible.
- queue-check records pr-landed/pr-ejected; next refreshes each unresolved ejected head (including re-queued repairs), holds newly overlapping successors and disables their queued auto-merge.
- Native merge-queue membership is observed through GraphQL when auto-merge is null; queued successor holds dequeue native entries and confirm removal.
- Holds preserve work through a same-unit handover; one worker runs at a time. Earlier repairs resume the first unfinished successor. Program unit-accepted carries optional ci_attempts for task actuals.
- BF-MV552KQA5NE6: unit 4 implements one prepared Codex time-cap recovery; retained MERGED waits prove supersession false.
- Recovery requires current-session post-launch PR/handover evidence and its file; stale/missing evidence or a prior same-unit worker/recovery still ends on budget.
- Completed predecessors do not consume recovery; unresolved queued execution recovers its own unit and records pr-landed without a second unit-end.
- Codex agents use one-shot CI polls and prepare same-unit handover with five minutes left; the original handover is kept as .prev.
- The current run still uses its snapshotted plan and deployed runtime; new commands/events are additive. No installed-copy edit or orbit update was made.
- Unit 2's own-open-PR retry remains unchanged; adapter/worktree/live-run claims and incomplete PR readings still refuse.
- Remaining: none; all four pipeline units are complete.
- Dropped: none.
- Found: T-MV9BHCOQA6VR — Investigate Program status change-probe CLI timing failure under concurrent suite load; program mint slot 5.
- Found: none in unit 2.
- Found: none in unit 3.
- Found: none in unit 4.
- Lesson: none; queue invariants are covered by regressions and docs.
