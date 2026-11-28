# BF-MVBQBCTS9FW7: WORKTREES by-path hold age fixtures

Base: `46a3ab6` (merged unit 3). No production or CI configuration changes.
The original hypothesis in the task was confirmed before the fixture fix.

## Controlled regression

The parent fixtures were given only the existing readerClock helper, scoped to
`ops/clean_view.mjs` at the hold construction clock plus 61 seconds. Holds kept
their original timestamps. Both existing literal 1m assertions failed on the
correct `Kant ran commands here 2m ago` output; agent 9, working status, by-path
reason and eligibility were intact. See `BF-MVBQBCTS9FW7-red.txt` for both failures.

```sh
env -u NO_COLOR node --test --test-name-pattern='one judge: a by-path|wt clean keeps a landed worktree a live agent' tests/ops-worktrees.test.mjs tests/ops-tooling.test.mjs
```

Result before the fix: exit 1, 0 passed, 2 failed. This is the original assertion
failure under the controlled minute advance, not a production formatting defect.

## Fixture change and safety checks

Both fixtures now use a fixed hold timestamp, with named cases for reader delays
of 0 and 61 seconds and literal expected ages 1m and 2m. The existing reader-clock
helper preloads only the clean-view CLI; Git, shell clocks, polling, subprocess
deadlines and production formatting remain real and unchanged.

The real renderer must still show codex 9, working status, Kant's command hold,
the exact age and existing keep reasons. Additional real renders with agent 19
and with the relevant HOLD removed must fail that assertion. Removing the HOLD
also makes the landed worktree eligible. Preview and dry-run removal sets match;
the actual clean still keeps held/busy/running trees and removes only eligible
ones. No age regex or timeout was widened. Existing pure-render hold cases already
supply now; the sibling search found no additional uncontrolled exact by-path age
assertion beyond these two fixtures.

AC1 command (as written in the task):

```sh
env -u NO_COLOR node --test --test-name-pattern='one judge|wt clean keeps a landed worktree' tests/ops-worktrees.test.mjs tests/ops-tooling.test.mjs
```

Result: exit 0, 5/5 passed, including both named delayed-age cases.

## Review and validation

Independent read-only review found no source-code issues or deferred findings.
The reviewer identified raw local paths in the temporary reproduction log; those
logs were moved into ignored scratch and the committed red evidence sanitized.
The initial scan failure was confined to that temporary artifact; the repeated
scan and review-inventory check passed 3/3. Backlog lint passed (362 task files).
The complete changed-file check and one final full suite are recorded below.
No new work was found. Lesson: none.

Changed-file command: `env -u NO_COLOR node --test tests/ops-worktrees.test.mjs tests/ops-tooling.test.mjs`.
Result: exit 0, 97/97 passed (106.394 seconds).

## Local full suite

Command: `orbit load run --priority program -- env -u NO_COLOR -u CHAIN_PROVIDER -u CHAIN_REPO_ROOT npm test`.
Revision: `b843a7314c6b11d1963fb6d30b78316ad67f8f62`; working tree clean at launch.
UTC: 2026-10-20T04:13:08.445Z to 2026-10-20T04:21:46.569Z. Exit: 0.
Both `orbit load check --json` readings returned `fit` / `fit`;
both samples were independently found in the machine load history after each check.
Full readings and sample verification: `BF-MVBQBCTS9FW7-local-suite.json`.
Full sanitized output: `BF-MVBQBCTS9FW7-local-suite.txt`.

```text
ℹ tests 2507
ℹ suites 0
ℹ pass 2507
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 517462.656375
```
