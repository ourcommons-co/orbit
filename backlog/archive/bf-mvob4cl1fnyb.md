---
id: BF-MVOB4CL1FNYB
title: Validate backlog type edits before reporting success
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
    text: "For a valid task serialized as a JSON flow mapping, type <id> EN either stores the requested type with all other fields preserved or refuses without changing the file. A named real-CLI regression fails against the parent and passes after the fix."
    check:
      command: node --test tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Unsupported type edits exit nonzero with an actionable error and preserve exact bytes and path; ordinary block-mapping type updates work for open and archived tasks without changing their ids."
    check:
      command: node --test tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a174f0-8f19-7d82-bea2-0fdb195d1817, usage: { input: 86092, cache_read: 2204288, output: 12296 } }
---

Found during BF-MVNRPXNETG3M's sibling audit on 904cab2a9981f22ffd23043735d7e8ae5ff7a777.
`setType` in ops/backlog_cli.mjs edits by line but never validates its output. For a task created with
`type: BF`, rewrite the parsed front matter as `---\n${JSON.stringify(fm)}\n---\n`, then call
`setType(b, id, 'EN')`: it returns `type: EN`, but reparsing the stored file still gives `type: BF`.
The flow mapping has neither a `^type:` nor a `^title:` line, so both regex edits miss without error.

Reproduce through `project(t)` and `p.cli(['type', id, 'EN', '--json'])` beside the existing type tests
in tests/backlog-cli.test.mjs. Assert the CLI outcome against disk state, not only its reported type.
Also cover a multiline type scalar that a one-line replacement could turn into a different valid value.
Use the bugfix workflow: run the named regression against the parent before implementation, record
the confirming or refuting evidence, consult the routed design map, then keep the fix local to setType.
Validate that the requested type and unchanged fields survived before writing; refusal is acceptable
for unsupported layouts, and a whole-file serializer is unnecessary. Do not change kind templates.

## Tests that prove it

- A named JSON flow-mapping test through the real CLI fails before the fix and passes after it.
- A refusal test checks nonzero exit, actionable error, unchanged original bytes and path, and no archive move.
- Existing open and archived block-mapping type edits, followed by the full backlog CLI test file.

No dependency on BF-MVNRPXNETG3M: the type writer is separate from status/done. Points: 2.

## Investigation

Parent: `5aeeb6ce4eca305a32777188c893a1749ee7dcce`. Before changing production code:
`node --test --test-name-pattern='type CLI validates a JSON flow-mapping|unsafe type edits|type CLI preserves other fields' tests/backlog-cli.test.mjs`
exited 1. The named JSON regression observed success reporting EN with BF still on disk;
both open and archived folded-type and nested-flow cases wrongly returned exit 0. All four
ordinary block-mapping cases passed. An initial quoted-title fixture was invalid YAML and
was replaced with a valid nested flow mapping before this confirming run.

Root-cause hypothesis (before implementation): `setType` at `ops/backlog_cli.mjs:736-738`
assumes line replacement implements a top-level field edit, then writes and reports the
requested code without parsing the result. Flow mappings can miss both regexes, folded
scalars retain continuation text, and a nested flow key can match instead of the task key.
Reparsing the proposed output and comparing it to the original front matter with only
`type` changed should reject all three before writing. A regression that already passed,
or valid input being changed elsewhere, would refute this hypothesis; the real-CLI failures
and the direct write after replacement confirm it.

Agent decision (2026-10-26, yolo): Refuse layouts whose proposed line edit does not preserve the full parsed front matter except for the requested type. Why: retains the existing layout-preserving writer with a small pre-write check. Alternatives: serialize the whole document (rejected: unnecessary layout churn); check only the requested type (rejected: misses collateral changes to nested fields).

## Design map

Consulted after the hypothesis and before the fix. No study exposure or routing overrides.
Required domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations.
Project query: `backlog_cli front matter edits preserve fields validate before writing`.
The MCP connection has no project map configured; the same query through `orbit design-map search --map project`
returned relevant history. Read PHA93E2460DBAAD1FEF9E4-S1-ROUTE_EDIT_REFUSES_UNSAFE_LAYOUT:
applied in `setType` by validating the complete proposed header before writing.

One expected-directive query per required domain:
- testing-and-verification: `Reproduce mutation bugs through the real CLI and assert persisted state and unchanged bytes on refusal`.
- code-design-and-refactoring: `Validate the complete parsed result of a local edit before writing while preserving unrelated fields`.
- reliability-and-operations: `Reject unsafe edits before writing and return actionable errors without changing stored state`.

All three design searches were unavailable: 32 existing corpus validation errors,
`RFC directive for PROCEDURE must not have a label`, already tracked by T-MVM8EKSDADNQ.
No design entries retrieved, queries rephrased, map edits, or validation bypass.

## Fix and validation

`setType` now parses its proposed output and compares the complete header with
`{ ...original, type: requested }` before calling `writeTask`. A mismatch refuses with
instructions to use a block mapping and single-line type field. The existing surgical
edit and lock remain; no kind templates changed. The same focused regression command
now exits 0 (11 tests), confirming the hypothesis. Independent read-only review found
no issues; final suite-green remains conditional on CI.

AC1 and AC2: `node --test tests/backlog-cli.test.mjs` passed all 95 tests.
The other affected files (`backlog-lint`, `operator-docs`, `review-inventory`,
`static-safety`) passed all 79 tests. The proposed PR's design-map format check passed;
full map resolution was unavailable because of the known corpus validation error above.
AC3 remains locally unmarked: the final PR head's required `ci-ok` supplies suite-green
evidence. Closure is proposed conditional on that check and merge.

## Found work

Audited every `writeTask` caller in `ops/backlog_cli.mjs`. `setKind`, `setDone`, and
`setRoute` already compare parsed proposed fields; `create` serializes a new document.
The partial status validation is existing work BF-MVOB9BOXL4IO — Validate blocked reasons
after backlog status edits — whose scope includes preserving unrelated fields and body.
The design-map corpus error is already tracked by T-MVM8EKSDADNQ. No duplicate tasks minted.

Lesson: none. The violated invariant is covered by the new tests and pre-write guard.
