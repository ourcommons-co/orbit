---
kind: docs
required:
  - tag: docs-accurate
    text: Every command, path, key and file the changed docs name exists and works as written.
    check_hint: test -f <path> && grep -q '<the claim>' docs/<FILE>.md
  - tag: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check_hint: npm test
---

A change to what the docs say, with no change to what the code does.

## Acceptance criteria

A doc that names a proposed interface marks it **proposed**; the docs-accurate criterion checks current claims,
and checks that each proposed one is marked so.

Good: the claim the docs now make, and a check that it is there and true.

- `covers: docs-accurate`: "docs/OPS-MENU.md's BACKLOG section says ctrl-u opens `/unblock`, and ops/backlog.zsh binds
  ctrl-u." Check: `grep -q '/unblock' docs/OPS-MENU.md && grep -q 'ctrl-u' ops/backlog.zsh`.
- `covers: suite-green`: "The whole suite passes." Check: `npm test`.

Bad: "The docs are clearer" (no check), a doc naming a project, person or home folder (tests/scan.test.mjs fails on
it; Orbit stays general).

When minting a criterion whose check only greps for a heading (for example `grep -q '^## Findings'`), mark it as a
review item in the criterion text. Say explicitly that the substance is reviewed in the pull request, not proven
by the check: a match establishes only that the heading exists. For an example research note, `findings.md`:

- Good: "Review item: findings.md has a Findings section; its substance is reviewed in the pull request, not
  proven by the check." Check: `grep -q '^## Findings' findings.md`.
- Bad: "findings.md contains complete, correct findings." Check: `grep -q '^## Findings' findings.md`. This check
  passes even if the section is empty or wrong.

## Tests that prove it

- A grep for the claim, paired with a grep or test of the code it describes, so the two cannot drift apart.
- tests/operator-docs.test.mjs and tests/operator-help.test.mjs pin the operator-facing docs and help; extend them
  when a doc is something the operator reads to run Orbit.
