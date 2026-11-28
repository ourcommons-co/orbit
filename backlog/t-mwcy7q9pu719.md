---
id: T-MWCY7Q9PU719
title: Count a landing's tool evidence from its newest ci-ok run, not any run on the head
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-12
origin: { by: operator }
kind: bugfix
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`verificationStrength` in ops/einstein_scan.mjs, given a `statusCheckRollup` with a `ci-ok` CheckRun with conclusion SUCCESS from an older workflow run and one with conclusion FAILURE from a newer run on the same head (run ids in `detailsUrl`, later `startedAt`), does not return `tool`. An older failure and a newer success still return `tool`. Before the fix it returns `tool` for the first."
    check: { command: "node --test tests/einstein-scan.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 3.468087, session: 1cd2f12b-7866-441b-b85e-58d5d2b8b92e, usage: { input: 33, cache_creation: 73528, cache_read: 1429047, output: 11363 }, context_pct: 10.5 }
---

Found work from T-MWC079SDZBEV (a sibling of its bug). `verificationStrength` in ops/einstein_scan.mjs:61 calls a
landing's evidence `tool` when any `ci-ok` entry of `statusCheckRollup` succeeded. GitHub keeps the check runs of every
workflow run on a head, so a pull request whose first run passed and whose newer run on the same head failed still
reads as tool-verified. Judge `ci-ok` by its newest run, as `ciState` in lib/status.mjs does: `ciState(pr.statusCheckRollup) === 'success'`,
or count over `newestRuns` from lib/status.mjs, rather than copying the grouping.

## Tests that prove it

- The reported input as its own named case next to the `verificationStrength` assertions in
  tests/einstein-scan.test.mjs: an older passing `ci-ok` and a newer failing one do not read `tool`; an older failing
  one and a newer passing one do.
- A failure mode: a `ci-ok` entry with a malformed `detailsUrl` and no `startedAt` that failed still keeps the landing
  from reading `tool`.

## Cause

Reproduced on the parent commit (8a5688a4): `node --test --test-name-pattern='verification strength' tests/einstein-scan.test.mjs`
failed twice with `'tool' !== 'none'`: for an older passing `ci-ok` (run 42764789781) beside a newer failing one (run
42798261611) on the same head, and for a passing run beside a failed entry with a malformed `detailsUrl` and no
`startedAt`.

Hypothesis (confirmed): ops/einstein_scan.mjs:61 asked whether `.some` `ci-ok` entry of the whole `statusCheckRollup`
succeeded, so a superseded run's pass stayed tool evidence. Would be refuted if the rollup held only the newest run; it
holds both, as the test input shows. Fix: `verificationStrength` asks `ciState(pr.statusCheckRollup) === 'success'`
(lib/status.mjs), which judges `ci-ok` by its newest run, always counts an entry no run can place, and lets one failure
or outstanding job in that run outweigh a duplicate success.

Agent decision (2026-11-12, yolo): reuse `ciState` whole, and give the test fixtures the `status: 'COMPLETED'` a real CheckRun carries. Why: one definition of a green `ci-ok` for the lander, `orbit status` and the scan, and a run still going is no verdict. Alternatives: count successes over `newestRuns` in the scan (rejected: a second copy of the judging that can drift from `ciState`); keep the fixtures without `status` by loosening `ciState` (rejected: changes the lander's reading for a test's convenience).

Found work: T-MWD9GKITRZ32, the merged-unit `ci` reading in chain/program-runtime.mjs:200 judges every run on the head.
