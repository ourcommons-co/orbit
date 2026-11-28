---
id: BF-MV9K2JO7RYGX
title: memory-index-guard blocks a Bash heredoc that writes Orbit's own test source naming the index under a fake memory path
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A Bash PreToolUse payload whose command is `cat > tests/<name>.test.mjs <<'EOF' ... EOF` (or `cat >>`), where the heredoc body holds JavaScript such as `writeFileSync(join(dir, 'MEMORY.md'), ...)` beside a fake memory path like `base/.claude/projects/-Users-someone-project/memory`, is allowed (exit 0): the command's only write target is the redirect's file, which is not an index or inbox. The same heredoc body redirected onto a real index path, or a heredoc whose body is itself a shell `cat > <memdir>/MEMORY.md` line that the outer command runs, is still blocked. tests/hooks/memory-index-guard.test.sh asserts both, and the allow case fails on the guard before the fix."
    check:
      command: npm run test:memory-guard
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-seedling-chain-1-1, unit: 5, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 621, cycle_minutes: 19, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found on 2026-10-16 while doing BF-MV8ZQSK1SVY2 in a dev worktree. The agent wrote tests/memory-init.test.mjs
with a Bash heredoc (`cat > tests/memory-init.test.mjs <<'EOF' ... EOF`). The guard
(plugin/hooks/memory-index-guard.sh, the Bash branch) blocked it: the heredoc body names a fake memory folder
(`join(base, '.claude/projects/-Users-someone-project/memory')`, so the cheap pre-filter fired) and holds
`writeFileSync(join(dir, 'MEMORY.md'), ...)`, which the `node-fs` form matches. The command's only write target
was the test file in the worktree. The agent created the file with the Write tool instead, whose path check the
guard passes; tests/memory-swap.test.mjs holds the same kind of source, so every such test is written that way.

Root-cause hypothesis: the Bash matcher scans the whole command text, so source embedded in a heredoc body is read
as if the outer shell ran it. Confirm by feeding the guard the payload above through
tests/hooks/memory-index-guard.test.sh. The fix stays fail-open and conservative: when the command is a single
redirect of a quoted heredoc (`<<'EOF'`, no expansion) onto a path that is not an index or inbox, the body is
text, not commands. Anything else keeps the current matching.

## How (a bugfix)

Follow templates/kinds/bugfix.md: reproduce with the payload first (it must block on the current guard), state the
hypothesis, fix the matcher with the smallest change, keep the regression case in
tests/hooks/memory-index-guard.test.sh, and record the cause here.

## Tests that prove it

- The reported payload as its own named case in tests/hooks/memory-index-guard.test.sh (allow, exit 0).
- The failure modes: the same body redirected onto a real `MEMORY.md` path, and an unquoted heredoc (`<<EOF`)
  whose body expands a variable to a memory path, both still blocked (exit 2), the target byte-identical.

## Closure evidence (2026-10-23)

Confirmed the hypothesis: the Bash branch's whole-command `node-fs` matcher reads
`writeFileSync(join(dir, 'MEMORY.md'), ...)` in literal heredoc source as a write. Before the hook change,
`npm run test:memory-guard` had 108 passing cases and six expected allow failures (exit 2), including the
reported `cat >` and `cat >>` cases. The fix recognises only a complete, single `cat` redirect with a quoted
marker and a static output path, resolves that path, and excludes the literal body only when both the original
and resolved targets are non-index/inbox paths. All other forms retain the original matcher. The spec now passes 118 cases, including real protected
targets, unquoted expansion, interpreter execution, malformed terminators and additional shell operations;
blocked cases verify that the fixture index and inbox stay byte-identical.

Fresh review found that canonicalisation alone could erase a protected path when the memory directory was
a symlink to a directory outside .claude. Index and inbox regressions reproduced exit 0 before requiring
both original and canonical targets to be non-protected; both now block with exit 2 and unchanged bytes.

Agent decision (2026-10-23, yolo): add the missing `test:memory-guard` npm script required by AC1. Why: the task and plan explicitly require that command, which otherwise exits with "Missing script", and the task outranks the plan. Alternatives: run only the shell spec (rejected: leaves AC1's required command broken); rewrite AC1 to use the shell command (rejected: changes the task to fit the implementation).

package.json is outside the lane's declared surfaces, but no sibling lane owns it in this stage; the PR and
cursor flag the mismatch for the stage boundary.

AC1 is marked. ShellCheck, the 55 affected/contract tests, scan and backlog lint pass locally. AC2 remains
locally unmarked; proposed closure requires green ci-ok on the final PR head and merge, with evidence in the
PR body. This Claude plugin hook reaches new sessions only after the operator's next orbit update.
