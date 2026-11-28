---
id: BF-MV99IN272TUE
title: "A yolo program boundary cannot write the stage-end report into the program state dir: the rule-bypass guard refuses writes in the main checkout"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: agent, program: 2026-10-15-1, run: 2026-10-15-1-survive-0-1, unit: 5 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A boundary session in yolo can record a stage's end with its report and never writes in the main checkout itself: `orbit chain program log <program> stage-end --json '<fields>' --report-file <path>` (or an equivalent command option the fix chooses and documents) reads the report from a path in the caller's worktree, writes it to `<state dir>/report-<stage>.md` under the state lock, and logs `stage-end` with `report: report-<stage>.md`; it refuses, logging nothing, when the file is missing or empty, when `--report-file` is given for another event, or when `report` in the fields names a different file. Named tests in tests/program.test.mjs: 'stage-end with a report file copies the report into the state dir and logs it', 'stage-end with a missing report file logs nothing'; the first fails on the parent commit. `orbit chain program report` then copies that report beside PROGRAM.md as it does today (an existing records test, extended or kept, shows it)."
    check:
      command: node --test tests/program.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "chain/briefs/PROGRAM.md's stage-end step and docs/PROGRAM.md (section 8.1 'The end-stage report' and the `program log` command row) tell the boundary to write the report in its worktree and record it with the new option, not to write into the state dir; tests/program-brief.test.mjs pins the brief line ('program brief records the stage-end report through the command')."
    check:
      command: node --test tests/program-brief.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/review-inventory.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
---

Found at the stage `survive` boundary of program 2026-10-15-1 (2026-10-15), run under yolo. `program next` answered
`stage-end` (docs/PROGRAM.md decision row 17). The brief (chain/briefs/PROGRAM.md, "On stage-end write
`report-<stage>.md` in state dir") and docs/PROGRAM.md section 8.1 have the boundary write the report into the
program state dir, `<programs dir>/<id>/`, which defaults to `<main checkout>/.orbit/programs/<id>/`
(chain/program-paths.mjs:10-12); `stage-end.report` must name a file inside that dir, since `program report` reads it
with `containedPath(dir, end.report)` (chain/program-records.mjs:80). In yolo the rule-bypass guard refuses any
Write or Edit in the main checkout (plugin/lib/rule-guard.mjs:160, "is the main checkout: in yolo, work only in a
worktree you created"), gitignored state included. A guard's refusal means stop, so a yolo boundary cannot finish
row 17: it cannot write the file, and logging `stage-end` with a path outside the state dir only moves the failure
to `program report` at program end. Every program command that writes state (`program log`, `mint-slot`, `wake`)
already goes through the CLI, so the report is the one state write the brief leaves to the agent.

Root-cause hypothesis: the brief predates the yolo main-checkout rule; nothing gives the boundary a command path for
the report. Confirmed by the refusal text and by the absence of any report option in `programCli`'s `allowed`
table (chain/program.mjs:604). Refuted if a command already copies a report into the state dir.

Fix chosen for the criteria: a command option, not a guard exemption.

Implementation evidence (2026-10-19): on parent `284cc287`, before any production edit,
`node --test --test-name-pattern='stage-end with a (report|missing report) file' tests/program.test.mjs`
exited 1 (0/2 passed). The success case received exit 2 and `unknown argument: --report-file`.
The brief regression also failed before its edit. The hypothesis is confirmed: `chain/program.mjs:608`
allows only `--json` and `--session` for log, `logProgram` at line 171 only appends fields under the lock,
and `chain/program-records.mjs:80` reads reports inside state. No existing command imports the report.
The fix validates and copies the worktree report under that lock before appending the event;
the main-checkout guard at `plugin/lib/rule-guard.mjs:160` remains unchanged.

Verification: all 11 focused import/refusal/export tests passed after the change. The brief/docs check
passed 41/41 after compacting the stage-end instructions to retain the existing 16,000-character budget.
`node --test tests/program.test.mjs` exited 0 with 306/306 passed.
The first full-suite attempt exposed the batch-brief wording assertion for the preserved once-per-stage
closeout rule. Stopped that failing run, aligned the assertion with the compact equivalent wording, and
ran `node --test tests/batch-briefs.test.mjs tests/program-brief.test.mjs tests/operator-docs.test.mjs`:
66/66 passed. The final `orbit load run --priority side -- npm test` exited 0 with 2409/2409
passed, no failures, cancellations or skips; scan and review-inventory both passed.
Sibling search covered program callers, boundary briefs and report export: the dry driver already writes
its simulated empty report through code, and existing path-only callers remain supported. Found work: none.
Independent review found no actionable issues. Existing terminal no-op behavior stays; source paths remain
absolute or caller-relative; report publication precedes event append, without claiming a two-file transaction.
Lesson: none (the invariant is covered by the regression tests and command documentation).

Agent decision (2026-10-19, yolo): retain path-only stage-end logging for existing callers and add an optional report-file import that rejects blank reports as empty. Why: this repairs the boundary workflow while preserving existing event callers and dry runs. Alternatives: require the option for every stage-end (rejected: breaks existing callers and simulations); change report export to read arbitrary paths (rejected: loses the contained durable state contract).

Agent decision (2026-10-15, yolo): record the report through `program log ... --report-file`, keeping the guard as it is. Why: the CLI already owns every other state write under the lock, and the guard's rule (no agent writes in the main checkout) stays simple. Alternatives: exempt `<main>/.orbit/programs/` from the guard (rejected: it opens the main checkout to agent writes, and an agent could then edit the event log directly); move the program state dir out of the main checkout (rejected: a migration of every program's state and of `CHAIN_PROGRAMS_DIR` users, for one file).

Origin: minted by the program boundary (lease 1) after run 2026-10-15-1-survive-0-1 ended; the run and unit are
that run's last, as the boundary has none of its own.

Unblocking program 2026-10-15-1 now (the operator's step, since only a non-agent write reaches the state dir): copy
`batches/2026-10-15-1/report-survive.md` (landed with this task) to
`<main>/.orbit/programs/2026-10-15-1/report-survive.md`, run
`orbit chain program log 2026-10-15-1 stage-end --json '{"stage":"survive","units_done":5,"cost_usd":1.567595,"clean":true,"report":"report-survive.md"}'`,
then `orbit chain program wake 2026-10-15-1 --release cd31f49d-e6b6-4d7f-bed6-ed373ce59a7e`. The update-point hold
(c5cde4d3-370a-4194-85ea-74d5af2e95d4, task T-MV910BJ6GA3F) is separate and stays until `orbit update`. Each later
stage-end of this program meets the same refusal until this task lands.

Agent decision (2026-10-19, yolo): clear the ops route and hand the fix back to agent work (owner agent, stream implement), as option D selected first-phase by docs/plans/validation-delivery/next-steps/PLAN.md. Why: the route asked the operator to unblock program 2026-10-15-1 by hand, and that program ended program-complete on 2026-10-16, so the route's request is spent; the route itself names the fix as agent work once unrouted, and the operator classed D as technical and delegable on 2026-10-18. Alternatives: leave it routed (rejected: the BACKLOG operator lens would keep showing a finished program's unblock step, and no agent picks up a needs_operator row); close it as no longer needed (rejected: every yolo program's stage-end still meets the same refusal until the option lands).
