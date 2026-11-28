---
id: T-MVHYZZDWNKQQ
title: orbit test affected misses the tests that execute plugin/lib/launch-lock.mjs through chain/launch.mjs
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-2, run: 2026-10-21-2-affected-loop-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A plugin/lib/launch-lock.mjs-only change selects every test that executes it (measured, not guessed), including the tests that execute chain/launch.mjs's lockedCommand (at least tests/run.test.mjs and tests/program.test.mjs) as well as tests/start.test.mjs. A named CLI case in tests/ops-test-affected.test.mjs, using Orbit's actual maps with only plugin/lib/launch-lock.mjs changed, fails before the coverage row is added (only tests/start.test.mjs selected) and passes afterward; the R16 and malformed-extra-map refusal cases still pass."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-affected-loop-2-0-1, unit: 1, model: gpt-6.1-sol, harness: codex, pr: 558, cycle_minutes: 37, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by unit 1 of run 2026-10-21-2-affected-loop-0-1 (BF-MVHQWA9652XJ, PR #527), recorded in its unit-end:
"plugin/lib/launch-lock.mjs maps only to tests/start.test.mjs, but chain/launch.mjs runs its lockedCommand in
every test that executes the wrapper (run, ready, program, program-dry-launch, chain-usage, design-map-study,
chain-isolation), so a launch-lock change can pass the affected selection and fail those in CI."

Verified at the program boundary on c3910aa: tests/fixtures/review-coverage.json:167 maps
`plugin/lib/launch-lock.mjs` to `tests/start.test.mjs` only, and tests/fixtures/review-coverage-extra.json has no
row for it. Its runtime importers are `chain/launch.mjs:5` (`lockedCommand`, run on every unlocked launch),
`chain/start.mjs:42` and `chain/program-start.mjs:7` (`acquireLaunchLock`), and `ops/agents.zsh:1383` runs it with
`--sync` for main fast-forwards. A change to it can therefore pass the affected selection and break a run,
program, readiness or ops-tooling test in CI.

Measure which test files execute the module (BF-MVHQWA9652XJ's method: a temporary probe line that appends one
JSON line per execution, since tests/run.test.mjs JSON-parses every appendFileSync write; run each candidate test
file alone), then add an extra-map row naming those beyond the primary row. Keep the single-test primary map
compatible with older selectors. If CH-MVHVEQ9A9D2D (the merge-friendly extra map) has landed first, add the row
in its new form.

## Tests that prove it

- A named CLI case in tests/ops-test-affected.test.mjs, beside the `chain/launch.mjs` case PR #527 added, with only
  `plugin/lib/launch-lock.mjs` changed, asserting the measured tests are selected; run it red before adding the row.
- Preserve the malformed extra-map cases that assert exit 2 with a diagnostic and no selection, and the R16
  inventory cases rejecting missing tests or empty lists.

## Investigation

Root-cause hypothesis: the primary map names only `tests/start.test.mjs` for
`plugin/lib/launch-lock.mjs`, and the extra maps contain no launch-lock row. The selector
therefore omits tests that execute its lock through the launch wrapper, start entry points
or Ops sync. A module probe run once per candidate test file, followed by an isolated
CLI regression using the real maps, will confirm or refute that hypothesis.

## Confirmed cause and regression

The probe confirmed the hypothesis: 16 of 38 separately run candidate files executed
launch-lock; all 38 passed. The temporary JSON-lines probe recorded module loads,
acquireLaunchLock calls and lockedCommand calls, and was removed before verification.
The source module has no lasting diff. Counts at base a964603 (module/acquire/command):

- `tests/adopt.test.mjs`: 1/1/0.
- `tests/chain-isolation.test.mjs`: 32/75/23.
- `tests/chain-usage.test.mjs`: 1/1/1.
- `tests/design-map-study.test.mjs`: 11/11/11.
- `tests/launch-agent.test.mjs`: 3/3/3.
- `tests/ops-backlog.test.mjs`: 6/6/0.
- `tests/ops-tooling.test.mjs`: 10/10/0.
- `tests/ops-ui.test.mjs`: 1/1/0.
- `tests/program-boundary.test.mjs`: 5/8/0.
- `tests/program-check.test.mjs`: 8/8/8.
- `tests/program-dry-launch.test.mjs`: 15/15/15.
- `tests/program-state.test.mjs`: 16/16/16.
- `tests/program.test.mjs`: 45/45/45.
- `tests/ready.test.mjs`: 2/2/2.
- `tests/run.test.mjs`: 31/23/23.
- `tests/start.test.mjs`: 1/52/0.

`node --test --test-name-pattern='launch-lock.mjs-only' tests/ops-test-affected.test.mjs`
failed before the row: actual selection was only `tests/start.test.mjs`, missing the
other 15 measured executors. The named CLI case uses the actual maps and changes
only launch-lock in its fixture. The new dedicated extra-map row adds the 15; the
primary map retains start. The base's directory format and installed selector both
support this row, so it requires no selector change or further update.

Sibling search found the chain/launch.mjs row also omits the launcher, program-check
and program-state execution tests; recorded as T-MVIHGGWJV3OV rather than expanding
this fix's runtime-path scope.

Local verification: the named CLI regression passes with the row; the combined
backlog-lint, scan, review-inventory and ops-test-affected run passed all 54 tests,
including malformed-map and R16 refusal cases. Backlog lint passed. A temporary
launch-lock-only source edit in this worktree made both the installed `orbit test affected
--json` and `./bin/orbit test affected --json` select all 16 measured executors
(alongside the branch's changed-test/backlog selections); their outputs agreed. The
temporary edit was removed. Suite-green is pending the final PR head's ci-ok and
will be recorded in the PR body, leaving AC2's local mark unset.
