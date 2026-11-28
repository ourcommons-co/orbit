---
id: BF-MV8UWCMR0QBK
title: "The brainstorm brief tells the operator to land the backlog worktree by hand, though the host lands it when the seedling exits"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: [NF-MV8UWCMR8ZO6]
blocked_reason: null
created: 2026-10-15
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-15-aristotle-teach-the-operator-the-repo.md", session: 7d3c8eb6-4e08-400b-88f5-bc1bd0b92645 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Rendered with a backlog worktree, the brainstorm brief and the Einstein qualification ending (ops/brainstorm_brief.mjs, the comment at 18-19 and the text at 81, 89, 139-140 and 158 as of c100dd2) no longer tell the operator to land the worktree by hand. They say the host lands it when the session exits (yolo: merged once green; not yolo: one question, then a pull request), and that NOT LANDED warns when a land fails or is declined. They still say the session itself never commits, pushes or opens a pull request. A test in tests/brainstorm-brief.test.mjs asserts both, and fails on the parent commit."
    check:
      command: node --test tests/brainstorm-brief.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-23-1-bf-seedling-chain-0-1, unit: 4, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 615, cycle_minutes: 33, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Follow-up to NF-MV8UWCMR8ZO6. Once the host lands a seedling's backlog worktree on exit, the brief's "land it by hand"
instruction is wrong, and the session would tell the operator to do what the host is about to do. It is split from
NF-MV8UWCMR8ZO6 only because ops/brainstorm_brief.mjs is frozen for now. Unblock it when that freeze lifts and
NF-MV8UWCMR8ZO6 has landed.

Operator decision (2026-10-15): a seedling's minted tasks land on the host when the seedling exits. The Ops host, outside
the sandbox like Einstein's import, lints them, commits backlog/, pushes the branch and opens the PR. With yolo on it
lands under the yolo landing rule; with yolo off it asks once in the tab. NOT LANDED becomes purely a warning, for a land
that failed or was declined, and the sandbox gains no permission. Considered: a 'land' key in NOT LANDED (rejected: an action
the operator has to remember, where the operator expected a warning); keep landing by hand (rejected: the reason for this task).

Unblocked 2026-10-15 by the coordinating session: the freeze on ops/brainstorm_brief.mjs was for another agent's open pull requests, which have all merged (#342 was the last). The remaining ordering is NF-MV8UWCMR8ZO6, which depends_on already enforces, so a planner schedules this after it.

Root-cause hypothesis (2026-10-23): the host landing change deliberately left the frozen brief untouched.
`ops/brainstorm.mjs:530` now appends seedling_land.mjs after the agent (and Einstein import), but
ops/brainstorm_brief.mjs still assigns landing to the operator in its sandbox text and both endings.
A rendered-brief regression covering both providers and both endings should fail on that instruction;
replacing it with the existing host contract should pass without changing sandbox permissions or landing code.

Confirmed: `env -u ORBIT_MAIN node --test --test-name-pattern BF-MV8UWCMR0QBK tests/brainstorm-brief.test.mjs`
failed before the fix on the ordinary Claude ending: it instructed the operator to land by hand instead of
naming the host. After the fix, all 16 tests in tests/brainstorm-brief.test.mjs pass, including both providers,
both endings, the failure/decline/refusal warning and the no-worktree MINT fallback. One shared landing paragraph
keeps the two endings consistent with the host. Existing home-relative origin and absolute note-access tests pass.

CI fix round 1: tests/templates.test.mjs also pins the complete rendered brainstorm brief with a digest.
The first publication failed there; a local run of its named baseline test reproduced the same mismatch,
with every other brief's digest unchanged. Updated only the brainstorm baseline for the required host-landing
wording; the exact digest comparisons and the independent contract regression remain in place.
