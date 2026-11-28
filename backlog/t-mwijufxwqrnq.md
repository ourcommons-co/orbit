---
id: T-MWIJUFXWQRNQ
title: Read a task spec's complexity in Router characterization, and exclude list-form suite-green covers
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A task's `spec.complexity` (one of the Router's COMPLEXITIES) is accepted by ops/task-spec.mjs and lint, and an unknown value is a lint error naming the field; tests/backlog-spec.test.mjs asserts both."
    check: { command: "node --test tests/backlog-spec.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "lib/router/characterization.mjs reads complexity as `context.complexity ?? spec.complexity`, recording the source (`launch.complexity` or `task.spec.complexity`). tests/router-practical.test.mjs shows a complete, low-consequence task whose spec says `complexity: small` (with the small-fix contract met) or `ordinary` is classified from it instead of `unresolved-complexity`, and that a context value still wins."
    check: { command: "node --test tests/router-practical.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "An acceptance criterion whose `covers` is a list containing suite-green is excluded from characterization's acceptance list, as a string `covers: suite-green` already is (characterization.mjs:7 compares with !== today). Reuse `coversOf` from ops/kind-gaps.mjs. A case in tests/router-practical.test.mjs fails before the fix."
    check: { command: "node --test tests/router-practical.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/TEMPLATES.md's typed spec block section and plugin/skills/orbit-mint/SKILL.md step 6 describe `complexity` and its values, and say it is the planner's statement the Router reads, not a model choice."
    check: { command: "grep -q 'complexity' docs/TEMPLATES.md && grep -q 'complexity' plugin/skills/orbit-mint/SKILL.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/characterization.mjs }
    - { kind: path, ref: ops/task-spec.mjs }
  outputs:
    - { kind: path, ref: ops/task-spec.mjs, ac: [AC1] }
    - { kind: path, ref: lib/router/characterization.mjs, ac: [AC2, AC3] }
    - { kind: doc, ref: docs/TEMPLATES.md, ac: [AC4] }
  effects:
    writes: [ops/task-spec.mjs, lib/router/characterization.mjs, docs/TEMPLATES.md, plugin/skills/orbit-mint/SKILL.md, tests/backlog-spec.test.mjs, tests/router-practical.test.mjs]
  consequence: high
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 17.420973, session: 8dfafb1d-12a9-45c9-a339-0bced79f9f0e, usage: { input: 427, cache_creation: 585144, cache_read: 48801963, output: 148886 }, context_pct: 38.6 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md).

Every routed launch in orbit-dev's `.orbit/router/launches.jsonl` (2026-11-10 to 11-13) recorded
`classification: unknown`, reason `missing-characterization`, `fallback: true`, so `orbit-best-guess-v1` always took
its capable default `sol-high`. Even once a task names its scope, nothing on the task path sets complexity:
characterization.mjs:15 reads `context.complexity` only, and only a child contract supplies it
(lib/router/children.mjs:182). `ops/router.mjs:210` and lib/router/unattended.mjs pass no complexity. The spec has no
field for it (`FIELDS` in ops/task-spec.mjs:15); `capabilities.tier_hint` is documented as "a hint, never a decision".

Add an optional `spec.complexity`, validated against the Router's own COMPLEXITIES list, and read it in
characterization. Separately, characterization.mjs:7 excludes suite-green with `a.covers !== 'suite-green'`, so a list
`covers: [suite-green]` slips into the acceptance list; `coversOf` in ops/kind-gaps.mjs already handles lists.

Agent decision (2026-11-16, yolo): a new `spec.complexity` field rather than reusing `tier_hint`. Why: the planner's complexity statement is a characterization fact the Router may act on, and tier_hint is documented as never a decision. Alternatives: map tier_hint to complexity (rejected: reverses a documented contract); infer complexity from points or prompt length (rejected: the 2026-11-09 amendment forbids kind, points or prompt length alone justifying a cheaper route)

Agent decision (2026-11-16, yolo): a task spec may state small, ordinary, complex or consequential, never extraction. Why: extraction routes to the cheapest no-thinking profile and characterization reserves it for an explicit read-only launch operation, so a writable task must not claim it. Alternatives: accept every COMPLEXITIES value (rejected: a task could route writable work as extraction); accept only small and ordinary (rejected: a planner must be able to say complex or consequential, which only raise the floor)

Agent decision (2026-11-16, yolo): mirror `coversOf`'s list handling inline in lib/router/characterization.mjs instead of importing ops/kind-gaps.mjs. Why: kind-gaps imports ops/templates.mjs, which loads every kind template at import, a cost on every routing decision for a one-line helper. Alternatives: import coversOf (rejected: the template load); move coversOf into lib (rejected: wider change for one line)
