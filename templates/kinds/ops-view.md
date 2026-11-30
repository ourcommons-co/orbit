---
kind: ops-view
required:
  - tag: view-test
    text: What the view shows is built by a pure function in an ops/ module, tested over fixture rows, separately from the zsh that draws it.
    check_hint: node --test tests/ops-backlog.test.mjs
  - tag: docs-updated
    text: docs/OPS-MENU.md's section for the view describes what changed (rows, keys, lenses), and its "Behaviour the tests pin" list names the new tests.
    check_hint: grep -q '<the new key or lens>' docs/OPS-MENU.md
  - tag: suite-green
    text: The whole suite passes, zsh -n on the changed zsh files included.
    check_hint: npm test
---

An Ops menu row, pane, picker or view (ops/*.zsh and the ops/*.mjs modules behind them).

## Acceptance criteria

Good: what the operator sees and what each key does, each with a test.

- `covers: view-test`: "The BACKLOG view gets a sixth lens, map, after blocked; each row shows a quadrant tag, the
  kind, the impact and the title." Check: `node --test tests/ops-backlog.test.mjs`.
- "ctrl-u in the BACKLOG view opens /unblock." Check: `grep -q 'ctrl-u' ops/backlog.zsh && zsh -n ops/backlog.zsh`.
- `covers: docs-updated`: "docs/OPS-MENU.md's BACKLOG section has a row for the map lens." Check:
  `grep -q 'Blocker map' docs/OPS-MENU.md`.
- `covers: suite-green`: "The whole suite passes." Check: `npm test`.

Bad: a criterion only a person looking at the screen can check, with no function or source pin behind it.

## Tests that prove it

- The view's content as pure functions over fixture rows (rows, header, counts), with ANSI stripped before matching:
  tests/ops-backlog.test.mjs (lens membership, map lens, backlog counts).
- The zsh wiring pinned twice: CI's Ubuntu shards install zsh, as does the pull request pre-screen, but the
  pre-screen may not run that test file. Keep source-level assertions on the function body beside the real
  function against a throwaway checkout behind `{ skip: NO_ZSH }` for machines without zsh:
  tests/ops-backlog.test.mjs ("backlog row replaces dispatch"), tests/ops-tooling.test.mjs, tests/ops-ui.test.mjs.
- A view never writes to the repository: tests/ops-backlog.test.mjs ("view writes nothing") digests the fixture tree
  before and after.
