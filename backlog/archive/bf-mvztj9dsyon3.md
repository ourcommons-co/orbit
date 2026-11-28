---
id: BF-MVZTJ9DSYON3
title: Lint refuses run-only actuals fields on a dispatched session block
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-03
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`actualsErrors` (ops/backlog_cli.mjs) refuses `refusals`, `pr`, `outcome`, `ci_attempts`, `first_pass`, `cycle_minutes` and `reason` on a session-form block (`{ session, harness, model?, cost_usd?, usage? }`, the shape `ACTUALS_SHAPE` already states), with one lint error per key naming it. A session block with `refusals: 0` is the reported input. Run-form blocks keep every field they accept today, and the 177 committed session blocks still lint clean. A named test in tests/backlog-cli.test.mjs, `lint refuses run-only fields on a session actuals block`, fails on the parent commit and passes after the fix."
    check: { command: "grep -q 'lint refuses run-only fields on a session actuals block' tests/backlog-cli.test.mjs && node --test tests/backlog-cli.test.mjs && node ops/backlog_cli.mjs lint", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 29.730074, session: f40c12b9-b072-4c08-8cfc-98fc37be396c, usage: { input: 613, cache_creation: 498302, cache_read: 102382530, output: 263235 } }
---

**What is wrong.** The lint accepts a session-form `actuals` block that carries run-only fields. `actualsErrors`
checks a session block's identity (`if ('session' in a)`) and each field's type (`bad('refusals', ...)`), but not
which fields the session form may hold. `ACTUALS_SHAPE` says the session form is
`{ session, harness, model?, cost_usd?, usage? }`, and `dispatchedActuals` (ops/task_actuals.mjs) writes no other
key. So a hand-edited `refusals: 0` on a dispatched block passes lint, and `ledgerRows` counts it. The evaluation
gate would then read an observation that no reviewing seat made.

**Why it matters.** docs/research/dispatched-refusal-evidence.md (BF-MVZ65CMGYVZM) finds no trustworthy refusal
source for dispatched work and keeps missing refusals as `insufficient`. This hole is the one way an unobserved
zero can enter the ledger. On 2026-11-03 no committed session block carries any of these keys, so the fix
rejects nothing that exists. The ledger's derived `pr`, `outcome` and CI fields are computed at read time and
never written to the task file, so they are unaffected.

**Hypothesis.** The session branch of `actualsErrors` lacks an allow-list. Confirm by a failing test with a
session block carrying `refusals: 0`; refute if the lint already reports it.

## Tests that prove it

- tests/backlog-cli.test.mjs, `lint refuses run-only fields on a session actuals block`: a session block with
  `refusals: 0`, then each other run-only key, each asserted as a lint error naming the key; a well-formed session
  block and a run-form block with `refusals: 0` both lint clean.

## Cause and fix (2026-11-03)

Confirmed: the session branch of `actualsErrors` checked identity and per-field type but had no allow-list, so a
session block with `refusals: 0` linted clean (the new test failed on the parent commit with no error reported).
The session branch now refuses each run-only key (`reason`, `pr`, `cycle_minutes`, `ci_attempts`, `first_pass`,
`outcome`, `refusals`) with one error naming it; run-form blocks are unchanged and the committed backlog lints
clean. `RUN_ONLY_FIELDS` sits beside `ACTUALS_SHAPE`, below the lines tests/operator-docs.test.mjs pins.

Lesson: none. tests/operator-docs.test.mjs already fails with the exact moved line when a cited line shifts.
