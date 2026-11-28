---
id: CH-MWBIV9JIE0RZ
title: Run macOS only on the schedule and on demand, with the Darwin subset on landing behind one flag
type: CH
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "One flag beside `MACOS_ON_PR` in .github/workflows/test.yml, `MACOS_ON_LANDING`, decides whether a push to `main`, a push to `land/**` and a merge group run the Darwin subset. With it `'false'`, the value this task sets, `test-macos-subset` does not run on those events and `ci-ok` passes on `scope` and the three Ubuntu shards; with it `'true'`, today's rule holds unchanged (the subset must succeed unless the push is proven by exact SHA). Reversal is that one value and the job's `if:`. The test 'landing trees run no macOS unless MACOS_ON_LANDING is true' in tests/ci-macos-placement.test.mjs runs the `ci-ok` step's own script over both values for each event, and reads the job's `if:` from the workflow file."
    check:
      command: "grep -q 'landing trees run no macOS unless MACOS_ON_LANDING is true' tests/ci-macos-placement.test.mjs && node --test tests/ci-macos-placement.test.mjs tests/ci-workflow.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The green-base verdict and exact-SHA reuse follow the same placement: with the subset off landing, `chain/base-verdict.mjs` judges a `main` run with `scope` and the three Ubuntu shards as full evidence and reuse no longer asks that a macOS job executed; with it on, both behave as today. The placement is read from one place, not repeated as a constant. The test 'a main run without macOS is full evidence only when landing runs no macOS' in tests/base-verdict.test.mjs covers both values, and a run missing an Ubuntu shard is still refused under either."
    check:
      command: "grep -q 'a main run without macOS is full evidence only when landing runs no macOS' tests/base-verdict.test.mjs && node --test tests/base-verdict.test.mjs tests/ci-reuse-sha.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    done: true
    covers: behaviour-test
    text: "The lander judges a batch run that has no macOS job by its Ubuntu jobs: it lands a green one and classifies a red one, and never waits for, reruns or quarantines a Darwin job that the placement did not start. The test 'a batch run without a macOS job is judged on its Ubuntu jobs' in tests/land-path.test.mjs drives the lander's tick over a recorded run of that shape, green and red."
    check:
      command: "grep -q 'a batch run without a macOS job is judged on its Ubuntu jobs' tests/land-path.test.mjs && node --test tests/land-path.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: behaviour-test
    text: "The version gate is untouched: a commit is still eligible for a version tag only after a green `test-macos-full` on a scheduled or requested run (lib/versions.mjs, .github/workflows/version.yml), so `orbit update` never moves a machine to a commit macOS has not passed in full. The test 'a version still needs the full macOS suite when landing runs no macOS' in tests/orbit-versions.test.mjs asserts it against the changed workflow."
    check:
      command: "grep -q 'a version still needs the full macOS suite when landing runs no macOS' tests/orbit-versions.test.mjs && node --test tests/orbit-versions.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/REVIEW.md ('The Darwin subset', 'The full macOS suite'), docs/BATCH.md, docs/LAND.md and AGENTS.md step 2 describe the placement as built and name `MACOS_ON_LANDING` as the reversal. docs/REVIEW.md no longer says a Darwin defect waits 'up to twelve hours': it gives the two cron slots and says GitHub has started them 4 to 8.5 hours late, with gaps of 9 to 16 hours observed 2026-11-06 to 2026-11-10, and that a requested run answers in about 20 minutes. docs/BATCH.md's capacity sentence from macOS on every pull request is removed or dated. changelog.d/ch-mwbiv9jie0rz.md says what changes and how to reverse it."
    check:
      command: "grep -q 'MACOS_ON_LANDING' docs/REVIEW.md && grep -q 'MACOS_ON_LANDING' docs/BATCH.md && ! grep -q 'up to twelve hours' docs/REVIEW.md && test -f changelog.d/ch-mwbiv9jie0rz.md"
      expected_exit: 0
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence. This pull request changes .github/workflows/test.yml, so its pre-screen falls open to the three Ubuntu shards."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: .github/workflows/test.yml }
    - { kind: path, ref: chain/base-verdict.mjs }
    - { kind: path, ref: ops/land_path.mjs }
    - { kind: path, ref: lib/versions.mjs }
    - { kind: fixture, ref: tests/fixtures/darwin-tests.json }
  outputs:
    - { kind: path, ref: .github/workflows/test.yml, ac: [AC1] }
    - { kind: interface, ref: "chain/base-verdict.mjs", ac: [AC2] }
    - { kind: interface, ref: "orbit land", ac: [AC3] }
    - { kind: interface, ref: "lib/versions.mjs", ac: [AC4] }
    - { kind: doc, ref: docs/REVIEW.md, ac: [AC5] }
  effects:
    writes: [.github/workflows/test.yml, chain/base-verdict.mjs, ops/land.mjs, ops/land_path.mjs, tests/ci-macos-placement.test.mjs, tests/ci-workflow.test.mjs, tests/base-verdict.test.mjs, tests/ci-reuse-sha.test.mjs, tests/land-path.test.mjs, tests/orbit-versions.test.mjs, docs/REVIEW.md, docs/BATCH.md, docs/LAND.md, AGENTS.md, changelog.d/ch-mwbiv9jie0rz.md]
    changes: [ci-workflow, cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 12.999119, session: 671d8ed3-67d9-48da-a00d-30f5fb6fb9e4, usage: { input: 1154, cache_creation: 310996, cache_read: 8721235, output: 91747 }, context_pct: 34.2 }
