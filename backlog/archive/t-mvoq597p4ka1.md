---
id: T-MVOQ597P4KA1
title: Allow Ops module imports from Node stdin entry points
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    text: Importing ops/stranded_tasks.mjs or ops/for_you.mjs from node --input-type=module - succeeds in an isolated working directory with no file named '-' and performs no CLI scan. A dedicated regression fails before the fix and passes after it; real file entry points retain CLI behavior.
    covers: regression-test
    check:
      command: test -f tests/ops-stdin-import.test.mjs && node --test tests/ops-stdin-import.test.mjs tests/ops-backlog.test.mjs
      expected_exit: 0
  - id: AC2
    text: The final PR head's required ci-ok check passes; record its run ID, head SHA and result in the PR body and leave local suite-green unset until evidence exists.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a176a0-346b-7d70-b7fc-aa24bd0118c1, usage: { input: 95582, cache_read: 1934464, output: 11050 } }
---

Found while inspecting EN-MVOFH45QHRNO's pure preview in a Node stdin script.
Running `node --input-type=module -` with `import './ops/for_you.mjs'` throws
ENOENT for a file named `-` before the script runs. The import chain reaches
`ops/stranded_tasks.mjs:271`, whose executable-entry guard unconditionally calls
`realpathSync(process.argv[1])`. Node uses `-` for an explicit stdin entry point.
The same import without the explicit `-` works. This predates the preview change.

Hypothesis: the module's CLI guard assumes every truthy argv[1] is a real file.
Confirm with a spawned stdin import in a temporary directory and compare against
ordinary file invocation. Fix the entry-point detection without changing the scan
or CLI behavior; inspect nearby guards for the same pattern and record siblings.

Tests that prove it: create `tests/ops-stdin-import.test.mjs`, spawning the actual
Node stdin entry point against isolated fixtures and asserting successful import
without scanner output or project writes. Test both direct stranded_tasks import
and the for_you import chain, plus real CLI invocation. Include a nonexistent
entry-path case if the revised guard accepts arbitrary argv[1]. Run the focused
regression against the pre-fix code first and retain its observed failure.

Agent decision (2026-10-26, yolo): mint this import-guard defect separately. Why: it is existing shared CLI entry-point behavior outside the FOR YOU layout scope. Alternatives: repair it in the preview change (rejected: expands shared CLI scope); leave it untracked (rejected: a concrete stdin-import reproduction is available).

## Investigation

Before changing production code, ran `node --test tests/ops-stdin-import.test.mjs`
against parent `ffdcaec4c6027a3effeaa4f253a8c5cc165a9062`: exit 1, 14 tests,
10 passed and 4 failed. Both explicit-stdin imports and both nonexistent-entry
imports failed with `ENOENT: no such file or directory, lstat '<fixture>/-'`
(or `<fixture>/missing-entry.mjs`) at `ops/stranded_tasks.mjs:271:59`.
Implicit stdin, file importers, real file/symlink CLI invocation and CLI errors passed.

Root-cause hypothesis, stated before the fix: import-time CLI detection assumes
every truthy `process.argv[1]` names an existing filesystem entry. The stack trace
confirms the first failing lookup; a guard that treats failed path resolution as
not-the-entry-point should allow imports while retaining realpath-based symlink
CLI dispatch. Continuing failure at this lookup would refute that correction.
The FOR YOU path also passes through `backlog_view.mjs:720`, with the same guard.

Agent decision (2026-10-26, yolo): use the existing chain_watch safe-realpath guard pattern in stranded_tasks and backlog_view. Why: both guard lookups lie on the required import path, and retaining realpath preserves symlink CLI behavior. Alternatives: replace realpath with lexical resolve (rejected: changes symlink invocation); convert every Ops guard now (rejected: expands scope beyond the requested imports).

## Fix and follow-up

Both import-path guards now catch failed entry-path resolution and return false,
matching `chain_watch.mjs`. CLI parsing, scanning, output and writes are unchanged.
The regression checks explicit and implicit stdin, nonexistent entry paths, file
importers, file/symlink CLI dispatch, CLI failure reporting and untouched fixtures.
After the fix, AC1's exact check (`test -f tests/ops-stdin-import.test.mjs &&
node --test tests/ops-stdin-import.test.mjs tests/ops-backlog.test.mjs`) exited 0:
75 tests passed, including all 14 dedicated regression cases. This confirms that
entry detection caused the imports to fail and that failed lookups can safely
mean non-entry without altering CLI execution. Independent code review found no
defects. Suite-green remains pending the final PR head's required ci-ok run.

Found work: BF-MVOSZGSRXBK4 — Make remaining Ops executable guards safe for stdin imports.
Its body records the 12 unsafe guards outside this task's required import chain.

## Design map

Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations

Queries (project first, then one per routed domain; hybrid and rerank, session recorded):
- Project: "Why was realpath-based CLI entry detection chosen for stranded_tasks and backlog_view, and what broke when Ops modules were imported?"
- testing-and-verification: "Prefer subprocess regression tests using the actual Node stdin entry point when module import behavior differs from file invocation."
- code-design-and-refactoring: "Prefer a minimal import-safe CLI guard that preserves symlink invocation over broad entry-point refactoring when fixing a stdin import failure."
- reliability-and-operations: "Treat missing or non-file process entry paths as not a CLI invocation so importing a module never starts scans or writes project state."
- PH7953911B8A030BE3EA4E-S1-BACKLOG_CLI_CREATE_AND_CLOSE: applied: create the follow-up and close this task through backlog_cli.
- WELC-02-TESTS_DETECT_CHANGE: applied: tests/ops-stdin-import.test.mjs preserves file/symlink CLI behavior around the failing imports.
- SEAG-09-CONSISTENCY_AIDS_TOOLING: applied: both guards follow chain_watch's local safe-realpath pattern.
- CLAG-02-ERRORS_TO_STDERR_NONZERO_EXIT: applied: regression asserts CLI errors retain stderr, nonzero exit and no success output/count write.

Lesson: none; the violated import invariant is captured by the regression tests.
