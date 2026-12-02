---
id: T-MX5GR3968GDM
title: Restore end-to-end coverage of a Codex child's recorded fallback after DeepSeek's retirement
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "tests/router-child-request.test.mjs again drives `orbit router child request` (the command, over the practical-router fixture and a temporary HOME) through an interrupted Codex child decision whose first choice becomes unavailable while a recorded fallback stays ready: the second request answers `source: fallback` with `fallback-used`, and withdrawing that fallback after its reservation makes `beginChild` refuse with `child launch guard`. Neither case stubs anything inside lib/router/children.mjs; the fixture reaches two readiness-independent profiles through real provider state (for example a Claude native child whose first choice and fallback differ in readiness, or a second Codex provider row), and a named test fails if lib/router/children.mjs's recorded-fallback branch is removed."
    check:
      command: node --test tests/router-child-request.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md's description of an interrupted child decision and its recorded fallbacks still matches what the restored tests pin, and names the test."
    check:
      command: grep -q 'router-child-request' docs/ROUTER.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/router/children.mjs }
    - { kind: path, ref: tests/helpers/practical-router.mjs }
  outputs:
    - { kind: path, ref: tests/router-child-request.test.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC2] }
  effects:
    writes: [tests/router-child-request.test.mjs, tests/helpers/practical-router.mjs, docs/ROUTER.md]
  capabilities:
    required: [node-tests]
  consequence: low
  complexity: small
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23687-b1a0-7dd0-abbe-5bf7c9f9a667, usage: { input: 86491, cache_read: 1426560, output: 5610 }, context_pct: 40.1 }
---

Found work, minted by the agent on BF-MX3WI4TYVTEF while retiring DeepSeek. Three T45 cases in tests/router-child-request.test.mjs reached the
recorded-fallback branch of lib/router/children.mjs (`childStage`, the `fallback-used` reply and the launch guard's
withdrawal check) by making a Codex child's first choice, a DeepSeek profile, unavailable (clearing
`DEEPSEEK_API_KEY`) while its recorded OpenAI fallback stayed ready. With DeepSeek gone, Codex has OpenAI alone, so
every recorded Codex fallback shares the first choice's readiness: the worker home's login. BF-MX3WI4TYVTEF turned one
case into the hold the code now reaches and removed the withdrawal case. The branch itself is unchanged, and
tests/router-fallback.test.mjs still covers the predictor's fallback, but the child path has no end-to-end case.

Restore one without stubbing the module under test: find a fixture in which a child's first choice and a recorded
fallback differ in readiness through real state (a profile left out of the activation does not work: the parent's
activation hash then refuses every request).

## Tests that prove it

- The command run as a child process (or `routerCommand` in-process, as the file does) on the practical-router
  fixture with a temporary HOME, asserting the printed decision and exit code.
- The failure mode: the withdrawn fallback refused at launch, with no launch recorded.

## Agent decisions

Agent decision (2026-12-02, yolo): Use independent qualification expiries for two existing OpenAI Codex profiles. Why: The stored qualifications distinguish their eligibility under one worker login and one parent activation. Alternatives: Add a Codex provider (rejected: changes production routing for a coverage task); use a Claude child (rejected: loses managed Codex coverage).
