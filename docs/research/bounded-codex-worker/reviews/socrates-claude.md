# Socrates (claude) on bounded-codex-worker.md

Profile: default. SHA-256: 4492a7900dfa6aa19ed3b22180a0254d52e6a7d45bc6fc9bca10ec735d492680. Skipped parts: none.

One critique turn, 2026-12-04 08:50 UTC, 1.1 min, read-only in ..

**1. Is the problem real, and for whom?**

Yes. Phase 3 of EN-MX8EHPJ8QG94 is parked until this task and RS-MX8EF4396HNB report back (`backlog/en-mx8ehpj8qg94.md:87-91`). Anyone who would run Codex workers unattended under a `workspace` limit needs this answer.

**2. Does it already exist, fully or in part?**

- The cited code checks out: `ops/seedling_land.mjs:90,92,132,139`, `ops/dispatch_headless.mjs:134-148`, `lib/router/managed-child.mjs:136-137`, `lib/codex-hooks.mjs:28`, `codex/hooks/pre-tool.mjs:101`, `plugin/lib/rule-guard.mjs:283-286`.
- **Missed:** `.githooks/pre-commit:18-25` already refuses commits to `.githooks/`, `.github/workflows/` and `installed.mjs` when `ORBIT_DISPATCH_RUN` is set. Follow-on 1 and Workspace limit should start from that rule, not invent a new one.
- `.github/workflows/` appears nowhere in the note. A host that pushes a worker's diff under the operator's token also pushes workflow changes, and CI then runs them with repository secrets.

**3. What is wrong or unverified**

- **The hook finding has no record.** The Starting point says "the run showed" a rewritten `.githooks/pre-commit` running on the host and writing to `<BASE>/outside/`. That run isn't in `runs.json` or any prompt (grep for `githooks` finds nothing). The Settings fixture also never mentions `.githooks` or `core.hooksPath`. This finding shapes the design, so it needs its fixture setup and commands written down.
- **Several other probe claims have no record either:**
  - the keychain read of the 74-byte token;
  - `gh pr create --dry-run` and the authenticated `git push --dry-run` to the real GitHub repo;
  - `update-ref` on another branch, and the push to it;
  - the `commondir` redirect.

  For each, say whether it ran under `codex sandbox` with route A's policy or on the host.
- **"Hooks from the base commit" doesn't fix the problem.** Both hooks call worktree code (`node "$here/../plugin/lib/installed.mjs"`, `.githooks/pre-commit:8`; `push-target.mjs`, `pre-push:7`). Copy the hooks somewhere else and `$here/..` resolves to the wrong place. Leave them in the worktree and they run worktree JavaScript the worker may have edited, with no sandbox. The honest options are to refuse the diff, run the hooks inside the sandbox, or commit with `--no-verify` and rely on CI. The note's "package.json scripts, a test command" sentence points at this but stops short.
- **The verdict's credential argument cuts both ways.** It faults route C because the worker "holds a credential it could use for anything". But N3 says any route-A worker with the network on can already read the gh token by naming the keychain. So moving the push to the host doesn't keep the token from the worker. Route A wins on git integrity (shared `refs/`, `.git/config`), not on credentials. Reword the verdict, and flag that a route-A worker can still exfiltrate the token. That makes follow-on 4 more than an optional later decision.
- **The caps were read loosely.** 38 tool calls against "thirty turns" works only because one Codex `exec` counts as one turn, and the probes aren't counted at all. Say this plainly as a reading of the cap, not as compliance.
- **Two possible constraint breaches.** The task says "Never use the operator's own checkout, HOME or Codex home". The P5 probe used the operator's HOME, read the real token and contacted the real GitHub repo. That was outward-facing, so say whether the operator approved it.
- **The fixture layout differs from Orbit's.** `<BASE>/wt` sits beside `<BASE>/main`. Orbit puts its worktrees under `.claude/worktrees/` inside the main checkout, so P3 under route A should be re-run once in that layout. Route C's `:workspace` result also depends on the fixture being under `$TMPDIR`.

**4. Biggest risk; smallest version worth building**

The biggest risk is that the host lands worktree content and runs worktree-derived code (hooks, scripts, workflows) outside any sandbox and with the operator's credentials. The sandbox then bounds only where files land, not what runs.

The smallest version worth building is follow-on 1, cut down: extend `seedling_land.mjs`'s `prepare()` to a worker branch, require the diff to fall inside `effects.writes`, and reuse the `ORBIT_DISPATCH_RUN` protected-path rule. Commit and push from the host. Follow-on 2 (fail closed when `mainCheckout()` fails) is a one-line, low-risk fix and should go first.

**5. Is the verdict justified?**

"Only with the host doing the push" is justified for git integrity: P3 (route A can't commit) and N5/N6 (route B gets around the guard) are both recorded in `runs.json`. It is not justified as a credential boundary. Before this lands:

1. Record the `.githooks` run and the probes.
2. Fix the hooks-from-base remedy.
3. Name workflows and the existing protected-path rule.
4. Reword the credential argument.

The adversarial review (AC10) is still pending, so AC10 fails as written today.
