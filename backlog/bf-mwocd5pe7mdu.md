---
id: BF-MWOCD5PE7MDU
title: The transfer rehearsal test checks only the scratch folder its own rehearsal made, so a concurrent rehearsal cannot fail it
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/morse-rehearsal.test.mjs checks that each rehearsal it runs removed its own scratch folder (the folder holding the `worktree` that `rehearseTransfer` returns), not that the list of `orbit-morse-rehearsal-*` folders under the system temporary directory is unchanged. The case 'a concurrent rehearsal's scratch folder does not fail the cleanup check' creates an `orbit-morse-rehearsal-` folder of its own under `tmpdir()` while a rehearsal runs (from the rehearsal's `say` callback, at its first leg line) and removes it afterwards, and the rehearsal's cleanup assertions still pass; it fails on the code before the fix, where the before/after comparison sees the extra folder. 'the transfer rehearsal passes each leg and restores on failure' still asserts that its own folder is gone after the passing run and after each injected failure."
    check:
      command: "grep -q \"a concurrent rehearsal's scratch folder does not fail the cleanup check\" tests/morse-rehearsal.test.mjs && ! grep -q 'readdirSync(tmpdir())' tests/morse-rehearsal.test.mjs && node --test tests/morse-rehearsal.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/morse-rehearsal.test.mjs }
    - { kind: path, ref: lib/morse/probe.mjs }
  outputs:
    - { kind: fixture, ref: "tests/morse-rehearsal.test.mjs: each rehearsal's own scratch folder checked, not the shared temporary directory's listing", ac: [AC1] }
  effects:
    writes: ["tests/morse-rehearsal.test.mjs"]
  capabilities:
    required: [node-tests]
    tier_hint: cheap
  consequence: low
  complexity: small
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1fd68-e205-7731-85d4-7b35803a27a6, usage: { input: 58819, cache_read: 668288, output: 3590 }, context_pct: 14.1 }
---

The transfer rehearsal's test fails whenever another rehearsal runs on the same machine at the same time: another
worktree's test run, or an operator's real `orbit morse probe transfer`. Two drain workers of EN-MWN36015LQNW hit it
independently on 2026-11-19 (EN-MWN35T0VC0OC, PR #1398: "the failed assertion saw one extra directory"; all three tests
passed with an isolated `TMPDIR`; BF-MWN4V8NY4RJP, PR #1399), and their dispatches overlapped in time. A flaky test
here blocks version tags.

## What is wrong

Confirmed in the code on origin/main (b0752c35):

- `rehearseTransfer` (lib/morse/probe.mjs:528) makes its scratch folder with
  `mkdtempSync(join(tmpdir(), 'orbit-morse-rehearsal-'))`, puts the worktree at `<base>/worktree`, removes `<base>` in
  its `finally` (:640) and returns `{ ok, legs, worktree: wt, removed }` (:646).
- The test's fixture defines `scratch = () => readdirSync(tmpdir()).filter((n) => n.startsWith('orbit-morse-rehearsal-'))`
  (tests/morse-rehearsal.test.mjs:43), and 'the transfer rehearsal passes each leg and restores on failure' takes
  `before = p.scratch()` (:84) and asserts `deepEqual(p.scratch(), before)` after the passing run (:102) and after the
  five injected failures (:122).
- That listing is the whole machine's: any rehearsal another process starts or finishes between the two readings adds
  or removes a name, and the assertion fails although this test's own rehearsal cleaned up.

## Root-cause hypothesis

The cleanup check reads shared state (the system temporary directory) where it means "this rehearsal's folder is
gone". Confirming evidence: on the code before the fix, creating one `orbit-morse-rehearsal-` folder under `tmpdir()`
during the rehearsal fails the assertion at :102 with one extra name. Refuting evidence would be the test passing with
that folder present.

## How

Follow templates/kinds/bugfix.md: write the new case first and run it on the parent commit.

1. Replace `scratch` with a check of the rehearsal's own folder: `dirname(result.worktree)` does not exist after each
   `rehearseTransfer` call (the passing run and each injected failure). `removed: true` is already asserted beside it.
2. The CLI case ('orbit morse probe transfer prints a line per leg ...') reads the `--json` result's `worktree` the
   same way where it checks cleanup.
3. Add the named case: a rehearsal whose `say` creates a foreign `orbit-morse-rehearsal-` folder under `tmpdir()` at
   its first line, removed by the test's `t.after`.
4. Search for siblings: another test that compares a listing of `tmpdir()` before and after goes under Found work.

Agent decision (2026-11-20, yolo): check the rehearsal's own folder from its returned worktree path, not give the test a private TMPDIR. Why: the rehearsal already returns the path, and the check then states exactly what the test means. Alternatives: run the rehearsal under a per-test `TMPDIR` (rejected: `tmpdir()` is read in this process, so it means changing the environment of the whole test process or adding a parameter to production code for a test); retry the comparison (rejected: it still fails when a concurrent rehearsal outlasts the retries).

## Tests that prove it

- tests/morse-rehearsal.test.mjs: 'a concurrent rehearsal's scratch folder does not fail the cleanup check', with the
  file's `project` and `boundaries` fixtures. Run it on the parent commit first and record the failure here.
- The existing three cases keep passing.

## Checks

AC1 passes (2026-11-21): the exact criterion command exited 0; all four cases passed,
including all five injected leg failures and the CLI case. Cleanup now checks the returned
worktree's parent after success, each failure and the CLI JSON result. The concurrency case
also verifies that the foreign folder remains present until the test's deferred cleanup.
AC2 remains pending final-head CI; no local full-suite run or suite-green mark.
Task closure is proposed, conditional on green final-head ci-ok and landing.

### Reproduction evidence (2026-11-21)

Parent: c7b4f894d44abf9dd7bb31de4baa0ab64b9599fc. With only the named regression added,
`node --test --test-name-pattern="a concurrent rehearsal" tests/morse-rehearsal.test.mjs`
exited 1 at tests/morse-rehearsal.test.mjs:139: the shared-directory comparison expected `[]`
but received `[ 'orbit-morse-rehearsal-LaBWcc' ]`. The rehearsal's `ok` and `removed` assertions
had passed. This confirms the hypothesis above: the assertion observes another rehearsal's
folder, while production cleanup removes its own base in lib/morse/probe.mjs's finally block.
The fix will assert absence of `dirname(result.worktree)` for each returned rehearsal result.

### Found work

`tests/aristotle.test.mjs:228` asserts that no recently created `orbit-aristotle-audio-` folder
exists under the system temporary directory. Another concurrent audio run can violate that
assertion. Recorded for the operator, outside this transfer-rehearsal task's scope; not minted
under the standing grant's `authorisation.mint: none`. No other before/after system-temp
listing comparison was found in the rehearsal or probe tests.

## Out of scope

- The rehearsal itself (lib/morse/probe.mjs): its cleanup is correct.
- Running the rehearsal's legs in parallel.
