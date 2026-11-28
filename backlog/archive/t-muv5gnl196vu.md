---
id: T-MUV5GNL196VU
title: Add a TOKENS row to the Ops menu for model and GitHub budgets
status: DONE
owner: agent
stream: implement
points: 8
depends_on: []
blocked_reason: null
created: 2026-10-05
acceptance_criteria:
  - id: AC1
    text: >-
      ops/tokens.mjs reads Codex's rate limits from the newest token_count event in ~/.codex/sessions rollouts
      (used percent, window and reset time for the primary and secondary windows), and a rollout with
      rate_limits null or no rollout at all reads as "no data", never as an error or 0%.
    check: { command: node --test tests/ops-tokens.test.mjs, expected_exit: 0 }
  - id: AC2
    text: >-
      ops/tokens.mjs sums Claude Code token usage (input, cache creation, cache read, output) over the last 5 hours
      and 7 days from ~/.claude/projects transcripts, counting each assistant message once and skipping synthetic
      ones, and shows it as a percentage of the configured budget for each window, or as a raw count when no
      budget is set.
    check: { command: node --test tests/ops-tokens.test.mjs, expected_exit: 0 }
  - id: AC3
    text: >-
      GitHub headroom comes from `gh api rate_limit` (core and graphql remaining, limit, reset), plus Actions
      minutes where the account's billing endpoint answers. gh is called at most once every 60 seconds through a
      cache file, and a missing gh, no auth or a failed call shows as unavailable in the pane without failing the
      row.
    check: { command: node --test tests/ops-tokens.test.mjs, expected_exit: 0 }
  - id: AC4
    text: >-
      Providers are pluggable: the machine file ~/.config/orbit/tokens.json (or $ORBIT_TOKENS_CONFIG) can add a
      provider as a command that prints { name, windows: [{ label, used, limit?, pct?, resets_at? }] } JSON, with
      a timeout. A provider that fails, times out or prints bad JSON is shown as broken and the others still
      render. The same file sets per-provider budgets and the warn and stop thresholds (80% and 95% when unset).
      It is documented in docs/OPS-MENU.md.
    check: { command: node --test tests/ops-tokens.test.mjs, expected_exit: 0 }
  - id: AC5
    text: >-
      The Ops menu has a TOKENS row (row 11, no number key; NOT LANDED moves to row 12) whose pane lists every
      provider's windows with used %, budget and reset time. The row reads "TOKENS · <worst provider> <pct>%" in
      amber at or above the warn threshold and in red at or above the stop threshold. ops_view.sh only reads the
      pane and row from the preview cache, a background watch (like _ops_mq_watch) rebuilds them while the menu
      is open, and it runs no network call on fzf's tick.
    check: { command: node --test tests/ops-ui.test.mjs tests/ops-tooling.test.mjs, expected_exit: 0 }
  - id: AC6
    text: >-
      Building the pane from local files only (gh cached) takes under 500 ms on fixture homes with a week of
      transcripts, so opening the menu is no slower. The test pins the time budget.
    check: { command: node --test tests/ops-tokens.test.mjs, expected_exit: 0 }
  - id: AC7
    text: >-
      The full suite and shellcheck pass. docs/OPS-MENU.md and the header comments in ops_menu.zsh and
      ops_view.sh describe TOKENS and the new row numbering.
    check: { command: npm test && shellcheck -S warning ops/ops_view.sh, expected_exit: 0 }
---

The operator wants to see in Ops, at a glance, how close they are to the limits that can stall agent work: Claude
Code and Codex usage against their windows, GitHub API and Actions headroom, and any model they add later. Today
nothing shows these, so a limit is found only when a session or `gh` call is refused mid-flow. This is a
convenience, not on the critical path, so it must not slow the menu.

Add a TOKENS row built like MERGE QUEUE. A new `ops/tokens.mjs` (with `--pane --width=N --row-file F`) gathers
every provider into one pane and writes the row's `<level> <provider> <pct>`. The sources:

- Codex: the `rate_limits` on token_count events in its session rollouts (ops/tab_status.mjs already finds rollouts).
- Claude Code: token usage summed from its transcripts. chain/context-pct.mjs and plugin/lib/claude-paths.mjs
  already parse transcript usage. The transcripts do not record the plan's limits, so Claude shows usage against
  a budget the operator sets. If Claude Code exposes real plan limits somewhere readable, use them and say where
  in the docs.
- GitHub: `gh api rate_limit`, cached.
- Command providers from the machine config.

Budgets belong to accounts, not projects, so the config is a machine file, not `.orbit/config.json`. Keep Orbit
general: no account names or paths beyond `~`.

Out of scope: the PR queue, which MERGE QUEUE already shows, and any alerting outside the menu.
