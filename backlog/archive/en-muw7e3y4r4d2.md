---
id: EN-MUW7E3Y4R4D2
title: Add the program grant and pin its terms
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: [AR-MUW7E24G3OEG]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      `.orbit/config.json` accepts `chain.programGrant: { file, terms: { exactly, atMost, atLeast } }` over
      program-file keys, validated by plugin/lib/config.mjs like `chain.standingGrant` plus the `atLeast` operator
      (an object of keys and the number each must reach; the standing grant's validator keeps its two);
      chain/program-check.mjs exports `programGrantProblems(program)` applying all three and `program check`
      reports a program outside the terms; `program init` copies the grant file to the program's
      `authorisation.md` for a program inside the terms, copies the operator's own grant landed beside the program
      file (`<plans>/<program>/authorisation.md`) for one outside them, refuses with neither (nothing is
      initialised), and records the copied file's hash as `grant_sha256`; `program rebase` revalidates a changed
      program against the same terms and the recorded grant and refuses a widened limit until a new grant lands
      beside the file (docs/PROGRAM.md section 9). Orbit's own config pins, for its own backlog: `limits.lanes` at
      most 1, `limits.budget_usd` at most 400, `limits.supervisor_usd` at most 5, `limits.boundary_usd` at most 10,
      `limits.wall_clock_hours` at most 72, `limits.replan_cycles_per_stage` at most 2,
      `limits.replan_cooldown_units` at least 1, `limits.unattended_mints` at most 3,
      `limits.ask_usd_per_question` at most 1, and every stage plan inside the standing grant's limits. The grant
      governs the program; each run's grant stays what `orbit chain start` records today (the plan's own, the
      standing grant, or in yolo the yolo grant, which allows `mint: unattended`), so the found-work brake is the
      program's mint slots (`program mint-slot`, docs/PROGRAM.md section 8), not a `mint` term. tests/config.test.mjs
      and tests/program-check.test.mjs cover the key with each operator, the problems, init's three paths and
      rebase's refusal.
    check: { command: "node --test tests/config.test.mjs tests/program-check.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: >-
      batches/PROGRAM-GRANT.md is the operator's grant for Orbit's own programs, in the shape of
      batches/STANDING-GRANT.md: who granted it and when; what a program may do (start a run from a landed stage
      plan inside the standing grant, passing `--yes-drops` and re-planning the dropped tasks; stop a run at its
      next unit boundary by `freeze`, with a logged reason; launch its own boundary sessions and its member runs'
      headless supervisors within the program budget, at `limits.boundary_usd` and `limits.supervisor_usd` each;
      ask an ended agent's session through `program ask` at most `limits.ask_usd_per_question` per question; grant
      its runs and its own brief mint slots for found work, with the kind templates, up to `limits.unattended_mints`
      per program, after which the brief holds the rest for the operator); how it sits beside the yolo rules (a yolo session
      follows `orbit yolo rules`; this grant adds the program's caps and never widens what yolo refuses); what puts
      a program outside it (the pinned terms); and what no program may ever do (kill a process, write anything in
      a live run dir but STOP and log lines, change a plan a live run runs, touch the installed copy, `orbit update`,
      production, force push, `--admin`, exceed its caps). tests/batch-briefs.test.mjs checks the file's wording
      names each pinned term's value, as it does for the standing grant.
    check: { command: "test -f batches/PROGRAM-GRANT.md && node --test tests/batch-briefs.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: >-
      docs/PROGRAM.md's "Authorisation" section says a program runs only under a recorded grant, lists what a
      grant may widen and what it never can, and names the escalation rule (product questions to the operator,
      ops faults to the playbook or routed as ops); docs/CONFIG.md lists `chain.programGrant`; AGENTS.md's backlog
      section says the program grant is the operator's approval for the runs a program starts, as the standing
      grant is for a run's units.
    check: { command: "grep -q 'programGrant' docs/CONFIG.md && grep -q 'PROGRAM-GRANT' AGENTS.md && grep -q 'Authorisation' docs/PROGRAM.md", expected_exit: 0 }
  - id: AC4
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

Complete handoff moves decisions from the operator to the program: the plan pick, drops at fire time, found work,
STOP and resume. Each of those is the operator's today (verified in the brainstorm note), and the standing grant
says nothing about what a program may do to runs. Stopping a run, starting one with `--yes-drops` and minting are
new authority and need their own grant lines, in the same shape as the standing grant so plan-check-style code can
apply the terms and a test can hold the file to them.

The values proposed above are for the operator to set when this task's pull request is reviewed; the task is the
mechanism. The research (RS-MUW7E096YMB7) frames them as tolerances in PRINCE2's sense: inside them the program
decides, a forecast breach is an exception the program raises, and the operator keeps the scope and product
tolerances. The brainstorm note's open questions this grant settles: the found-work brake (a cap per program,
then hold) and what the program may do to runs. The operator decides both at review; the file is where the
decision is recorded.

Program-wide caps (budget, wall clock, lanes) are the appetite: scope flexes to fit them, the program re-plans or
stops when they are reached, and nothing extends them without the operator's words. YOLO blast radius: agents
already run without permission prompts and a program multiplies them, so the program's STOP file is the per-project
kill switch and every grant line is a limit, not a permission.

Agent decision (2026-10-07, yolo): adopt the nine proposed program tolerances in AC1 and record the program's
run-control and mint-slot authority in batches/PROGRAM-GRANT.md under the operator's YOLO delegation. Why:
these are the task's recommended starting values, and the config, grant and wording tests keep them reviewable
together. Alternatives: wait for a separate value-setting review, or invent different tolerances without evidence.

Agent decision (2026-10-07, yolo): report grant problems separately from program format errors, retaining exit 0
for a structurally valid program; retain the recorded grant terms on rebase and require a new adjacent grant
for wider limits, even inside the shared grant. Why: this follows plan-check and preserves the original program
appetite when the shared config changes. Alternatives: reject valid programs that can carry their own grant,
or silently renew limits from the current shared file.
