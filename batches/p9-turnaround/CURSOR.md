# Run 2026-10-21-1-turnaround-0-2

- Units 1–4 complete and merged: PRs #499, #501, #502 and #503.
- Baseline reproduced exactly; unit 4 merged 66c2e0e592cf7e9e31d85e41fa382a7eb8708213 with final-head CI green.
- Unit 5, boundary-in-launch: implements EN-MVHE44OFXYJS; proposed closure conditional on final-head ci-ok and merge.
- Launch now notifies the ended member unit before preflight; the supervisor acts once on `launch`.
- The boundary precedes acquisition of launch.lock because it can start another lane; preflight rechecks stops under the lock.
- Notification runs in the launch wrapper process; standalone dry launches retain their original process count.
- Existing checkout refresh, publication-before-release, STOP/HOLD exits, dead-agent gating and recovery/queue ordering remain.
- Receipt adds boundary=accepted/pending/skipped; old supervisor notifications remain idempotent.
- Dry program acceptance happens at successor launch; real boundary acceptance and found-work review retain their existing rules.
- Supervisor/BATCH/PROGRAM docs describe compatibility fallback and keep the end-of-run boundary after supervisor-stop.
- This chain runtime reaches the next program after the operator's orbit update; the stage reads unit 5's cycle on the old launch.
- Program report/status unchanged; .github/** and tests/helpers/ci-shard.mjs untouched.
- AC1/AC2 pass locally: 266 targeted tests including the unchanged dry-launch process invariant, exact docs check (59 tests), affected selection, ShellCheck, backlog lint and whitespace.
- Keep suite-green unset locally and record final PR head, ci-ok run id/result and every CI publication in the PR body.
- Unit 5 uses the guarded 30-second member poll, including GraphQL floor/reset and Codex cap checks.
- Preserve four ignored close-out drafts, keep body input/output distinct, consume drafts before removal, and never repeat unit-end.
- No plan units remain after unit 5; no tasks dropped or routed. Lesson: none.
- Found: none
