# implement-hook

A Claude plugin hook or a guard (plugin/hooks/, the git hooks in .githooks/): code that runs on every session or commit, in every repository, so a mistake reaches everything at once.

## Pinned

- R-wk62 (source: templates/kinds/hook.md) The hook runs as Claude Code runs it, on stdin JSON, and a test covers both an input it allows and one it blocks or changes, with the exit code and message for each.
- R-wps8 (source: templates/kinds/hook.md) The whole suite passes, the static-safety checks on the hook's shell or .mjs file included.
- R-8trb (source: templates/kinds/hook.md) A shell hook gets its own case script under tests/hooks/ and passes `shellcheck -S warning` (tests/static-safety.test.mjs runs it on every tracked shell file).

## Guidance

- R-6184 Good: what the hook allows, what it blocks, and what it says when it blocks.
- R-8bvw `covers: hook-test`: "An Edit in the installed copy is blocked with exit 2 and a message naming the dev copy; an Edit in a dev copy is allowed." Check: `node --test tests/installed-copy.test.mjs`.
- R-i35i "A malformed hook input is allowed, never a crash that blocks every tool call." Check: the same suite.
- R-viv2 `covers: suite-green`: "The whole suite passes." Check: `npm test`.
- R-ntau Bad: a hook tested only by calling its internal function (the stdin and exit-code contract is what Claude Code sees), a blocking hook with no test of the allowed path.
- R-f4hm Run the hook script as a child process with the JSON Claude Code sends on stdin, and assert its exit code, stdout and stderr: tests/hooks.test.mjs, tests/installed-copy.test.mjs, tests/handoff.test.mjs.
