---
id: BF-MUZGHYVXR4BB
title: memory-swap test teardown races on macOS CI (ENOTEMPTY removing temp .git)
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: null
depends_on: []
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    text: tests/memory-swap.test.mjs's temp-dir cleanup cannot fail a test with ENOTEMPTY (rmSync with maxRetries, or wait for the git child processes before removing the dir)
    check:
      command: node --test tests/memory-swap.test.mjs
      expected_exit: 0
    done: true
  - id: AC2
    done: true
    covers: regression-test
    text: A test reproduces the bug as it was reported, fails on the code before the fix and passes after it.
    check:
      command: node --test tests/memory-swap.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

On macOS CI (run 37769977621, PR #132), `parseSummary reads only the snapshot and the date, strictly, once each`
(tests/memory-swap.test.mjs:231) failed in its after hook: `ENOTEMPTY: directory not empty, rmdir
'.../oc-memory-swap-*/memory/.git'`. The test itself passed; removing the temporary directory raced, most likely
with a git process still writing into `.git`. The failure is unrelated to the change under test, so it fails
unrelated pull requests.

Agent decision (2026-10-08, yolo): minted as found work during EN-MUYZUZPSEUV0. Why: a flaky test costs every PR a CI round. Alternatives: rerun and ignore.

Cause: every `git commit` in the fixture started a detached `git maintenance run --auto` (GIT_TRACE2 shows
`child_start ... git maintenance run --auto --quiet --detach`), which could still be writing into `.git` while the
after hook removed the temp dir.

Agent decision (2026-10-08, yolo): fix both the cause and the symptom. The fixture's hermetic gitconfig sets
`maintenance.auto = false` and `gc.auto = 0` (as tests/helpers/project.mjs already does), and teardown goes through
tests/helpers/remove-tree.mjs, which retries ENOTEMPTY/EBUSY with a sleep up to a deadline and throws anything else at
once. Why: no background git means nothing to race; the retrying removal covers any other late writer. AC2's
regression test traces a fixture commit and asserts no maintenance starts (it fails without the config). Alternatives:
rmSync maxRetries alone (Node's sync retry does not sleep between tries); a timing-based concurrent-writer test (tried:
it could not make plain rmSync fail reliably on Node 22 or 26, so it would not prove the fix).

Agent decision (2026-10-08, yolo): this branch also fixed main's red `program status keeps the summary lines, live
runs and metrics` test (Program status drew a live member run as stopped), until #135 landed the same fix on main;
the merge takes main's version, so this task changes nothing outside the memory-swap tests. Why: one fix, not two.
Alternatives: keep this branch's version.
