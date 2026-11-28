---
id: BF-MVRU3BTRVF7N
title: Give tests/helpers/probe.mjs an LC_ALL=C ps reading and extend R5's static rule to raw ps probes
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "tests/static-safety.test.mjs's R5 rule refuses a raw `ps` call in tests/ as it refuses raw pgrep: its samples include `spawnSync('ps', ['-o', 'pid=', '-p', pid])` and a shell `ps -p` inside `sh -c` as refused, and a fake ps a test writes as allowed; the rule finds the raw ps calls in today's tests before they are converted."
    check:
      command: "grep -qE \"spawnSync\\('ps'\" tests/static-safety.test.mjs && node --test tests/static-safety.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: regression-test
    text: "tests/helpers/probe.mjs exports a ps reading, beside probe, waitForExit and publish, that runs under LC_ALL=C and answers alive, dead or unknown, never dead for a failed spawn, a nonzero exit with stderr or output that is not ps rows; tests/probe.test.mjs drives each case with a fake ps on PATH. (The private ps listing waitForExit prints on failure is not that reading.)"
    check:
      command: "node --input-type=module -e \"import * as p from './tests/helpers/probe.mjs'; process.exit(Object.keys(p).some((k) => !['probe', 'waitForExit', 'publish'].includes(k)) ? 0 : 1)\" && node --test tests/probe.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    text: "docs/research/test-reliability.md's R5 names the ps guard as written and no longer lists raw ps probes under the guard to write."
    check:
      command: "! grep -q 'rule for raw .ps. probes' docs/research/test-reliability.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 8.413899, session: 73cce767-e573-43d3-9608-49290f33d317, usage: { input: 1604, cache_creation: 170201, cache_read: 6115755, output: 69298 } }
---

R5 of docs/research/test-reliability.md: a probe answers alive, dead or unknown, never one of two. T-MVNF9MAJRL1D gave
tests/helpers/probe.mjs `probe` (pgrep under `LC_ALL=C`) and made tests/static-safety.test.mjs refuse a raw pgrep in
tests/. Raw `ps` probes still read a failed or empty reading as a state, without `LC_ALL=C`: program-dry-launch (stub
state), acceptance-evidence (`/bin/ps` reaping checks, around line 124), refresh-check-timeout, acceptance-timeout,
ops-tokens, ops-ui `psRows`, dispatch-headless (around line 32) and backlog-lint (around line 160). The report's R5
lists "the same rule for raw `ps` probes" as the guard still to write.

Add a ps reading to tests/helpers/probe.mjs beside `probe` (same tri-state contract, same byte locale), convert the
raw ps calls to it, and extend the R5 rule in tests/static-safety.test.mjs to raw ps, with a fake ps a test writes
and claims about production source left alone as they are for pgrep. Production code's own ps calls are out of scope.

Found by the p14-test-guards unit (batches/p14-test-guards/CURSOR.md:12), repeated in program 2026-10-27-1 log line
179. The existsSync-then-parse half of R5 is BF-MVRU3BWX0TC5; both edit R5's "Guard to write" sentence in
test-reliability.md, so the second to land rebases that line.

Operator decision (2026-10-28): mint as two bugfix tasks, this one for raw ps and BF-MVRU3BWX0TC5 for
existsSync-then-parse, since they touch different files and land independently, like the R1 to R4 guard tasks.

## Tests that prove it

- An `R5: ...` case in tests/static-safety.test.mjs with refused and allowed ps samples, run once against the parent
  commit to show it finds today's raw calls.
- Cases in tests/probe.test.mjs for the ps reading: alive, dead, and unknown on a failed spawn, a nonzero exit with
  stderr, and unparsable output, each with a fake ps on PATH.

## Cause (2026-10-30)

Reproduced: a new `R5: ... never raw ps` case in tests/static-safety.test.mjs, run on the parent commit (6ecc0c8c)
before any conversion, listed 24 raw `ps` calls in 13 files: acceptance-evidence (7), backlog-lint (4),
program-dry-launch (2), design-map (2), ops-load (2), and one each in acceptance-timeout, dispatch-headless,
ops-help, ops-menu-pty-teardown, ops-tokens, ops-ui and refresh-check-timeout. Each ran `ps` without `LC_ALL=C`,
and 19 read `stdout.trim()` or `status === 1` straight as a state, so a failed spawn (`r.stdout` undefined),
a nonzero exit with stderr (macOS `ps: process id too large`, `ps: sysctl: Operation not permitted`) or output
that is not rows passed as "ended" or "reaped"; ops-tokens and backlog-lint checked status but still dropped a
success that printed nothing. Cause: no shared ps reading existed beside `probe`, so each test wrote its own
two-state reading, and the R5 rule only knew pgrep. Fix: `readPs` and `exited` in tests/helpers/probe.mjs (same
tri-state contract and byte locale as `probe`), every call converted or allowed with a reason, and the rule
extended to `ps`, so the next raw call fails static-safety.

## Agent decisions

Agent decision (2026-10-30, yolo): add `exited(pid)` beside `readPs` rather than inline the dead-or-zombie judgement at each site. Why: ten sites made the same three-way decision (dead, zombie, running) and an unknown reading has to throw at every one; a single helper keeps that from drifting back to two states. Alternatives: inline `readPs` + stat check at each site (rejected: repeats the branch the rule exists to guard); make `readPs` itself answer `ended` (rejected: ops-ui, backlog-lint and acceptance-evidence need the rows, not a verdict).
Agent decision (2026-10-30, yolo): mark two calls `probe-allow` instead of converting them: dispatch-headless's stub provider logs its own pgid from a CommonJS script, and ops-load's failure-evidence capture records the raw `ps` table with its status. Why: neither reads a state from the result. Alternatives: load probe.mjs into the stub through createRequire (rejected: the stub stands in for a provider and should not depend on test helpers); convert the evidence capture to readPs (rejected: the capture exists to keep the raw reading, status and all).
