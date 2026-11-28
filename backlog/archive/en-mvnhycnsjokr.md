---
id: EN-MVNHYCNSJOKR
title: "Kind-gated design-map consultation step in the bugfix How section, the task brief and the BATCH unit brief, with a consultation exposure in the existing design-map study"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - EN-MVNHYCNSGO4K
blocked_reason: null
created: 2026-10-25
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "For a task whose class has required domains and whose arm is B, ops/task_brief.mjs renders the consultation step inside the procedure: when to search; the query recipe, which puts the project map first (decisions and incidents on the files or area touched) and the routed design domains second; at most two gets per domain and four in all; and the stop rule. It also asks for the PR-body '## Design map' record. Outside a study the step is rendered as routed. For the A/B (RS-MVNHYCNU96A6), the arm comes from the existing study enrolment (ops/design_map_study.mjs, `study launch`): a new consultation exposure for treatment B renders the step and its record in place of the static snippet, and control A keeps the study's current isolation. No separate switch is built. Tests over fixture tasks and a fixture study cover a bugfix, a docs task (optional consultation) and both arms."
    check:
      command: node --test tests/design-map-brief.test.mjs tests/templates.test.mjs tests/batch-briefs.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "templates/kinds/bugfix.md's How section and chain/briefs/BACKLOG-UNIT.md's 'How to do one' carry the step, each in its own pull request (AGENTS.md: one brief section per PR), so BATCH units receive the map for the first time; docs/DESIGN-MAP.md 'Deployment layers' describes the step."
    check:
      command: "grep -qi 'design map' templates/kinds/bugfix.md && grep -qi 'design map' chain/briefs/BACKLOG-UNIT.md"
      expected_exit: 0
  - id: AC3
    done: false
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a172df-04d2-7340-b26a-07bd6f468789, usage: { input: 170178, cache_read: 9920640, output: 42426 } }
---

From RS-MVNESDUJSCFY (docs/research/design-map-consultation.md), which investigated why dispatched work ignores the
design map and recommended a staged, measured fix.

Stage 2 (step and record), placement S1. The audit and the repository record show that agents skip the unheaded
pointer and follow explicit, checkable asks. Depends on the routing table. Split it into one pull request per brief
section, as the chain brief rule requires.

Do not duplicate the study tooling of NF-MV8141ZZ99FM: it already freezes the pairing, launches each arm, records
exposure and denies reads, for program units. This task adds a consultation exposure beside its snippet exposure.

Why the project map comes first: the only measured gain from either map is the project-knowledge pilot's
(docs/research/project-knowledge-value.md: +18 points, all of it from decisions and incidents). Generic design
content showed none: the critic eval found no gain, and the RFC pilot answered 10/10 closed-book. EN-MV8S57WOV4AV
dropped injected snippets as noise. This step is retrieval the agent is told to run, not injection, and it must not
bring the snippet back.

## Agent decisions

Agent decision (2026-10-25, yolo): Deliver the task procedure and study plumbing, bugfix How, and BATCH How to do one in three sequential pull requests, closing the task in the last. Why: preserves one brief section per PR and makes each change attributable. Alternatives: one combined PR (rejected: violates the brief-section rule); three unrelated tasks (rejected: loses this task's joint acceptance and dependency order).

Agent decision (2026-10-25, yolo): Freeze consultation as a study exposure at preparation, with an optional separate project-history snapshot and the existing assignment, enrolment, review profiles and launch path. Why: permits project-first retrieval without live-map access or a new arm switch, while preserving legacy snippet studies. Alternatives: allow treatment to read the live project map (rejected: recovery would not reproduce the exposure); replace snippet studies globally (rejected: changes the frozen legacy protocol).

Agent decision (2026-10-25, yolo): Let BATCH request consultation-only output from the task renderer, using its existing run/unit environment to read study enrolment. Why: keeps the routing recipe shared and prevents control or excluded units from falling back to ordinary maps. Alternatives: copy the routing table into BACKLOG-UNIT (rejected: two sources would drift); add an arm flag or environment switch (rejected: assignment must remain the existing study's responsibility).

## Found work

T-MVNSUQS6JGV7 — Select dispatch regressions for task-kind template and task-brief changes (bugfix, 2 points, no dependencies).
The template-only affected-test selection omitted the dispatch test that still expected seven steps; its ordinal
is fixed in the bugfix PR, while the coverage-map gap is left to this follow-up. Backlog lint passed; its non-suite
criterion fails on the missing coverage rows as intended before implementation.

The same follow-up includes the missing task_brief.mjs → dispatch-headless.test.mjs reader edge discovered
by PR #722 CI. The new renderer had treated inherited caller context as BATCH context during ordinary dispatch;
the fix restricts enrolment lookup to the consultation-only mode and keeps malformed BATCH context refusing.
