---
id: BF-MW3DJISP8OAW
title: "Stop seedling launches leaking temp folders and worktrees, correct the sandbox's descriptions, and give Einstein the same temp folder and policy check"
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: [T-MW1GMTFSD3XN, T-MX8KUIOXUM5A, BF-MWYBSBJVBYLC]
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A launch that refuses or a tab that does not open leaves no `orbit-seedling-*` folder, and a refused launch leaves no locked `chore/mint-brainstorm-*` worktree. The tab removes its folder straight after the agent exits, before the host steps, with `command rm`, so Ctrl-C during a host step and an `rm` alias do not leave it."
    check:
      command: "grep -q 'refused launch leaves no temporary folder' tests/ops-brainstorm.test.mjs && grep -q 'refused launch leaves no locked backlog worktree' tests/ops-brainstorm.test.mjs && node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC2
    covers: regression-test
    text: "An Einstein run on Codex has a temporary folder and passes the same policy check as a seedling, through one shared preflight."
    check:
      command: "grep -q 'einstein codex run has a temporary folder and a policy check' tests/einstein.test.mjs && node --test tests/einstein.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: regression-test
    text: "The Codex brief, the SEEDLING pane, the Codex preview and docs/OPS-MENU.md no longer say non-.md files are refused everywhere or that the ideas folder is the one write path: they name the temporary folder. docs/PROVIDERS.md's shell wrapper row lists a named profile (`default_permissions`) as suppressing yolo. The test 'seedling descriptions name the temporary folder' in tests/operator-docs.test.mjs pins the four descriptions."
    check:
      command: "grep -q 'temporary folder' ops/brainstorm_brief.mjs && grep -q \"^test('seedling descriptions name the temporary folder'\" tests/operator-docs.test.mjs && node --test tests/brainstorm-brief.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/einstein.mjs }
    - { kind: doc, ref: docs/research/seedling-sandbox.md }
  outputs:
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: ops/agents.zsh, ac: [AC1] }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1] }
    - { kind: path, ref: ops/einstein.mjs, ac: [AC2] }
    - { kind: path, ref: tests/einstein.test.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
  effects:
    writes: [ops/brainstorm.mjs, ops/brainstorm_brief.mjs, ops/agents.zsh, ops/einstein.zsh, ops/ops_menu.zsh, ops/einstein.mjs, tests/ops-brainstorm.test.mjs, tests/einstein.test.mjs, tests/operator-docs.test.mjs, docs/OPS-MENU.md, docs/PROVIDERS.md, changelog.d/bf-mw3djisp8oaw.md]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

Findings from the reviews of #1122 (BF-MW2WV7DAYZPC) and #1124 (BF-MW2WV1RCCLZQ), both merged. All from reading the code unless stated.

- **Temp folder leaks.** `seedlingTmp()` runs before steps that can still refuse (an unexpected MCP server, a thrown preparation), and those paths do not remove it. `_wt_brainstorm` and `_ops_einstein_qualify` have no cleanup when `_agent_tab` fails. Each retry adds a folder. The test fixtures set `TMPDIR: base`, which hides this.
- **Cleanup order.** The `rm` runs after the host steps, so Ctrl-C there abandons it. It is a bare `rm` in an interactive zsh eval, so an alias changes it.
- **Worktree leak.** The backlog worktree is cut and locked before the policy check, and a refusal just returns, so a Codex rewording leaves one locked worktree per attempt. `_task_uncut` is the pattern used elsewhere.
- **Stale descriptions.** ops/brainstorm_brief.mjs tells Codex non-.md files are refused; ops/ops_menu.zsh, ops/agents.zsh and docs/OPS-MENU.md say the ideas folder is the only write path. An operator auditing the walls reads the wrong boundary. This matters most.
- **Einstein.** `codexArgs` defaults `tmp` to null, so Einstein gets the profile with no temp folder and, by the same diagnosis, the same here-document refusal. Its unattended `codex exec` has no policy preflight either, so a Codex release that changes precedence refuses interactive seedlings and leaves the scheduled run unchecked.

Giving Einstein a temporary folder adds a writable path, so the operator reviews that part of this task's pull request personally (docs/research/seedling-sandbox.md).

The findings come from one review pass with no second verification. Each says how far it was tested; check a finding before fixing it, and say in the pull request if one does not hold.

## Review note (2026-11-27, checked at 43cd7f01)

One finding has since been met: docs/PROVIDERS.md already names `shell_environment_policy.set.TMPPREFIX`, so AC3
no longer asks for it. The rest still stand:

- `seedlingTmp()` runs (ops/brainstorm.mjs line 845) before `checkCodexSeedling` (848), and the catch at 868 does
  not remove the folder. The clean-up is a bare `rm` after the host steps (864).
- `_wt_brainstorm` (ops/agents.zsh, about lines 800-807) and `_ops_einstein_qualify` (ops/einstein.zsh) return
  without `_task_uncut`.
- Einstein's Codex launch passes no `tmp` and runs no policy check (ops/einstein.mjs).
- The stale wording is in ops/brainstorm_brief.mjs, ops/ops_menu.zsh, ops/agents.zsh and docs/OPS-MENU.md.
- docs/PROVIDERS.md's shell wrapper row does not list `default_permissions`, which ops/agents.zsh treats as
  suppressing yolo.
- The fixtures' `TMPDIR: base` is in tests/ops-brainstorm.test.mjs (about lines 655 and 880).

AC1 now greps for a second named test, for the worktree leak, which the first name did not cover. AC1 takes up to
900 s (the file ran 234 s on a loaded machine). Points: 5, for two leaks, the Einstein preflight and four
descriptions.

**Landing.** This task adds a writable path to an unattended run, and the paragraph above says the operator
reviews that part personally. So `consequence: high` and `complexity: consequential`, although no write is on a
severity list. The worker opens the pull request, gets its checks green, and then routes this task to the operator
(`route BF-MW3DJISP8OAW ops --detail "access: the operator reviews the Einstein temporary folder personally;
pull request #<n> is green"`) instead of queueing the merge. A general merge approval does not waive this.

BF-MW3FI0Z4GTSO waits on this task: it reuses the shared preflight AC2 creates. Shared files with other open
tasks, none of them a prerequisite: BF-MWM0NUGTONU5 (the same Einstein Codex launch, ops/einstein.mjs and
tests/einstein.test.mjs), T-MVULFARGQSIW and BF-MWXCEF9Z925D (the same tail of ops/brainstorm.mjs). Whichever lands
later merges `origin/main` first. Files this task creates: changelog.d/bf-mw3djisp8oaw.md.

Tests: tests/ops-brainstorm.test.mjs and tests/einstein.test.mjs. Remove the fixtures' `TMPDIR: base` where it hides a leak, so the folder's removal is asserted.

Operator decision (2026-12-05): stage branch closure (ops/backlog_cli.mjs done BF-MW3DJISP8OAW) on the pull request branch before routing (ops/backlog_cli.mjs route BF-MW3DJISP8OAW ops --detail "...") and do not queue gh pr merge --auto; the interactive PM session audits the green pull request diff personally and merges under pm.allowMerge so the merge lands status: DONE cleanly.
