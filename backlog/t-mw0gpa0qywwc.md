---
id: T-MW0GPA0QYWWC
title: "no-clock-coordination: recognize a timestamp difference under a literal as an elapsed ceiling"
status: DONE
owner: agent
stream: implement
kind: feature
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-03
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`elapsedCeiling` in tests/no-clock-coordination.test.mjs recognizes a difference of two recorded wall-clock timestamps under a literal, such as `trace[4].at - trace[3].at < 2900` and `publications[1].at - publications[0].at <= 5000`, as an upper bound on a real elapsed time, and still accepts a lower bound (`>= 2900`), a difference against a controlled value, and a `clock-allow:` line; a named test case covers each shape."
    check:
      command: node --test tests/no-clock-coordination.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "The header comment of tests/no-clock-coordination.test.mjs and the F2 row of docs/research/test-reliability.md list the timestamp-difference shape among the recognized ceilings."
    check:
      command: grep -q 'timestamp' tests/no-clock-coordination.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1a107-f9b4-7f42-9fc7-09d0524e3d75, usage: { input: 49767, cache_read: 216832, output: 2833 } }
---

Found while fixing BF-MVSUJ8QNOGZA. The worktree picker refresh test asserted `trace[4].at - trace[3].at < 2900`:
an upper bound on a real elapsed time between two producer trace events, the shape R4 of
docs/research/test-reliability.md forbids, and it flaked at load averages above 38. The static rule in
tests/no-clock-coordination.test.mjs did not refuse it, because its recognizer is lexical and knows `Date.now() -`,
`performance.now() -`, `.duration_ms`, `.elapsed` and the PTY aliases, not a difference of two recorded `.at`
timestamps.

Extend the recognizer with the timestamp-difference shape: `<expr>.at - <expr>.at` (and the `at:` fields the PTY
driver and the producer traces record) compared below a literal with `<` or `<=`. Keep its narrowness: a lower bound,
a comparison against a non-literal, and a `clock-allow:` line stay accepted, and the existing tests under `tests/`
must still pass the rule after the change (fix or annotate any line it newly refuses, with the reason). Record the
new shape in the file's header comment and in the F2 row of docs/research/test-reliability.md.

## Tests that prove it

- Named cases in tests/no-clock-coordination.test.mjs for each accepted and refused shape above, through the
  exported `elapsedCeiling(line, file)`.
- The rule's own scan of `tests/` passes (the whole-tree test already in the file), proving no current test carries
  the shape unannotated.

## Agent decisions

Agent decision (2026-11-03, yolo): Keep lexical timestamp recognition and remove redundant real-time ceilings from the producer and publication tests, retaining probe order, completion checks and the PTY phase deadlines. Why: those checks prove the behavior without a host-scheduling budget. Alternatives: add clock-allow annotations (rejected: these clocks are real and the ceilings are redundant); introduce a syntax parser and clock-provenance analysis (rejected: broader than this narrow static rule).

## Validation

AC1: the named timestamp cases and whole-tree scan pass. AC2: the header and F2 recommendation document the new shape; the timestamp grep passes. AC3 remains pending the final PR head's ci-ok result; closure is conditional on CI.

Lesson: none.
