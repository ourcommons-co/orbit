---
id: BF-MVTEXCPRUDP7
title: Publish BACKLOG live-scan generation counters atomically
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The live command in ops/backlog_view.mjs publishes <cache>/gen with a same-directory temporary write and rename, so ops_view.sh regen cannot read a counter truncated in place. A named regression 'backlog generations: counter is replaced whole' fails on the parent and passes after the fix."
    check:
      command: "grep -q 'backlog generations: counter is replaced whole' tests/ops-backlog.test.mjs && node --test --test-name-pattern='backlog generations: counter is replaced whole' tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Named backlog-generation tests run the live command with a missing generation and with an existing generation, proving first publication is 1 and each completed live scan increments once. Preserve the existing invalid-value fallback to 0 and regen's one reload per published generation."
    check:
      command: "grep -q 'backlog generations: missing and existing counters' tests/ops-backlog.test.mjs && node --test --test-name-pattern='backlog generations:' tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a18a5d-bdef-7241-8432-bf22000c7420, usage: { input: 60260, cache_read: 732800, output: 5419 } }
---

## Summary

Found while implementing BF-MVT4YWKHN675 (the five Ops pane counters). The BACKLOG
live scan still calls `writeFileSync(join(dir, 'gen'), ...)` at ops/backlog_view.mjs:767,
after publishing live.json and drawing the rows. This truncates the visible counter.
The unlocked reader `regen` at ops/ops_view.sh:483-489 can observe an empty counter
and issue a reload for a transient invalid generation. This is a source-inspection
finding; no separate user-visible BACKLOG failure has been reproduced.

## How

Add the named regression before changing production and record its parent failure.
Hypothesis: the in-place write exposes an empty file to regen; a static write-form
check or controlled read during publication can confirm it. An already atomic writer
would refute it. Consult the routed design map after reproduction and before the fix.
Use the existing `publish` alias for `writeAtomic` at ops/backlog_view.mjs:656, as
adjacent live.json and row writes already do, if the investigation confirms the cause.
Keep scan cadence, generation arithmetic, draw ordering and reload behavior unchanged.
Search for sibling generation writers and record further findings separately.

## Tests that prove it

- `backlog generations: counter is replaced whole`: source-form check or deterministic
  publication seam next to the live-command tests in tests/ops-backlog.test.mjs, red
  before the fix and green after it; do not rely on sleeps to catch a short write window.
- `backlog generations: missing and existing counters`: invoke the real live command
  with fixture state, including missing and invalid counters (the failure-mode inputs),
  then a second scan; verify fallback to 0 and one increment per completed scan.
- Exercise ops_view.sh regen against a published counter: reload once, then no reload
  without a generation change. Existing live-scan and full CI tests remain green.

Related: BF-MVT4YWKHN675 and BF-MVRMU9YGISC2. No dependency: this publisher can be fixed
independently. Duplicate search covered backlog, archive and generation/atomic git history.

## Reproduction and root cause

Parent: `f2ae300e1272dab7a5d85e37e98f1fe77813fc1b`. Before changing production,
`node --test --test-name-pattern='backlog generations:' tests/ops-backlog.test.mjs`
exited 1: `backlog generations: counter is replaced whole` failed because a reader
holding the old counter open read `42\n` instead of `41\n` after the live command.
The missing, invalid, empty and existing counter cases passed on the parent.

Root-cause hypothesis (before the fix): `writeFileSync` at `ops/backlog_view.mjs:767`
truncates the published counter in place, allowing the unlocked reader at
`ops/ops_view.sh:483-489` to observe an empty generation during publication.
An old open reader changing across publication confirms the in-place write; an
unchanged old reader and a new value at the path would refute it. The regression
confirmed the in-place write deterministically; no timing race or separate
user-visible BACKLOG failure was reproduced.

Agent decision (2026-10-30, yolo): Use an open counter reader across the real live command as the regression. Why: it deterministically distinguishes replacement from in-place mutation without adding a production seam. Alternatives: source-form assertion (rejected: coupled to spelling rather than observed file behavior); sleep-based concurrent reader (rejected: the short truncate window would make the test flaky).

## Design map

Consulted after the parent failure and hypothesis, before the production fix.
Domains: testing-and-verification, code-design-and-refactoring, reliability-and-operations
Queries (project first, then one per domain):
- project: "what broke when BACKLOG live scan generation counter publication changed"
- testing-and-verification: "Prefer deterministic reader assertions over sleeps when testing atomic counter publication"
- code-design-and-refactoring: "Prefer the existing atomic publication helper over a new write path when fixing a shared counter"
- reliability-and-operations: "Prefer temporary file and rename over truncating a counter read without locks"
- PHA26E1F24F87C0F0D38ED-S1-RELOAD_ON_NEW_ROWS_GENERATION: applied: real `ops_view.sh regen` assertions reload once per published generation and remain silent on an unchanged counter.
- SEAG-13B-REALISM_OVER_ISOLATION: applied: both named tests run the real live command and filesystem; no publisher mocks or production test seam.
- none found (code-design-and-refactoring): returned extraction/inheritance directives did not fit reuse of an existing helper.
- none found (reliability-and-operations): returned broker, service and transaction directives did not fit local counter publication.

## Fix

Use the existing `publish = writeAtomic` alias for the counter, like adjacent
`live.json` and row writes. `plugin/lib/state.mjs:6-17` writes a complete temporary
file in a private directory beside the target, then renames it over the target.
Readers retain the previous complete file or open the new complete file. Scan
cadence, fallback arithmetic, draw ordering and the reload consumer stay unchanged.

## Validation and sibling search

- AC1's exact check passed after the fix (1 test).
- AC2's exact check passed after the fix (6 tests, including four input cases).
- AC3 remains unset locally; proposed closure is conditional on the final PR head's
  required `ci-ok` success. The full suite runs in CI, per AGENTS.md.
- Searched generation writes in `ops/`, `plugin/lib/` and `lib/`. The menu and five
  live pane publishers in `ops/ops_menu.zsh` already use temporary files and `mv`;
  `ops_view.sh` writes `seen` acknowledgements, not published generation counters.
  No additional unsafe generation publisher found; no found-work task minted.
- Lesson: none. The violated invariant is captured by the regression test.
