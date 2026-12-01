---
id: T-MW1GF6V6T2MA
title: "Measure test selection with orbit test affected --measure, run it once and report the misses"
type: EN
status: DONE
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
    done: true
    covers: behaviour-test
    text: "On a scratch git repository with a test that executes a module through a transitive import and has no coverage row, `orbit test affected --measure --json` reports that module and test as an unselected pair; a module the same run executes through a mapped test is not reported. The planted pair is one current `orbit test affected` selection misses, and the test proves that too."
    check:
      command: "grep -qF 'measure reports a transitive reader with no coverage row as an unselected pair, and not a mapped one' tests/test-affected-measure.test.mjs && node --test tests/test-affected-measure.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "A failed or partial traced run reports the measurement as incomplete with a nonzero exit, never as no gaps. The output states what the trace cannot see (files read by shell children, and any others found while building it)."
    check:
      command: "grep -qF 'a failed traced run reports the measurement incomplete and exits nonzero' tests/test-affected-measure.test.mjs && grep -qF 'measure names a shell child read as a blind spot' tests/test-affected-measure.test.mjs && node --test tests/test-affected-measure.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "--measure writes no coverage map and no tracked file; its trace data stays under a temporary folder or an explicit output path. Plain `orbit test affected` output is unchanged and still runs no suite."
    check:
      command: "grep -qF 'measure writes no coverage map and no tracked file' tests/test-affected-measure.test.mjs && node --test tests/test-affected-measure.test.mjs tests/test-affected.test.mjs tests/ops-test-affected.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/BATCH.md's test-selection section describes --measure, its cost, its blind spots and that it is a side run; docs/research/test-reliability.md's R7 points at the command as built; bin/orbit's usage names it; changelog.d/t-mw1gf6v6t2ma.md says what the next orbit update adds."
    check:
      command: "grep -q 'affected --measure' docs/BATCH.md && grep -q -- '--measure' bin/orbit && grep -q -- '--measure' changelog.d/t-mw1gf6v6t2ma.md && grep -q 'T-MW1GF6V6T2MA' docs/research/test-reliability.md"
      expected_exit: 0
  - id: AC5
    done: true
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
actuals: { model: gpt-6-astra, harness: codex, session: 01a23075-70d6-7ef3-95fb-89128a411782, usage: { input: 150744, cache_read: 19377408, output: 74026 }, context_pct: 80.1 }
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

## Agent decisions

Agent decision (2026-12-01, yolo): compare V8 execution coverage and Node read observations against the current static selector and maps, with a computed transitive fixture and one primary map row for the probe. Why: static depth-four discovery replaced the hand-maintained extras after this task was written. Alternatives: recreate an extra-map file (rejected: the current repository explicitly forbids keeping those files); use a literal depth-two fixture (rejected: current selection already covers it).
Agent decision (2026-12-01, yolo): retain raw trace evidence and the report in a fresh temporary folder and treat missing test traces as incomplete. Why: this preserves evidence without tracked writes and prevents a partial suite from reporting no gaps. Alternatives: delete evidence immediately (rejected: mutation sampling needs inspectable evidence); infer completion from exit zero alone (rejected: a partial script can exit zero).

Agent decision (2026-12-01, yolo): sample ten execution pairs across chain, lib, ops and plugin roots in a disposable clone, checking both bare node --test and the suite's audit preload. Why: this separates real transitive test failures from bootstrap-only dependencies. Alternatives: add all observed reads directly to maps (rejected: reads do not prove behavioural coupling); sample only with the preload (rejected: that would hide bootstrap-only failures).

Agent decision (2026-12-01, yolo): report conservative execution-only counts recovered from the single authorized trace, discard ambiguous PID-only read records, and fix future attribution with unique process records. Why: the long run demonstrated real PID reuse, while test URLs and inherited per-test coverage directories preserve execution attribution. Alternatives: trust the original PID-only counts (rejected: they can assign another process to the wrong test); run another full trace (rejected: the operator authorized only one).

## Found work

BF-MX4DKULVG5DN — Close test-selection gaps confirmed by the first execution measurement. Eight ordinary-test failures and two bootstrap-only failures reproduced from passing scratch baselines; no discovered routes are added by this task.

## Measure result

Ran the single authorized trace on 2026-12-01 with
`bin/orbit load run --priority side -- bin/orbit test affected --measure --json`.
The branch was at the fetched main tip, `4d6e8c229ac86e3e037aebba7d3af4aa6a8d01ab`, when measurement started.
The suite ran 6,125 tests: 6,096 passed, 28 failed and one skipped, in 4,297.377 seconds (71.6 minutes).
It exited 1; this measurement is **incomplete**, not suite-green evidence. Trace artifacts occupy about
9.39 GB. Local affected checks were also running; a captured load diagnostic reached 145 on eight cores.

