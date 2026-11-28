---
id: BF-MVRUA1UY3XNE
title: backlog lint rejects an expected_exit that is not an integer from 0 to 255
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`backlog lint` fails on a task whose criterion's check has expected_exit \"zero\", -1, 1.5 or 256, naming the task and the criterion, and passes with 0, 1, 255 or no expected_exit (absent means 0); a test named 'lint rejects an expected_exit that is not an integer from 0 to 255' in tests/backlog-lint.test.mjs covers each value."
    check:
      command: "grep -q 'expected_exit that is not an integer' tests/backlog-lint.test.mjs && node --test tests/backlog-lint.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes, `orbit backlog lint` over this repository's backlog included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a185ab-81ae-7cc0-9954-f7a27ea31ced, usage: { input: 58535, cache_read: 779136, output: 6974 } }
---

An acceptance check's `expected_exit` of `"zero"`, `-1` or `1.5` passes `backlog lint`: lint checks that a check is
`{ command, expected_exit?, timeout_s? }` but never reads the value (ops/backlog_cli.mjs, the acceptance_criteria
block of lint). Ops REFRESH compares each check's exit with `expected_exit ?? 0` (ops/backlog_refresh.mjs), which
can never equal such a value, so the task cannot be closed by REFRESH; a unit agent told to "expect its
`expected_exit`" cannot either. ops/readiness.mjs already reports `exit_invalid` at dispatch
(docs/research/task-dispatch-readiness.md, row 6 of its table), which left whether lint should also reject it as the
operator's call.

Lint stays lenient for drafts (a task with no criteria lints clean so MINT can write one), but MINT always writes
`expected_exit: 0`, so rejecting a malformed value costs drafts nothing. Before landing, run lint over the
repository's open and archived tasks and fix or report any task the new rule rejects. Take the validity rule from
ops/readiness.mjs's `exit_invalid` (or move it where both import it) so lint and readiness cannot drift.

Found in program 2026-10-08-1 (log line 120), from docs/research/task-dispatch-readiness.md's readiness follow-ups.

Operator decision (2026-10-28): mint: lint rejects an expected_exit that is not an integer from 0 to 255, catching
it when the task is written rather than when REFRESH cannot close it.

## Tests that prove it

- tests/backlog-lint.test.mjs: 'lint rejects an expected_exit that is not an integer from 0 to 255', a table over
  "zero", -1, 1.5 and 256 (each fails, naming task and criterion) and 0, 1, 255 and absent (each passes), run once
  against the parent commit to show the failing values passed before.

## Investigation

Reproduced before changing production code at parent `e90189044d63937c980279479a1041ca99ec434f` with
`node --test --test-name-pattern 'lint rejects an expected_exit that is not an integer from 0 to 255' tests/backlog-lint.test.mjs`.
The command exited 1: all six invalid cases (`"zero"`, -1, 1.5, 256, null and true) unexpectedly returned lint
exit 0 and `{ "ok": true, "data": [] }`; 0, 1, 255 and absent passed as expected.

Root-cause hypothesis (before the fix): `ops/backlog_cli.mjs:387` validates only the check object and command
type, omitting the value rule already enforced by `ops/readiness.mjs:30-31`. REFRESH compares directly with
`expected_exit ?? 0` at `ops/backlog_refresh.mjs:202`, so invalid values reach execution. Sharing readiness's
existing predicate with lint should reject precisely the invalid cases while preserving absent exits and drafts.
Confirmation: the same regression table fails before and passes after, readiness tests remain green, and lint
reports each task and criterion. Refutation: any invalid case remains accepted or a valid/absent exit is rejected.

Confirmed: extracting `hasValidExpectedExit` from readiness and calling it from lint makes every table case pass;
all 21 readiness tests pass. Lint now names the task and criterion and rejects malformed declarations before
optional check execution. The new archive and empty-draft tests pass too. The repository audit with
`./bin/orbit backlog lint` passed all 629 pre-existing open and archived task files; no task corrections were needed.

Agent decision (2026-10-29, yolo): export readiness's optional-exit predicate for lint to reuse. Why: both enforce the same field contract and lint already imports readiness. Alternatives: duplicate the range predicate in lint (rejected: the two validators could drift); call the entire readiness verdict from lint (rejected: readiness rejects unfinished drafts that must lint clean).

## Found work

BF-MVSZAR3IB9RF: Acceptance evidence rejects malformed expected_exit instead of defaulting to zero.
`auditTask` independently coerces non-integers to zero and accepted a reproduced `expected_exit: 'zero'` check.
Minted separately in this branch; no evidence-auditor behavior changes are part of this fix.

Lesson: none. The violated invariant is captured by the regression tests.
