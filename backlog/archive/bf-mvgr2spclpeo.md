---
id: BF-MVGR2SPCLPEO
title: The CI evidence collector aborts its whole table when a run's pull request was closed unmerged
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
    text: "With a recorded fixture holding an ordinary pull_request run whose `pull_requests` is empty and whose `commits/<sha>/pulls` lookup returns no pull request for its branch (a pull request closed unmerged), `node tests/helpers/ci-evidence.mjs` still prints the table for the other runs and names the unresolved run on stderr, or resolves it through `pulls?state=all&head=<owner>:<branch>`, instead of exiting with `Cannot resolve a unique PR for run <id>`. A test in the collector's test file covers it, red before the fix."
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

Found by the managing session recording RS-MVFUHYLZKKV2 (2026-10-20). After draft #485 (the A4 measurement) was
closed unmerged, `node tests/helpers/ci-evidence.mjs --last 6` exited with `Cannot resolve a unique PR for run
39433878931` and printed nothing; `--exclude manager-a4-measure-draft` worked around it.

**Cause.** `associate` in tests/helpers/ci-evidence.mjs falls back to `commits/<sha>/pulls` when a run carries no
`pull_requests`, and throws when that lookup yields no pull request on the run's branch. For a pull request closed
without merging it yields none, so one such run anywhere in the window aborts the gate's evidence table. Closing a
pull request unmerged is routine: program boundaries do it (#455 on 2026-10-20) and so does every measurement draft.

**Fix shape.** Resolve through the pulls list filtered by head branch (state all), or skip the run with a stderr
line, as the collector already does for skipped and cancelled runs. A closed-unmerged pull request's run is still an
ordinary run for the gate unless the operator excludes it, so resolving it is preferable to dropping it.

## Tests that prove it

- A fixture run from a pull request closed unmerged no longer aborts the table.

## Cause and fix (2026-10-21)

- **Reproduced.** Two `R1:` tests in tests/ci-evidence.test.mjs (a closed-unmerged run with empty `pull_requests`
  and an empty `commits/<sha>/pulls`) failed on the parent commit 02a96be with
  `Cannot resolve a unique PR for run 39433878931` (`node --test tests/ci-evidence.test.mjs`: pass 10, fail 2).
- **Hypothesis.** The throw at `associate` (tests/helpers/ci-evidence.mjs:133) fires because GitHub's
  `commits/<sha>/pulls` lists only the merged PR that introduced a commit, or open PRs when the commit is off the
  default branch, so a PR closed unmerged is never returned. Confirmed if `pulls?state=all&head=<owner>:<branch>`
  returns that PR; refuted if it also returns none.
- **Confirmed.** After the fix, the live `node tests/helpers/ci-evidence.mjs --last 6` exits 0 and resolves run
  39433878931 to #485 through the head-branch lookup.
- **Fix.** When the commit lookup has no PR on the run's branch, `associate` queries
  `pulls?state=all&head=<owner>:<branch>` (narrowing several matches by head SHA). A run still without one PR is
  named on stderr and left out, so it no longer aborts the table; it does not count toward `--last`.
- **Siblings.** docs/research/gate-reachability.collect.mjs reads `pull_requests[0]` and keeps `pr: null`; it
  does not abort, so no found work.
- Agent decision (2026-10-21, yolo): resolve through the head-branch pulls list and skip (stderr) only what is still ambiguous or missing. Why: the task prefers resolving, since a closed-unmerged run is still an ordinary gate run, and a stderr skip keeps one odd run from blanking the table. Alternatives: skip every run with no commit match (rejected: drops ordinary runs like #485 from the gate); keep throwing when the branch list is ambiguous (rejected: reintroduces the whole-table abort for reused branch names).
