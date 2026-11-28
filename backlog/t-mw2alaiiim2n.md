---
id: T-MW2ALAIIIM2N
title: Make a pull request's design-map record hard to get wrong and cheap to correct
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: [BF-MWBIW8OHJFBQ]
blocked_reason: null
created: 2026-11-05
origin: { by: agent, program: 2026-11-04-1, run: 2026-11-04-1-ci-capacity-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A body whose whole `## Design map` record sits in a code fence, as the brief's example shows it, gets a message from ops/design_map_check_pr.mjs saying the record is fenced and to remove the fence, rather than only '## Design map has no verdict entries'. The test 'a fenced design-map record is named as fenced' in tests/design-map-check-pr.test.mjs covers it, and fails on the code before the fix."
    check:
      command: "grep -q 'a fenced design-map record is named as fenced' tests/design-map-check-pr.test.mjs && node --test tests/design-map-check-pr.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    done: true
    covers: regression-test
    text: "The example in lib/design-map-brief.mjs says in words not to copy its fence into the pull request body. A case in tests/design-map-brief.test.mjs named 'the brief says the record goes in unfenced' asserts it."
    check:
      command: "grep -q 'the brief says the record goes in unfenced' tests/design-map-brief.test.mjs && node --test tests/design-map-brief.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC3
    done: true
    text: "A corrected record needs no new commit: after a body edit makes the design-map-pr workflow pass on the head, the test workflow's scope job accepts the record on a re-run, or the required check no longer depends on the body the event carried. The test 'a corrected design-map record needs no new commit' in tests/ci-workflow.test.mjs pins whichever is built."
    check:
      command: "grep -q 'a corrected design-map record needs no new commit' tests/ci-workflow.test.mjs && node --test tests/ci-workflow.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 5.801994, session: 7e816d20-a894-4cf9-909d-eceb69098059, usage: { input: 868, cache_creation: 140172, cache_read: 3747694, output: 41059 }, context_pct: 17.4 }
---

On PR #1100, the `## Design map` record was pasted with the fence around the brief's example (`lib/design-map-brief.mjs:130`).
The parser in `lib/design-map-pr.mjs` then read no verdict entries, and `scope` failed in CI (run 41849591314). Correcting
the body did not clear it: `test.yml` runs on `pull_request`'s default types, which exclude `edited`, and a re-run replays
the event with the old body. So the fix took an empty commit and a whole new CI run, on a stage that exists to watch CI
spend. `.github/workflows/design-map-pr.yml` does run on `edited`, with the same `--format-only` check, but it does not
satisfy the `scope` job.

The unit named `ops/task_brief.mjs` as the source; the fence is in `lib/design-map-brief.mjs`. Do not add `edited` to
`test.yml` as the fix without reading its concurrency group: an edit would cancel a run in progress there.

## Audit evidence (2026-11-11)

From docs/research/pr-pipeline-audit-2026-11.md: #1100 was not a one-off. For pull requests opened since 2026-10-26,
162 of 234 failed pull-request runs ended in under three minutes with `scope` (161 heads) or `design-map-pr` (37) as
the failing job; 126 of 482 merged pull requests had only that kind of failure; 128 were closed and reopened, which is
how agents now make CI read a corrected body; and 96 failed runs were followed by a green run on the same commit. AC3
here is the part that ends the reopen cycle. EN-MWBGD0IN4P79 is the other half: it checks the body before it is
published. A superseded failure of this lint also hid #1233 from the lander (T-MWB6SYI2NK2T).

## Sampled failures (2026-11-11)

The logs of 30 of those runs were read and each failing body recovered from the pull request's edit history
(BF-MWBIW8OHJFBQ holds the shapes).

- For AC1: the fenced record was the primary cause in 6 of 29 lint failures, all written by Claude Code, and each
  printed only '## Design map has no verdict entries'. Two variants: the fence under an unfenced heading, and a fence
  that repeats the heading inside it. A record fenced together with its only heading is not linted at all and passes.
- For AC3: every sampled pull request edited its body first, which turned the `design-map PR record` run green while
  the required check stayed red on the old payload. 18 then closed and reopened on the same head, 4 closed and
  reopened and then pushed a new head, 7 pushed, and none recovered by a re-run; ten runs in the whole set were re-run
  and stayed red. Close and reopen went green in 1 to 3 minutes, so the cost AC3 removes is the cycle and the fix
  round, more than the minutes.

Agent decision (2026-11-11, yolo): this task waits for BF-MWBIW8OHJFBQ. Why: both change the lint's messages in lib/design-map-pr.mjs and add cases to tests/design-map-check-pr.test.mjs, and the fence message should be written against the reasons that task introduces. Alternatives: land this first (rejected: the lint change clears about half the failures for both harnesses, this clears none, it makes them cheaper); run both at once (rejected: the same function and test file).

## Cause and fix (2026-11-11)

Reproduced on the parent commit (94c44c38) with the three fenced shapes through `lintDesignMapRecord`: the fence under
an unfenced heading and the fence that repeats the heading both returned only `## Design map has no verdict entries`,
and the brief's example as it stands (heading inside the fence) passed with no error. The regression tests then failed
the same way: `node --test --test-name-pattern='a fenced design-map record is named as fenced'
tests/design-map-check-pr.test.mjs` (actual `## Design map has no verdict entries`, expected `line 5: ...code fence`),
`...'the brief says the record goes in unfenced' tests/design-map-brief.test.mjs` (no instruction before the example)
and `...'a corrected design-map record needs no new commit' tests/ci-workflow.test.mjs` (the scope step read
`$GITHUB_EVENT_PATH`).

Cause, AC1: `visibleLines` in `lib/design-map-pr.mjs` blanked every fenced line without keeping what the fence hid,
so the lint could only report the record's absence. Fix: a fenced line keeps its text and the line its fence opened
on; a fence inside the section, or a fenced `## Design map` heading when no heading is visible, is reported as
`line N: a code fence hides the ## Design map record from the lint; remove the fence lines ...`, in place of the
absence message. Cause, AC3: the scope step linted `pull_request.body` from the event payload, which a re-run replays,
and `test.yml` does not run on `edited`. Fix: `ops/design_map_check_pr.mjs --pr <number> --format-only` reads the
pull request's current body through `gh api`, the scope step uses it with the job's read-only token (one scope more,
`pull-requests: read`), and a failing run prints the re-run command. The `design-map PR record` workflow keeps
`--event`, since an edit's payload is current by construction. AC2: the brief says to paste the record unfenced.

Siblings: no other check reads a body from the event payload; the `BASE`/`HEAD` SHAs the scope and audit steps read
from the event are commit identifiers a re-run should replay. No found work.

Agent decision (2026-11-11, yolo): AC3 is built as the required check reading the live body (`--pr` in the scope step) rather than a trigger change. Why: a re-run of the same run then accepts a corrected body, the trigger set and concurrency group of test.yml are unchanged, and the lint stays in the required check. Alternatives: add `edited` to test.yml (rejected: its concurrency group cancels a run in progress on every body edit, and each edit would republish the suite); drop the lint from scope and rely on design-map-pr.yml (rejected: that check is not required, so a bad record could merge).
Agent decision (2026-11-11, yolo): the scope token gains `pull-requests: read`, and the exact-permissions pin in tests/ci-workflow.test.mjs moves with it. Why: it is the one read the live-body fetch needs, and the token stays read-only with no checkout ref. Alternatives: fetch the body in a separate job and pass it as an output (rejected: a job more on every run for one read); read it with `gh pr view` (rejected: GraphQL needs the same scope).
