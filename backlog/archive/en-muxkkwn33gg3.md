---
id: EN-MUXKKWN33GG3
title: Fetch Claude and Codex plan limits from their accounts and steer dispatch toward the model with room
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: []
blocked_reason: null
created: 2026-10-07
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: >-
      A new module, ops/plan-limits.mjs, fetches each plan's own usage windows from the account the CLI is
      logged into: Claude Code's OAuth usage endpoint (five-hour and seven-day used percentage and reset time),
      with the access token Claude Code already stores (macOS keychain item, else its credentials file), and
      Codex's ChatGPT usage endpoint (primary and secondary windows, credits) with the token in Codex's auth
      file. Both endpoints are undocumented: confirm their current URL, headers and response shape before
      coding and name them in the module's header. It writes one cache file per provider under
      ~/.cache/orbit/ ({ at, windows, ... } in the shape claudePlan and codexLimits already return) and fetches
      only when that file is older than the interval (default 15 minutes, `planFetchMinutes` in the machine file
      ~/.config/orbit/tokens.json, 0 turns fetching off). A missing login, a refused token, a timeout or an
      unexpected body never throws: the cache keeps its last good reading and records the error, and no token
      is ever written to the cache, a log or stdout. tests/plan-limits.test.mjs drives it with an injected fetch
      and credential reader over a temporary HOME (never the network, never the real keychain): a fresh cache
      makes no request, a stale one makes one, a 401, a timeout and a malformed body each leave the previous
      reading and an error, and no token string appears in anything written.
    check: { command: node --test tests/plan-limits.test.mjs, expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: >-
      The readers use the fetched readings. ops/tokens.mjs's claudePlan and codexLimits take the newer of the
      fetched cache and their current local source (the status-line file, the newest rollout), so TOKENS shows
      the account's figures and a reading's age says which. Opening the Ops menu runs one fetch in the
      background (the first build of the TOKENS pane, gated by the interval, so the 10-second rebuilds while the
      menu is open never fetch more than once per interval). tests/ops-tokens.test.mjs covers the newer-reading
      choice for both providers and that a pane build with a fresh cache does not call fetch.
    check: { command: node --test tests/ops-tokens.test.mjs, expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: >-
      chain/headroom.mjs gains a `codex` reading beside `claude` (same windows shape, from the same sources as
      TOKENS) and a `models` advice in `orbit chain headroom --json`: for each provider its highest window
      percentage and reset, and `prefer`, the provider with the most room, or null when neither is at the warn
      threshold. A provider at `claudeWarnPct` (and a new `codexWarnPct`, default 80) gets a `headroom-quota`
      warning naming the other provider when that one has room. The steer adds no new block: the only quota
      block stays the existing one (a window at `claudeBlockPct`, 100, with its reset ahead, as the vendor
      reports it), and nothing blocks on an estimate of what a task will cost. tests/headroom.test.mjs covers
      the codex reading, `prefer` for Claude-high, Codex-high, both-low and both-high readings, and that no
      new verdict is a block.
    check: { command: node --test tests/headroom.test.mjs, expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: >-
      The briefs that plan and dispatch work (chain/briefs/SUPERVISOR.md and the agent brief's section on
      subagents) tell the agent to read `orbit chain headroom --json` before dispatching new work or subagents,
      and when one provider is at its warn threshold to send new units and subagents to the provider headroom
      prefers (Codex through the task brief's codex engine, or a Claude subagent on a different model) rather
      than stopping. docs/OPS-MENU.md ("TOKENS") describes the account fetch, its interval and
      `planFetchMinutes`; docs/PROGRAM.md's headroom paragraph describes the codex reading and `models.prefer`.
    check: { command: "grep -q 'planFetchMinutes' docs/OPS-MENU.md && grep -q 'prefer' docs/PROGRAM.md && grep -q 'chain headroom' chain/briefs/SUPERVISOR.md", expected_exit: 0 }
  - id: AC5
    done: true
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs included (no home path, account or token in the change).
    check: { command: npm test, expected_exit: 0 }
---

Claude's plan limits reach Orbit only when an interactive Claude session draws its status line
(claude/statusline-throttled.sh saves them to ~/.cache/orbit/claude-rate-limits.json). Codex's limits come only
from its newest local rollout. So TOKENS and `orbit chain headroom` often show old figures, or none, when no session
has run lately. That is the moment a supervisor plans a batch, or an agent splits work into subagents.

Fetch the figures the vendors' consoles show, straight from the account each CLI is logged into. Fetch on Ops launch
and then at most every 15 minutes. Cost and latency matter more than freshness here. The goal is steering, not
gating. When a model's budget is nearly used, the agents that plan and dispatch work stop adding to it and route new
units and subagents to the model with room. The vendor's own 100% reading stays the only block, and nothing blocks
on an agent's estimate of what a task will cost. Build on the existing headroom path (chain/headroom.mjs, the TOKENS
readers in ops/tokens.mjs) rather than a parallel one.

Related: EN-MUW2X90TLNW4 and BF-MUW2X8XJZ6GA (the TOKENS pane, archived), NF-MUWD1EPKOHSO (chain/headroom.mjs,
archived), RS-MUW7DP91NJDN (resource-limits research, archived), and the program tasks AR-MUW7E24G3OEG and
NF-MUW7E4JRXVQT, which read headroom but do not wait on this.
