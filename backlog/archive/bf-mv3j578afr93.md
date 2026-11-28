---
id: BF-MV3J578AFR93
title: "review_once refuses when a Codex plugin registers an MCP server: disable plugin servers too"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With a Codex plugin whose .mcp.json registers an MCP server (name not in any config.toml, as the bundled unified-computer-use plugin's cua_repl is), `review_once.mjs --reviewer codex --file <note>` no longer refuses: codexReviewConfig (ops/review_once.mjs) switches off every server `codex mcp list --json` reports as enabled that brainstorm.reviewerServers does not keep, not only the names found in the two config.toml files, and asks `codex mcp list --json` again under those words before unexpectedServers judges the result. A server that stays enabled after that is still refused, with its name and the file that defines it in the message. tests/ops-brainstorm.test.mjs reproduces the report with a stub `codex` whose first `mcp list --json` names a plugin server and whose second honours `-c mcp_servers.<name>.enabled=false`; the test fails on the code before the fix."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Sibling: a Codex BRAINSTORM refuses the same way. ops/brainstorm.mjs:343 runs the same unexpectedServers check over codexArgs, whose `names` come from codexServers (the same config.toml scan), so on a machine with the plugin a Codex brainstorm never opens (its message tells the operator to switch servers off in ~/.codex, which does not cover a plugin's .mcp.json). The launch switches plugin servers off the same way, and tests/ops-brainstorm.test.mjs covers it with the same stub. The check that the switch-off words actually silence a plugin server was run against the installed Codex CLI, and the pull request quotes the version and the output."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs tests/review-chain.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes; docs/OPS-MENU.md's brainstorm section says the second opinion switches off every MCP server but the ones brainstorm.reviewerServers names, plugin-provided ones included."
    check:
      command: "npm test && grep -q 'plugin' docs/OPS-MENU.md"
      expected_exit: 0
actuals: { run: 2026-10-11-3-tooling-0-4, unit: 9, model: gpt-6.1-sol, pr: 190, cycle_minutes: 24, ci_attempts: 1, first_pass: true }
---

Reproduced 2026-10-11 by the operator, outside a brainstorm sandbox:

    node ops/review_once.mjs --reviewer codex --file <ideas>/2026-10-11-explore-how-to-make-orbit-redeployable-and-produ.md
    review_once: Codex would start MCP servers a read-only review does not expect (cua_repl); refusing

Localised: `cua_repl` is defined in a bundled Codex plugin's `.mcp.json`
(`$CODEX_HOME/plugins/cache/openai-bundled/unified-computer-use/<version>/.mcp.json`), not in `~/.codex/config.toml`
or the repository's `.codex/config.toml`. `codexReviewConfig` (ops/review_once.mjs:43-48) builds its
`-c mcp_servers.<name>.enabled=false` words from `codexServers`, which reads only those two files
(ops/brainstorm.mjs:223-226), so the plugin's server stays enabled, `codex mcp list --json` reports it, and
`unexpectedServers` refuses as designed (tests/ops-brainstorm.test.mjs:370 pins "a plugin server nobody listed").
The refusal is right; the dead end is the bug: on any machine with such a plugin the second opinion can never run,
and nothing tells the operator which file to look at. The same check guards the Codex brainstorm launch
(ops/brainstorm.mjs:343), so a Codex brainstorm is stuck too. Scope, verified 2026-10-11: these two are the only
callers of unexpectedServers and codexServers in ops, chain, lib, bin and plugin; task dispatch and BATCH or
program units on Codex do not run this check and are not affected.

Hypothesis: let `codex mcp list --json` be the source of names to switch off (it already sees plugin servers),
then confirm with a second list. If Codex ignores `-c mcp_servers.<name>.enabled=false` for a plugin server, the
fallback is `--disable` of the plugin's feature flag where one exists (CODEX_DISABLE already carries
computer_use and browser_use; cua_repl evidently is not covered by them) and a message that names the plugin.

Related: EN-MV3G8R5VERFG widens `review_once --file` to any Markdown in the repository; EN-MV3GIZSVRK3O renames it.
Neither touches the server check; this fix lands independently and both inherit it.

Source: found work during the 2026-10-11 brainstorm "Explore how to make orbit redeployable and productised"
(the second opinion on its note could not run).

## Unit 9 investigation (2026-10-12)

Root-cause hypothesis: the config-file scan misses plugin-only names, so neither launch emits a disable override
for them. A first effective inventory followed by disable words and a second inventory should remove the dead end
while preserving the refusal if a server survives. A regression fixture with no config entry for its plugin server
will confirm this by failing before the fix and running both launch paths after it.

The installed `codex-cli 0.160.0` also rejects `mcp_servers.cua_repl.enabled=false` alone with `invalid transport`.
Plugin activation and plugin-scoped server policy overrides leave `cua_repl` enabled in `mcp list` on this version.
A disabled inert transport (`mcp_servers.cua_repl={command="false",enabled=false}`) shadows that plugin entry;
the following `mcp_servers.cua_repl.enabled=false` is accepted and the list reports `enabled: false`.

Agent decision (2026-10-12, yolo): seed a disabled inert stdio entry for discovered names absent from the config
scan, then apply the ordinary disable override and verify the final inventory. Why: the installed CLI probe
confirms it works without changing user/plugin files or starting a server. Alternatives: plugin activation/policy
overrides (ineffective on this version), disabling the whole plugins feature (also removes kept plugin servers).

Confirmed cause and result: the two runtime inventories now supply plugin-only names to the same disable builder.
The discovered plugin receives an inert disabled transport plus enabled=false, and the final server inventory is
checked before either command is released. Review reuses that exact validated config for exec. The original
regressions failed with the reported cua_repl refusal on the unchanged implementation; the retained-refusal
regressions failed because the old message omitted the defining .mcp.json. Both now pass, including discovery and
verification errors, malformed JSON, a kept project server, configured servers and already-disabled servers.

Checks: AC1 33/33; AC2 37/37; final plugin regression refinements 10/10 and inventory-error assertions 6/6;
full npm test with --test-concurrency=2 1,439/1,439 (CHAIN_PROVIDER unset for existing Claude-shaped fixtures);
plugin documentation check, operator docs 9/9, JavaScript syntax and diff checks passed. Independent read-only
review found no blocking or minor defects. The installed CLI's final inventories on 0.160.0 show cua_repl disabled
for both launch paths; review disables context7 too unless explicitly kept. The PR records the commands and output.
Sibling search confirmed only review_once and BRAINSTORM call this server check; both are covered by this task.
