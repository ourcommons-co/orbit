# Cursor: program-plumbing

Run program-plumbing-2026-10-06. Last unit done: 8 (check-polling), the last. Yolo came on at 11:18Z, mid unit 6. Dropped: none.

## Done

- 1 ci-concurrency, CH-MUWD1FBW2C4T (PR #55): test.yml's `concurrency` group and `merge_group` trigger.
- 2 in-plan-deps, BF-MUW7DNER6ZD4 (PR #58): `judge` in chain/ready.mjs keeps a task whose only unmet dependencies
  are in earlier units of the plan, with an `in-plan-dependency` WARN; start.mjs names them in the first handover.
- 3 unit-usage, EN-MUW7DO14XE9G: `orbit chain usage`; `unit-end` takes `usage`, `cost_usd`, `throttled`; summary totals.
- 4 usage-limit-hold, EN-MUWD1DGMSJ59: chain/usage-limit.mjs; a crashed agent whose log shows a spent allowance
  ends the run (`usage-limit`, a new standard stop code) and `next` writes `<runs>/HOLD`; `preflight` exits 4.
- 5 agent-caps, EN-MUWD1E2YILKY: the launcher exports the subagent caps and runs the agent under `ulimit -u` from
  `chain.launch` (config.mjs validates it; preflight prints it); `orbit wt clean [-n]` routes to the zsh `wt clean`.
- 6 headroom, NF-MUWD1EPKOHSO: `orbit chain headroom` (chain/headroom.mjs); the pre-flight blocks on critical memory,
  a spent Claude window or the process share, and warns on the rest (`headroom-*`); `chain.headroom` thresholds.
- 7 route-classes, EN-MUW7DON3DVAS: optional `route: { class, detail }` and `backlog_cli.mjs route`; For me groups it.
- 8 check-polling, EN-MUWD1CUEOUW5: every checks watch is `--watch --interval 60 --fail-fast`; two fix rounds, not three.

## Brief changes (all additive)

- chain/briefs/AGENT.md section 2 step 3: a task whose dependency is still not DONE at refresh is dropped and
  named in the cursor.
- chain/briefs/AGENT.md section 3 step 7: run `orbit chain usage ... --json` before `unit-end` and add its figures.
  The installed copy lacks the command until the operator's `orbit update`; until then it fails and the agent logs
  `unit-end` without them, as the brief says.
- chain/briefs/SUPERVISOR.md section 2: `wait` with `hold_until` or `end` with `usage-limit` means the allowance
  is spent; relaunch nothing, report the time, end. Section 3 step 2: `orbit wt clean -n`, then `orbit wt clean`.

## What the next units should know

- The unit-6 worktree is still on disk (merged): the yolo guard refused to remove it. `orbit wt clean` judges it.
- Found, not minted: ops/backlog_refresh.mjs still polls `gh pr checks --watch` at the 10-second default.
- A push cancels the branch's CI run in progress. `gh pr checks --watch` can return 0 while only `scope` is
  listed: confirm the run completed (`gh run view <id> --json status,conclusion`) before merging.
- No merge queue: `gh pr merge --merge`; GitHub deletes the branch itself.
- Run `npm test` after closing the task, with the move staged: a doc linking the old path fails operator-docs,
  and static-safety reads `git ls-files`.

Left: none: every plan unit is done.
