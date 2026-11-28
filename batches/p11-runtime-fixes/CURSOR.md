# p11-runtime-fixes cursor

- Run: 2026-10-21-3-runtime-fixes-0-1.
- Last unit: 4, one-yolo-grant-rule; T-MV8MN3WS0FPS implemented and proposed closed, conditional on final-head green CI and merge.
- chain/ready.mjs exports yoloVerdict: yolo removes the missing-grant block and returns an exceeded-limit fault separately.
- Standalone start, member start and program ready import the rule; each retains its refusal order, messages, return codes and side effects.
- Existing tests/start.test.mjs and tests/program.test.mjs are unchanged. New source and table tests prevent copied grant rules and cover yolo off, absent/empty/multiple limits and unrelated verdict entries.
- AC1 and AC2 marked locally; AC3 suite-green stays unset locally and is discharged by the final PR head's ci-ok in the PR body.
- Independent review found no issues. No units remain; units 1–3 landed through PRs #571, #573 and #574.
- Dropped: none. No runtime installation or update; the first program initialised after the operator's next update runs the runtime changes.
- Found: none
