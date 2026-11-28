---
id: T-MUV6AP7JOOFN
title: Review Orbit for security, robustness, quality and test gaps, and fix every finding
status: DONE
owner: agent
stream: implement
points: 8
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: >-
      docs/REVIEW.md records the review. It lists what was read (every tracked file under bin/, install.sh, ops/,
      chain/, lib/, plugin/, claude/, codex/, zsh/, .githooks/) and one entry per finding: an id (R1, R2, ...), its
      area (security, robustness, quality or tests), severity (high, medium or low), file:line, what is wrong, and a
      `Status:` line that reads `fixed` with the commit's subject and the test that proves it, or `wontfix` with the
      reason. No finding is left open. The report names no project, person or home folder (tests/scan.test.mjs).
    check: { command: "test -s docs/REVIEW.md && grep -q '^Status:' docs/REVIEW.md && ! grep -Eq '^Status: *(open|todo|TODO)' docs/REVIEW.md && node --test tests/scan.test.mjs", expected_exit: 0 }
  - id: AC2
    text: >-
      Security. The agent reviews for: shell injection and quoting in the zsh and sh files and in every child_process
      call; eval and exec with a shell over input from config, task files, branch names, git output or the
      environment; path traversal and unchecked paths from .orbit/config.json and backlog files; temp files and
      race-prone writes; secrets or tokens reaching logs or briefs; and whether the guards (plugin/hooks/*,
      installed-copy-guard.mjs, .githooks/pre-commit and pre-push, the dev-copy refusals in install.sh and bin/orbit)
      can be bypassed by a crafted path, symlink, env var or branch name. Every security finding is fixed, with a
      regression test that fails before the fix and passes after (in tests/hooks.test.mjs,
      tests/installed-copy.test.mjs, tests/hooks/*.test.sh or a new tests/*.test.mjs).
    check: { command: npm test, expected_exit: 0 }
  - id: AC3
    text: >-
      Robustness. The agent reviews for swallowed errors and silent fallbacks (empty catch blocks, `|| true`,
      ignored exit codes), missing `set -e` or `pipefail` where a script relies on them, non-atomic writes to shared
      state (task files, memory index, session logs) that concurrent sessions can corrupt, and unhandled malformed
      input (bad YAML front matter, missing config keys). Each finding is fixed so that the failure is reported or
      handled, with a test that drives the failure case.
    check: { command: npm test, expected_exit: 0 }
  - id: AC4
    text: >-
      Code quality. The agent removes dead code and duplicated helpers (shared logic moves to lib/ or plugin/lib/),
      makes naming and error messages consistent, and breaks up functions too long to review in ops/agents.zsh,
      ops/ops_menu.zsh and chain/run.mjs where that makes them clearer. Behaviour does not change: the existing
      suite passes unchanged except where a test pinned a bug that REVIEW.md records as fixed.
    check: { command: npm test, expected_exit: 0 }
  - id: AC5
    text: >-
      Test coverage. Every module under ops/, chain/, lib/ and plugin/ is covered by at least one test that imports
      or runs it. REVIEW.md lists the modules that had no test and the test that now covers each. The guards, and
      install.sh and `orbit update` in their `--check` forms, are covered on their refuse and allow paths.
    check: { command: npm test, expected_exit: 0 }
  - id: AC6
    text: >-
      Lasting gates. A new tests/static-safety.test.mjs (1) finds every tracked shell file by extension or shebang
      (not a hand-kept list; today CI's list misses ops/fzf_style.sh and ops/progress.sh) and runs
      `shellcheck -S warning` over the sh/bash ones, skipping with a message when shellcheck is not installed;
      (2) runs `zsh -n` over every .zsh file, zsh/zshrc.zsh included, skipping when zsh is not installed; (3) fails on
      `execSync`, `exec(` or `shell: true` in any .mjs outside tests/, unless the line carries an allow comment
      giving the reason. .github/workflows/test.yml's shellcheck and zsh-syntax steps use the same discovery, or
      give way to this test.
    check: { command: node --test tests/static-safety.test.mjs, expected_exit: 0 }
  - id: AC7
    text: The whole suite passes, and shellcheck is clean over every shell file it finds.
    check: { command: npm test, expected_exit: 0 }
---

The operator wants a review of the whole Orbit codebase that leaves it more secure and of higher quality: about
11k lines of zsh, sh and Node across bin/orbit, install.sh, ops/, chain/, lib/ and plugin/. Orbit runs live under
every agent session on the machine, and its guards are the only protection on main (AGENTS.md: GitHub branch
protection is off). So a hole in a guard, or an injection in a script that reads task files or branch names, costs
more here than in most code. Review four areas (security, robustness, code quality, test coverage), fix every
finding rather than only listing it, and add CI checks so the same classes of mistake fail the build from now on.

Work in the dispatched worktree, and run `npm ci` before `npm test`. Run the dev copy's own commands to try things.
Never touch the installed copy, and never run install.sh or the lifecycle commands except in their `--check` forms
(AGENTS.md). Fix findings in small commits, one per finding or per close group, each subject naming its R-id, so
the pull request can be reviewed commit by commit. Keep Orbit general: no project names, people or home folders.
If a fix would change behaviour that a project's config relies on, land it so it still works with current configs
(AGENTS.md, "Keep Orbit general").

This review touches files that every open task also changes (backlog_cli.mjs, the briefs, the Ops menu).
T-MUV5TF88XFS5, T-MUV5KYG5H3L3, T-MUV5SC56O328, T-MUV5RY7D8T3N, T-MUV5TS985YMO, T-MUV5GNL196VU and T-MUV5FVRFPVAZ
are not dependencies, but whichever lands second rebases over the other. Prefer fixes that stay local to the
defect over sweeping rewrites of code those tasks are about to change.
