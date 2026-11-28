# p3-tooling cursor

- Run: `2026-10-11-3-tooling-0-4` (Codex; program `2026-10-11-3`).
- Last unit completed: 9. Unit 10 is implemented but stopped after two failed CI rounds; PR #191 remains open.
- NF-MV3FHHK85F9K reopened and routed ops to the operator; AC1-3 hold, AC4 pending Linux CI.
- Units 1 / BF-MV3PAEWTUNU6 and 2 / EN-MV3G8QA2MB3H stay excluded at fire time, already archived DONE.
  Neither was reopened or closed by unit 10. Only unit 10 remains unmerged.
- `ops/readiness.mjs` shares kindGaps with lint; ready <id> computes ready/unknown/reasons without storing a field.
  Kind/coverage gaps, exact template placeholder defaults, blank commands and invalid exits refuse; draft lint stays permissive.
- BATCH and PROGRAM stage 0 carry kind/criteria through the default reader and DROP not_ready, cascading dependencies.
  Custom record readers stay readiness-unknown WARN only; no handOut or adapter contract change.
- AGENT refresh and later-stage PROGRAM planning use the same ready command on built-in tasks.
  Optional manual criteria remain allowed; redirects and literal angle brackets are not blanket-refused.
- All seven dependency-free p3-docs-seedling tasks exit 0 from ready on the unit tree; repeat on the merged tree at landing.
- AC1 21/21, AC2 58/58, planner brief 16/16, related checks 15/15; final full suite 1,464/1,464 at concurrency two.
  Initial suite had the pre-shortening planner length failure and scanned local test logs; final prompt/scan limits unchanged.
  Logs moved to ignored runtime storage; syntax, lint and diff checks passed. Independent review found no defects.
- CI round 1 found the new runtime modules missing from the tracked-file review inventory; mappings/report added.
- BF-MV4B83QN7SQY minted in program slot 8: propagation clone/commit-graph race in Linux CI run 38173716355.
  Round 2 macOS passed; Linux failed tests/propagation.test.mjs:39. Cause remains a hypothesis.
- Usage/context are Codex; cost_usd is null. Worktree/branch retained for PR #191; merged-tree readiness not checked.
- Unit 9 / BF-MV3J578AFR93 is DONE: review and BRAINSTORM inventory effective MCP names, disable unwanted ones,
  then verify a second inventory under the exact flags. Review retains reviewerServers; brainstorm allows Context7 too.
  Codex 0.160.0 rejects transport-less plugin overrides; a disabled inert stdio entry shadows the plugin.
  Real inventories confirmed cua_repl off; surviving servers refuse with located definitions. Review reuses verified flags.
- Unit 8 / EN-MV3FHHFWML4D is DONE: builtinBacklog gates TEMPLATE_POINTER in all five renderers.
  Custom output/dispatch remain byte-identical; adapters receive defaultBrief, observations stay in idea notes.
- T-MV46V1SL0M3S (program slot 7): launcher pgrep probe exited 3 instead of no-match 1; cause unestablished, outside run.
- Unit 7 / EN-MV3G8QSBO9V3 is DONE: PROGRAMS combines local IDs and configured committed records (fallback batches/).
  Local state wins; committed records neither count as waiting nor restore runtime state. DONE is not historical acceptance.
  Missing/corrupt metrics explain unavailability; saved reports stay inspectable, committed h has no live member.
- Unit 6 / EN-MV3G8QNSBZ72 is DONE: program/stage titles, optional outcomes and task_titles, with ID fallbacks.
  Live h opens Run history and returns; zero live members remain explicit/read-only. Custom titles documented.
- Unit 5 / EN-MV3G8QJ8BX2P is DONE: metrics and unchanged stage reports export beside PROGRAM.md before settlement.
  Boundary cost is explicit; mechanically code-drained stops still need later recovery to export terminal records.
- Unit 4 seven-step bugfix method and bugfix-only dispatch remain. Unit 3 actuals uses earliest scope and first-parent lifecycle.
  Sibling TODO edits/branch transitions do not reopen; later actuals edits do not move close dates; shallow history stays unknown.
- EN-MV3XVRCS9H9H (slot 5): cross-task Git overhead; BF-MV3YEARP2C7F (slot 6): ops-ui Codex readiness timeout, outside run.
  Earlier discovery: ops-codex watcher writes before initialization, needing its own race fix.