---

Stop paying for a hosted Mac on every landing. The Darwin subset on pushes to `main` and `land/**` goes behind one
flag and is switched off; the full macOS suite keeps running on the schedule and on request, and still gates every
version tag.

Operator decision (2026-11-11): "Yes to the first two, and yes to all of the other options. Create a plan to do them all- land the concrete improvements first, and start investigating where you need more information". The first two were fixing the pull request body check and getting macOS off hosted runners (an owned runner, or the schedule only); the other options were splitting landing by change type, using the lander only when there is a queue, fixing the lander's wasted runs, evaluating a third-party batching queue, a cheaper required check, and fewer, larger pull requests.

## Why

Measured 2026-11-06 12:21 UTC (when macOS left pull requests, #1158) to 2026-11-11 00:42 UTC, over all 113 runs of
the test workflow that were not pull-request runs. Dollars are estimates from job durations rounded up to a minute at
list prices ($0.062 a minute macOS, $0.006 Linux), not billing figures.

| Trigger | Job | Executed | Result | Minutes | About, a month |
|---|---|---|---|---|---|
| push to `main` | `test-macos-subset` | 68 of 84 runs | 67 green, 1 cancelled with its whole run | 336 | $138 |
| push to `land/**` | `test-macos-subset` | 9 of 9 | 9 green | 45 | $19 |
| schedule | `test-macos-full` | 7 of 9 | 6 green, 1 red | 125 | $52 |
| requested | `test-macos-full` | 11 of 11 | 8 green, 3 red | 216 | $89 |

- Hosted macOS is still about 46% of Orbit's estimated Actions dollars, about $298 a month at this pace. The landing
  path is $157 of it, $0.31 a landing; at 26 landings a day it would be about $242.
- **The subset has caught nothing: 0 failures in 77 executed jobs.** Every red push run in the window was red on
  Linux or in `scope`.
- Of 19 macOS failures classified since 2026-10-26, one is a Darwin-only product defect (re-signalling a killed
  process group returns `EPERM`; tests/design-map-project.test.mjs, fixed in ops/design_map_distill.mjs). That file is
  not among the 17 in tests/fixtures/darwin-tests.json, so the subset would not have caught it either. The rest: one
  product race Linux also hit, 13 flakes or races in tests, one 360-minute hang, one not triaged.
- What it costs to find a Darwin break later: a red full run and a blocked tag, and a search among the landings since
  the last green full run (about 8 to 25 at this pace). It cannot reach a machine: `orbit update` moves only to tagged
  versions, and a tag needs a green `test-macos-full`.

This removes about half of the macOS spend. The other half is the full suite, which only an owned runner removes
(CH-MWBIV9V2KUIT, then CH-MWBIVADHBFA5). Doing this first also lowers the stakes of that step: an owned runner that
goes offline then blocks version tags only, not `ci-ok` on a push or the lander.

## What changes, as read in the code on 2026-11-11

- .github/workflows/test.yml: `test-macos-subset.if`, and the `ci-ok` rule that a push or merge group needs
  `MACOS_RESULT = success` unless `PROVEN_VIA = sha`.
- chain/base-verdict.mjs: `REQUIRED_JOBS` names `test-macos`, `MAIN_MACOS_JOBS` is `['test-macos-subset',
  'test-macos']`, and `hasMatrix` refuses a `main` run with no macOS job as full evidence.
- ops/land.mjs and ops/land_path.mjs: the macOS-only red class, the Darwin quarantine and the local rerun.
- tests/ci-macos-placement.test.mjs and tests/ci-workflow.test.mjs pin today's placement.
- Unchanged: .github/workflows/version.yml and lib/versions.mjs.

A selection by changed path (run the subset only when a changed file can affect Darwin behaviour) was considered and
is not built here: it keeps a hosted job on the landing path, saves less, and depends on the coverage map, which has
known misses.

## Tests that prove it

- tests/ci-macos-placement.test.mjs and tests/ci-workflow.test.mjs: the `ci-ok` step's script run under bash over the
  truth table for both flag values and each event, as those files do today for `MACOS_ON_PR`.
- tests/base-verdict.test.mjs and tests/ci-reuse-sha.test.mjs: recorded run shapes with and without a macOS job.
- tests/land-path.test.mjs: the lander's tick over a batch run with no macOS job, green and red.
- The failure mode: a run with no macOS job and a missing Ubuntu shard is refused, and a flag value that is neither
  `'true'` nor `'false'` fails `ci-ok` and is not read as off.

Related: T-MW3D1IG4VN7T (the CI reduction research, "macOS placement"), T-MWAJ5WWUXXIW (requested full runs when the
schedule slips; they are already the larger part of full-suite spend), EN-MWBIJKL3KCMK (the initiative).

## Agent decisions

Agent decision (2026-11-11, yolo): build schedule-only placement first, behind a flag, and the owned runner second. Why: it needs no purchase, the subset has no catch on record in 77 jobs, the version gate keeps unverified commits off machines, and it makes an owned runner lower stakes. Alternatives: the owned runner first (rejected: it waits on hardware only the operator can provide, and an offline runner would block every landing while the subset is on the landing path); run the subset by changed path (rejected: less saving, more machinery, and it leans on a coverage map with known misses); a third-party macOS runner service (rejected: the one per-minute list price found, $0.08, is above GitHub's $0.062).

Agent decision (2026-11-11, yolo): the switched-off subset keeps its job with `if: false` and the landing expression in the comment above it, and `chain/base-verdict.mjs` reads `MACOS_ON_LANDING` from the judged commit's workflow with a one-line reader, no YAML parser. Why: a job-level `if:` cannot read an env flag, so the reversal is the flag and that one line as the task asks; the module runs copied alone into scratch checkouts (the scope step, the shard runner) with no node_modules, so a `yaml` import broke eleven existing tests. Alternatives: a repository variable in the `if:` (rejected: the placement would live outside the commit, so the reader could not read it from the judged tip); deleting the subset job (rejected: the reversal would be a job to rewrite, not one value); parsing the workflow with the `yaml` package (rejected: the scratch copies cannot resolve it).

Agent decision (2026-11-11, yolo): `ci-ok` now refuses a proven push whose `proven_via` is not `sha`, `tree` or `tree-backlog`. Why: with the subset off landing, an unreadable via no longer failed on the macOS rule alone, and the tests pinned that refusal. Alternatives: drop the pinned assertion (rejected: an unreadable via on a proven push is a scope bug worth a red); read an unknown via as `sha` (rejected: it would skip the shards on a push nothing proved).
