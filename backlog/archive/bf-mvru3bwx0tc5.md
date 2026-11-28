---
id: BF-MVRU3BWX0TC5
title: Add R5's static rule against a test parsing a file another process writes right after existsSync
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/static-safety.test.mjs's R5 rule refuses, in tests/, a parse of a file guarded only by `existsSync` on it (sample: `if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'))`), and allows a reader that retries until the parse succeeds or a file published whole by probe.mjs's `publish`, marked with a `safety-allow` comment saying so; every test it finds today is converted or allowed with its reason."
    check:
      command: "grep -q 'existsSync' tests/static-safety.test.mjs && node --test tests/static-safety.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    text: "docs/research/test-reliability.md's R5 names the existsSync-then-parse guard as written and no longer lists it under the guard to write."
    check:
      command: "! grep -q 'for .existsSync.-then-parse' docs/research/test-reliability.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 6.388287, session: 3f154d6b-f543-445f-8cc1-996c728b7b8f, usage: { input: 578, cache_creation: 164194, cache_read: 2339708, output: 50274 } }
---

R5 of docs/research/test-reliability.md has two halves. The probe half is BF-MVRU3BTRVF7N (pgrep done by
T-MVNF9MAJRL1D). The other half has no static rule: a test may still see a file exist and parse it before the process
writing it has finished, as BF-MVBW1RRJ3G8G found in ops-load (the parent parsed the start file before the child
wrote its JSON; fixed by writing a sibling file and renaming it). tests/helpers/probe.mjs's `publish` lets a writer
replace a file whole, but nothing stops a new reader from polling `existsSync` and then parsing.

Add the rule to tests/static-safety.test.mjs's R5, convert or allow (with a reason) each test it finds, and update
R5's "Guard to write" in test-reliability.md.

Found by the p14-test-guards unit (batches/p14-test-guards/CURSOR.md:13), repeated in program 2026-10-27-1 log line
179.

Operator decision (2026-10-28): mint as two bugfix tasks, BF-MVRU3BTRVF7N for raw ps and this one for
existsSync-then-parse, since they touch different files and land independently, like the R1 to R4 guard tasks.

## Tests that prove it

- An `R5: ...` case in tests/static-safety.test.mjs with a refused existsSync-then-parse sample and allowed retrying
  and published-file samples, run once against the parent commit to show it finds today's readers.
- The converted tests pass unchanged in what they assert.

## Cause and fix (2026-10-30)

Reproduced: the new `R5: a test never parses a file guarded only by existsSync on it` case in
tests/static-safety.test.mjs, run on the parent commit (897c4b3f) with
`node --test tests/static-safety.test.mjs`, failed listing 25 readers in 21 files (acceptance-evidence:81,
acceptance-timeout:85, adopt:46, aristotle-bar:73, aristotle:58, design-map-project:298, design-map-setup:68,
design-map-study:340, dispatch-headless:103, einstein:46, fixtures/aristotle-ghostty:11, fixtures/aristotle-provider:20
and :22, install:29, open-view-teardown:47 and :78, ops-brainstorm:108, :154 and :592, ops-load:421,
ops-program-watch:431, ops-tooling:253, program-pty-teardown:48, seedling-land:78, ui-design-flow:73).

Hypothesis, confirmed by that list: nothing in tests/static-safety.test.mjs looked at file reads, so a reader of the
BF-MVBW1RRJ3G8G shape (`existsSync(f)` then `JSON.parse(readFileSync(f))`, on one line or across an `if` block)
passed review; probe.mjs's `publish` only serves a writer that already knows the rule.

Fix: `existsThenParse(lines, i)` in tests/static-safety.test.mjs finds an `existsSync(X)` whose statement goes on
to `JSON.parse` a `readFileSync(X)` (same line, or the next two when the statement runs past the guard), unless the
line carries `// safety-allow: <reason>`. tests/helpers/probe.mjs gains `readParsed(file, parse)` (null while the
file is absent or half-written, so a poll reads again) and `jsonLines`. Of the 25: design-map-study:340 and
dispatch-headless:103 polled a log a live process appends and now use `readParsed(log, jsonLines)`; ops-load's
supervisor hook and the two PTY teardown writers (open-view-teardown, program-pty-teardown) now publish
drained.json and identity by rename, and their teardown readers are allowed with that reason; the other 19 read
after the writer exited (a `spawnSync` child, or a stand-in's own state from its earlier run) and say so.

Agent decision (2026-10-30, yolo): the rule's parse form is `JSON.parse` only. Why: that is the parse in the record (BF-MVBW1RRJ3G8G) and the task's sample; `Number()` of a half-written pid file cannot be caught by a retry on a parse error, so it needs its own conversion shape and lands as found work (T-MVTP336SWRBL). Alternatives: every `readFileSync` after `existsSync` (rejected: text reads compared whole, such as a hold file, are not the bug, and it would flag 50 more lines without a conversion to offer); `JSON.parse` and `Number` together (rejected: the pid readers need rename-publishing writers, outside this task's 25 sites, and would double its size). 
Agent decision (2026-10-30, yolo): readers of a log a synchronous child appended keep their shape with a `safety-allow` reason instead of moving to `readParsed`. Why: the writer has exited, so a parse failure there is a real fault that should throw, not read as "nothing yet". Alternatives: convert all 25 to `readParsed` (rejected: a snapshot reader returning `[]` for a corrupt log turns a loud SyntaxError into "expected 1 call, got 0"); an exemption list in the rule (rejected: the reason belongs on the line, as the other rules' allow comments do). 
Found work: T-MVTP336SWRBL (the same rule for `Number()` of a pid file after `existsSync`).
