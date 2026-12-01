---
id: T-MW2AL9NSKO6T
title: Find why the real PTY HOME startup tests time out on a developer's macOS machine but pass in CI
type: BF
status: TODO
owner: operator
stream: needs_operator
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: agent, program: 2026-11-04-1, run: 2026-11-04-1-ci-capacity-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "The 'real PTY HOME startup' cases in tests/ops-home.test.mjs pass on a macOS machine where they timed out at 25 s, run from a worktree. This check also passes on CI's macOS job, where the fault never showed, so it fails only where the fault reproduces: the pull request records the failing run and the passing one from that machine."
    check:
      command: "grep -q '^Reproduction: ' backlog/t-mw2al9nsko6t.md && node --test --test-name-pattern='real PTY HOME startup' tests/ops-home.test.mjs"
      expected_exit: 0
      timeout_s: 180
  - id: AC2
    text: "Review item: this task's body has a line starting 'Cause: ' naming what takes the startup past its deadline, with the evidence. The check establishes only that the line exists; its substance is reviewed in the pull request."
    check:
      command: "grep -q '^Cause: ' backlog/t-mw2al9nsko6t.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: tests/ops-home.test.mjs }
    - { kind: path, ref: tests/helpers/ops-menu-pty.mjs }
    - { kind: doc, ref: batches/p15-ci-capacity/CURSOR.md }
  outputs:
    - { kind: path, ref: backlog/t-mw2al9nsko6t.md, ac: [AC1, AC2] }
  effects:
    writes: [backlog/t-mw2al9nsko6t.md]
  capabilities:
    required: [node-tests, shell-zsh, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
route: { class: ops, detail: "access: ae30f82b is absent from available local and installed object stores and GitHub origin (HTTP 422); need its archive/object to run the required historical comparison. Head passes 3 natural plus 1 delayed run per case; cause unresolved, task remains open." }
---

## Review note (2026-11-27, checked at 8d7d78b2)

The fault no longer shows on the machine that reported it. Both 'real PTY HOME startup' cases
(tests/ops-home.test.mjs, about line 215) pass here in about 2.5 s each, run from a worktree, and the file takes
about 2 s on CI's macOS job. The only record of the failure is one line in batches/p15-ci-capacity/CURSOR.md
(2026-11-05, "on this macOS machine"); the 25 s limit is the PTY helper's per-key timeout
(tests/helpers/ops-menu-pty.mjs). The shell layer has changed a great deal since the commit that failed (ae30f82b).

So this is an investigation whose honest outcome may be "not reproducible", and the criteria now say what to
deliver either way:

- AC1's check used to pass with nothing done (the tests pass today). It now also requires a line in this file
  starting `Reproduction: `, giving how many times the two cases were run at today's head and at an export of
  ae30f82b, with exit codes and the load average for each. The existing delay variables in the PTY helper
  (`OPS_UI_TEST_START_DELAY`, `OPS_UI_TEST_NODE_DELAY`) can stand in for a slow start.
- AC2's `Cause: ` line then says one of two things. If ae30f82b fails and today's head passes, bisect to the commit
  that fixed it and name it. If neither fails, write `Cause: not reproducible`, with the run counts, and close the
  task: the machine's state on 2026-11-05 (its live sessions and load) cannot be recreated.

No other machine and no CI run is needed: the fault was on this Mac (`macos-only`). The task writes only this
file. Both checks fail today.

Unit 1 of the ci-capacity stage saw both `real PTY HOME startup` cases in tests/ops-home.test.mjs fail at their 25 s PTY
deadline, also on an untouched export of origin/main at ae30f82b, so its change did not cause them. They passed on CI's
macOS job. So `orbit test affected` can report two failures on a healthy tree, which a unit must then spend time ruling
out.

The cause is unknown. Candidates to confirm or refute, not conclusions: what the machine runs that CI does not (load from
live sessions, a real HOME's reading under the test's HOME), a real provider call reached from the startup, or the deadline
being tight for a loaded machine. Raising the deadline is a fix only if the evidence shows startup is merely slow.

## Investigation (2026-12-01)

Hypothesis: the historical timeout depended on transient scheduling or startup delay rather than a deterministic HOME navigation defect. Repeated natural runs at both revisions would test whether it persists; a failure only at ae30f82b would instead support a code change and require bisecting. Injected delays can check deadline behavior but cannot establish the historical machine state. No runtime change is justified without reproducing the reported failure.

Reproduction: at worktree head 1924496da3b42fdc517a4009d0e06e378e400a41 on Darwin with Node v26.14.0, both cases ran 3 measured times each without injection (all exit 0), followed by 1 acceptance-check run each (exit 0; load not sampled), plus 1 time each with OPS_UI_TEST_START_DELAY=2 and OPS_UI_TEST_NODE_DELAY=1 (exit 0). At ae30f82b, 0 cases ran: git archive ae30f82b failed with exit 128 (not a valid object name), at load averages 5.193359375/4.43896484375/4.310546875; there is no historical test exit code. Load averages below are 1/5/15 minutes, sampled immediately before each invocation.

| Head run | Load average (1/5/15 min) | Exit | Empty case | Alerts case | Invocation elapsed |
| --- | --- | --- | --- | --- | --- |
| Natural 1 | 4.865234375 / 4.2490234375 / 4.23974609375 | 0 | 2.645 s | 2.549 s | 5.463 s |
| Natural 2 | 5.2763671875 / 4.34423828125 / 4.2734375 | 0 | 2.699 s | 2.643 s | 5.604 s |
| Natural 3 | 5.57421875 / 4.42138671875 / 4.30078125 | 0 | 2.645 s | 2.577 s | 5.499 s |
| Acceptance verification | not sampled | 0 | 2.636 s | 2.545 s | 5.373 s (Node duration) |
| Injected delay | 5.193359375 / 4.43896484375 / 4.310546875 | 0 | 4.548 s | 4.613 s | 9.444 s |

Command for each natural run: `node --test --test-name-pattern='real PTY HOME startup' tests/ops-home.test.mjs`. The delayed invocation prefixes it with `OPS_UI_TEST_START_DELAY=2 OPS_UI_TEST_NODE_DELAY=1`. Both cases executed in every invocation; none skipped. The Node wrapper may not be exercised by this cached-menu path; the delayed run does not prove a provider or Node startup cause.

Cause: unresolved; not reproducible at today's head in 4 natural runs (3 measured plus acceptance verification) and 1 injected-delay run per case, but ae30f82b is unavailable, so the review note's two-revision not-reproducible closure condition has not been established. No fixing commit can be identified or bisected without the historical tree. The scheduling hypothesis remains unconfirmed.

Evidence and limits:

- `git show ae30f82b:tests/helpers/ops-menu-pty.mjs` reports invalid object name. `git archive ae30f82b` exits 128. The local repository is not shallow; `git log --reverse HEAD` starts at 8dc50aa (2026-11-28, initial source-available release), after the reported failure. Looking up the commit with the installed copy's object store available as a read-only alternate also fails.
- `gh api repos/{owner}/{repo}/commits/ae30f82b --jq .sha` exits 1 with HTTP 422, No commit found for SHA. The configured origin has no accessible copy of that revision. No unrelated worktree was entered or changed.
- The original failure evidence remains batches/p15-ci-capacity/CURSOR.md:11; it records no failing key index, timing breakdown, load, or PTY transcript.
- tests/helpers/ops-menu-pty.mjs:33 starts a per-key deadline; lines 54-57 renew it after a delivered key, and line 116 defaults to 25 seconds. tests/ops-home.test.mjs:245-258 exercises a cached fixture, fzf and preview key navigation. The historical label does not establish that initial startup, rather than a later key or exit, exceeded its deadline. No timeout change or runtime fix is supported.
- Sibling search: the adjacent PTY refresh case and the shared helper use the same deadline mechanism. No independently evidenced sibling defect was found; no found-work task was minted.

## Agent decisions

Agent decision (2026-12-01, yolo): retain the current code and deadline, publish the measured head results, and route the missing historical tree to ops without closing the task. Why: the required ae30f82b comparison cannot run against the available history. Alternatives: close as not reproducible using head results alone (rejected: the review explicitly requires both revisions); substitute the November 28 initial release for ae30f82b (rejected: a different tree cannot establish whether a prior commit fixed the failure).

## Validation and handoff

AC1 and AC2's literal shell checks can pass with these evidence lines, but both substantive criteria remain incomplete: there is no historical export run and no established cause or permitted two-revision closure. Leave their done marks unset. AC3 remains pending CI, with no local whole-suite run under AGENTS.md. Routing requires an accessible archive/object for ae30f82b, or an operator revision of the historical-comparison requirement; no answer is awaited by this session.
