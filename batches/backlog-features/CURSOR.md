# Cursor: backlog-features

Run backlog-features-2026-10-05. Last unit done: 3 (`brainstorm-mints`).

## Unit 1, handoff: T-MUV5FVRFPVAZ closed
- /handoff added: plugin/commands/handoff.md, plugin/scripts/handoff-save.mjs, plugin/hooks/handoff-load.mjs
  (SessionStart, matcher `clear`, in every session), tests/handoff.test.mjs. All six ACs' checks pass.
- plugin/.claude-plugin/plugin.json description, .claude-plugin/marketplace.json, plugin/hooks/hooks.json
  description and README.md (bullet list + new section "Carry a session across /clear") name /handoff.
  Unit 4 (/unblock) adds to these lines; it does not replace them.

## Unit 2, tokens-row: T-MUV5GNL196VU closed
- ops/tokens.mjs (+ tests/ops-tokens.test.mjs): Claude plan limits (saved by claude/statusline-throttled.sh to
  ~/.cache/orbit/claude-rate-limits.json), Claude transcript tokens, Codex rate_limits, gh (60 s cache), command
  providers from ~/.config/orbit/tokens.json. All seven ACs' checks pass.
- Menu renumbered: row 11 TOKENS (no key), row 12 NOT LANDED. docs/OPS-MENU.md has a TOKENS section. The row-key
  list is pinned in tests/ops-ui.test.mjs (ROW_KEYS), ops-tooling.test.mjs (MEMORY test) and ops-worktrees.test.mjs.
  Unit 3 (brainstorm-mints) goes by this numbering.

## Unit 3, brainstorm-mints: T-MUV5TS985YMO closed
- On the built-in backlog, BRAINSTORM cuts chore/mint-brainstorm-<slug> (backlog_mint.mjs cutMintWorktree) and the
  sandbox may write its backlog dir; Edit/Write back behind brainstorm.mjs edit-guard. stranded_tasks.mjs lists
  brainstorm worktrees' new and edited tasks. Claude's denyWrite no longer holds <worktrees> whole (a deny beats
  an allow beneath it): it lists the other worktrees one by one.

## Dropped
- None.

## Next unit must know
- Inside a run, `npm test` fails ~20 chain tests (plan-check, run, start) because the agent's CHAIN_* env vars
  (CHAIN_RUN_ID, CHAIN_RUNS_DIR, CHAIN_REPO_ROOT, ...) leak into them. With them unset all 309 pass, as in CI:
  `env -u CHAIN_RUN_ID -u CHAIN_RUNS_DIR -u CHAIN_REPO_ROOT -u CHAIN_UNIT -u CHAIN_SESSION_ID -u CHAIN_PLAN npm test`.
  Found work (mint: none): make those tests hermetic to CHAIN_* env.
- No run tooling changed in units 1-3.

## Left
- Units 4-7: unblock, blocker-map, type-prefix, kind-templates.
