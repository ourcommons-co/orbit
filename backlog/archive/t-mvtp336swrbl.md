---
id: T-MVTP336SWRBL
title: Extend R5's static rule to a pid file read with Number() right after existsSync
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-30
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/static-safety.test.mjs's R5 existsSync-then-parse rule also refuses, in tests/, a `Number(readFileSync(f))` of a file guarded only by `existsSync(f)` (sample: `if (existsSync(pidFile)) pid = Number(readFileSync(pidFile, 'utf8'))`), keeps allowing a safety-allow comment with its reason and a reader that polls readParsed, and every pid-file reader it finds today is converted (the writer publishes by rename, or the reader polls `readParsed(file, Number)`) or allowed with its reason."
    check:
      command: "grep -q 'Number' tests/static-safety.test.mjs && node --test tests/static-safety.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 4.88568, session: adb97e78-19cc-4bde-9149-3d05644c0fd6, usage: { input: 966, cache_creation: 120123, cache_read: 2769039, output: 35626 } }
---

Found work of BF-MVRU3BWX0TC5, which added R5's static rule against a test parsing a file guarded only by `existsSync` on it, scoped to
`JSON.parse`, the parse in the record that motivated it (BF-MVBW1RRJ3G8G). Its sibling search found the same shape
with `Number()`: a pid file a child writes in place, read by a teardown or a wait loop right after `existsSync`
(tests/run.test.mjs:396, tests/refresh-check-timeout.test.mjs:78, tests/acceptance-timeout.test.mjs:51,
tests/ops-tokens.test.mjs:444, tests/einstein.test.mjs:144, tests/ops-open-file.test.mjs:169 at the parent commit;
the counters in tests/ops-ui.test.mjs:1100 and :3387, tests/design-map-project.test.mjs:358 and
tests/helpers/worktree-refresh-fixture.mjs:61 are a stand-in's own state). A half-written pid file does not fail
`Number()`: `Number('12')` of a pid `123` is a different, possibly live, process, so a retry on a parse error cannot
catch it; the writer has to publish by rename, or the reader has to wait for a terminator the writer adds last.

Extend the rule's parse forms to `Number(readFileSync(f))` (and `+readFileSync(f)`), add the refused and allowed
samples to the `R5: a test never parses a file guarded only by existsSync on it` case, convert or allow each reader
it finds, and add a line to R5's "Guard today" in docs/research/test-reliability.md.

## Tests that prove it

- A refused `Number(readFileSync(pidFile))` sample and an allowed `readParsed(pidFile, Number)` sample in the R5
  case of tests/static-safety.test.mjs, run once against the parent commit to show it finds today's pid-file readers.
- The converted tests pass unchanged in what they assert.

## Cause

Reproduced on the parent commit (67c4c270) by adding the sample
`if (existsSync(pidFile)) pid = Number(readFileSync(pidFile, 'utf8'))` to the R5 case and running
`node --test tests/static-safety.test.mjs`: `existsThenParse` answered null where 'pidFile' was expected. The rule's
two parse regexes in tests/static-safety.test.mjs named only `JSON.parse`, so a `Number(`, `parseInt(` or unary plus
of the same guarded read passed. With the forms extended, the hits over today's tests/ were tests/run.test.mjs:398,
tests/refresh-check-timeout.test.mjs:80, tests/acceptance-timeout.test.mjs:52, tests/ops-tokens.test.mjs:444,
tests/einstein.test.mjs:144, tests/ops-open-file.test.mjs:169, tests/backlog-lint.test.mjs:463 (a pid file, not in
the task's list), and the four counters (tests/ops-ui.test.mjs:1112 and :3395, tests/design-map-project.test.mjs:359,
tests/helpers/worktree-refresh-fixture.mjs:61). Every pid-file writer is a test stub, so each now writes a sibling
`.next` file and renames it over the pid file, and each reader reads `readParsed(file, Number)`, where null means
absent; a teardown that kills checks the pid is a positive safe integer first (project map
PH470130A121B8BA1DE751: a zero must never reach kill). The counters are a stand-in's own state, written whole by an
earlier invocation, and carry a `safety-allow` comment saying so. A binary-plus sample first named `docs/README.md`
and tripped R16 (a doc read by path) in tests/review-inventory.test.mjs; the sample now names a neutral variable.

## Agent decisions

Agent decision (2026-10-30, yolo): the rule's new forms are `Number`, `parseInt`, `parseFloat` and a unary plus, and the pid-file readers were converted (writer renames, reader polls `readParsed(file, Number)`) rather than allowed. Why: `parseInt` and `parseFloat` accept a prefix exactly as `Number` does, and a converted reader cannot regress into the rule, while a `safety-allow` comment can outlive the writer it describes. Alternatives: refuse `Number` and unary plus only (rejected: the task's reasoning holds for `parseInt`, the usual pid parser, so the gap would stay open); add `safety-allow` comments to the seven pid readers with the writers unchanged (rejected: the writers wrote in place, so the comments would have claimed a publication that did not happen).
Agent decision (2026-10-30, yolo): readParsed's documentation now says a parse must reject a partial text for the poll to be sound and that a pid file read with `Number` is published whole; no `pid` parser with a terminator was added. Why: every pid writer in tests/ now renames, so the terminator form has no caller. Alternatives: a probe.mjs `pid` parser requiring a trailing newline (rejected: no reader needs it and node stubs write no newline); leave readParsed's documentation as it was (rejected: `readParsed(file, Number)` would read as sound against an in-place writer, which it is not).
