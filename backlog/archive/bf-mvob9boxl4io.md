---
id: BF-MVOB9BOXL4IO
title: Validate blocked reasons after backlog status edits
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Leaving BLOCKED when blocked_reason is a folded YAML scalar either clears the parsed reason to null or safely refuses before publication. A named real-CLI regression fails against the parent and passes after the fix."
    check:
      command: node --test tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Replacing a folded blocked reason with --reason either stores exactly the requested reason or refuses with an actionable error and unchanged bytes/path; rejected closes create no archive file, while ordinary one-line reasons still work."
    check:
      command: node --test tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1750c-1e8f-71b3-87e3-7df67682e929, usage: { input: 78028, cache_read: 2017664, output: 10631 } }
---

Found during BF-MVNRPXNETG3M's review, in `setStatusUnlocked` in ops/backlog_cli.mjs.
The one-line blocked_reason replacement leaves a folded scalar's continuation behind. A valid task with
`status: BLOCKED` and `blocked_reason: >-\n  Waiting on input` closes successfully, but its archived
front matter parses with `blocked_reason: "null Waiting on input"` instead of null. This is pre-existing
on 904cab2a9981f22ffd23043735d7e8ae5ff7a777 and distinct from validating the requested status itself.
Confirmed by creating a task, writing that folded reason, calling `setStatus(b, id, 'DONE')`, and
reparsing the returned archive path: reported status DONE, stored blocked reason `null Waiting on input`.

Use `project(t)` and the real CLI in tests/backlog-cli.test.mjs. Cover leaving BLOCKED for TODO and DONE,
plus replacing the reason while remaining BLOCKED. Validate the intended reason alongside the status
before publication, or safely refuse unsupported layouts; preserve unrelated fields and body. No
whole-file serializer is required. Keep this change separate from the `type` writer defect.

Follow the bugfix template workflow: reproduce on the parent before fixing, record the hypothesis and
confirming/refuting evidence, consult the routed design map, and make the smallest supported change.

## Tests that prove it

- A named folded-reason regression through the real CLI fails before the fix and passes after it.
- A refusal case verifies nonzero exit, actionable error, exact original bytes/path, and no archive file.
- Existing ordinary blocked reasons and close actuals, followed by the full backlog CLI test file.

No dependency is needed: the blocked_reason edit is independently reproducible. Points: 1.

## Investigation

Before any production edit, on parent b233ed1792edd5d964af08af8a0c72ad889707e7,
`node --test --test-name-pattern='folded blocked reasons' tests/backlog-cli.test.mjs`
exited 1. The named real-CLI regression's TODO and DONE cases returned exit 0 instead of refusing;
DONE reported a new archive path. Replacing the folded reason while remaining BLOCKED already
refused invalid YAML, but its generic block-mapping advice did not explain how to repair the scalar.

Root-cause hypothesis: `setStatusUnlocked` replaces only the `blocked_reason:` header at parent
ops/backlog_cli.mjs:692,695-696 and leaves the folded scalar's indented continuation. Clearing the
header to `null` still parses as a string, while the guard at parent line 715 checks only status.
A parsed `null Waiting on input` after the header replacement confirms this; parsed null or a
pre-publication refusal on the parent would refute it. The real-CLI successes and the source trace
support the hypothesis. Check the proposed parsed reason alongside status before any disk write.

Confirmed with `parseTask` on the original folded scalar and the exact header-only edit:
the original reason is `Waiting on input`, while the edited reason is `null Waiting on input`.
The new guard compares the proposed parsed reason with the requested value (or the retained reason
when staying BLOCKED without --reason), normalizing an absent reason to null for legacy tasks.
It runs before creating directories, writing, or archiving; refusal advice now names the single-line
status and blocked_reason fields to repair by hand. The six targeted regression/ordinary-reason/
close-actuals tests pass after the fix. Unrelated fields, comments and body remain intact.

Agent decision (2026-10-26, yolo): refuse unsupported blocked-reason edits after validating the proposed parsed value. Why: this extends the existing status guard without rewriting user layout. Alternatives: serialize all front matter (rejected: loses comments and formatting); remove folded continuation lines with a new writer (rejected: adds parsing complexity unnecessary for the accepted safe-refusal contract).

## Design map

Consulted after recording the hypothesis and before the fix. Routing: kind bugfix requires
testing-and-verification, code-design-and-refactoring, reliability-and-operations; no routing
overrides or explicit domain tags apply.

Project query: `backlog_cli.mjs status blocked_reason front matter validate before writing`.
No fitting rows found; no gets or rephrased queries. Returned codes were not applicable:
- PH7D31DCFA852B20020C45-S1-BACKLOG_LINT_CHECK and PHC00F1F1050F4B9C68674-S1-BACKLOG_ONLY_CHANGE_RUNS_BACKLOG_LINT: backlog-only rules; this changes production code.
- PHAC1456BD1BA863CB815E-S1-BATEST_MISSING_USE_NPM_TEST: no brief references ops/batest.
- PH564677042B5392A45E80-S3-TASK_STARTABLE_TODO_DEPS_DONE: no readiness display is being changed.
- PHE681BFD1EECDAC43E9E2-S1-GATE_MEMORY_TOPICS_AT_INBOX_ADD: no memory topic is being published.

One expected-directive search per required design domain:
- testing-and-verification: `Test file edits through the real CLI and assert refusal preserves original bytes and paths`.
- code-design-and-refactoring: `Validate parsed output against requested state before publishing line-preserving edits`.
- reliability-and-operations: `Fail closed before writing or moving a file when an edit would corrupt stored state`.

All three searches returned existing corpus validation errors (`RFC directive for PROCEDURE must
not have a label`), so no design rows were available. No map edits, validation bypass or query rephrasing.

## Found work

No new task. Sibling search covered setType, setKind, setDone and setRoute: each already validates
proposed parsed state. The separate type-writer defect is fixed by archived BF-MVOB4CL1FNYB in this
parent; this change does not touch it. Existing actuals equality validation remains unchanged.

Lesson: none. The violated invariant is captured by the regression and guard.

## Verification and proposed closure

AC1 and AC2: `node --test tests/backlog-cli.test.mjs` exited 0 (100 tests), including ordinary
blocked reasons and close actuals. The other four files selected by `bin/orbit test affected`
also passed (79 tests): backlog-lint, operator-docs, review-inventory and static-safety.
Independent read-only review found no issues; empty --reason semantics and the broader type writer
remain unchanged. AC3 stays locally unset: the final PR head's required ci-ok run provides suite
evidence in the PR body. This task's closure is proposed until that CI passes and the PR merges.
