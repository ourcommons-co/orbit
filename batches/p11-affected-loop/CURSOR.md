# p11-affected-loop cursor

- Run: 2026-10-21-3-affected-loop-2-0-1.
- Last unit: 5, one-shell-claim; T-MVHZZWBQU840 proposed closed in its unit PR, conditional on final-head ci-ok and merge.
- The one-shell start prints an orbit-worktree-created path receipt immediately after successful git worktree add; worktree-claim matches that command's stdout against fresh unlocked worktrees from its snapshot.
- Environment-only path/branch cases ran red then green. The edit guard admits the claimed worktree without EnterWorktree; concurrent creations, missing receipts, existing locks and launch reservations stay unclaimed.
- The hook reaches sessions only after the operator's next orbit update refreshes the plugin. The brief adds the receipt and keeps EnterWorktree (path) for Claude agents on older plugins; continue the current worktree-entry steps until then.
- Unit 2's chain/**/*.mjs rule and unit 4's content rule also wait for that update; use the worktree's bin/orbit meanwhile.
- All five plan units are implemented. Nothing dropped or routed; no new found work.
- Unit 3's five test-path rows in operator-docs-test-text.json still select the docs text reader with the installed selector.
- Unit 1's launch-lock.json rows remain readable by both installed and worktree selectors.
- Found: chain/launch.mjs coverage omits tests/launch-agent.test.mjs, tests/program-check.test.mjs and tests/program-state.test.mjs despite measured wrapper execution; minted T-MVIHGGWJV3OV under program slot 8, independent follow-up.
- Lesson: none.
