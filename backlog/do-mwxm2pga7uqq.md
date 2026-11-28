---
id: DO-MWXM2PGA7UQQ
title: Say in docs/PROVIDERS.md which browser and computer-use tools a headless dispatch has, per provider
type: DO
status: DONE
owner: agent
stream: implement
kind: docs
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "docs/PROVIDERS.md has a passage headed or led 'Browser and computer use in a headless dispatch' saying, for each of claude, codex, mirror and antigravity, whether a headless dispatch (ops/dispatch_headless.mjs) has a browser tool and a computer-use tool, each statement marked observed (naming the recorded runs or the fixture it rests on) or not verified; and it says that nothing that launches reads spec.capabilities.required, so `required: [browser]` keeps no worker off a task. The claude flags it cites are the ones providerArgs passes."
    check:
      command: "grep -q 'Browser and computer use in a headless dispatch' docs/PROVIDERS.md && for p in claude codex mirror antigravity; do awk '/Browser and computer use in a headless dispatch/{f=1} f' docs/PROVIDERS.md | grep -qi \"$p\" || exit 1; done && grep -q \"'-p', '--output-format', 'stream-json'\" ops/dispatch_headless.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.75616, session: 2acfddb6-5f78-4535-b535-9dc985b350a8, usage: { input: 63, cache_creation: 96594, cache_read: 3277779, output: 16380 }, context_pct: 12.7 }
---

Found by DO-MWXJLF7QVFTQ (the launchable-backlog sweep before a Morse grant), which had to decide which rows a
headless worker cannot finish. docs/PROVIDERS.md does not say whether a headless dispatch has a browser or a
computer-use tool. Its launch-site table lists `--no-chrome` only for SEEDLING, Socrates and design-map distillation,
and its one statement on browser and computer use is for the Codex project-map refresh, where both are disabled. The
sweep settled the question from recorded runs instead; this task writes the result where the next reader looks.

## What the sweep observed (2026-11-26, on the dev machine's `.orbit/dispatch/` run records)

- **claude**: 74 headless runs (Claude Code 2.1.308 to 2.1.311). The `init` event's `tools` list of every one has no
  Claude in Chrome, computer-use or Playwright tool; MCP servers seen were context7, design-map, a read-only database
  and claude.ai connectors. `providerArgs` passes neither `--chrome` nor `--no-chrome`.
- **codex**: 163 headless runs. Their completed `mcp_tool_call` items went only to `design-map` and `codex_apps`
  (GitHub, Refero); no browser or computer-use call. A user-level Codex config may declare a Playwright MCP server,
  which an unrouted run would load; a routed run's worker home (`~/.orbit/router/workers/<provider>/config.toml`)
  declares none. Orbit's own isolated Codex launches disable `computer_use` and `browser_use` (ops/brainstorm.mjs
  `CODEX_DISABLE`), the headless dispatch does not.
- **mirror**: docs/PROVIDERS.md already says `exec` loads no extensions and the isolated executor's allowlist is the
  seven workspace file and shell tools; 5 recorded runs, no browser.
- **antigravity**: no recorded Orbit dispatch; the adapter's fixtures from live `agy 1.5.17` runs
  (tests/fixtures/antigravity/success.ndjson) list `browser_click_element` among `init.tools`, so agy reports a
  browser tool, whether it drives a real browser headless is not verified.

Check each against the current build before writing it down, and mark what was not re-observed as not verified.

## Tests that prove it

- The AC1 grep for the passage, paired with a grep of `providerArgs` so the cited flags cannot drift from the code.
- If the passage is something the operator reads to run Orbit, extend tests/operator-docs.test.mjs to pin it.

## Agent decisions

Agent decision (2026-11-27, yolo): marked Antigravity computer use and Claude Code 2.1.326's Chrome default not verified instead of re-observing them with live runs. Why: a live agy or claude run spends against the operator's keys for one fact, and the task asks to mark what was not re-observed. Alternatives: a live agy run under a scratch worker home (rejected: spend and an external service call outside this docs task); reading agy's binary for its tool list (rejected: unreliable and not a run observation).
Agent decision (2026-11-27, yolo): pinned the passage in tests/operator-docs.test.mjs against providerArgs, CODEX_DISABLE and the agy fixture, without reading ops/drain.mjs. Why: the passage tells the operator which tasks a headless worker can take, and reading drain.mjs would add operator-docs to every drain change's pre-screen. Alternatives: rely on the AC1 grep alone (rejected: it cannot see the flags drift); map ops/drain.mjs to operator-docs in review-coverage-extra (rejected: a slower pre-screen for one comment match).
