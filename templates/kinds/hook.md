---
kind: hook
required:
  - tag: hook-test
    text: The hook runs as Claude Code runs it, on stdin JSON, and a test covers both an input it allows and one it blocks or changes, with the exit code and message for each.
    check_hint: node --test tests/hooks.test.mjs
  - tag: suite-green
    text: The whole suite passes, the static-safety checks on the hook's shell or .mjs file included.
    check_hint: npm test
---

A Claude plugin hook or a guard (plugin/hooks/, the git hooks in .githooks/): code that runs on every session or
commit, in every repository, so a mistake reaches everything at once.

## Acceptance criteria

Good: what the hook allows, what it blocks, and what it says when it blocks.

- `covers: hook-test`: "An Edit in the installed copy is blocked with exit 2 and a message naming the dev copy; an
  Edit in a dev copy is allowed." Check: `node --test tests/installed-copy.test.mjs`.
- "A malformed hook input is allowed, never a crash that blocks every tool call." Check: the same suite.
- `covers: suite-green`: "The whole suite passes." Check: `npm test`.

Bad: a hook tested only by calling its internal function (the stdin and exit-code contract is what Claude Code
sees), a blocking hook with no test of the allowed path.

## Tests that prove it

- Run the hook script as a child process with the JSON Claude Code sends on stdin, and assert its exit code, stdout
  and stderr: tests/hooks.test.mjs, tests/installed-copy.test.mjs, tests/handoff.test.mjs.
- A shell hook gets its own case script under tests/hooks/ and passes `shellcheck -S warning`
  (tests/static-safety.test.mjs runs it on every tracked shell file).
