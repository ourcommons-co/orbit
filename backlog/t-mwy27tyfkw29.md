---
id: T-MWY27TYFKW29
title: Stop the capability catalogue claiming a headless claude route has a browser
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A task whose spec.capabilities.required lists browser no longer compiles as satisfiable for a headless claude launch: ops/plan_compile.mjs (or the catalogue row it reads) stops granting Capability(browser) to a claude route that a headless dispatch uses, and a named test in tests/backlog-spec.test.mjs or tests/plan-compile.test.mjs fails on the parent commit and passes after the fix. Where the catalogue keeps browser for an attended claude route, the row or a new field says which launch mode has it."
    check:
      command: "grep -qF 'a headless claude compile leaves Capability(browser) unmet' tests/plan-compile.test.mjs && ! grep -qF 'an order on claude' tests/plan-compile.test.mjs && node --test tests/backlog-spec.test.mjs tests/plan-compile.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: templates/capabilities.yaml }
    - { kind: path, ref: ops/plan_compile.mjs }
    - { kind: doc, ref: docs/PROVIDERS.md }
  outputs:
    - { kind: path, ref: templates/capabilities.yaml, ac: [AC1] }
    - { kind: path, ref: tests/plan-compile.test.mjs, ac: [AC1] }
  effects:
    writes: [templates/capabilities.yaml, ops/plan_compile.mjs, ops/task-spec.mjs, tests/plan-compile.test.mjs, tests/backlog-spec.test.mjs, docs/PROVIDERS.md, docs/TEMPLATES.md, docs/DRAIN.md, changelog.d/t-mwy27tyfkw29.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1580)

Still present. Both claude rows of the catalogue list `browser` among their tools
(templates/capabilities.yaml, lines 39 and 47), the compiler adds every tool of the provider's routes to its
starting facts (ops/plan_compile.mjs line 87), and a drain launches only headless. #1564 changed the docs only:
docs/PROVIDERS.md now states the contradiction outright.

The check used to pass with nothing done: it ran two whole test files. It now requires a named test and the removal
of an existing test's title: tests/plan-compile.test.mjs pins the defect as intended (it expects an order for
claude, about lines 121-123, and one test is titled "...and an order on claude"), so those change with the fix. The
check fails today.

Two ways to fix it; the first is the smaller and is preferred unless the code shows it loses something: drop
`browser` from the claude rows a headless launch uses, or give a route a launch-mode field so only an interactive
launch grants it (which also touches ops/task-spec.mjs). Say which in the pull request. docs/PROVIDERS.md's
sentence about the claude routes' tools, and the fragment changelog.d/t-mwy27tyfkw29.md, change with it. Points:
2 for the first, 3 for the second.

T-MW30UA9DTRKH writes the harness table and docs/PROVIDERS.md, and T-MWLNU11QVDX4 writes
tests/backlog-spec.test.mjs: no prerequisite among them; whichever lands later merges `origin/main` first.

templates/capabilities.yaml lists `browser` among the `tools` of both claude routes (claude-opus-5-5[1m] and
claude-fable-5-1[1m]), and ops/plan_compile.mjs takes every route tool of the drain's provider as present. But a
headless claude dispatch has no browser tool: DO-MWXM2PGA7UQQ re-read 74 headless claude runs (Claude Code 2.1.308 to
2.1.311, `.orbit/dispatch/` on the dev machine) and no `init` event's `tools` list has a Claude in Chrome,
computer-use or Playwright tool; `providerArgs` passes neither `--chrome` nor `--no-chrome` (docs/PROVIDERS.md,
"Browser and computer use in a headless dispatch"). So `orbit drain --check` compiles a `required: [browser]` task as
runnable by a claude drain that cannot run it.

The browser is a property of the launch mode (attended with Claude in Chrome, or headless without it), not of the
harness and model alone, which is all a route row keys on. Today no launch reads the compiled order, so nothing is
launched wrongly; the order and any planner built on the catalogue are what is wrong.

Root-cause hypothesis to confirm first: the catalogue's `tools` were written for an attended Claude session, and
plan_compile has no launch-mode input. Confirm by reading the commit that added `browser` to the claude rows.

## Tests that prove it

- A compile of one task with `spec.capabilities.required: [browser]` for provider claude in headless mode leaves its
  `Capability(browser)` precondition unmet, as a named case next to the existing plan_compile tests.
- tests/backlog-spec.test.mjs keeps pinning `routes` to chain/harnesses.mjs.
