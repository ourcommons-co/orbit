---
id: T-MUV5TF88XFS5
title: Add enforced task-kind templates for minting and dispatch
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: >-
      A new folder, templates/kinds/, holds one Markdown file per task kind, at least feature, bugfix, refactor,
      docs, hook (plugin hooks and guards) and ops-view (Ops menu views and rows). Each file's YAML front matter
      gives `kind` and `required`: a list of { tag, text, check_hint }, the criteria every task of that kind must
      carry (for example bugfix requires a `regression-test` tag: a test that fails before the fix and passes
      after it; every kind requires `suite-green`: npm test passes). Its body has two sections, "Acceptance
      criteria" (good and bad example criteria for the kind, with check commands) and "Tests that prove it" (the
      test shapes that work for the kind in this repository, naming real test files as models). A module,
      ops/templates.mjs, loads and validates them and exports the kind list. tests/templates.test.mjs checks every
      file parses, every kind has at least one required tag with text and check_hint, and both body sections exist.
      Templates stay general: tests/scan.test.mjs passes over them.
    check: { command: node --test tests/templates.test.mjs tests/scan.test.mjs, expected_exit: 0 }
  - id: AC2
    covers: behaviour-test
    text: >-
      Lint enforces the templates on the built-in backlog. A task with any acceptance criteria must have `kind`
      set to a known kind. For each required tag of that kind, some criterion carries `covers: <tag>` and a check
      command. A `covers` naming a tag the kind does not have is an error. A freshly minted task, with no criteria
      yet, still lints clean. Archived tasks are not checked. rowOf passes `kind` through, and `covers` passes
      through on each criterion. tests/backlog-cli.test.mjs covers each error and the clean cases.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC3
    text: >-
      The mint brief (ops/backlog_mint_brief.mjs) lists the kinds and tells the minting session to pick one, read
      templates/kinds/<kind>.md, and write criteria from it as rules, not suggestions: every required tag covered,
      adjusted to the task's context. It also tells the session that templates are never changed in a mint. A
      suggestion or observation about a template goes into the memory system (a topic file, then `orbit memory
      inbox-add`, docs/MEMORY.md). The brief test in tests/backlog-cli.test.mjs pins this.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC4
    text: >-
      The dispatch brief (ops/task_brief.mjs), when the row has a kind with a template, gives the agent that kind's
      "Tests that prove it" section, or its path, as the tests it must write. It also says templates are not edited
      unless the task is about templates, and that observations go to memory as in AC3. A row with no kind (a project
      whose own backlog CLI has none) gets the brief exactly as before. Tests in tests/backlog-cli.test.mjs cover
      both.
    check: { command: node --test tests/backlog-cli.test.mjs, expected_exit: 0 }
  - id: AC5
    covers: docs-updated
    text: >-
      Every open task in backlog/, this one included, names a kind and tags its criteria with `covers`, so Orbit's
      own backlog passes the new lint. A short docs/TEMPLATES.md says what a kind template is, how lint enforces it,
      how to add a kind, and that suggestions go to memory, not to the template. The backlog_cli.mjs header,
      docs/CONFIG.md ("The built-in backlog") and backlog/README.md mention `kind` and `covers`.
    check: { command: node ops/backlog_cli.mjs lint, expected_exit: 0 }
  - id: AC6
    covers: suite-green
    text: The whole suite passes, on the shell files too.
    check: { command: npm test, expected_exit: 0 }
---

Orbit's repeated agent jobs start from nothing every time. The mint brief gives only the shape of a criterion
({ id, text, check }), so each minting session works out again what good criteria and checks look like for a
bugfix, a new Ops view or a hook. Each dispatched agent decides alone which tests prove its work. This task adds
one template per task kind (required criteria plus worked examples of criteria and tests), wires them into the
mint and dispatch briefs, and has `backlog_cli.mjs lint` enforce them. A task's criteria then have to cover its
kind's required ones.

Templates are enforced, not advisory, and only change through an ordinary pull request. An agent that thinks a
template is wrong or missing something records that as a memory (docs/MEMORY.md) and leaves the template alone.
Templates are Orbit's only, for now. A project-level override (a config-named folder read on top of Orbit's) is
left for later.

Out of scope, as follow-ups to mint once this lands: templates for the brainstorm brief (ops/brainstorm_brief.mjs),
the batch-plan brief (commands.batchPlanBrief) and the chain agent/supervisor/unit briefs (docs/BATCH.md), and
project-level template overrides.

Related: T-MUV5KYG5H3L3 also changes backlog_cli.mjs rowOf and lint (its `unblock` field). It is not a dependency,
but whichever lands second rebases over the other.
