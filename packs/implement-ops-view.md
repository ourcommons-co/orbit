# implement-ops-view

An Ops menu row, pane, picker or view (ops/*.zsh and the ops/*.mjs modules behind them).

## Pinned

- R-2vcq (source: templates/kinds/ops-view.md) What the view shows is built by a pure function in an ops/ module, tested over fixture rows, separately from the zsh that draws it.
- R-k5ii (source: templates/kinds/ops-view.md) docs/OPS-MENU.md's section for the view describes what changed (rows, keys, lenses), and its "Behaviour the tests pin" list names the new tests.
- R-a3i5 (source: templates/kinds/ops-view.md) The whole suite passes, zsh -n on the changed zsh files included.
- R-vok3 (source: templates/kinds/ops-view.md) A view never writes to the repository: tests/ops-backlog.test.mjs ("view writes nothing") digests the fixture tree before and after.

## Guidance

- R-6r2h Good: what the operator sees and what each key does, each with a test.
- R-oh41 `covers: view-test`: "The BACKLOG view gets a sixth lens, map, after blocked; each row shows a quadrant tag, the kind, the impact and the title." Check: `node --test tests/ops-backlog.test.mjs`.
- R-fnz2 "ctrl-u in the BACKLOG view opens /unblock." Check: `grep -q 'ctrl-u' ops/backlog.zsh && zsh -n ops/backlog.zsh`.
- R-huk8 `covers: docs-updated`: "docs/OPS-MENU.md's BACKLOG section has a row for the map lens." Check: `grep -q 'Blocker map' docs/OPS-MENU.md`.
- R-v7cj `covers: suite-green`: "The whole suite passes." Check: `npm test`.
- R-za6k Bad: a criterion only a person looking at the screen can check, with no function or source pin behind it.
- R-fasv The view's content as pure functions over fixture rows (rows, header, counts), with ANSI stripped before matching: tests/ops-backlog.test.mjs (lens membership, map lens, backlog counts).
- R-y15b The zsh wiring pinned twice, as CI's Linux runner has no zsh: source-level assertions on the function body that always run, and the real function against a throwaway checkout behind `{ skip: NO_ZSH }`: tests/ops-backlog.test.mjs ("backlog row replaces dispatch"), tests/ops-tooling.test.mjs, tests/ops-ui.test.mjs.
