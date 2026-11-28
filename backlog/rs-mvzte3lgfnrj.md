---
id: RS-MVZTE3LGFNRJ
title: Research an opt-in, memory-capped TypeScript language server for Orbit's plugin, with off staying the default
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-02
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-03-cpu-save-efforts-confirm-landed-in-orbit.md", session: 2ede5369-6510-46ad-9b08-0dd1226cb3cf }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/capped-typescript-lsp.md answers whether a second enabled plugin declaring an lspServers entry for .ts/.tsx/.js conflicts with typescript-lsp@claude-plugins-official, and which one handles the files ('the first registered handles those files', https://code.claude.com/docs/en/plugins/components.md#lsp-servers), from a run in a scratch HOME with the Claude Code version named; its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/capped-typescript-lsp.md; test -f $f && grep -q '^## Extension conflict' $f"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "Review item: the note says how one project opts in without changing any other: in particular whether a separate small plugin in Orbit's marketplace, enabled for one checkout through enabledPlugins in that project's .claude/settings.json (project scope beats user scope key by key, as an adopting project's T-GVG9PYHG8HKV relied on), starts the capped server there and nowhere else, shown with `claude plugin list --json` from inside and outside that checkout; its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/capped-typescript-lsp.md; test -f $f && grep -q '^## Per-project opt-in' $f && grep -q 'enabledPlugins' $f"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "Review item: the note records measured peak RSS of the typescript-language-server process tree (server plus tsservers) on one TypeScript repository of at least monorepo size, with initializationOptions.maxTsServerMemory unset and set (e.g. 3072 and 1536 MB, https://github.com/typescript-language-server/typescript-language-server/blob/master/docs/configuration.md), and what happens at the cap (crash and restart under restartOnCrash/maxRestarts, degraded answers, or the cap not binding because it limits V8 old space, not RSS); method and commands are written down so the reading can be repeated; its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/capped-typescript-lsp.md; test -f $f && grep -q '^## Measurements' $f && grep -q 'maxTsServerMemory' $f"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "Review item: the note gives a verdict of build, park or reject under a rule stated before the measurements (for example: build only if the capped tree stays within a stated per-session budget and agents get code-intelligence answers the edit hook and tsc do not give them), and, if build, the feature task's acceptance criteria; it never proposes an undocumented setting (project-map decisions PHD36C6A99DF7E02166B2D-S1-NO_LANGUAGE_SERVER_MEMORY_CAP and PH7D158585DA3BC5D88CF5-S1-LANGUAGE_SERVER_MEMORY_UNDOCUMENTED); its substance is reviewed in the pull request."
    check:
      command: "f=docs/research/capped-typescript-lsp.md; test -f $f && grep -q '^## Verdict' $f && grep -q '^## Decision rule' $f"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 6.89282, session: 0d7c4cc1-c088-4aff-a171-7f209da636fc, usage: { input: 252, cache_creation: 212147, cache_read: 17285381, output: 86878 }, context_pct: 22.4 }
---

