---
id: BF-MVHCTCNLBYCZ
title: The CI evidence collector counts a flake answered by republication as a plain failure, not a flaky red
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-20
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a recorded fixture holding an ordinary pull-request run whose first attempt failed a test job, with no later attempt, and whose pull request's next ordinary run passed on a head whose diff from the failed head touches only backlog/** (or nothing), `node tests/helpers/ci-evidence.mjs` reports that first run as a flaky red by republication: its table cell reads `republication` (a rerun flake keeps `yes`), the summary's `flaky reds` counts both kinds, and the JSON carries `flaky_red` as `rerun`, `republication` or false. A red run whose next publication's diff touches any other path stays a plain failure. A test in tests/ci-evidence.test.mjs covers the three cases, red before the fix."
    check:
      command: node --test tests/ci-evidence.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found by the managing session reading the collector's table after #490 landed (2026-10-20). #490's first run
(39514873109, head c8be03e) failed `test-macos` on the ops-ui teardown race BF-MVHBIAXJUL0X; the unit minted that task
and pushed, and the next run (39515663557, head 697c29f) passed. The diff between the two heads is one file,
backlog/bf-mvhbiaxjul0x.md. The collector's table shows the first run as `failure`, flaky red `no`.

**Cause.** tests/helpers/ci-evidence.mjs:61 calls a run flaky only when a later *attempt* of the same run, on the same
head, succeeded: the `gh run rerun` path (chain/briefs/AGENT.md:62). A flake answered by a new publication, which the
briefs also allow and which a found-work mint forces, is a failure run followed by an unrelated success run. So the
restated gate's criterion (b), at most one flaky red in the ten most recent ordinary runs, under-counts flakes, and a
stage report's publications-by-cause over-counts fix rounds unless the boundary reads the PR body by hand (as
program 2026-10-20-2's did).

**Fix shape.** Within the fetched window, pair each failed first-attempt run with its pull request's next ordinary
run; if that run passed and `compare/<failed head>...<next head>` touches only `backlog/**` or nothing, mark the failed
run `flaky_red: 'republication'`; keep the rerun case as `'rerun'`; count both in `flaky_reds`; print the kind in the
table. One compare call per failed run, through the same `gh api` path the collector already uses, recorded in the
fixtures as the other calls are.

## Tests that prove it

- A recorded fixture with a red run, a backlog-only republication that passed, a rerun flake and a red run followed by
  a code change: the table and JSON classify each as above.

## Investigation (2026-10-21)

**Hypothesis.** The collector's flake rule reads only later attempts of the same run on the same head, so a red
answered by a new publication is a failure followed by an unrelated success and is never paired. It would be
refuted if #490's two runs were attempts of one run, or if the compare between their heads touched code.

**Evidence.** The API gives 39514873109 (head c8be03e, failure) and 39515663557 (head 697c29f, success) as separate
one-attempt runs. `compare/c8be03e...697c29f` is `ahead` by one commit that adds backlog/bf-mvhbiaxjul0x.md. Both runs,
#431's red run 39240024638 and its code-change successor 39240980358, and both compare responses are recorded in
tests/fixtures/ci-evidence/flaky-by-republication.json. The new tests failed on the parent commit
(`node --test tests/ci-evidence.test.mjs`: 6 of 20 failed; 39514873109 read `false` where `republication` was expected,
and the rerun case read `true` where `rerun` was expected). Hypothesis confirmed.

**Cause and fix.** tests/helpers/ci-evidence.mjs looked only at `run.detail` attempts. Analysis now pairs each red
run that no rerun answered with its pull request's next ordinary run. If that run's first-attempt ci-ok passed and one
`compare/<red head>...<next head>` (the same `gh api` path) is `ahead` or `identical`, with every path (a rename's old
path too) under `backlog/`, the red is `flaky_red: 'republication'`. A rerun flake is `'rerun'`, and both count in
`flaky_reds`. The table prints `yes` for a rerun and `republication` for the new kind. Analysis refuses to judge a red
that has a later passing run when no compare evidence is given, and a failed compare call stops the CLI. After the fix
the same tests pass 20 of 20, and the live collector reads 2 flaky reds in the last ten ordinary runs.

**Siblings.** No other code computes flakiness: chain/base-verdict.mjs classifies executions for the base verdict and
never pairs runs. One false positive of the rule itself is found work: #494's 39520316521 failed the backlog lint test
and a backlog edit fixed it, so the rule calls it a flake (BF-MVHE11ZMV1D6).

Agent decision (2026-10-21, yolo): keep AC1's rule that any backlog-only next head is a republication, despite #494's counterexample, and mint the refinement as BF-MVHE11ZMV1D6. Why: AC1 states this rule, and over-counting flakes only makes gate criterion (b) stricter. Alternatives: count only heads that add backlog files (rejected: contradicts AC1's "touches only backlog/**"); route the task as a premise question (rejected: the criterion is deliverable and its error errs toward a stricter gate)
Agent decision (2026-10-21, yolo): a diverged compare, or a file list at the API's 300-file cap, is never a republication. Why: a rewritten head may have dropped a code commit, and a capped list cannot prove the rest stayed in backlog/. Alternatives: judge the listed files only (rejected: can call a code fix a flake); throw on these shapes (rejected: aborts the whole table for a legitimate history)
Agent decision (2026-10-21, yolo): a red whose rerun also failed can still be a republication flake. Why: a red that fails its rerun and then passes on a backlog-only head is the same flake answered by publishing. Alternatives: judge one-attempt runs only (rejected: undercounts that flake); count every failed attempt separately (rejected: the table has one row per run)
Agent decision (2026-10-21, yolo): analysis throws when a red has a later passing run and no compare evidence. Why: a silent `false` is the under-count this task fixes. Alternatives: mark it false (rejected: hides the flake); add an unknown kind (rejected: the JSON contract is rerun, republication or false)
