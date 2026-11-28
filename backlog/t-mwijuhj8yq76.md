---
id: T-MWIJUHJ8YQ76
title: "EN-3 switch-on: require the spec block on open feature, bugfix, refactor and hook tasks"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MWIJUGE5CQQE
  - T-MWIJUI0XQWFL
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In ops/task-spec.mjs `specVerdict`, a missing spec on an open feature, bugfix, refactor or hook task is a holding reason (`spec_missing`), not a warning, when the project enables it; `orbit backlog ready <id>` then reports it and BATCH and PROGRAM drop the task. tests/backlog-spec.test.mjs asserts the reason with the setting on and the warning with it off."
    check: { command: "node --test tests/backlog-spec.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The setting is a project config key (default on for Orbit's own .orbit/config.json, off for adopters until they opt in), validated by plugin/lib/config.mjs; an unknown value is refused. A config test covers it."
    check: { command: "node --test tests/backlog-spec.test.mjs tests/config.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/TEMPLATES.md replaces 'optional for one release; EN-3 makes it required' with the setting and its default, docs/CONFIG.md documents the key, and a changelog.d fragment says how an adopter opts in."
    check: { command: "test -f changelog.d/t-mwijuhj8yq76.md && ! grep -q 'optional for one release' docs/TEMPLATES.md", expected_exit: 0 }
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/task-spec.mjs }
  outputs:
    - { kind: path, ref: ops/task-spec.mjs, ac: [AC1] }
    - { kind: path, ref: plugin/lib/config.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/TEMPLATES.md, ac: [AC3] }
  effects:
    writes: [.orbit/config.json, backlog/README.md, chain/backlog_records.mjs, chain/briefs/AGENT.md, chain/ready.mjs, changelog.d/t-mwijuhj8yq76.md, docs/BATCH.md, docs/CONFIG.md, docs/TEMPLATES.md, lib/morse/schedule.mjs, ops/backlog_cli.mjs, ops/backlog_view.mjs, ops/drain.mjs, ops/readiness.mjs, ops/task-spec.mjs, plugin/lib/config.mjs, tests/backlog-spec.test.mjs, tests/config.test.mjs, tests/drain-prelaunch.test.mjs, tests/ready.test.mjs]
  consequence: high
actuals: { model: gpt-6-astra, harness: codex, session: 01a1e68c-3395-7e20-9488-aec05a2df17e, usage: { input: 90289, cache_read: 1937536, output: 10801 }, context_pct: 41.8 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md).

docs/TEMPLATES.md (~:124), the comment at ops/task-spec.mjs:16 and T-MW4MLL4CUE1K all say the spec block is "optional
for one release; EN-3 makes it required" for these four kinds. No task carried that switch-on. Without it a task can
still be minted with no scope, and the Router falls back to its capable default for it.

The verdict lives in `specVerdict` (ops/task-spec.mjs:114); ops/readiness.mjs only calls it. Orbit turns it on for
itself; adopters opt in, because turning it on holds every open task of those kinds that has no block.

Depends on the measurement (T-MWIJUI0XQWFL) so the switch-on follows evidence that specified tasks route and land.
Before switching Orbit on, the open tasks of these kinds need blocks, or they all stop dispatching: the PR either
backfills the remainder with verified scopes or lists the tasks it holds back.

Agent decision (2026-11-16, yolo): a project setting, on for Orbit and off for adopters. Why: requiring the block holds every open task without one, which adopters must choose. Alternatives: require it everywhere (rejected: silently stops adopters' queues); keep it a warning (rejected: tasks keep skipping the block and the Router keeps falling back)

`consequence: high` because .orbit/config.json and plugin/lib/config.mjs are on the severity lists.

Agent decision (2026-11-17, yolo): use boolean `backlog.requireSpec`, separate from starter creation, pass it through every readiness consumer, and list the 103 open tasks without blocks in the PR. Why: the requirement is independent of minting and unverified scopes would give false dispatch assurance; BATCH's reader also needs to preserve existing blocks. Alternatives: extend `backlog.specBlock` with a required mode (rejected: conflates minting with dispatch); backfill all remaining scopes in this change (rejected: each scope needs verification outside this task).
