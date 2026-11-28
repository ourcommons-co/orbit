---
id: BF-MVHR4ZHST9PG
title: Keep chain status commands from deleting expired holds
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With an expired HOLD in fixture run folders, both chain run status and chain program status leave it and the complete fixture tree unchanged; execution paths retain expired-hold cleanup. The regression fails before the fix."
    check:
      command: "node --test tests/run.test.mjs tests/program-state.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-21-3-legibility-0-1, unit: 2, model: "claude-opus-5-5[1m]", harness: claude, pr: 565, cost_usd: 2.67, cycle_minutes: 16, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

The existing chain run/program status paths can call readHold, which takes a lock and deletes an expired HOLD while answering a status query. Use non-mutating hold observation in status paths while retaining cleanup for execution paths.

## Evidence and root-cause hypothesis

Found while implementing NF-MVHOHCVE1WJ5: its expired-HOLD fixture digest changed when the summary used
the default `loadProgram` reader. `chain/usage-limit.mjs` removes expired holds under a lock;
`loadProgram` and `runStatus`'s decision path use that reader. This task's parent adds a `readOnly`
option for the new aggregate command; the existing chain status commands still need to use it.
Confirm with child-process calls to both existing status commands over an expired fixture hold.

## Tests that prove it

- A named regression next to the status tests in `tests/run.test.mjs` and `tests/program-state.test.mjs`:
  temporary HOME, fixture repository/run folders, expired HOLD, byte digest unchanged after status.
- Active and malformed HOLD files remain effective holds and unchanged after status. Execution retains
  its existing cleanup tests, proving the fix does not weaken allowance enforcement.
- Use the existing fixture helpers and `withoutOrbitEnv`; never read the operator's live run folders.

## Agent decisions

- Agent decision (2026-10-22, yolo): `runStatus` loads the member program read-only itself (when the caller gave no program context) and passes `readOnly` to `decide`, which hands it to `readHold`; `queryProgram` loads with `readOnly: !write`. Why: it reuses the parent's `readOnly` option at the two status entry points and leaves every execution reader (`next`, `preflight`, launch, `boundary`) on the removing default. Alternatives: make `readHold` read-only by default and opt execution in (rejected: every execution caller would change, widening a chain-runtime change mid-program); derive read-only from `decide`'s `revalidate: false` (rejected: couples two unrelated meanings in one flag).
