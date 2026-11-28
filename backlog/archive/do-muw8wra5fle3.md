---
id: DO-MUW8WRA5FLE3
title: Write the program layer design spec from the research and the landed prerequisites
type: DO
status: DONE
owner: agent
stream: plan
kind: docs
points: 3
depends_on: [RS-MUW7DP91NJDN, RS-MUW7E096YMB7, RS-MUW7E0VR154Q, RS-MUW7E1HTO828, BF-MUW7DNER6ZD4, EN-MUW7DO14XE9G, EN-MUW7DON3DVAS, EN-MUWD1CUEOUW5, EN-MUWD1DGMSJ59, EN-MUWD1E2YILKY, NF-MUWD1EPKOHSO, CH-MUWD1FBW2C4T]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: >-
      docs/PROGRAM.md, the skeleton written when the program layer was minted, is filled in: every `[fill:` marker
      is resolved with the content its section's "Fed by" row names (the four research notes under docs/research/
      and the three landed prerequisites), no marker remains, the status line at the top says it is the
      specification and no longer a skeleton, and "## Decisions" marks every row settled or open for the operator
      with its source. Every Orbit path, command, event name and field it names either exists on the base branch
      or is named in a design task it cites. Where the spec departs from a design task's body, "## Decisions" says
      so and that task file is corrected in the same pull request.
    check: { command: "test -f docs/PROGRAM.md && ! grep -q '\\[fill:' docs/PROGRAM.md && grep -q '^## Decisions' docs/PROGRAM.md", expected_exit: 0 }
  - id: AC2
    done: true
    text: >-
      The "## Baseline" section is brought up to the base branch as it stands when the spec is written: every pull
      request merged after the skeleton's commit that touches chain/, ops/backlog_cli.mjs, ops/backlog_view.mjs, the
      briefs, docs/CONFIG.md or plugin/lib is listed with what it changes for the design, and the seven leaf tasks'
      pull requests are listed with the final names of what they landed; the spec cites those final names (the
      `usage` and `cost_usd` fields of `unit-end`, the `route` field and its classes, the pre-flight's in-plan
      rule), not the names the task bodies predicted, and cites each research note by path at least once.
    check: { command: "grep -q '^## Baseline' docs/PROGRAM.md && grep -q 'cost_usd' docs/PROGRAM.md && grep -q 'route' docs/PROGRAM.md && grep -q 'docs/research/' docs/PROGRAM.md", expected_exit: 0 }
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/operator-docs.test.mjs included (the spec is an operator-facing doc).
    check: { command: npm test, expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-accurate
    text: >-
      The spec is written from every input, and says so: it cites by path each of the seven research inputs
      (docs/research/program-brainstorm.md, program-report-team-practices.md, program-report-resource-limits.md,
      program-pm-practice.md, program-transports.md, program-caching.md and resume-finished-session.md) and, in
      "## Baseline", each of the twelve leaf pull requests by number: the research #54, #56, #60 and #69, and the
      program-plumbing run's #55, #58, #59, #62, #63, #67, #71 and #73. Where the two planning reports and
      RS-MUW7E096YMB7's audit of them (program-pm-practice.md) disagree, the audit wins and "## Decisions" says so.
    check: { command: "for s in program-brainstorm.md program-report-team-practices.md program-report-resource-limits.md program-pm-practice.md program-transports.md program-caching.md resume-finished-session.md '#54' '#55' '#56' '#58' '#59' '#60' '#62' '#63' '#67' '#69' '#71' '#73'; do grep -qF \"$s\" docs/PROGRAM.md || { echo \"missing: $s\"; exit 1; }; done", expected_exit: 0 }
---

The program layer was planned as fourteen tasks on 2026-10-06, from the brainstorm note "batch-planner-needs-IQ":
four research tasks, three prerequisites, this spec, and six design tasks that wait on it. docs/PROGRAM.md was
written at the mint as a skeleton (the brainstorm session wrote it to the ideas folder as
2026-10-06-program-spec-skeleton.md, and the operator landed it as docs/PROGRAM.md): each section says what feeds
it and which design task consumes it, and every gap is a `[fill: ...]` marker. This task turns the skeleton into the specification the hub task (AR-MUW7E24G3OEG, which
every other design task waits on) builds to, so the design is investigated before it is built and nothing a build
agent needs is missed.

The order is deliberate, and the dependencies enforce it: the research can change the transport, the message
shape and the re-plan rules, and the prerequisites fix the exact field names the program's budget and escalation
rules read, so the spec is written after they land and cites what exists. The operator asked for this pause.

The plumbing wave minted on 2026-10-06 after the resource research (slow check polling, the usage-limit hold, the
launcher's helper caps and the sweep, the headroom probe, the CI workflow's concurrency and merge-group rules)
gates this spec too: the program's admission controller, shedding order and lane sizing are designed over the
signals and limits that wave lands, and the two research reports the planning session produced are inputs to the
"Decisions" section beside the four research notes.

The inputs, all in the repository (read each whole before writing):

- the brainstorm note, docs/research/program-brainstorm.md: the agreed direction, every point the operator raised,
  the risks and the open questions;
- the planning session's reports, docs/research/program-report-team-practices.md and
  docs/research/program-report-resource-limits.md, with RS-MUW7E096YMB7's audit of them,
  docs/research/program-pm-practice.md, which wins where they differ;
- the other research notes: docs/research/program-transports.md (RS-MUW7E0VR154Q, #69),
  docs/research/resume-finished-session.md (RS-MUW7DP91NJDN, #60) and docs/research/program-caching.md
  (RS-MUW7E1HTO828, #54); the PM-practice note is #56;
- the program-plumbing run (batches/program-plumbing/CURSOR.md and its eight pull requests, #55, #58, #59, #62, #63,
  #67, #71 and #73), which landed the three prerequisites and the five plumbing tasks.

Agent decision (2026-10-07, yolo): the brainstorm note and the two reports were copied from the ideas folder into
docs/research/ and AC4 was added. Why: the ideas folder sits outside the repository at a machine-specific path, so a
dispatched agent could not be relied on to find it, and nothing checked that the spec drew on every input.
Alternatives: name the folder in the dispatch prompt (unchecked, and a home-folder path cannot be committed).

The agent opens the pull request and stops: it does not merge it, under yolo or any grant, because the operator's
merge is the design approval.

The base branch moves while this waits (the criterion marks, the generic REFRESH and the kind retrofit landed between
the brainstorm and the mint), so the first job is the baseline: read what merged since the skeleton's commit and
record what it changes for the design, then read the four research notes and the seven landed tasks, then the six
design task bodies, and write the sections. Where a research finding contradicts a task body, the spec wins, says
so in "## Decisions", and the task body is corrected in the same pull request. The pull request is the review gate:
the operator's merge is the design approval, and the design tasks are dispatched after it.

Keep Orbit general: the example program uses the fixture project, and nothing names a project, a person or a home
folder. docs/*.md is pinned by tests/operator-docs.test.mjs (local links and anchors must resolve).
