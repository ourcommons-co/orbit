---
id: T-MWIJUGE5CQQE
title: Start new feature, bugfix, refactor and hook tasks with a spec block that lint requires filled
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MWIJUFXWQRNQ
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In a project whose config sets `backlog.specBlock: starter` (validated by plugin/lib/config.mjs: optional or starter; Orbit's own config sets starter), `backlog_cli.mjs new <title>` followed by `kind <id> feature|bugfix|refactor|hook` leaves a task file with a starter `spec:` block: `effects.writes: []`, and placeholders for `consequence` and `complexity` that lint recognises as unfilled. Under the default, `optional`, no block is added. tests/backlog-cli.test.mjs runs the command on a scratch project and asserts both, and tests/config.test.mjs the validation."
    check: { command: "node --test tests/backlog-spec.test.mjs tests/backlog-cli.test.mjs tests/config.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Lint fails, naming the task and field, on an open feature, bugfix, refactor or hook task whose starter spec is still unfilled (empty `effects.writes`, placeholder consequence or complexity), and passes once they are filled; other kinds and tasks with no spec block are unaffected (requiring the block is T-MWIJUHJ8YQ76). A case for each fails before the change."
    check: { command: "node --test tests/backlog-spec.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/TEMPLATES.md and plugin/skills/orbit-mint/SKILL.md say new tasks of those kinds start with a spec block that must be filled before lint passes where the setting is starter; docs/CONFIG.md documents `backlog.specBlock`; a changelog.d fragment names the change for adopters and how to opt out."
    check: { command: "test -f changelog.d/t-mwijuge5cqqe.md && grep -q 'starter' docs/TEMPLATES.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/backlog_cli.mjs }
    - { kind: path, ref: ops/task-spec.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_cli.mjs, ac: [AC1] }
    - { kind: path, ref: ops/task-spec.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/TEMPLATES.md, ac: [AC3] }
  effects:
    writes: [ops/backlog_cli.mjs, ops/task-spec.mjs, plugin/lib/config.mjs, .orbit/config.json, docs/TEMPLATES.md, docs/CONFIG.md, docs/README.md, docs/plans/router-remediation.md, plugin/skills/orbit-mint/SKILL.md, changelog.d/t-mwijuge5cqqe.md, tests/backlog-spec.test.mjs, tests/backlog-cli.test.mjs, tests/config.test.mjs]
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 33.434501, session: 8dfafb1d-12a9-45c9-a339-0bced79f9f0e, usage: { input: 656, cache_creation: 1183139, cache_read: 97537523, output: 222963 }, context_pct: 54.3 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md).

MINT's skill asks for a spec block on feature, bugfix, refactor and hook tasks (plugin/skills/orbit-mint/SKILL.md step
6), but `create()` in ops/backlog_cli.mjs (~:639) writes none and templates/kinds/*.md carry none. A missing block is
only a warning (`spec_missing`, ops/task-spec.mjs:114), so minted tasks skip it: on 2026-11-16 only 2 of 129 open TODO
tasks had a block. Without `spec.effects.writes` the Router's characterization is never complete
(lib/router/characterization.mjs:17) and every routed launch falls back to `sol-high`.

Write a starter block when a task gets one of those kinds, and make lint refuse it until filled, so a task that has a
block cannot carry an empty one. Requiring the block at all is the EN-3 switch-on, T-MWIJUHJ8YQ76.

`complexity` in the starter uses the field T-MWIJUFXWQRNQ added.

Agent decision (2026-11-16, yolo): the starter is opt-in through a new `backlog.specBlock: starter` setting, on in Orbit's own config, rather than written for every project. Why: a block with no outputs leaves every criterion unmapped (`output_unmapped` in specVerdict), so an automatic starter would hold every newly kinded task back until fully specified, the same effect as the EN-3 switch-on (T-MWIJUHJ8YQ76), applied to adopters without warning; T-MWIJUHJ8YQ76 can extend the same key with `required`. Alternatives: write the starter everywhere (rejected: silently stops adopters' new tasks from dispatching); write it from `create()` with no kind (rejected: the spec kinds are only known once `kind` sets one)

The scope grew to plugin/lib/config.mjs, .orbit/config.json and docs/CONFIG.md for the setting, so the consequence is high (both are on router.severity). The PR also carries docs/plans/router-remediation.md, the initiative's plan made permanent, to spend one CI run instead of two while GitHub Actions is near its monthly budget.
