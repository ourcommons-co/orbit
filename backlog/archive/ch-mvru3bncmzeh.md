---
id: CH-MVRU3BNCMZEH
title: Remove AGENT.md's fallback for an installed engine that predates unit-dropped, with its batch-briefs pin
type: CH
status: DONE
owner: agent
stream: implement
kind: refactor
points: 1
depends_on: []
blocked_reason: null
unblock: { kind: external, effort: easy }
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    text: "chain/briefs/AGENT.md section 2 (The unit loop) no longer has the fallback for an engine without the drop record (\"If that `unit-start` is accepted instead, the installed engine predates the drop record: never log `unit-dropped` then, but end the unit as before ...\"), and tests/batch-briefs.test.mjs's T-MVMHTTQI4RG8 case no longer pins it."
    check:
      command: "! grep -q 'predates the drop record' chain/briefs/AGENT.md && ! grep -q 'predates the drop record' tests/batch-briefs.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-unchanged
    text: "The other drop-path rules the T-MVMHTTQI4RG8 case pins (the refused empty unit-start, the unit-dropped log line, no pull request and no unit-end, the step 7 boundary, naming the drops in the next cursor) and the rest of tests/batch-briefs.test.mjs and tests/operator-docs.test.mjs pass with no assertion edited except the removed fallback line."
    check:
      command: node --test tests/batch-briefs.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18631-fc42-7bd3-ae1b-01e4c70a7ebf, usage: { input: 37092, cache_read: 192768, output: 1835 } }
---

chain/briefs/AGENT.md section 2 step 3 keeps a fallback for an installed engine that predates the `unit-dropped`
record (T-MVMHTTQI4RG8): when a unit's every task drops at refresh, its empty `unit-start` is refused naming
`unit-dropped`, but "If that `unit-start` is accepted instead, the installed engine predates the drop record: never
log `unit-dropped` then, but end the unit as before, with `unit-end` (...), and a program boundary skips it."
tests/batch-briefs.test.mjs pins that sentence in its T-MVMHTTQI4RG8 case. Once every machine's installed copy runs
an engine with the drop record, no unit agent can see an accepted empty `unit-start`, so the sentence and its pin go.
This is a pure removal: the brief's ordinary drop path is unchanged.

Found by unit 2 of run 2026-10-27-1-chain-fixes-0-1 (batches/p13-chain-fixes/CURSOR.md:93; program 2026-10-27-1 log
line 51), which kept the fallback because T-MVMHTTQI4RG8's engine had not reached every installed copy.

Operator decision (2026-10-28): mint, BLOCKED until every machine's installed copy has run `orbit update` past
T-MVMHTTQI4RG8's engine (landed 2026-10-28), following T-MVI3JWIGDX6E's pattern.

**Blocked until** the operator confirms `orbit update` on every machine after T-MVMHTTQI4RG8. Change only section 2
of the brief in this pull request (AGENTS.md: one brief section per pull request).

Operator decision (2026-10-29): `orbit update` has run on every machine past T-MVMHTTQI4RG8's engine; unblocked.
T-MVIBO5UDCNG2 also changes AGENT.md section 2; while both are open they land serially, one brief section per
pull request.

## Tests that prove it

- AC1's grep: neither the brief nor its pin names the fallback.
- tests/batch-briefs.test.mjs's T-MVMHTTQI4RG8 case, minus the fallback line, and tests/operator-docs.test.mjs pass
  unchanged. AC2 passes before the change too; that is expected for a behaviour-unchanged criterion.

## Implementation

Agent decision (2026-10-29, yolo): remove the obsolete fallback sentence, its wording pin and the pin's explanatory comment only. Why: every installed engine now supports the drop record, and the existing assertions preserve the ordinary drop path. Alternatives: keep the compatibility text (rejected: the operator confirmed the rollout is complete); replace the pin with a new assertion (rejected: AC1 already checks removal and AC2 requires every other assertion unchanged).

T-MVIBO5UDCNG2 landed in #879 before this branch was cut, satisfying the serial-landing constraint.
AC1 passed; AC2 passed before and after the removal (106 tests each). Proposed closure is conditional on the final
pull request head's required ci-ok check; AC3 remains locally unset and its CI evidence belongs in the PR body.
Lesson: none.
