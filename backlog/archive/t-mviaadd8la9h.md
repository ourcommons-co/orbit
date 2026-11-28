---
id: T-MVIAADD8LA9H
title: "boundary-pending names the trigger that launched the session: handoverReason prefers routed and minted over found"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-3, run: 2026-10-21-3-throughput-0-1, unit: 4 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A member unit-end that carries both `found` and `minted` (and one with `found` and `routed`) records `boundary-pending` with reason `minted` (`routed`), the trigger that launches the boundary session at once, not `found`, and logs no `discovery-deferred`; a found-only unit-end still records reason `found` and defers as before. handoverReason in chain/run.mjs checks its keys in the order routed, minted, found. Named cases beside the `unit boundary records ${reason} once` table in tests/program-boundary.test.mjs cover found+minted and found+routed, and fail on the code before the fix."
    check:
      command: node --test tests/program-boundary.test.mjs tests/program-runtime.test.mjs tests/run.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "docs/PROGRAM.md's `boundary-pending` row (section 4.1 event table) says that the reason names the first of routed, minted, found the unit-end carries (sibling-mint when it carries none), so the logged reason is the trigger that launched the session."
    check:
      command: "grep -n 'boundary-pending' docs/PROGRAM.md | grep -q 'routed, minted, found' && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-program-runtime-0-1, unit: 2, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 640, cycle_minutes: 24, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

chain/run.mjs `handoverReason` (run.mjs:473) returns the first non-empty key of `['found', 'routed', 'minted']`, and
`program boundary --unit N` records that key as `boundary-pending`'s `reason`. Since EN-MVI04PCHPZOI (PR #548) a
found-only unit-end is deferred to the stage-end session (`discovery-deferred`, chain/program-runtime.mjs
`deferDiscoveries`), decided on the unit-end's content, while routed or minted work still launches the boundary at
once. A unit-end with found and minted work therefore launches a session at once but logs reason `found`, the one
trigger that on its own would not have launched it, so the log and Program status misstate why the session ran.
Reordering the keys to routed, minted, found makes the recorded reason the launching trigger; found-only and
sibling-mint behaviour is unchanged.

Found by unit 4 of run 2026-10-21-3-throughput-0-1 (EN-MVI04PCHPZOI, PR #548), recorded in its unit-end `found`
list (not minted there: authorisation.mint none); minted at the program 2026-10-21-3 boundary under mint slot 3.
The change is chain runtime: it acts only on programs initialised after the operator's next `orbit update`.

## Investigation

Root-cause hypothesis: `handoverReason` selects `found` before the immediate-review triggers, while
`foundOnly` and `deferDiscoveries` correctly keep mixed unit-ends out of deferral. Mixed found+minted and
found+routed boundary cases should therefore launch review but fail their expected pending reason on the
parent code. Reordering only the reason picker should make those cases pass without changing deferral.

Confirmed before the fix: `node --test --test-name-pattern 'unit boundary records|still launches a session at once'
tests/program-boundary.test.mjs tests/program-runtime.test.mjs` failed five cases: found+minted,
found+routed and found+routed+minted in the boundary table, plus both mixed runtime cases. Each returned
`found` instead of the immediate-review trigger. The fix only reorders `handoverReason`'s keys; the callers,
found-only deferral and sibling-mint fallback keep their existing logic. A caller/nearby-pattern search found
no additional reason-priority picker needing a sibling fix.
