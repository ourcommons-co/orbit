---
id: NF-MV7I001HTHP9
title: "Code-side acceptance: program next logs unit-accepted and the surface check from GitHub without a boundary session, and an unreadable reading stays unknown"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [NF-MV6MG0V3W85G]
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit chain program next` (chain/program-runtime.mjs, `reconcileRuns`) reads each executed, unaccepted unit's pull request with `gh pr view <pr> --json state,mergeCommit,statusCheckRollup` and its files with `gh pr diff <pr> --name-only` through the injectable runner; for a MERGED pull request whose files all sit inside the unit's predicted surfaces (the surfaces overlap rule, docs/PROGRAM.md) it logs `unit-accepted` (merge_sha, ci, ci_attempts from the run list) and a `surface-check` with an empty outside list and the pull request read, with no boundary session; a reading that fails, returns partial JSON, is rate-limited or names a state other than MERGED or OPEN logs nothing, leaves the unit pending, and names the unit with `reading: unknown` in `next`'s output; outside files, a closed unmerged pull request, found, routed or minted tasks, an abnormal ending and stage-end still need the session (`needsSession`). Named tests in tests/program-runtime.test.mjs: 'a merged in-surface pull request is accepted without a session', 'a failing gh reading leaves the unit pending', 'a partial reading leaves the unit pending', 'a rate-limited reading leaves the unit pending', 'an outside file still needs the boundary session'; each fails on the parent commit."
    check:
      command: node --test tests/program-runtime.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/PROGRAM.md's boundary section says which acceptances are mechanical and which need a session, that an unreadable GitHub reading is unknown and never an empty surface check or an ejection, and docs/BATCH.md's event table says `surface-check` may be written by `next`."
    check:
      command: grep -q 'mechanical' docs/PROGRAM.md && grep -qi 'unknown' docs/PROGRAM.md
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-15-1-accept-widen-0-1, unit: 1, model: gpt-6.1-sol, pr: 376, cycle_minutes: 45, ci_attempts: 1, first_pass: true }
---

Lever 8 of the program speed design with finding 2 of its architect critique (three-valued probes). Each unit of
program 2026-10-13-1 ended with a boundary session whose work, for a healthy unit, was to read the pull request's
state, compare its files to the predicted surfaces, and log `unit-accepted` and `surface-check`: three to five
minutes and USD 1.5 to 2.4 per unit for a reading a command can make. Sessions stay for what needs judgment:
outside files (a freeze or a decision), found or routed or minted tasks (intake), abnormal endings and stage-end.

The critique's point is the failure path. `gh` can fail, return partial JSON (a rate-limited field), or be
rate-limited outright; each of those must leave the unit pending and say so, never produce an empty surface check
(a false clean) and never an ejection (a false fault). Failure injection in the tests is what proves the three
outcomes are distinct.

Agent decision (2026-10-14, yolo): depends on NF-MV6MG0V3W85G and lands in the same stage. Why: pipelining moves acceptance to the boundary and defines `unit-accepted`'s `ci_attempts`; code-side acceptance is what keeps that boundary cheap. Alternatives: land it first (rejected: it would accept units the pipelining then re-defines); fold it into the pipelining task (rejected: that task is already 5 points with four named tests).

Agent decision (2026-10-16, yolo): publish acceptance only after complete GitHub metadata, canonical diff and run-list reads, with per-PR surface coverage; classify CLOSED unmerged as known pending per the plan's explicit clarification. Why: incomplete evidence must never become a clean reading, and each later PR needs its own coverage. Alternatives: trust unit-end or queued_files (rejected: they do not independently prove the merged diff); keep every healthy acceptance in the boundary session (rejected: retains the bookkeeping overhead this task removes).

Agent decision (2026-10-16, yolo): correct the shared opener test's action assertion as a prerequisite to AC3. Why: the mandated worktree path contains accept, which its substring assertion mistakes for an fzf action; explicit action-prefix and action-boundary checks preserve the viewer-stays-open invariant and gain forbidden-action regressions. Alternatives: change the mandated worktree path (rejected: departs from the run plan); ignore the failing tests (rejected: AC3 requires a green whole suite).

Agent decision (2026-10-16, yolo): collect GitHub observations before the state lock, then validate their unit execution, PR, branch and surfaces inside reconciliation. Why: network latency must not exceed competing writers' lock retry window; STOP must remain independent of GitHub. Alternatives: run gh under the lock (rejected: normal latency can refuse sibling writers); publish cached observations without revalidation (rejected: a changed execution or surface could be falsely accepted).
