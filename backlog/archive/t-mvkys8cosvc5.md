---
id: T-MVKYS8COSVC5
title: orbit test affected misses chain/.mjs read by the operator-docs walk
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-affected-fixtures-0-1, unit: 3 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With only chain/.mjs changed and tests/operator-docs.test.mjs present, orbit test affected selects that docs test without an exact map row and still reports the unmapped runtime path. A named CLI regression fails empty before the fix and passes after it. Other chain files and modules outside chain do not select operator-docs through the rule, and malformed-extra-map refusals still pass."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-affected-loop-0-1, unit: 2, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 819, cost_usd: 4.73, cycle_minutes: 38, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Unit 3 of run 2026-10-23-1-affected-fixtures-0-1 found this sibling while fixing the Markdown reader rule
(T-MVI0VH8PMW1S). The existing chain-module rule in `ops/test_affected.mjs:41` requires at least one character
before the `.mjs` suffix, so `chain/.mjs` selects nothing. However, `tests/operator-docs.test.mjs:861` walks
chain recursively and reads every filename ending in `.mjs`, including that one. The task blocks no remaining
unit of p12-affected-loop and is outside unit 3's Markdown scope.

Reproduced with `selectAffected(['chain/.mjs'], null)` from the current reader: it returns
`{ tests: [], unmapped: ['chain/.mjs'] }`. The Markdown fix's own `docs/.md` regression demonstrates the same
basename assumption and now passes; keep this chain fix separate. A reader fix reaches installed commands
after the operator's next `orbit update`.

## Tests that prove it

- Add a named CLI fixture with a committed docs test and only an added or edited `chain/.mjs`, no exact row;
  run it red before changing the rule, then green, asserting docs selection and the unmapped diagnostic.
- Keep negative controls for a non-module chain file and a module outside chain, with their unmapped
  diagnostics unchanged; retain malformed-extra-map failures (exit 2, diagnostic, no selection).

## Cause

Confirmed in run 2026-10-27-1-affected-loop-0-1, unit 2. The chain-module rule (`ops/test_affected.mjs:52` after the fix)
was `/^chain\/.+\.mjs$/`, which needs at least one character before `.mjs`. The walk it stands for
(`tests/operator-docs.test.mjs:1027`, `readdirSync('chain', { recursive: true }).filter(f => f.endsWith('.mjs'))`)
filters on the suffix alone, so a bare `chain/.mjs` is read but was not selected. At 0d16f7ed the two named CLI
regressions ('R16: docs walk selects operator-docs for an added|edited chain/.mjs without a row') failed with `[]`.
The fix widens the rule to `/^chain\/.*\.mjs$/`, the walk's own filter (a `chain/` prefix and an `.mjs` suffix), and
both pass. The controls `chain/future.json`, `chain/.json`, `lib/future.mjs` and `lib/.mjs` still select nothing
through the rule and keep their unmapped diagnostics. A malformed extra map still refuses a `chain/.mjs` change
(exit 2, the file named, no selection). Siblings: none. The Markdown rule already uses `.*`, and the R16 doc-read
guard's test pattern is the selector's own `testFile`. The rule reaches the installed command after the operator's
next `orbit update`.
