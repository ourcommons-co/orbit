---
id: T-MXDURX74QZS6
title: Close the bugbash hunter shell's network in runtime hunts, so only the declared target is reachable
type: EN
status: DONE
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
    done: true
    covers: behaviour-test
    text: "With a runtime target, `orbit bugbash hunt` launches the hunter with its shell's network closed: Claude's sandbox settings carry no `WebFetch(domain:*)` pre-approval for sandboxed commands and deny outbound connections, and Codex's permission profile has `network.enabled=false`, which the Codex preflight (`codexPreflight`) checks. Without a target the launch is unchanged. Named test in tests/bugbash-hunt.test.mjs: 'a runtime hunt closes the hunter shell network'."
    check:
      command: "grep -q 'a runtime hunt closes the hunter shell network' tests/bugbash-hunt.test.mjs && node --test tests/bugbash-hunt.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "In the real Claude and Codex sandboxes (macOS, skipped where they cannot start, as the existing hunt wall tests are), a runtime hunt's shell cannot connect to a local listener that is not the target, while the bugbash-browser and bugbash-probe servers still reach the target. Named test: 'runtime hunter shell reaches no undeclared endpoint'."
    check:
      command: "grep -q 'runtime hunter shell reaches no undeclared endpoint' tests/bugbash-hunt.test.mjs && node --test tests/bugbash-hunt.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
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
      - "docs/PROVIDERS.md"
      - "ops/bugbash_brief.mjs"
      - "tests/helpers/seedling-sandbox.mjs"
      - "tests/brainstorm-codex-walls.test.mjs"
      - "tests/einstein.test.mjs"
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.826033, session: 79089f12-519b-4ba7-8fd3-f7d3c1b4df37, usage: { input: 156, cache_creation: 234540, cache_read: 13447847, output: 62976 }, context_pct: 24.9 }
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

## Agent decisions

- Agent decision (2026-12-08, yolo): Claude's closed sandbox denies every host (deniedDomains ["*"]) besides an empty strict allowlist. Why: probed on Claude Code 2.1.332, strictAllowlist alone still admits a user-level WebFetch(domain:*) and allowedDomains; denied domains merge from every source. Alternatives: strictAllowlist with an empty allowedDomains only (rejected: user settings re-open every host); launching with --setting-sources '' (rejected: drops the operator's other user settings from the hunter and is easier to lose in a later edit).
- Agent decision (2026-12-08, yolo): a closed Codex launch sets web_search="cached". Why: keeps search, as WebSearch on Claude, without live page fetches, as WebFetch is denied on Claude. Alternatives: leave web_search as configured (rejected: live mode opens arbitrary pages); web_search="disabled" (rejected: drops the research the task keeps on Claude).
- Agent decision (2026-12-08, yolo): the project's brainstorm.mcpServers stay in a runtime hunt, and docs/BUGBASH.md names them as a limit. Why: they are read-only by contract and chosen per project; the task scopes the closure to the shell. Alternatives: drop project servers from runtime hunts (rejected: changes what every runtime hunt can read, beyond this task); refuse a runtime hunt when a project server is configured (rejected: blocks most adopters for a risk the config owner controls).
- Agent decision (2026-12-08, yolo): codexPolicy reads only "enabled" and "restricted"; any other network wording is refused as unreadable. Why: a closed profile must not be certified by a report that does not say so (panel C2). Alternatives: keep mapping every non-enabled word to off (rejected: certifies a missing line as closed); compare the raw word to a fixed string (rejected: same result with a less readable refusal).
