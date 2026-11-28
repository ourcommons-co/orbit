---
id: BF-MVT5ZGWOOY2N
title: Name the signal or spawn error when a test's child ends without an exit status, suite-wide
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A child a test spawns that ends without an exit status (a signal ended it, or it never started: a spawn error such as EAGAIN) fails with a message naming its status, signal, spawn error and stderr, through one shared helper in tests/helpers/ (the formatter tests/ops-brainstorm.test.mjs calls `ended()`, which moves there). The shell and zsh runners of tests/ops-ui.test.mjs, tests/backlog-cli.test.mjs, tests/ops-test-affected.test.mjs, tests/ops-tooling.test.mjs, tests/ops-backlog.test.mjs, tests/ops-program-watch.test.mjs and tests/run.test.mjs use it. A named test, 'child status: a child ended by a signal is reported with the signal, never as a bare null status', ends a child with SIGKILL, and fails on the parent commit, where the status assertion reads only `null !== 0`."
    check:
      command: "grep -q 'child status: a child ended by a signal is reported with the signal' tests/*.test.mjs && node --test --test-name-pattern='child status' tests/*.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A failure mode: a child that never starts (spawnSync with a missing executable, error ENOENT) is reported with the error code by the same helper, not as `null !== 0`; named 'child status: a child that never started is reported with its spawn error'."
    check:
      command: "node --test --test-name-pattern='child status: a child that never started' tests/*.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 5.244464, session: 677e52a0-ec93-4098-97dd-d51cab359682, usage: { input: 1126, cache_creation: 129897, cache_read: 3972455, output: 32843 } }
---

**What is wrong.** Across tests/*.test.mjs, 821 status assertions read `assert.equal(<result>.status, <n>,
<result>.stderr)` (the most in tests/ops-ui.test.mjs 65, tests/backlog-cli.test.mjs 48, tests/ops-test-affected 38,
tests/ops-tooling 31, tests/ops-backlog 31, tests/ops-program-watch 30, tests/run 27). When the child has no exit
status, Node 22's assert prints only `Expected values to be strictly equal: null !== 0` for both an empty stderr
(a signal ended the child) and a missing one (the spawn failed, `error` set). BF-MVRNPP1RHPUT's macOS CI failure
(run 40634860429) could not say which of the two it was. That task fixed tests/ops-brainstorm.test.mjs's `zsh()`
helper only: it fails, naming status, signal, error and stderr, whenever its zsh ends without a status.

Found by BF-MVRNPP1RHPUT (bugfix step 7, siblings of the same pattern).

**How.** Move `ended(r)` to a shared helper, and have each file's child runner (or its status assertions) use it, so a
null status is never reported alone. Whether that is a wrapper around spawnSync, a per-runner assertion like
ops-brainstorm's, or a rewrite of the messages is the implementer's choice; keep the passing tests' assertions
unchanged.

## Tests that prove it

- The smallest input: a child ended by SIGKILL, through the shared helper, red on the parent commit (AC1).
- A failure mode: a child that never starts, reported with its spawn error (AC2).

## Cause

Reproduced on the parent commit (ff14763b, Node 26.10): `assert.equal(r.status, 0, r.stderr)` on a child ended by
SIGKILL printed `Expected values to be strictly equal: null !== 0`, and on a child that never started (ENOENT)
printed `The "message" argument must be one of type string or function. Received undefined`: the undefined stderr of
a failed spawn turned the status failure into a TypeError that hid the spawn error altogether (Node 22 prints the
bare `null !== 0` for both). The cause: the message argument carried only stderr, which is empty when a signal
ends the child and absent when the spawn fails, so neither `r.signal` nor `r.error` ever reached the report, and
the runners (`fx.run`, `view`, `cli`, `node`, `zsh`, the git closures) returned the raw result for every caller to
assert on. The fix puts the check where the result is made: tests/helpers/child-status.mjs exports `ended(r)` (the
formatter moved from tests/ops-brainstorm.test.mjs), `exited(r, what)`, which fails on a null status naming status,
signal, spawn error and stderr, and `spawnExited(cmd, args, opts)`, spawnSync through `exited`. The seven files'
runners and their status-asserted spawns, and the shared fixtures' `cli` and `git` closures they use, spawn through
it; probes (`command -v`, `--version`), `sleep`, pid-only spawns and stdout-only chains stay raw. The regression
tests in tests/child-status.test.mjs end a child with SIGKILL and spawn a missing executable, and assert the message.

## Agent decisions

Agent decision (2026-10-30, yolo): the shared helper is a wrapper `spawnExited` (plus `exited(r)` for a result made elsewhere), swapped in at each runner and status-asserted spawn site, with the 821 status assertions untouched. Why: the check lands where the result is produced, so every caller's assertion is covered without rewriting messages, and it is one token per site to undo. Alternatives: rewriting each status assertion's message to `ended(r)` (rejected: 821 edits, and the task asks to keep passing assertions unchanged); a per-runner `assert.notEqual` copied into each file as ops-brainstorm had (rejected: seven copies of the same assertion, the duplication this task removes).

