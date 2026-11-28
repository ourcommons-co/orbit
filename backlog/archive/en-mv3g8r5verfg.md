---
id: EN-MV3G8R5VERFG
title: "Run the second opinion on triggers: from inside a seedling, and on a program file before it lands"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [EN-MV3G8Q5KY5XI]
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`review_once.mjs --file` accepts any `.md` under the main checkout or the ideas folder and refuses a path outside both. The reviewer stays read-only with the same `reviewerArgs`. Output goes beside the file in the ideas folder, else to `.orbit/reviews/<slug>.second-opinion-<reviewer>.md`. Tested over a fixture repo and ideas dir."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The seedling brief tells the session to run the second opinion itself when the operator asks (no \"type it after !\" step) and to record the outcome under \"Second opinion\"."
    check:
      command: "node --test tests/brainstorm-brief.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "chain/briefs/PROGRAM.md says that before a program file lands, the critique runs on PROGRAM.md with the other provider and each finding's disposition is recorded as a decision line, skipped only with a recorded reason. docs/OPS-MENU.md describes the wider `--file` and the review location."
    check:
      command: "grep -q 'review_once' chain/briefs/PROGRAM.md && grep -q '.orbit/reviews' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-11-3-socrates-einstein-2-0-3, unit: 2, model: gpt-6.1-sol, pr: 249, cycle_minutes: 66, ci_attempts: 1, first_pass: true }
---

The debate protocol did not survive: only a single critique turn on an idea note (ops/review_once.mjs), which the
operator runs outside the sandbox. The research is already done (docs/research/program-report-team-practices.md,
2026-10-07): multi-round debate often fails to beat a single agent at much higher cost; model heterogeneity is the one
universal gain; trigger it selectively. So widen where the single different-model critique runs, on triggers.

Agent decisions (2026-10-11, yolo): no new RS task (the research is a week old); no multi-round debate rebuild (the
evidence is against it at equal budget; Voyager's debate mode is unbuilt and unproven on code). Alternatives: a critic
on every unit (rejected: tokens, and untriggered debate does not pay).

Depends on EN-MV3G8Q5KY5XI for the in-seedling case (it needs network). Related: DO-MV3FHHSSV6TF (the dangling
`tools/plan-debate` reference in docs/OPS-MENU.md).

Source: draft D19 of the 2026-10-10 triage brainstorm.

Agent decision (2026-10-12, yolo): route undone, owner agent and stream implement restored. Why: the route waited on
EN-MV3G8Q5KY5XI, whose premise question was answered by its merged PR #212 (shell writes held to Markdown by
complement deny globs), so nothing is left for the operator to decide here. Alternatives: leave it routed (stale: the
route itself said to undo it once that task landed).


Agent decision (2026-10-13, yolo): review a pre-landing worktree program through a PROGRAM.md snapshot in a unique ideas subfolder, using the planning worktree as reviewer context. Why: the file allowlist remains the main checkout plus ideas, while referenced unlanded stage plans remain visible. Alternatives: allow every worktree as an input root (rejected: widens AC1's explicit boundary); review the landed main-checkout file (rejected: misses the candidate before it lands).


Agent decision (2026-10-13, yolo): include a short relative-path hash in repository review slugs and cap the readable portion at 120 characters. Why: directory separators and punctuation can collapse distinct paths and overwrite their reviews, and deep paths exceed filename limits. Alternatives: readable slug alone (rejected: silent collisions); allocate numeric suffixes on collisions (rejected: output depends on prior reviews rather than the source path).
