---
id: BF-MVNRPXNETG3M
title: Refuse unsafe backlog status edits to flow-mapping front matter
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With valid task front matter serialized as a JSON flow mapping, status and done either perform a valid status update or refuse with a clear error before writing or archiving. They never return success while leaving unparseable front matter. A named case 'status preserves flow-mapping front matter or refuses before writing' in tests/backlog-cli.test.mjs fails against the parent and passes after the fix."
    check:
      command: "grep -q 'status preserves flow-mapping front matter or refuses before writing' tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "An unsupported front-matter edit leaves the original task bytes and path unchanged, creates no archive, and exits nonzero with an actionable error; ordinary block-mapping TODO, BLOCKED, DONE and WONTFIX transitions and close actuals remain working."
    check:
      command: "grep -q 'unsafe status edits leave task bytes and paths unchanged' tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a174d5-8f6e-7681-bf8a-3ae5d7c192ac, usage: { input: 96383, cache_read: 3746432, output: 19147 } }
---

Found while building the closed-task readiness regression for T-MVMA2B445FR0, on parent
e9683c4bae6356b555ea8426c61893bcdd977265. A fixture serialized its valid front matter with
`JSON.stringify(fm)`, as other read-only fixtures in tests/backlog-cli.test.mjs already do. After
`done <id> --json` or `status <id> WONTFIX --json`, the CLI returned success and moved the file to
backlog/archive, but `parseTask(...).fm` was null. This is independent of the readiness guard.

Reproduce using project(t), create a runnable bugfix task, rewrite its front matter as
`---\n${JSON.stringify(fm)}\n---\n`, and invoke each close command through p.cli. Assert that the
result is either a successful parseable update or a safe refusal preserving the exact original file.
The first readiness fixture attempt on 2026-10-25 failed reading the archived fm.status because fm
was null; the assigned regression was corrected to use the normal block-mapping format.

Root-cause hypothesis: ops/backlog_cli.mjs:setStatusUnlocked edits top-level keys with line regexes.
For a flow mapping, `put('status', ...)` appends a block key after the closed flow mapping. The output
parse guard only runs when actuals are supplied, so ordinary closes can publish malformed YAML.
Confirm this with the regression before implementing; a safe refusal or valid output would refute it.

Keep the fix local to status/done and validate the intended status before publication. It is acceptable
to refuse layouts the existing line-preserving writer cannot edit safely; a whole-file serializer is
not required. Inspect other line-editing callers for siblings and record separate found work as needed.

## Tests that prove it

- Add the two named tests beside the existing status/archive tests in tests/backlog-cli.test.mjs,
  using project(t) and the real CLI. Cover DONE and WONTFIX without actuals, checking both exit and disk state.
- For an unsupported edit, assert refusal, unchanged bytes, unchanged path and no archive file.
- Run the named regression against the parent before the fix, then the full backlog CLI test file.

Related task: T-MVMA2B445FR0 records the discovery; no dependency is needed because this edit-safety
defect is independent of closed-task readiness. Points: 2. No template changes.

## Investigation

Before the fix, `node --test --test-name-pattern='status preserves flow-mapping|unsafe status edits' tests/backlog-cli.test.mjs`
exited 1 on branch parent 904cab2a9981f22ffd23043735d7e8ae5ff7a777. The same regression file also exited 1
against a temporary `git archive` snapshot of discovery parent e9683c4bae6356b555ea8426c61893bcdd977265.
Both close commands returned exit 0 and an archive path, but the archived flow mapping had null front matter
with a YAML parse error. All six subcases failed as expected. The temporary snapshot was removed afterward.

Confirmed hypothesis: `setStatusUnlocked` in ops/backlog_cli.mjs (parent lines 689–694) appends `status:`
after a top-level JSON flow mapping because the line regex cannot find that mapping's status key.
The output check at parent line 717 is conditional on actuals, so closes without actuals publish invalid YAML.
A safe refusal or a valid requested status would refute this hypothesis; neither occurred. A folded status
also returns success after changing `status: >-` to `status: DONE` while retaining the indented `TODO` line:
that output parses with the wrong status, so parseability alone is insufficient.

## Resolution

The status writer now always parses its proposed output and checks that the parsed status equals the
requested value. Validation runs before creating the archive directory, writing, or moving the task;
the existing actuals equality check still applies. Unsupported layouts give an actionable error to
rewrite the front matter as a block mapping by hand and retry. Both named regressions pass after the fix,
including flow-mapped and folded-status DONE/WONTFIX closes without actuals.

Agent decision (2026-10-26, yolo): reject unsupported status layouts after parsing the proposed output. Why: it keeps the line-preserving writer and prevents publication of invalid YAML or an unintended status. Alternatives: serialize every task field (rejected: unnecessarily rewrites comments and layout); detect only a leading flow-mapping brace (rejected: misses folded scalars that remain parseable with an incorrect status).

## Design map

Project query: `backlog_cli.mjs status front matter line edits validation before writing`.
The MCP project lookup had no configured project map, so the same query ran through this worktree's
`bin/orbit design-map search --map project`. Read PHF4EA043533E69274FBA3-S1-KIND_RETROFIT_VALIDATES_BEFORE_WRITE
from the configured project map: applied its validate-before-write convention in `setStatusUnlocked`.
Its kind-specific closed-task restriction is not applicable to status changes.

Required bugfix domains, with one expected-directive query each:
- testing-and-verification: `Test malformed file edits through the real CLI and assert refusal preserves original bytes and paths`.
- code-design-and-refactoring: `Validate parsed output against the requested state before publishing line-preserving edits`.
- reliability-and-operations: `Fail closed before writing or moving a file when an edit cannot preserve valid state`.

All three design searches returned map validation errors (`RFC directive for PROCEDURE must not have a label`),
so no design rows were available to apply. No query rephrasing, map edits, or validation bypass.

## Found work

BF-MVOB4CL1FNYB — Validate backlog type edits before reporting success. `setType` reports EN while a
JSON flow-mapped task still stores BF; the sibling is separately scoped and minted in this branch.
The other line-editing callers (`setKind`, `setDone`, `setRoute`) already validate parsed proposed state.

BF-MVOB9BOXL4IO — Validate blocked reasons after backlog status edits. Review found that clearing a
folded blocked_reason leaves its continuation behind and stores `null Waiting on input` as a string.
Confirmed independently and scoped separately from validation of the requested status.

Read-only review found no blocking issues. Publication failures between write and rename were also
considered; that existing filesystem behavior is unchanged by this fix.

Lesson: none. The violated invariant is captured by the regression tests and output guard.
