---
id: EN-MV6CIQJHURDS
title: Record Codex token usage in the session log from the rollout, as tokens never dollars, so the roll-up stops reading every Codex session as no-usage
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-13
origin: { by: operator }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The Codex notifier (codex/orbit-notify.sh, installed at ~/.codex/orbit-notify.sh) reads the session's rollout under the Codex sessions folder by thread id and records `tokens` {input, output, cache_read, cache_create} in Orbit's four disjoint buckets from the cumulative `token_count` event, as chain/codex.mjs's `codexTokens` maps them, with `usage_export` set to the rollout path's basename; when the rollout is missing or carries no counts the line keeps `tokens: null` and `usage_export: usage_export_unavailable`. A test runs the notifier over a fixture notification and a fixture rollout in a temporary HOME and asserts both cases; no dollar figure is ever written."
    check:
      command: "node --test tests/codex-notify.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit sessions` (lib/session-rollup.mjs) sums Codex tokens per class and per engine as it does Claude's, counts a Codex session as no-usage only when its lines carry no tokens, and its footer no longer says every Codex line records usage_export_unavailable. A test over a fixture log with one Codex session carrying tokens and one without asserts the table."
    check:
      command: "node --test tests/session-rollup.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's session roll-up row says Codex sessions report tokens from their rollouts, never dollars, and when they report no-usage."
    check:
      command: "grep -q 'rollout' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { run: 2026-10-23-1-briefs-tooling-0-1, unit: 3, model: gpt-6.1-sol, harness: codex, reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd", pr: 657, cycle_minutes: 19, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Half the fleet's usage is invisible. The session log (`~/.claude/logs/orbit-sessions.jsonl`) holds 190 Codex
sessions over the last two weeks and every one of them records `usage_export_unavailable` and no tokens, because
the notifier writes `tokens: None` (codex/orbit-notify.sh:47); the roll-up prints them as no-usage
(lib/session-rollup.mjs:137). The counts exist: a Codex rollout under the Codex sessions folder carries a
cumulative `token_count` event per turn, and chain/codex.mjs already reads it for units (`readCodexUsage`,
`codexTokens`, which maps Codex's cached-inclusive input into Orbit's four disjoint buckets). The program 2026-10-11-3
ran on Codex, so the delivery baseline RS-MV6CIPWHJBYB cannot report its cost per accepted unit even as tokens for
the interactive sessions around it. The rule stands: subscription tokens are never priced as dollars (chain/codex.mjs
header).

## What to do

- The notifier finds the rollout for the notification's thread id (the same lookup chain/codex.mjs uses for a unit's
  thread), reads the last cumulative `token_count`, maps it with the `codexTokens` rule (a small shared reader, or
  the same arithmetic in the notifier's Python), and writes the four buckets; missing rollout or counts leave the
  line as today.
- lib/session-rollup.mjs sums Codex tokens, counts no-usage per line, and drops the footer claim.
- Tests as AC1 and AC2: the notifier over fixture files in a temporary HOME (never the operator's Codex folder), the
  roll-up over a fixture log.
- docs/OPS-MENU.md's session roll-up row.

## Decisions

- Agent decision (2026-10-24, yolo): read rollout counts in the notifier's existing Python block and retain the latest known cumulative snapshot for both engines. Why: preserves the installed notifier's dependencies and avoids counting the same tokens twice. Alternatives: import the Node chain reader (rejected: adds a runtime dependency and installed asset coupling); sum notification snapshots (rejected: cumulative counts would double-count turns).
- Agent decision (2026-10-13, yolo): tokens from the rollout, read by the notifier at each turn, never a price. Why: the counts are already on disk and chain/codex.mjs defines the mapping; a dollar figure for a subscription would be invented. Alternatives: price at the API list rate (rejected: invents a cost, against chain/codex.mjs's rule); read the rollouts at roll-up time instead of at notify time (rejected: rollouts are pruned by Codex and the log is append-only, so the count must be taken while the rollout exists).
- Agent decision (2026-10-13, yolo): a missing rollout keeps the line exactly as today. Why: absent means unknown, never zero, the convention every Orbit record follows. Alternatives: write zeros (rejected: zero is a count); skip the line (rejected: the session's turns would vanish from the roll-up).

## Related

- RS-MV6CIPWHJBYB (TODO): the delivery baseline, which reports Codex units as tokens.
- chain/codex.mjs (`readCodexUsage`, `codexTokens`); codex/orbit-notify.sh; lib/session-rollup.mjs; tests/session-rollup.test.mjs.
