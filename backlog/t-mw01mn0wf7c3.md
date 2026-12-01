---
id: T-MW01MN0WF7C3
title: Check the links inside task files, resolving a task by id wherever its file lives
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
unblock: { kind: build, effort: hard }
created: 2026-11-03
origin: { by: operator }
kind: feature
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`taskPath(id, root)` in ops/backlog_cli.mjs returns the task's current path (backlog/<file> if it exists, else backlog/archive/<file>, else null). One shared link resolver, used by tests/operator-docs.test.mjs, applies existing-target precedence (a link that resolves as written is taken as written), then the legacy fallbacks: `backlog/<id>.md` and `backlog/archive/<id>.md` to whichever exists, and `../docs/...` written in a task file that later moved to archive/ as if written from backlog/; it validates anchors on the resolved target; a link to an id that exists in neither folder is reported with the file and link text."
    check:
      command: "test -f tests/backlog-links.test.mjs && node --test tests/backlog-links.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The docs link check also covers links inside backlog/*.md and backlog/archive/*.md; the links that today dangle only because their task file moved to archive/ resolve under the fallback; tests cover reopening a task that sits in archive/ (the one move left), both relative-link forms found in the archive today (`../docs/` and `../../docs/`), and a missing id. The test 'task files have valid local Markdown targets and anchors' in tests/operator-docs.test.mjs proves it."
    check:
      command: "grep -qF 'task files have valid local Markdown targets and anchors' tests/operator-docs.test.mjs && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: docs-updated
    text: "Tests that hardcode backlog/archive/ paths (tests/operator-docs.test.mjs, tests/voyager-design.test.mjs) use taskPath, and backlog/README.md says this check defines validity for CI only: a reader's Markdown renderer follows no fallback; a task file stays where it is when it closes, so a link to `backlog/<id>.md` needs no repoint on close, and only the frozen archive's own older links rely on the fallback."
    check:
      command: "grep -q 'taskPath' tests/operator-docs.test.mjs && grep -q 'no repoint' backlog/README.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: path, ref: ops/delivery_map.mjs }
    - { kind: path, ref: tests/operator-docs.test.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_cli.mjs, ac: [AC1] }
    - { kind: path, ref: tests/backlog-links.test.mjs, ac: [AC1] }
    - { kind: path, ref: tests/operator-docs.test.mjs, ac: [AC2] }
    - { kind: doc, ref: backlog/README.md, ac: [AC3] }
  effects:
    writes: [ ops/backlog_cli.mjs, tests/helpers/task-links.mjs, tests/backlog-links.test.mjs, tests/operator-docs.test.mjs, tests/voyager-design.test.mjs, backlog/README.md ]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22f94-e647-7512-be0a-a75c2e836496, usage: { input: 73014, cache_read: 970880, output: 7306 }, context_pct: 16.3 }
---

## Review note (2026-11-27, checked at 8d7d78b2)

Part of what this task was written for no longer happens. T-MW030MP5QK0K (DONE) stopped a close from moving a
task's file: a closed task stays at `backlog/<id>.md`, and the only move left is out of `archive/` when an old
task is reopened (backlog/README.md says so). So links do not break on close any more, and the title and three
criteria are corrected to match.

Already done elsewhere: `delivery-map` finds a task by id in either folder (ops/delivery_map.mjs), and the docs
link check follows a link into `archive/` one way.

What remains, and is this task:

- The link check covers README.md and docs/ only, not the task files. 36 links in 19 archive files do not resolve
  as written (28 `../docs/`, 5 `../design/`, 3 task links); all resolve under the fallback AC1 describes. None of
  the 303 links in active task files dangles today.
- There is no `taskPath`; four tests hard-code `backlog/archive/` paths.

AC1 and AC2 used to prove little: AC1 ran a file that does not exist (which Node skips silently), and AC2 grepped a
code shape. AC1 now requires the file, and AC2 a named test. AC3's README rule was reworded: the old wording told
readers to write new links at an archive path, which is wrong now that files do not move. All three fail today.

AC4 is no longer a check. It read the operator's project map, a folder outside the repository that is built on
one writing machine, and it passed wherever that folder was absent. The worker asks for the entry's retirement in
the pull request body; the map's next refresh does it. Files this task creates: tests/backlog-links.test.mjs and
tests/helpers/task-links.mjs. ops/backlog_cli.mjs is also written by EN-MWX9MM5R4XFD, T-MW30UAPFFGWB and
T-MWLNU11QVDX4: no prerequisite among them; whichever lands later merges `origin/main` first.

`ops/backlog_cli.mjs done` moves a task file into backlog/archive/. The docs link check already follows
`backlog/<id>.md` into the archive (d5dcbc81, BF-MV8SEEILENRK, which also rejected rewriting citing documents
because some carry hash-pinned evidence), but only one way, only for links in README.md and docs/, and nothing
resolves the relative `../docs/...` links written inside a task file before it moved (15 such links in
backlog/archive/ dangle today; 7 archived files already carry the corrected `../../docs/` form). Tests hardcode
archive paths and break when a task's state changes.

Socrates (2026-11-03) narrowed this task: the resolver changes what CI calls valid, not what a reader's Markdown
renderer follows, so the docs must say so and existing-target precedence must come before any fallback. It stays
useful after a no-move design (T-MW030MP5QK0K) because the historical archive keeps both forms.

## Tests that prove it

- The resolver as a pure function over a fixture tree with a task in backlog/, one in archive/, and one in
  neither, plus anchors: tests/backlog-links.test.mjs.
- tests/operator-docs.test.mjs over the real tree, including the backlog files.
- A failure mode: a link to an id that exists in neither folder is reported with the file and the link text.


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. The project-map review item AC4 is retired with the map; link validation and frozen-archive resolution remain wanted.

## Agent decisions

Agent decision (2026-12-01, yolo): Point eight citations to removed research files at their immutable pre-retirement Git revision. Why: the expanded link check exposes genuine missing targets and the citations should retain their original evidence without reviving a retired subsystem. Alternatives: restore the retired research tree (rejected: reverses the clean slate); exempt these missing targets from CI (rejected: hides broken links and weakens the missing-target contract).

Agent decision (2026-12-01, yolo): Repair the held-player test exit-status race in this pull request. Why: CI proved a process probe can report a zombie before Node records its exit code, and required CI must pass to land this task. Alternatives: rerun unchanged CI (rejected: leaves the observed ordering defect intact); weaken or skip the assertion (rejected: loses the successful-exit contract).

Agent decision (2026-12-01, yolo): Validate Voyager against the stable idea-note handoff instead of requiring retired Superpowers wording in current operator docs. Why: the adaptive Seedling change on main removed that prose while retaining the interface the design reuses. Alternatives: restore the old operator-doc wording (rejected: contradicts the new intake behavior); rerun unchanged CI (rejected: the prose mismatch is deterministic).
