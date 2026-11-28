---
id: EN-MWKSTXGWP7UQ
title: Have drain's load check ask for a core so it refuses on CPU, and record untracked CPU by process class in load history
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "orbit drain's load check passes --cpu 1 on every check, so checkLoad can refuse on CPU; tests/drain-stop.test.mjs reads the stub's recorded arguments."
    check:
      command: "node --test --test-name-pattern='a load refusal holds the launch' tests/drain-stop.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "readProcessLoads names each process's class from its command line and keeps no command text; attributeSample sums untracked processes by class and adds no field when the reader named none."
    check:
      command: "node --test --test-name-pattern='process reader parses' tests/load-forecast.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DRAIN.md names the check drain runs and what it now refuses on; docs/OPS-MENU.md describes the classes field; the changelog fragment says what the next update changes."
    check:
      command: "grep -q 'load check --json --cpu 1' docs/DRAIN.md && grep -q 'by class in `classes`' docs/OPS-MENU.md && test -f changelog.d/en-mwkstxgwp7uq.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: "ops/drain.mjs", ac: [AC1] }
    - { kind: path, ref: "ops/load_forecast.mjs", ac: [AC2] }
    - { kind: doc, ref: "docs/DRAIN.md", ac: [AC3] }
  effects:
    writes: [ops/drain.mjs, ops/load_forecast.mjs, tests/drain-stop.test.mjs, tests/load-forecast.test.mjs, tests/fixtures/drain/orbit-stub.mjs, docs/DRAIN.md, docs/OPS-MENU.md, changelog.d/en-mwkstxgwp7uq.md]
  consequence: low
  complexity: small
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 76.634775, session: 3b86543e-8440-4c09-9107-d48f1292bea6, usage: { input: 392, cache_creation: 409872, cache_read: 59224265, output: 184183 }, context_pct: 44.8 }
---

Route 6 of docs/research/machine-throttle.md, which the operator asked to have implemented (2026-11-18: "Land it - implement it").

Two gaps the note measured:

- `orbit load check` answered `fit` at 0% CPU idle (load 33 on 8 cores): `checkLoad` refuses on CPU only when the caller asks for cores, and `orbit drain`, the one caller in code, asked for none. Drain now asks for one core per launch, so a saturated machine holds the launch for a tick, as memory pressure already does.
- The load history attributes load only to BATCH units, so it could not say what 327 of 352 overload episodes were. Each sample now also sums the untracked processes by class (orbit, tests, agents, other). The class is read from the command line as it is sampled and the text is dropped.

Freshness: the check is action-gating and reads the machine when it runs; nothing here is cached.

The agent brief is unchanged: chain/briefs/AGENT.md already tells an agent to add `--cpu <cores>` to its own check.

Agent decision (2026-11-18, yolo): drain asks for one core. Why: a headless agent needs about a core to make progress, and one is the smallest request that turns the CPU refusal on. Alternatives: two cores (rejected: holds launches on a machine that could run one more agent); a config key (rejected: no adopter has asked, and the hold clears by itself).

Agent decision (2026-11-18, yolo): the class is decided from the command line in memory. Why: the process name alone cannot tell Orbit's Node scripts from a project's. Alternatives: record the executable name (rejected: every Orbit pane and every test worker is `node`); record the command line (rejected: the history's rule is no command text).
