---
id: BF-MVR13F69G18V
title: Stop the aristotle task-title test depending on a Node fake CLI starting within two seconds
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-chain-fixes-0-1, unit: 8 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A controlled delayed-startup regression reproduces the failure of tests/aristotle-speech.test.mjs's 'task names resolve from configured backlog and unavailable lookup is explicit' (taskTitles returns {} when the fake backlog CLI takes longer than ops/aristotle_listening.mjs's two-second deadline to start) before the fix, and passes after it, as a named test 'task names resolve when the fake backlog CLI starts slowly'. The production two-second deadline stays."
    check:
      command: "grep -q 'task names resolve when the fake backlog CLI starts slowly' tests/aristotle-speech.test.mjs && node --test --test-name-pattern='task names resolve' tests/aristotle-speech.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "The test still proves both outcomes: a configured backlog CLI resolves a task id to its title, and a missing CLI reads as an unresolved task identifier. This check passes before the change, legitimately: it guards the behaviour the fix must keep, so it stays green through the fix rather than turning green because of it."
    check:
      command: node --test tests/aristotle-speech.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18635-c27e-7470-9307-437756a81296, usage: { input: 45760, cache_read: 570112, output: 4048 } }
---

**What is wrong.** tests/aristotle-speech.test.mjs:43 fakes the backlog CLI as a Node script
(`#!/usr/bin/env node`). ops/aristotle_listening.mjs:14 calls it with `timeout: 2000`. Under load, Node's startup can
pass the deadline, so `taskTitles` returns `{}` and the 'Make tea' assertion fails. BF-MVLHWQVF83I6 removed the same
assumption from the CLI-version fixture (tests/run.test.mjs); a POSIX-shell fake starts well inside the deadline.

Found by run 2026-10-27-1-chain-fixes-0-1, unit 8 (BF-MVLHWQVF83I6, bugfix step 7's sibling search). Minted at the
chain-fixes stage-end boundary of program 2026-10-27-1 (mint slot 8). Not BF-MVOYJJ4WSH0U (ops-fixes stage), which is
the tab speech watcher's readiness, a different fixture.

**Root-cause hypothesis.** The fake's interpreter startup is inside the production deadline. Confirm with a delayed
start on the parent commit (for example a fake that sleeps past two seconds before printing, or the controlled
delay BF-MVLHWQVF83I6's archived task describes), which fails the assertion.

**Fix shape (the implementer confirms).** Write the fake as a `#!/bin/sh` script that prints the JSON, and add the
controlled delayed-startup case so the fixture's dependence on interpreter startup cannot return.

## Tests that prove it

- The reported input as its own named regression: the delayed-startup case, red on the parent commit, green after.
- A failure mode: the missing-CLI branch still reads as an unresolved task identifier (AC2).

## Reproduction and cause (2026-10-29)

Parent: `c40e95426337d6a01bd016d859ed9d50a4daba41`. Before any fixture fix,
`node --test tests/aristotle-speech.test.mjs` passed 27/27 (AC2's baseline).
Extracting the unchanged Node fake into a shared helper and adding the named slow-start regression, then running
`node --test --test-name-pattern='task names resolve' tests/aristotle-speech.test.mjs`, exited 1:
the ordinary lookup passed, but the delayed lookup failed after 2028 ms with actual `{}` instead of
`{ 'NF-AAAAAAAAAAAA': 'Make tea' }`. Only the regression's child environment sets `NODE_OPTIONS` to a preload
that holds Node for 3000 ms before the fake's body can print JSON.

Root-cause hypothesis, stated before the fix: Node interpreter startup consumes the lookup's production budget.
`ops/aristotle_listening.mjs:14` sets `timeout: 2000`, and line 16 discards the killed process's result.
The controlled timeout confirms that mechanism. Switching the shared fake to shell should restore the title
under the identical preload while leaving the deadline unchanged; failure after that switch would refute the
proposed fixture-only fix and require further investigation.

## Fix and verification

`tests/aristotle-speech.test.mjs` now shares one `backlogProject` fixture between the ordinary lookup and
the named regression. Its executable is POSIX shell, with a builtin `printf` returning the requested id and
the canned title. The same 3000 ms Node preload remains in the regression, so restoring the Node fake makes
it fail again. The production two-second deadline and process boundary are unchanged. The missing-CLI case
also checks the rendered `unresolved task identifier` text.

AC1's exact command passed 2/2 after the fix (the controlled case completed in 177 ms); AC2's exact command
passed 28/28. AC3's `npm test` command remains unchanged and its local mark stays unset: final-head `ci-ok`
must supply suite evidence in the PR body. Closure is proposed, conditional on that CI result and merge.

Agent decision (2026-10-29, yolo): use one POSIX shell backlog fake and a child-only Node startup preload for the regression. Why: the same executable serves both tests, and reverting it to Node reproduces the timeout without changing production. Alternatives: increase the production timeout (rejected: changes runtime behavior to accommodate a fixture); use a separate shell fake only in the regression (rejected: would leave the original test vulnerable and would not catch its reversion).

Sibling search: checked `taskTitles` callers, nearby Aristotle fixtures, and the prior CLI-version and tab-speech
fixes. This is the only canned backlog-title fake; `ops/aristotle_audio.mjs` uses the production lookup.
`tests/run.test.mjs` already uses shell fakes (BF-MVLHWQVF83I6), and tab speech readiness is separately fixed
(BF-MVOYJJ4WSH0U). The worker tests exercise actual Node protocol/setup implementations, rather than this
canned CLI response pattern. Found work: none.

Lesson: none; the violated fixture invariant is now covered by the regression.
