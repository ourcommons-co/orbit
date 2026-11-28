# p12-fixtures cursor

- Run: 2026-10-23-1-affected-fixtures-1-1.
- Last unit: 8, t-mvi8kfkhnedc (T-MVI8KFKHNEDC).
- Outcome: worktree-claim registers PostToolUseFailure, reuses fresh-worktree selection and consumes the snapshot after failed calls. Exact creation receipts come from the documented error string on failure.
- Regression: real Bash creation followed by failure is claimed by literal path, branch or an environment-only receipt; pre-existing and concurrent trees stay untouched. Failed EnterWorktree entry does not claim either its target or an unrelated fresh tree.
- Acceptance: AC1 and AC2 locally marked after the hook checks; proposed closure conditional on final-head ci-ok. AC3 suite-green stays locally unmarked; final CI evidence and attempts belong in the PR body. No local full suite run.
- Delivery: the Claude plugin hook reaches sessions only after the operator's next orbit update and new sessions after it. AGENT.md now describes receipt recovery after a later step fails; its start recipe stays compatible.
- Remaining: no later units in this lane. Dropped: none. Minted: none.
- Earlier routing: unit 2 T-MVG44YQFNNVZ stays open, routed ops; its task body preserves unreproduced-load evidence and the diagnostic-only control.
- Found: Known BF-MVKGNJKJHR6O: inherited ORBIT_MAIN makes the NOT LANDED fixture return no stranded tasks; reproduced on unchanged parent source and passes with only ORBIT_MAIN unset.
- Local checks unset ORBIT_MAIN for that known fixture issue.
- Lesson: none; claim attribution and cleanup are encoded in tests.