Orbit turns `typescript-lsp@claude-plugins-official` off at user scope (`claude/settings.json:14`, merged by
install.sh's claude-settings step). That removed the per-session TypeScript servers behind the 2026-10-04
out-of-memory incident on a 16 GB laptop (about 7 GB across sessions; an adopting project, T-GVG9PYHG8HKV). Off stays the
default. This task asks whether a project that values code intelligence, on a machine with room for it, should be
able to opt in to a **memory-capped** server instead.

What the seedling verified, 2026-11-03 (sources in the idea note, section 1):
- The official plugin is only a config entry: `lspServers.typescript`, `command: typescript-language-server`, `args:
  ["--stdio"]` (`~/.claude/plugins/marketplaces/claude-plugins-official/.claude-plugin/marketplace.json`). Any plugin
  may declare its own `lspServers` entry. Documented fields include `initializationOptions`, `settings`, `env`,
  `restartOnCrash` and `maxRestarts` (https://code.claude.com/docs/en/plugins/manifest-reference.md#lspservers).
- typescript-language-server documents `initializationOptions.maxTsServerMemory`, in MB, default left to Node
  (https://github.com/typescript-language-server/typescript-language-server/blob/master/docs/configuration.md). Both
  halves are documented, so this is not the guessed cap the project-map decisions forbid.
- Sharing one server across sessions is not viable: Claude Code "accepts `socket` but runs every server over stdio",
  and typescript-language-server documents only `--stdio`. Do not research a multiplexer.
- The server starts "the first time Claude edits a file with one of the plugin's extensions"
  (https://code.claude.com/docs/en/plugins/code-intelligence.md), so a session that never edits TypeScript starts none.
- claude-code #87301 asked Anthropic to send `maxTsServerMemory` (about 3072 MB) and was closed by the stale bot,
  not by a maintainer decision (https://github.com/anthropics/claude-code/issues/87301).
- A cap bounds each server but not their sum: at 3072 MB, three chains on 16 GB could still hold about 9 GB
  (arithmetic, not measured). That is why this is opt-in research, not a new default.

Operator decision (2026-11-03): capture the opt-in capped TypeScript server as a research task first (prove two plugins claiming .ts do not conflict, find how one project opts in, measure capped memory and what code intelligence is worth to agents); a feature follows only if it pays; rejected: minting the feature now (it bets on the per-project enable path and the extension conflict working out) and leaving it as an open question in the note only.

Do not change claude/settings.json's default or install.sh in this task. Measure on a scratch HOME and a fixture or
throwaway clone, never the operator's real `~/.claude/settings.json`. Running sessions keep the plugin state they
started with.

## Design map
Consulted 2026-11-03 in the seedling (idea note, sections 1 and 4). Project map:
PHD36C6A99DF7E02166B2D-S1-NO_LANGUAGE_SERVER_MEMORY_CAP and PH7D158585DA3BC5D88CF5-S1-LANGUAGE_SERVER_MEMORY_UNDOCUMENTED
(cap only through a documented setting; their does_not_apply_when is met once both documented halves are used).
Design: HFDP-13-FLYWEIGHT_SHARE_INSTANCES weighed and ruled out for sharing (stdio only on both sides);
JCAP-S006-BULKHEAD_ISOLATE_RESOURCES applies at the helper level (one bounded compartment per server);
JCIP-09-MEASURE_DONT_GUESS sets the method (state the rule, then measure before and after).

## Agent decisions

- Agent decision (2026-11-18, yolo): measured on a shallow clone of microsoft/vscode at tag 1.95.0 (4,244 TypeScript files under src/) with no node_modules. Why: a public, pinned monorepo-size repository anyone can clone to repeat the reading, and installing its dependencies would add gigabytes and a long native build on a 16 GB machine with a live drain. Alternatives: a throwaway clone of an adopting project (rejected: Orbit names no project, and nobody else can repeat it); vscode with its dependencies installed (rejected: the size and load above; the note records the missing types as a limit, so its numbers are a floor).
- Agent decision (2026-11-18, yolo): the scratch HOME links only `$HOME/Library/Keychains` from the real home, so `claude` can sign in; its `.claude` folder is its own. Why: macOS `security` finds the login keychain under `$HOME`, and the code-intelligence checks need a real session that edits a file. Alternatives: copy the OAuth token into an environment variable (rejected: handling the operator's credential by hand); run in the real HOME with flags (rejected: the task forbids measuring against the real `~/.claude/settings.json`).
- Agent decision (2026-11-18, yolo): the decision rule's per-session budget is the cap value itself (plus the server's and typings installer's own ~150 MB), with "serving" and "worth it" as the other two conditions. Why: a memory-capped server is only worth offering if the number an operator sets is what a session costs, and the task named the caps (3072, 1536) before any reading. Alternatives: a fixed share of a 16 GB machine (rejected: picks a number the task never stated); the uncapped peak as the budget (rejected: any cap at or above it passes without bounding anything).
- Agent decision (2026-11-18, yolo): minted T-MWLJZGUDCMSB for TypeScript 7's native server instead of extending this task. Why: it is a different server with no documented memory setting, and its open question (post-edit diagnostics in Claude Code) needs its own rule and readings. Alternatives: fold it into this note's verdict as a build (rejected: diagnostics after edits did not reach the agent); leave it as a remark only (rejected: the lead would be lost).
