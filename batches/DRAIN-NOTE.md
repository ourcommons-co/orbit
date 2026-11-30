Landing your pull request, in this repository:

## When `landing.authority` is `agents`

- With `landing.authority: agents`, you queue your own pull request's merge after your local affected tests pass: push your branch, open the PR, and run `gh pr merge <n> --auto --merge --delete-branch` (Orbit's `main` requires `ci-ok` and auto-merge is enabled). Exit right after auto-merge is queued so your worker slot frees up immediately — do **not** sit idle on `gh pr checks --watch`. If `ci-ok` turns red after you exit, the drain automatically resumes a continuation attempt in this worktree to repair it. Only fall back to `gh pr checks <n> --watch --interval 30 --fail-fast` + `gh pr merge <n> --merge --delete-branch` if `--auto` is refused by GitHub. Never pin the pull request or label it for a later landing step: nothing else merges it.
- With `landing.authority: agents`, merge `origin/<base>` into your branch only when GitHub reports a conflict (`DIRTY`), and record the cause `conflict` in `## CI attempts`. A branch that is merely behind lands as it is: never merge the base for that.

## When `landing.authority` is `lander`

- When `landing.authority` is `lander`, pin the exact tested head with `gh pr comment <n> --body "ready-to-land: <head sha>"`, then apply `ready-to-land` with `gh pr edit <n> --add-label ready-to-land`. The lander waits for green `ci-ok` on that head. Finish after handoff; do not poll or merge.
- With `landing.authority: lander`, `orbit land` owns landing. Never run `gh pr merge`, including from a pre-existing coordinator plan. A changed head needs a new pin; a red check needs repair within the worker's existing attempt limit.
- Merge `origin/<base>` into your branch only when the lander reports `conflict` with its exact tip; merge that tip and record the cause `conflict` in `## CI attempts`. A branch that is merely behind lands as it is: never merge the base for that.
