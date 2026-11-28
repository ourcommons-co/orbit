---
id: RS-MVGJYZIKS0QZ
title: "Plan the CI-lever program: the coverage-map task, the three workflow levers, the program.test split and its timing refresh, one lane, as the first program on the affected-test loop"
type: RS
status: DONE
owner: agent
stream: plan
kind: docs
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: a program draft under batches/ (its PROGRAM.md and one stage plan) takes CH-MVGJES6CDW07, CH-MVFUHYDFAKQ8, CH-MVFUHYHNNFCR, CH-MVFUHYUBL1CI and CH-MVFUHYQ30XDT, plus a timing-refresh task minted by this planning unit with `depends_on: CH-MVFUHYQ30XDT`, as six units in one lane, one after another, inside batches/PROGRAM-GRANT.md and the standing grant, with its Socrates critique and dispositions beside it. Its PROGRAM.md states the launch conditions (T-MVG3L1VVIZOK and BF-MVGDUK46QF5L DONE, EN-MV9GSKJYWB8L DONE and the installed copy updated) and what the stage report carries (below). It is checked with `orbit chain program check` (`--local` before landing) and a local `program supervise --dry-run`, and is not launched: the operator starts it. Every task id it names exists in backlog/ or backlog/archive/."
    check:
      command: "d=$(grep -l 'RS-MVGJYZIKS0QZ' batches/*/PROGRAM.md | head -1 | xargs dirname) && test -n \"$d\" && ls $d/*socrates* >/dev/null && grep -q 'T-MVG3L1VVIZOK' $d/PROGRAM.md && grep -q 'BF-MVGDUK46QF5L' $d/PROGRAM.md && for id in $(grep -ohE '\\b(BF|T|CH|RS|EN)-[A-Z0-9]{12}\\b' $d/*.md | sort -u); do n=$(echo $id | tr A-Z a-z).md; test -f backlog/$n || test -f backlog/archive/$n || exit 1; done"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Step 4 of the sequence for the compound path's steps 6 and 7 (docs/plans/validation-delivery/next-steps/PLAN.md,
"Steps 6 and 7"), now that EN-MV9GSKJYWB8L (#470) has made the pull request's `ci-ok` the suite-green evidence and
the installed copy carries it. This is the first program on the affected-test loop.

**Members, in order** (they share `.github/workflows/test.yml` and `tests/helpers/ci-shard.mjs`, so one at a time):
1. CH-MVGJES6CDW07: map the workflow and CI helpers in the coverage map, so the later units' `orbit test affected`
   selects tests/ci-workflow.test.mjs instead of nothing.
2. CH-MVFUHYDFAKQ8: run scan, adopt and propagation once per CI job (it also updates the gate study's two
   whole-glob claim checks, as its task says).
3. CH-MVFUHYHNNFCR: weight shard 1's fixed overhead in the partition (depends on 2).
4. CH-MVFUHYUBL1CI: print macOS's parallelism and Node's default concurrency (depends on 2).
5. CH-MVFUHYQ30XDT: split tests/program.test.mjs.
6. A timing refresh, minted here with `depends_on: CH-MVFUHYQ30XDT`, sourced from unit 5's own ordinary run, so the
   split files stop taking the median fallback weight.

Not members: RS-MVFUHYLZKKV2 (the operator's one A4 measurement run, made with CI idle outside any program and
excluded from the collector's window); BF-MVGE7RU9ONX8, BF-MVGE7S0GG0PX and the other fixture tasks (a later program).

**Different from program 2026-10-20-1.** This program changes the CI configuration on purpose, so there is no
configuration freeze. Each unit's own pull request run is the first observation of its lever; the stage report
reads them against the 410 to 453 s ordinary `ci-ok` baseline as one observation each, never as a measured effect.
No local full suite runs in a unit (EN-MV9GSKJYWB8L), so program 2026-10-20-1's standing decision 1 has nothing to
apply to; keep its standing decision 2 (BF-MVFC51PRDC2J, if it recurs on CI: one known-flake rerun, recorded by
cause, a note on the task).

**The stage report carries**: the collector's table over the program's runs and the ten before it
(`node tests/helpers/ci-evidence.mjs --last 10` and over the program's PRs); per unit, the PR's first-attempt
`ci-ok` seconds, which job finished last and by how much, and shard 1's whole-job time against shards 2 and 3; CI
publications per pull request by cause; the 1.35 attempts-per-PR reading over the accepted units since the
installed copy took EN-MV9GSKJYWB8L; and whether the stage ran unattended from `stage-start` through `stage-end`
(no operator action), which is the restated gate's one unmet criterion from program 2026-10-20-1.

**Engine and appetite**: as program 2026-10-20-1 unless the planner finds a reason to change it (Codex units,
Claude supervisor and boundaries, one lane); units should be shorter now that no local suite runs.

## Tests that prove it

- `orbit chain program check --local` and a local `program supervise --dry-run` on the draft.
- A cross-provider Socrates critique with dispositions beside it.

## Outcome (2026-10-20)

Program draft batches/2026-10-20-2/PROGRAM.md with stage plan batches/p8-ci-levers/PLAN.md, six units in one lane;
Socrates critique and dispositions beside it. Minted CH-MVGKI0G4ST0U (the timing refresh, `depends_on:
CH-MVFUHYQ30XDT`) and found work BF-MVGL13KIYLQA. Not launched: the operator starts it.

Agent decision (2026-10-20, yolo): one stage of six units in the task's order, Codex `gpt-6.1-sol` units with Claude supervisor and boundaries, `budget_usd` 60, `wall_clock_hours` 24, `agent_minutes` 60. Why: the members share the workflow and shard helper and the grant pins one lane; the engine is the task's, and the readings (Codex 7d 2%, Claude 7d 13%) give no reason to change it; 60 is the foreseen bad path at every session's cap. Alternatives: two stages split after the workflow levers (rejected: an extra stage-end boundary and hold chance for no ordering gain); program 2026-10-20-1's 75 and 90 minutes (rejected: sized for nine units with local suites).

Agent decision (2026-10-20, yolo): checked the draft in a scratch clone whose origin/main points at the branch head, because `program check --local` and `supervise --dry-run` read backlog records from origin/main and the minted member is not landed; minted BF-MVGL13KIYLQA for the tool. Why: it changes no shared ref and checks exactly the tree that lands. Alternatives: move the shared origin/main ref (rejected: other worktrees share it); land the mint in a separate pull request first (rejected: an extra CI run, and the task asks the planning unit to mint it here).
