# Cursor: research-reports

Run 2026-10-08-1-research-0-10 (program 2026-10-08-1). Last unit done: 9, `template-refinements`. All nine plan
units are done; nothing is left in this plan. Earlier units' cursor detail is in git history of this file.

## Unit 9, template-refinements

- RS-MUY1I3JE6IH1: DONE. docs/research/document-template-refinements.md written at base caa498d; AC1 to AC5 hold
  (npm test 1349/1349). Finding: nothing of Voyager is implemented (no repository, command or plugin), so only the
  design can be inspected. Voyager's `program-plan` outline is batch-plan only and omits `plan_version`, `title`,
  `limits`; the schema's `subject: program` has no outline or example. The docs kind's `docs-accurate` text
  contradicts every design that names proposed commands; existing practice resolves it by labelling.
  Recommendation: no runtime change; Voyager F1 to F3 first (after operator decision 20); one ~1 pt Orbit docs task
  (program-plan per subject, a semantic rule and examples, a plan-check/program-check fixture test, one docs-kind
  sentence); keep the template override deferral (no demonstrated need). AC4's reviewer was an independent
  subagent; its two must-fixes (close commit c64aa4a, decision 20 not a blocker) and five should-fixes were applied.
- Dropped: none. Routed: none. Minted: none (plan `mint: none`).
- Found, not minted: the ~1 pt docs task above; DO-MUXJEOBM19FY's archived checks grep docs/folio/, which 89ef72c
  renamed (they now exit 2); the yolo spec's status line still says nothing is built.

## Units 1 to 8 (all DONE, each closed in its own merged PR)

1. RS-MUY1I3NC2TOF delivery-evaluation-baseline.md (PR #106). 2. RS-MUY1I3VASYM1 prefix-stability-follow-up.md
(PR #110). 3. RS-MUY1I3Z7S8JQ bounded-model-routing.md (PR #122). 4. RS-MUY1I3R9SNTP acceptance-evidence.md.
5. RS-MUY1I472NRM5 program-calibration.md. 6. RS-MUY1I433APG6 program-intake-policy.md (A/B choice is the
operator's). 7. RS-MUY1I3BGQE9V template-guidance-reuse.md (5 pt pointer follow-up). 8. RS-MUY1I3FG2H1Y
task-dispatch-readiness.md (3 pt readiness follow-up). Their found-not-minted items are in each report and in
this file's history.

## For a later run

- Run any check that includes tests/program.test.mjs with every `CHAIN_*`, `ORBIT_*` and `CLAUDE*` variable
  removed; a tiny node wrapper that filters `process.env` and spawns the command works under the worktree guard.
- Stage the `backlog_cli done` move before `npm test` (static-safety ENOENT otherwise).
- A worktree made with `git worktree add` must be entered with EnterWorktree (path) before editing.