The run exposed PID reuse in the first probe implementation. The shipped probe now uses unique process
records and coverage timestamps, with a regression for reused PIDs and sanitized child attribution.
No second full trace was run. For this first report, raw V8 execution coverage was re-attributed using each
primary coverage file's unique executed test URL and descendants' inherited per-test directories; all 296
primary tests were recovered without ambiguous test URLs. All PID-only read records were excluded, as was
one truncated child coverage JSON file. The following are conservative **execution-only** counts, compared
with the final selector and maps, not the original probe's ambiguous combined read/execution counts.

Observed execution pairs: **24,397**. Unselected execution pairs: **11,429**.

| Runtime root | Unselected execution pairs |
| --- | ---: |
| lib | 7,221 |
| ops | 1,819 |
| plugin | 1,436 |
| chain | 951 |
| codex | 2 |
| bin | 0 |
| claude | 0 |
| zsh | 0 |
| .githooks | 0 |
| install.sh | 0 |

Experimental executions observed: 0. Zero counts do not establish shell coverage: shell-child reads are a
blind spot. The failed traced files were backlog-state, ops-help, ops-load, ops-ui, ops-worktrees,
pty-run-teardown and router-child-request. Evidence includes process-inspection/PTY deadlines and fixture
races; the overloaded traced run cannot establish a product regression.

### Scratch mutation sample

Ten pairs across four roots were sampled in a disposable clone with a temporary HOME. For every pair,
append `throw new Error("MEASURE_MUTATION")` to the module, run its test, then restore the module.
All five distinct baseline test files passed both bare `node --test <test>` and
`node --import ./tests/helpers/backlog-read-audit.mjs --test <test>`.
Mutations were never committed. Every failing sample printed the mutation marker.

| Module | Test | Bare test with broken module | With suite audit preload |
| --- | --- | --- | --- |
| `chain/base-verdict.mjs` | `tests/backlog-map.test.mjs` | pass (0) | fails (1) |
| `plugin/lib/config.mjs` | `tests/backlog-map.test.mjs` | pass (0) | fails (1) |
| `lib/router/profiles.mjs` | `tests/agent-deck.test.mjs` | fails (1) | fails (1) |
| `chain/mirror.mjs` | `tests/agent-deck.test.mjs` | fails (1) | fails (1) |
| `ops/mirror_progress.mjs` | `tests/agent-deck.test.mjs` | fails (1) | fails (1) |
| `plugin/lib/rule-guard.mjs` | `tests/agent-deck.test.mjs` | fails (1) | fails (1) |
| `lib/ui-design.mjs` | `tests/antigravity-adapter.test.mjs` | fails (1) | fails (1) |
| `lib/seedling-intake.mjs` | `tests/antigravity-adapter.test.mjs` | fails (1) | fails (1) |
| `lib/router/codex-controls.mjs` | `tests/aristotle-research.test.mjs` | fails (1) | fails (1) |
| `plugin/lib/installed.mjs` | `tests/aristotle-brief.test.mjs` | fails (1) | fails (1) |

Eight pairs fail under ordinary test execution. The other two are bootstrap dependencies introduced by the
suite's actual audit preload. These top-level throws confirm execution coupling, not a production defect rate
or sensitivity to every possible behavioural change. All ten pairs remain unselected in the recovered report.
Confirmed gaps are recorded in **BF-MX4DKULVG5DN**; this task adds no discovered coverage routes.

Local evidence is retained in temporary folders: `orbit-test-measure-WxNiJN` contains `suite.log`, raw
coverage and `report-reviewed.json` (the conservative result); `orbit-measure-mutations-pVBDos` contains
`samples.json` and passing-baseline/mutation logs. The original `report.json` is retained for diagnosis,
but its PID-only pair counts are not used here.

**Recommendation:** propose one manual side measurement per month for three runs, starting after
BF-MX4DKULVG5DN lands and on an otherwise quiet machine; the operator decides whether to adopt that cadence.
Reassess once fewer than five new confirmed pairs are found. The eight ordinary failures justify retaining
the probe, while the 71.6-minute/9.39-GB first run argues against adding it to routine CI. No schedule,
CI job or recurring run is added.

## Local validation

The final affected selection names 144 files, identical to the list executed locally. The concurrent local run
had 18 failed cases in five files; all 18 passed when rerun serially after the traced suite ended, without changing
those tests or their deadlines. The final probe, PID-reuse regression, static safety, environment isolation,
review inventory, operator docs and generality scan passed together (70 tests). ShellCheck passes for bin/orbit.
AC1–AC5 are locally verified. AC6 remains unset locally: final-head ci-ok supplies the PR's suite-green evidence.
The pre-screen predicts 2,648 seconds for 145 files including its floor, so it falls open to the full Linux matrix.
This closure is proposed only, conditional on final-head ci-ok and the operator's personal review and merge.
