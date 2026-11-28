# implement-docs

A change to what the docs say, with no change to what the code does.

## Pinned

- R-t64y (source: templates/kinds/docs.md) Every command, path, key and file the changed docs name exists and works as written.
- R-awx0 (source: templates/kinds/docs.md) The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
- R-0rns (source: templates/kinds/docs.md) A doc that names a proposed interface marks it **proposed**; the docs-accurate criterion checks current claims, and checks that each proposed one is marked so.
- R-fve8 (source: templates/kinds/docs.md) When minting a criterion whose check only greps for a heading (for example `grep -q '^## Findings'`), mark it as a review item in the criterion text. Say explicitly that the substance is reviewed in the pull request, not proven by the check: a match establishes only that the heading exists. For an example research note, `findings.md`:

## Guidance

- R-rfvp Good: the claim the docs now make, and a check that it is there and true.
- R-pmxo `covers: docs-accurate`: "docs/OPS-MENU.md's BACKLOG section says ctrl-u opens `/unblock`, and ops/backlog.zsh binds ctrl-u." Check: `grep -q '/unblock' docs/OPS-MENU.md && grep -q 'ctrl-u' ops/backlog.zsh`.
- R-yh9q `covers: suite-green`: "The whole suite passes." Check: `npm test`.
- R-9hhn Bad: "The docs are clearer" (no check), a doc naming a project, person or home folder (tests/scan.test.mjs fails on it; Orbit stays general).
- R-cjqv Good: "Review item: findings.md has a Findings section; its substance is reviewed in the pull request, not proven by the check." Check: `grep -q '^## Findings' findings.md`.
- R-lq27 Bad: "findings.md contains complete, correct findings." Check: `grep -q '^## Findings' findings.md`. This check passes even if the section is empty or wrong.
- R-wnyq A grep for the claim, paired with a grep or test of the code it describes, so the two cannot drift apart.
- R-1o44 tests/operator-docs.test.mjs and tests/operator-help.test.mjs pin the operator-facing docs and help; extend them when a doc is something the operator reads to run Orbit.
