---
id: RS-MUW7E096YMB7
title: Research project-management practice for AI-led engineering on Orbit's unit, run, stage and program model
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      docs/research/program-pm-practice.md exists and has these sections: "## Terms" (baseline, change control,
      stage boundary, tolerance and exception plan, work-in-progress limit, appetite and circuit breaker, velocity
      from actuals, each with its canonical definition and source URL); "## Mapping" (a table from each term to
      Orbit's unit, run, stage and program, naming the Orbit mechanism that already implements it or the task
      that will: run.json plan_snapshot, STOP, --first-unit, handover, the standing grant, AR-MUW7E24G3OEG,
      EN-MUW7E3Y4R4D2); "## Frontier practice" (what published 2025-2026 work on orchestrating coding agents says
      about partitioning by code surface, unit size, when a human is consulted, feedback from actuals, re-plan
      churn and flaky CI, each claim with its URL and marked verified or inferred); "## Rules" (numbered rules the
      program layer adopts, one sentence each with its source); and "## Open" (what the sources leave to Orbit's
      own judgement). Every Orbit path, command and task id it names exists.
    check: { command: "test -f docs/research/program-pm-practice.md && grep -q '^## Rules' docs/research/program-pm-practice.md && grep -q '^## Mapping' docs/research/program-pm-practice.md", expected_exit: 0 }
  - id: AC2
    done: true
    text: >-
      Each rule in "## Rules" names a source, and at least ten distinct source URLs appear in the note, at least
      three of them primary sources (a standard, a guide's own text, or the vendor's own engineering post) for the
      classical terms and at least three for frontier practice.
    check: { command: "test \"$(grep -o 'https\\?://[^ )>]*' docs/research/program-pm-practice.md | sort -u | wc -l)\" -ge 10", expected_exit: 0 }
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs included (the note names no person, project or home folder).
    check: { command: npm test, expected_exit: 0 }
---

The program layer (AR-MUW7E24G3OEG and the tasks that depend on it) is a project manager: it plans a pipeline of
runs, freezes and re-plans when the backlog changes under live work, bounds each run by budget and unit count,
and escalates only product questions to the operator. Those are old problems with established answers, and the
operator asked for a proper investigation of both the classical practice and what is being learnt now about
AI-led software engineering, rather than the general-knowledge summary the brainstorm note carried.

The planning session then ran a deeper pass the same day: two reports in the ideas folder,
reports/Program manager agent team practices.md (team structure, collaboration, re-planning, oversight and
measurement, with a rulebook rating each rule's evidence) and reports/Agent fleet resource and CI limits.md
(single-device load, model throttling, CI overload and admission control). This task starts from those reports
and their notes: verify their load-bearing claims against the primary sources, extend where they mark evidence
thin, and carry their rules into the repository as the note below, so the spec and the design tasks can cite a
file on the base branch rather than a folder on one machine.

The first pass (web, 2026-10-06) found the sources to start from; verify each and go further:

- Classical: PMI's lexicon (baseline, change control) and integrated change control with a change control board;
  ISO 10007 configuration baselines (a baseline is superseded, never edited; IEEE 828 says the same); PRINCE2's
  manage by stages, managing a stage boundary (end stage report, next stage plan, exception plan when a tolerance
  will be breached), manage by exception (tolerances per level; the lower level escalates only a forecast breach)
  and its issues and change practice (capture, assess, recommend, decide, implement; a change authority with a
  change budget). Scrum Guide 2020 on scope during a sprint. The Kanban Guide on explicit WIP control and pull.
  Shape Up on appetite and the circuit breaker. XP's planning game and velocity from "yesterday's weather".
- Frontier: Anthropic's posts on building effective agents, the multi-agent research system, harnesses for
  long-running agents (both versions) and the parallel C compiler build (lock files per task, re-partition by file
  when agents collide); the Claude Code agent-teams and best-practices docs (one owner per file set; if you cannot
  verify it, do not ship it); OpenAI's practical guide to building agents (retry thresholds and irreversible
  actions as the human checkpoints); the Cognition essay on sharing full traces rather than splitting context;
  and 2026 arXiv work: CooperBench (paired agents on one codebase score lower), STORM (contention once the manager
  cannot partition the repository into disjoint units), Co-Coder (cohesion-aware partitioning), the cross-agent
  pull-request conflict-rate study, and budgeted re-planning with a cooldown and commit window to avoid plan churn.
- Spec quality upstream: GitHub spec-kit, Kiro's EARS requirements, Gherkin's lineage, and Claude Code's
  verification-criteria guidance.

What the design tasks need from the note, in the "## Rules" section: when a re-plan is allowed and what it must
carry (the stage-boundary rule and the handover as end-stage report); which tolerances the program owns and which
the operator keeps (the manage-by-exception rule behind EN-MUW7E3Y4R4D2 and EN-MUW7DON3DVAS); how lanes are
partitioned and capped (the WIP rule behind the program file's surfaces and lane limit); when a unit may be
dispatched at all (executable acceptance checks, no open clarification); and the hysteresis for re-planning
(cooldown, minimum stage size, maximum cycles per stage). Rules, not opinions: each with the source it rests on.
Keep the note general: no project, person or home folder.
