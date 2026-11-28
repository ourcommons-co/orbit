# p15-ci-capacity cursor

- Run: 2026-11-04-1-ci-capacity-0-1
- Last unit worked: 1 (plan unit bf-mvwzrr37rayf), not landed.
- BF-MVWZRR37RAYF: routed `ops`, open. The work is complete in PR #1100; AC1 to AC9 hold locally and are marked; AC10 (suite-green) is unmet because `ci-ok` has not passed.
- What blocks it: GitHub never acquired a hosted macOS runner for `test-macos`, on two attempts of run 41853763953 (head cd17e935). All three Ubuntu shards passed on that head.
- To finish: get a green `ci-ok` on the PR's head, run `ops/backlog_cli.mjs done BF-MVWZRR37RAYF` on the branch, and merge. Worktree kept: .claude/worktrees/p15-ci-capacity-unit-1.
- Left: this unit; it is the plan's only one. Dropped: none.
- For the next reader: `chain.headroom` gains `actionsWarnPct` and `actionsBlock`; the headroom reading `actions` and the code `headroom-actions-budget` act after the next `orbit update`, and only on a machine file naming `github.enterprise` or `github.org`.
- Found: the billing budgets answer is paginated (`has_next_page`) and only its first page is read, so an Actions budget on a later page reads as no budget and never blocks.
- Found: the two `real PTY HOME startup` cases in tests/ops-home.test.mjs time out at 25 s on this macOS machine, also on an untouched export of origin/main at ae30f82b; they pass on CI's macOS job.
- Found: `orbit test affected` omits tests/env-isolation.test.mjs for a changed test file, so a rule that scans every file under tests/ first fails in CI.
- Found: rule-bypass-guard refuses `gh pr merge --auto` until `ci-ok` is reported, and `ci-ok` is reported only after its needed jobs finish, so yolo rule 4's "queue the merge at once" cannot be followed on this repository.
- Found: `ops/task_brief.mjs` renders its `## Design map` example inside a code fence; copying the fence makes `ops/design_map_check_pr.mjs` read no verdict entries and fails `scope` in CI.
- Found: the `test` workflow does not run on a PR body edit and a re-run replays the old event, so correcting the design-map record costs a new commit and a full CI run.
- Found: a hosted macOS runner that is never acquired fails `ci-ok` with no fallback on pull requests, so a GitHub capacity shortage stops every Orbit landing while `macos` is required on them.
