---
id: BF-MWHWB8UY03O6
title: Make the reused-group freeze test wait for the record's holder, not just the child's receipt
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "'an old record for a reused group ID cannot release the new live group' in tests/run-update-freeze.test.mjs waits until the freeze record's holder carries a pgid before it reads it, and kills the group in a t.after even when an assertion fails, so a slow runner neither throws `Cannot read properties of undefined (reading 'holder')` nor leaves the group alive to hang the shard. Run with the record write delayed (a fixture wrapper that sleeps before the CLI records its holder), it passes; on the code before the fix it fails."
    check:
      command: "node --test --test-name-pattern='reused group ID' tests/run-update-freeze.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 36.648858, session: c795236b-b90e-48be-a4bf-15d1266b9a12, usage: { input: 566, cache_creation: 1105701, cache_read: 108846031, output: 301589 }, context_pct: 60.1 }
---

Found on pull request #1288 (Morse), CI run 43716872371, Ubuntu shard 2, 2026-11-15: the test at
tests/run-update-freeze.test.mjs:181 waits only for the child's `ready` receipt, then reads
`readFreezes(...).records.find(r => r.holder?.pgid)`. On a slow runner the child wrote its receipt before
lib/run-update-freeze-cli.mjs recorded the holder, so `current` was undefined and line 187 threw on `current.holder`.
The test then never reached `process.kill(-current.holder.pgid)`: the child group (a `setInterval` loop) stayed alive,
the test file never exited, and the shard ran until the job was cancelled 24 minutes later. The test passed 3 of 3
locally; nothing in that pull request touches the freeze code.

Root-cause hypothesis: the receipt and the record are two independent writes with no order the test can rely on.
Confirm by delaying the CLI's record write in a fixture and watching the test fail as on CI.

## How

Wait with the file's own `until` for a record whose holder has a pgid, and register the group's kill in `t.after`
before any assertion, so a failure can never leave it running.
