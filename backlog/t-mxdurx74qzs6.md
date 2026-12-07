---
id: T-MXDURX74QZS6
title: Close the bugbash hunter shell's network in runtime hunts, so only the declared target is reachable
type: EN
status: TODO
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MXAB58WCQHLK
blocked_reason: null
created: 2026-12-07
origin: { by: agent, via: drain, drain: t-mxab5a9s9hav }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "With a runtime target, `orbit bugbash hunt` launches the hunter with its shell's network closed: Claude's sandbox settings carry no `WebFetch(domain:*)` pre-approval for sandboxed commands and deny outbound connections, and Codex's permission profile has `network.enabled=false`, which the Codex preflight (`codexPreflight`) checks. Without a target the launch is unchanged. Named test in tests/bugbash-hunt.test.mjs: 'a runtime hunt closes the hunter shell network'."
    check:
      command: "grep -q 'a runtime hunt closes the hunter shell network' tests/bugbash-hunt.test.mjs && node --test tests/bugbash-hunt.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: "In the real Claude and Codex sandboxes (macOS, skipped where they cannot start, as the existing hunt wall tests are), a runtime hunt's shell cannot connect to a local listener that is not the target, while the bugbash-browser and bugbash-probe servers still reach the target. Named test: 'runtime hunter shell reaches no undeclared endpoint'."
    check:
      command: "grep -q 'runtime hunter shell reaches no undeclared endpoint' tests/bugbash-hunt.test.mjs && node --test tests/bugbash-hunt.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: docs-updated
    text: "docs/BUGBASH.md's 'Staging write risk' no longer states the open-shell limit for runtime hunts; it says the shell's network is closed and the runtime tools are the only path to the target."
    check:
      command: "grep -q 'shell' docs/BUGBASH.md && ! grep -q 'Closing that for runtime hunts is a separate task' docs/BUGBASH.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: "ops/bugbash.mjs", from: T-MXAB58WCQHLK }
    - { kind: path, ref: "ops/bugbash_runtime.mjs", from: T-MXAB58WCQHLK }
    - { kind: path, ref: "ops/brainstorm.mjs" }
    - { kind: path, ref: "ops/einstein.mjs" }
  outputs:
    - { kind: path, ref: "tests/bugbash-hunt.test.mjs", ac: [AC1, AC2] }
    - { kind: doc, ref: "docs/BUGBASH.md", ac: [AC3] }
  effects:
    writes:
      - "ops/bugbash.mjs"
      - "ops/einstein.mjs"
      - "ops/brainstorm.mjs"
      - "tests/bugbash-hunt.test.mjs"
      - "docs/BUGBASH.md"
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

A runtime bugbash hunt (T-MXAB58WCQHLK) contains its browser and CLI/API tools: their requests reach only the declared
target's origin, through containment proxies and, for probes, Seatbelt. The hunter's own shell does not: the seedling
sandbox it runs in keeps an open network for web research (`CLAUDE_ALLOW`'s `WebFetch(domain:*)` in ops/brainstorm.mjs,
which pre-allows every host for sandboxed commands too; Codex's `permissions.<profile>.network.enabled=true`). A hunter
that ignores its brief can therefore `curl` any host, production included, while hunting a staging target. The gap
predates the runtime sources (every hunt has it), but the operator's 2026-12-05 decision ("never any other URL") is only
held by mechanism once the shell is closed too.

All three seats of the design panel on T-MXAB58WCQHLK raised it (the critiques beside
~/orbit-dev-ideas/2026-12-08-bugbash-runtime-design.md, row C3); it was deferred there because AC4 scopes containment
to probes and the change touches the shared seedling sandbox on both providers.

What to build: when the hunt has a runtime target, launch the hunter with its shell's network closed on both providers
(Claude: no `WebFetch(domain:*)` pre-approval and a network deny for sandboxed commands, keeping WebSearch; Codex:
`network.enabled=false`, with `codexPreflight`'s expected policy following it). The runtime MCP servers run on the host
side and keep their own contained paths. Seedling, Einstein and target-less hunts stay as they are.

Tests: extend tests/bugbash-hunt.test.mjs's dry-run wall test for the runtime launch, and its real-sandbox tests
(NO_CLAUDE_SANDBOX / NO_CODEX_SANDBOX helpers in tests/helpers/seedling-sandbox.mjs) with a local listener the shell
must not reach.
