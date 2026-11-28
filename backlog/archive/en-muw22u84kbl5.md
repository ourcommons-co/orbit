---
id: EN-MUW22U84KBL5
title: Warn on orbit update when a project's backlog fails the kind lint
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: [EN-MUW22U59ZHC1]
blocked_reason: null
created: 2026-10-06
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      `orbit update` (and `--check`) adds a `backlog` step per registered project that uses the built-in backlog:
      `ok` when its open tasks pass the kind lint, `warn` naming the count and the fix (`backlog_cli.mjs kind
      --untagged`, then `kind <id> <kind>`) when some do not. A warning never fails the update or stops later steps,
      the step writes nothing to the project, and a project with another backlog system gets no step. Tests in
      tests/adopt.test.mjs drive update() over a temporary HOME with fixture projects (tagged, untagged, external
      backlog) and prove each case.
    check: { command: node --test tests/adopt.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-updated
    text: >-
      docs/CONFIG.md's "The built-in backlog" says that open tasks must name their kind since the kind templates,
      that `orbit update` warns about the ones that do not, and how to fix them; the `orbit update` help in
      lib/operator-help.mjs mentions the backlog step.
    check: { command: "grep -q 'kind --untagged' docs/CONFIG.md && grep -qi 'backlog' lib/operator-help.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
---

Found by the backlog-review batch run (unit 4, 2026-10-06). The kind lint from #30 applies to every project on
Orbit's built-in backlog, not just Orbit's own. After the next `orbit update`, a project whose open tasks have
criteria but no kind fails `backlog_cli.mjs lint`, and the project's CI with it if the CI runs that lint, with nothing
to say why it changed. Orbit names no project, so it cannot tag their tasks itself.

`orbit update` already goes back over every registered project (`lib/adopt.mjs`, update()), so it can tell the
operator, read-only, which projects have tasks to retrofit and the command that does it (EN-MUW22U59ZHC1). It warns
and does not refuse: the update must still land, or the operator could not get the retrofit command.
