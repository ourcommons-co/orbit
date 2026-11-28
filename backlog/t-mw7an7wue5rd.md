---
id: T-MW7AN7WUE5RD
title: Read nested archive subfolders in the backlog history helpers (taskHistory, batch history)
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-08
origin: { by: operator }
spec:
  inputs:
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: path, ref: tests/backlog-cli.test.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_cli.mjs, ac: [AC1] }
  effects:
    writes:
      - ops/backlog_cli.mjs
      - tests/backlog-cli.test.mjs
      - changelog.d/t-mw7an7wue5rd.md
      - backlog/t-mw7an7wue5rd.md
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    text: For a task whose closed file sits one folder down `archive/` (`archive/<sub>/<file>`), `actuals` and the batch history reader report its mint and close revisions, as they do for a task in `archive/` directly.
    covers: regression-test
    done: true
    check:
      command: node --test tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    text: The whole suite passes.
    covers: suite-green
    done: false
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1e39b-02d1-7723-864d-52de3d2200fe, usage: { input: 87908, cache_read: 3777024, output: 8374 }, context_pct: 20.9 }
---

Found while fixing the drain's reader of nested archive folders (branch `fix/drain-reads-nested-archive-2`). `readTasks`
in `ops/backlog_cli.mjs` now reads task files one folder below `archive/`. The git-history helpers beside it still
build only the two flat paths, `<dir>/archive/<file>` and `<dir>/<file>`: `taskHistory` (around line 913) and the
batch version (around line 969). So for a task a project archives one folder down, `actuals` and anything else built
on that history miss its revisions under the subfolder, and report its final points and scope as missing.

Fix: build the path set from the subfolders as well (a `git log` pathspec such as `<dir>/archive/*/<file>` with
literal pathspecs turned off for that glob, or the subfolder names read from disk), keep Orbit general (no month format
or project path), and add a regression test beside the existing `actuals` tests in tests/backlog-cli.test.mjs that
moves a closed task into `archive/<sub>/` and fails on the current code.

## Verified spec scope (2026-11-16)

The proposed implementation changes the read-only taskHistory/reportHistories path sets in ops/backlog_cli.mjs and their tests in tests/backlog-cli.test.mjs. Both currently enumerate only the live and flat archive paths; readTasks already discovers one nested archive level. Task mutation, dispatch and routing are outside this write scope. Create changelog.d/t-mw7an7wue5rd.md for the corrected report behavior.

The task file itself is included for criterion marks and closure. Any implementation that needs other writes must
update this characterization from code evidence before using the expanded scope.

## Reproduction and root-cause hypothesis

Before changing runtime code, `node --test --test-name-pattern='actuals report reads nested' tests/backlog-cli.test.mjs`
failed both new cases: a moved task had null close_commit, and a task minted in a nested archive had null mint_commit.
Hypothesis: the flat-only path arrays at ops/backlog_cli.mjs:932 and :982 omit nested blobs from both history readers.
Adding literal paths for immediate archive subdirectories should restore mint, close and final scope; the same
regressions still failing with those paths would refute this hypothesis.

## Fix and evidence

The two regression failures confirmed the hypothesis: neither reader included archive/subfolder/file paths.
Both now use taskHistoryPaths, enumerating immediate archive directories once per report while preserving literal
Git pathspecs, flat/live lookup precedence and existing first-parent lifecycle semantics. No project naming or
calendar convention is assumed. The disk enumeration deliberately follows readTasks' supported archive depth.
Tests cover live-to-nested closure, nested mint/close (also via the routing ledger's single-task reader), and absent
committed nested history remaining unknown. Sibling search in the nearby history/landing readers found no further
flat-only history path set: archiveLandings and statusLandings query entire directories already.

Agent decision (2026-11-16, yolo): Share literal history path enumeration from immediate archive directories. Why: matches readTasks and serves Git log, blob queries and batch diff lookup consistently. Alternatives: glob pathspecs (rejected: blob and batch lookups require concrete paths); duplicate enumeration in each reader (rejected: risks future divergence).

Lesson: none; the violated invariant is covered by regression tests.

## Design map
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries: "what broke when backlog task history archive paths changed"; "Prefer regression tests with committed nested archive moves when verifying task history"; "Prefer shared literal path enumeration over duplicated archive history path lists"; "Prefer reporting missing committed history as unknown over inventing task scope"
- PH4C032518F0D20DDF3E7A-S1-SIBLING_BRANCH_FALSE_REOPENING: applied: preserve first-parent lifecycle semantics in both history readers; existing sibling-branch regression remains in the test file.
- REF-03-ELIMINATE_DUPLICATED_CODE: applied: taskHistoryPaths shares concrete path construction between taskHistory and reportHistories.
- none found (testing-and-verification): "Prefer regression tests with committed nested archive moves when verifying task history"
- none found (reliability-and-operations): "Prefer reporting missing committed history as unknown over inventing task scope"

## Validation

AC1: `node --test tests/backlog-cli.test.mjs` passed, 123 tests, zero failures.
The three focused nested-archive cases pass after the fix; the two committed-history cases failed before it.
AC2 remains locally unset: repository rules delegate suite-green to final-head ci-ok. DONE is proposed closure
conditional on that CI result and merge. No local npm test run was performed.
