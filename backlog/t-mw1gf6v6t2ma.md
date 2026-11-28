---
id: T-MW1GF6V6T2MA
title: "Measure test selection with orbit test affected --measure, run it once and report the misses"
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: agent, via: einstein, note: "~/orbit-dev-ideas/einstein/2026-11-04-signal-scan-8cde3701/PROPOSALS.md", run: "2026-11-04-signal-scan-8cde3701" }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "On a scratch git repository with a test that executes a module through a transitive import and has no coverage row, `orbit test affected --measure --json` reports that module and test as an unselected pair; a module the same run executes through a mapped test is not reported. The planted pair is one current `orbit test affected` selection misses, and the test proves that too."
    check:
      command: "grep -qF 'measure reports a transitive reader with no coverage row as an unselected pair, and not a mapped one' tests/test-affected-measure.test.mjs && node --test tests/test-affected-measure.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: "A failed or partial traced run reports the measurement as incomplete with a nonzero exit, never as no gaps. The output states what the trace cannot see (files read by shell children, and any others found while building it)."
    check:
      command: "grep -qF 'a failed traced run reports the measurement incomplete and exits nonzero' tests/test-affected-measure.test.mjs && grep -qF 'measure names a shell child read as a blind spot' tests/test-affected-measure.test.mjs && node --test tests/test-affected-measure.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: behaviour-test
    text: "--measure writes no coverage map and no tracked file; its trace data stays under a temporary folder or an explicit output path. Plain `orbit test affected` output is unchanged and still runs no suite."
    check:
      command: "grep -qF 'measure writes no coverage map and no tracked file' tests/test-affected-measure.test.mjs && node --test tests/test-affected-measure.test.mjs tests/test-affected.test.mjs tests/ops-test-affected.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: docs-updated
    text: "docs/BATCH.md's test-selection section describes --measure, its cost, its blind spots and that it is a side run; docs/research/test-reliability.md's R7 points at the command as built; bin/orbit's usage names it; changelog.d/t-mw1gf6v6t2ma.md says what the next orbit update adds."
    check:
      command: "grep -q 'affected --measure' docs/BATCH.md && grep -q -- '--measure' bin/orbit && grep -q -- '--measure' changelog.d/t-mw1gf6v6t2ma.md && grep -q 'T-MW1GF6V6T2MA' docs/research/test-reliability.md"
      expected_exit: 0
  - id: AC5
    text: "The agent runs the measurement once on the merged-up branch with `orbit load run --priority side`. The task body has a `## Measure result` section, repeated in the PR body: number of unselected pairs by runtime root, and for up to ten of them whether the test really fails when its module is broken, recorded in a scratch copy and never committed. It ends with a recommendation: stop, because under a handful of new pairs were found or the sampled pairs do not fail; or a cadence for the operator to decide. No schedule, CI job or recurring run is added by this task. Confirmed pairs go to one found-work task, not into this task's maps."
    check:
      command: "grep -qs '^## Measure result' backlog/t-mw1gf6v6t2ma.md backlog/archive/t-mw1gf6v6t2ma.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/test_affected.mjs }
    - { kind: path, ref: tests/helpers/backlog-read-audit.mjs }
    - { kind: doc, ref: docs/research/test-reliability.md }
  outputs:
    - { kind: interface, ref: "orbit test affected --measure [--json]", ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/test-affected-measure.test.mjs, ac: [AC1, AC2, AC3] }
    - { kind: doc, ref: docs/BATCH.md, ac: [AC4] }
    - { kind: path, ref: backlog/t-mw1gf6v6t2ma.md, ac: [AC5] }
  effects:
    writes: [ops/test_affected.mjs, ops/test_affected_trace.mjs, tests/test-affected-measure.test.mjs, tests/fixtures/review-coverage.json, tests/fixtures/review-coverage-extra/test-affected-measure.json, docs/REVIEW.md, docs/BATCH.md, docs/research/test-reliability.md, bin/orbit, lib/operator-help.mjs, changelog.d/t-mw1gf6v6t2ma.md, backlog/t-mw1gf6v6t2ma.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still wanted; nothing is built. `--measure` appears only in docs/research/test-reliability.md (R7, now at about
lines 633-639), which still calls two tasks open that are DONE. The usage strings that change are in bin/orbit,
lib/operator-help.mjs and ops/test_affected.mjs. Since this was written the pull-request pre-screen has landed, so
a selection miss now first shows on the push run on `main`, which makes the measurement more useful.

The checks grepped single words ('planted', 'incomplete', 'shell', 'writes no'), which a comment could satisfy.
Each now greps for a named test (the names are in the checks). AC4's changelog half is the fragment,
changelog.d/t-mw1gf6v6t2ma.md, and it also requires docs/research/test-reliability.md to name this task, since a
grep for the command there would already match. All checks fail today.

AC5 stays a review item: one full suite run through the side slot (`orbit load run --priority side`), which the
text below already approves, taking about a quarter of an hour on this machine.

ops/test_affected.mjs is on the Router's high severity list, and bin/orbit on the medium one: `consequence: high`.
Files this task creates: ops/test_affected_trace.mjs (or the trace inside ops/test_affected.mjs),
tests/test-affected-measure.test.mjs, its coverage map row and the fragment. T-MVTP1SFJ014Q closes known selection
gaps and is better landed first; it is not a prerequisite. ops/test_affected.mjs is also written by
BF-MWX9MNRAR3RJ and T-MWLQQKKD55W0: whichever lands later merges `origin/main` first.

Test-selection gaps keep being fixed one incident at a time, because `orbit test affected` relies on hand-kept rows and
nothing measures what tests really execute. This task builds the guard R7 names, then uses it once to find out whether
it is worth keeping.

`docs/research/test-reliability.md:626-632` (R7) names `orbit test affected --measure` as the permanent form of the
execution-count probe, and the flag appears nowhere else. `AGENTS.md` tells unit agents not to run `npm test`, so a miss
surfaces in CI.

## Evidence

From PROPOSALS.md P2: 37 selection tasks from 2026-10-20 to 2026-11-03, 36 DONE, 16 citing a CI-surfaced failure. Static
import closure over 251 tests: direct pairs 554, unselected 0; depth 2, 2,275 pairs, 2,064 unselected; a ceiling on reach,
not a miss rate. Replay since 10-19: 10 of 277 runtime PRs had a later test edit not selected (3.6%), an estimate that uses
today's maps and counts planned edits too. 8 tasks with recorded cost total $113. Current miss rate: low to medium
confidence. The rule-based guards of 10-29 and 10-30 may have closed most of the gap, and this run is how to find out.

## Decisions

Operator decision (2026-11-04): graduate P2 with solution A, gated: build `--measure` and run it once; the task ends with a report of new pairs and whether they really fail, and any cadence is a later decision.
Operator decision (2026-11-04): the task's agent runs the first trace once with `orbit load run --priority side`; this is the operator's approval for that single run.

## How

- `tests/helpers/backlog-read-audit.mjs` is the precedent: a preload carried to child Node processes through
  `NODE_OPTIONS`, which keeps the originating test across `node -e` reads. `package.json`'s `test` script already imports it,
  so the trace must sit beside it without disturbing it.
- Selection stays in `ops/test_affected.mjs`; reuse its map reading and rules to decide whether a pair is selected.
  `docs/BATCH.md:817` says no import graph runs: `--measure` observes execution and does not change selection.
- The runtime roots are the same ones `tests/review-inventory.test.mjs` uses. Experimental modules are out of scope for
  selection here, as T-MVTP1SFJ014Q covers them; report them separately if the trace sees them.
- A dispatched agent reaches a full suite only through the side slot. If it refuses or the sandbox blocks the run, record
  that in the result section and route the task instead of working round it.

## Tests

`tests/test-affected-measure.test.mjs` (new), running the command as a child process on a scratch repository with a temporary
HOME and `withoutOrbitEnv`: the planted transitive reader of AC1; a mapped module not reported; a failing suite reported as
incomplete; a shell child's read named as a blind spot; no tracked file changed; malformed map exits 2.

Related: T-MVTP1SFJ014Q (open, narrower), and archived T-MVHYZZDWNKQQ, T-MVNF9LEZUQLE, T-MVKXJZQ2138Y and T-MVKYS8COSVC5.
