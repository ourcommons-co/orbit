---
id: BF-MWEN652B2DJD
title: "Keep a project's name out of a seedling task's origin when the brainstorm topic names it"
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A BRAINSTORM opened with a topic that contains a name on the generality denylist produces an idea note path, a backlog branch name and a lock reason that pass `scanText` (plugin/lib/generality.mjs): the denylisted word is left out of the slug. A topic that is nothing but such a name falls back to the date and a short id. tests/brainstorm-brief.test.mjs proves it in the test 'a topic that names a project yields a note path, branch and lock reason the scan accepts', using a probe name in a denylist passed to the scanner for the test, never a real one."
    check:
      command: "grep -q \"^test('a topic that names a project yields a note path, branch and lock reason the scan accepts'\" tests/brainstorm-brief.test.mjs && node --test tests/brainstorm-brief.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/lib/generality.mjs }
    - { kind: path, ref: ops/brainstorm_brief.mjs }
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/backlog_mint.mjs }
  outputs:
    - { kind: path, ref: ops/brainstorm_brief.mjs, ac: [AC1] }
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1] }
    - { kind: path, ref: tests/brainstorm-brief.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/brainstorm_brief.mjs, ops/brainstorm.mjs, ops/backlog_mint.mjs, tests/brainstorm-brief.test.mjs, changelog.d/bf-mwen652b2djd.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

BRAINSTORM names its idea note from the topic's slug (`notePath` in ops/brainstorm_brief.mjs, `slugOf` in
ops/backlog_mint.mjs) and its brief tells the session to mint with
`origin: { by: operator, via: seedling, note: "<the note path>", session }`. The backlog lint requires `note`
whenever `via` is `seedling` (ops/backlog_cli.mjs, `origin.note: the idea note path, required for a seedling`).

When the operator's topic names an adopting project, the note's file name contains that name, and a task file
carrying it fails tests/scan.test.mjs ("a denylisted name"), which runs on backlog-only pull requests too. Seen
2026-11-13: the session's tasks could not carry the seedling origin, and were minted with
`origin: { by: operator }` and the note's date and session in the body instead, so `actuals --origin
via:seedling` does not count them.

## Fix

Drop denylisted words when the slug is built (the scanner is hashed, so check each word with it), for the note's
file name, the backlog branch and the lock reason alike. A topic that is nothing but such a name falls back to the
date and a short id.

## Where the code is (checked at 43cd7f01, 2026-11-27)

None of the slug functions consults the denylist. `topicSlug` (ops/brainstorm_brief.mjs line 46) feeds `notePath`
(line 58); the backlog lock reason and the branch name in ops/brainstorm.mjs use `slugOf` (ops/backlog_mint.mjs).
`topicSlug` is also called by ops/aristotle_brief.mjs and ops/einstein.mjs, so a change to it reaches their note
names too: keep their existing tests passing. `scanText(text, denylist)` (plugin/lib/generality.mjs line 72)
takes the list as an argument, and tests/scan.test.mjs already calls it with a probe list.

The test belongs in tests/brainstorm-brief.test.mjs, the pure test file where `notePath` and `topicSlug` are
tested, not in tests/ops-brainstorm.test.mjs (the zsh file, slow, and written by two other open tasks). The test
passes a probe denylist to the slug functions, which therefore take one as a parameter defaulting to the real
list, and asserts `scanText` returns nothing for the note path, the branch name and the lock reason, and that a
probe-only topic yields the date and a short id. The earlier wording "passes the backlog lint" proved nothing: lint
needs only a non-empty `note`. The check greps for the named test at the start of a line, so it fails today.
Files this task creates: changelog.d/bf-mwen652b2djd.md.

## Edge cases

- A note already saved under an old name for the same topic today: found and continued, not duplicated.
- A long name found inside a longer word: the scanner already handles it; use the scanner, not a word list.
- The note's own text may still name the project: it lives outside the repository and is not scanned.

Agent decision (2026-11-13, yolo): the tasks of this session carry `origin: { by: operator }` and name the idea note by its date and session in their bodies. Why: the note's file name contains an adopting project's name, so the seedling origin's required `note` path fails the generality scan on the backlog pull request, and the repository's rule (AGENTS.md, "Keep Orbit general") outranks the brief's instruction. Alternatives: the seedling origin with the real path (rejected: it fails the scan, so the backlog pull request could not land); a made-up or altered path (rejected: untrue, and the note could not be found from it).

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.
