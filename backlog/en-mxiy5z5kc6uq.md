---
id: EN-MXIY5Z5KC6UQ
title: "Give drained workers a plugin allowlist and measure each harness's first-request harness bytes"
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "A drained Claude worker starts with only Orbit's plugin and the plugins the project's `drain.plugins` names; `orbit drain --check` prints the first-request harness bytes (rules files, memory, skill descriptions, brief) per harness for the project."
    check:
      command: "node --test tests/harness-bytes.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: docs-updated
    text: "docs/DRAIN.md documents `drain.plugins` and the harness-bytes line."
    check:
      command: "grep -q 'drain.plugins' docs/DRAIN.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: ops/dispatch_headless.mjs, ac: [AC1] }
    - { kind: path, ref: lib/harness-bytes.mjs, ac: [AC1] }
    - { kind: path, ref: docs/DRAIN.md, ac: [AC1] }
    - { kind: path, ref: tests/harness-bytes.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/dispatch_headless.mjs, lib/harness-bytes.mjs, docs/DRAIN.md, tests/harness-bytes.test.mjs]
  capabilities:
    required: []
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Rows 01-n3 (tool surface size), 02-n7 (where skills come from), 02-n13 (the 12 KB / 3 KB budgets) and 02-n20 (minimal sufficiency).

**Verified 2026-12-11.** Drained workers start with no MCP servers but every user-scope plugin; OurCommons' inventory
lists 50+ third-party skills that update from their marketplaces without review. The 12 KB per session and 3 KB per
re-injection budgets were the 6 Nov architecture's own unmeasured targets: OurCommons' CLAUDE.md alone is 37,919 bytes
today. Measure first, then set the budget from first_pass against harness size.

Source: Aden's notes on the 01 Agent Harness Engineering and 02 Externalization summaries, triaged in the Sheet "Orbit reading list follow-ups" and re-verified adversarially against main c0f93c6 on 2026-12-11.
