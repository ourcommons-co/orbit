---
id: EN-MX4M70W9HFDW
title: Add opt-in PM-only dispatch, drain and gated PR merge authority in .orbit/config.json
type: EN
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-12-01
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`plugin/lib/config.mjs` validates `pm.{allowDispatch,allowDrain,allowMerge}` (booleans, default `false`, read from main checkout); `judgePm` in `plugin/lib/pm-guard.mjs` blocks GitHub PR merging when `pm.allowMerge` is false, allows PR merging (any consequence) when `pm.allowMerge` is true, always blocks `--admin` / `--bypass` merges, PR creation, commits, pushes, and edits outside `<ideas>/*.md`; `pmClaudeAllow` emits dispatch/drain/merge Bash allow rules only for enabled flags."
    check:
      command: node --test tests/pm-guard.test.mjs tests/config.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`_task_headless` (`ops/agents.zsh`) allows `orbit dispatch <id> --headless` when `ORBIT_SESSION_ROLE=pm` and main checkout sets `pm.allowDispatch: true` (admitting as `ORBIT_ADMISSION_BY=pm` and stripping `ORBIT_SESSION_ROLE` from the spawned worker), while still refusing non-PM agent ancestors and refusing PM when `pm.allowDispatch` is false; `ops/drain.mjs` records `started_by` in `drain.json` and gates PM starts on `pm.allowDrain: true`."
    check:
      command: zsh -n ops/agents.zsh && node --test tests/dispatch-headless.test.mjs tests/drain.test.mjs tests/pm-launcher.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "`docs/PM.md`, `docs/CONFIG.md`, `docs/DRAIN.md`, and `AGENTS.md` document `pm.allowDispatch`, `pm.allowDrain`, and `pm.allowMerge` (defaults `false`, main-checkout ceiling, `--admin` always blocked), and `changelog.d/` holds a fragment noting the new opt-in PM config keys."
    check:
      command: grep -q 'allowDispatch' docs/PM.md && grep -q 'allowMerge' docs/CONFIG.md && grep -q 'allowDrain' docs/DRAIN.md && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, `zsh -n ops/agents.zsh` and `tests/scan.test.mjs` included; final-head `ci-ok` is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: feature
spec:
  inputs:
    - kind: path
      ref: plugin/lib/pm-guard.mjs
    - kind: path
      ref: plugin/lib/config.mjs
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: ops/drain.mjs
    - kind: path
      ref: ops/pm.mjs
    - kind: path
      ref: lib/admission.mjs
    - kind: path
      ref: .orbit/config.json
    - kind: doc
      ref: docs/PM.md
    - kind: doc
      ref: docs/CONFIG.md
    - kind: doc
      ref: docs/DRAIN.md
    - kind: doc
      ref: AGENTS.md
  outputs:
    - kind: path
      ref: plugin/lib/config.mjs
      ac:
        - AC1
    - kind: path
      ref: plugin/lib/pm-guard.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/agents.zsh
      ac:
        - AC2
    - kind: path
      ref: ops/drain.mjs
      ac:
        - AC2
    - kind: doc
      ref: docs/PM.md
      ac:
        - AC3
    - kind: doc
      ref: docs/CONFIG.md
      ac:
        - AC3
    - kind: doc
      ref: docs/DRAIN.md
      ac:
        - AC3
  effects:
    writes:
      - plugin/lib/config.mjs
      - plugin/lib/pm-guard.mjs
      - ops/agents.zsh
      - ops/dispatch_headless.mjs
      - ops/drain.mjs
      - ops/pm.mjs
      - .orbit/config.json
      - docs/PM.md
      - docs/CONFIG.md
      - docs/DRAIN.md
      - docs/OPS-MENU.md
      - AGENTS.md
      - changelog.d/*.md
      - tests/pm-guard.test.mjs
      - tests/config.test.mjs
      - tests/dispatch-headless.test.mjs
      - tests/drain.test.mjs
      - tests/pm-launcher.test.mjs
      - tests/operator-docs.test.mjs
    changes:
      - config-schema
      - plugin-hook
      - cli-surface
      - run-log
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.796103, session: 52220701-f934-471d-a55c-b88c01bdc2a8, usage: { input: 172, cache_creation: 220909, cache_read: 14179814, output: 59609 }, context_pct: 23.3 }
---

Operator decision (2026-12-01): allow interactive Orbit PM sessions (`ORBIT_SESSION_ROLE === 'pm'`) to orchestrate end-to-end — running headless dispatch, `orbit drain`, and pull request merging across any consequence level — when opted in via the main checkout's `.orbit/config.json`, while keeping all non-PM worker agents and subagents locked down and keeping PM a pure orchestrator (no direct repo edits, commits, pushes, or PR creation).

1. **Config schema (`plugin/lib/config.mjs`, `.orbit/config.json`):** Add optional `pm` block with boolean flags `allowDispatch`, `allowDrain`, and `allowMerge` (each defaulting to `false`, validated strictly as booleans; always read from `mainCheckout`'s `.orbit/config.json` so a feature worktree cannot raise PM authority). Enable `{ "allowDispatch": true, "allowDrain": true, "allowMerge": true }` in Orbit's own `.orbit/config.json`.
2. **PM-only headless dispatch (`ops/agents.zsh` `_task_headless`, `ops/dispatch_headless.mjs`, `lib/admission.mjs`):** When `ORBIT_ADMISSION_BY` is unset, `ORBIT_SESSION_ROLE === 'pm'`, and the main checkout's config sets `pm.allowDispatch === true`, admit the launch with `ORBIT_ADMISSION_BY=pm` (bypassing `agent_holds.mjs --agent-ancestor` refusal for PM only) and record `admission_by: 'pm'` in `run.json`. Non-PM agent sessions (without `ORBIT_SESSION_ROLE === 'pm'`) and projects where `pm.allowDispatch` is false or absent still refuse with the existing `--agent-ancestor` message. Spawned workers continue to strip `ORBIT_SESSION_ROLE` (`NOT_INHERITED`) so child workers never inherit PM authority.
3. **PM-only drain (`ops/drain.mjs`):** Record `started_by` (`pm` when `ORBIT_SESSION_ROLE === 'pm'`, else `operator`) in `drain.json`. When `ORBIT_SESSION_ROLE === 'pm'` and `pm.allowDrain !== true`, refuse before launching workers (naming `pm.allowDrain` in `.orbit/config.json`). When `pm.allowDrain === true`, permit `orbit drain` under the project's existing drain grant.
4. **PM-only gated PR merge (`plugin/lib/pm-guard.mjs`, `ops/pm.mjs`):** Split GitHub PR creation (always blocked in PM) from PR merging in `PM_DIRECT_MUTATIONS`. When `ORBIT_SESSION_ROLE === 'pm'` and the main checkout's config has `pm.allowMerge === true`, allow `gh` PR merge commands for any consequence PR unless `--admin` or `--bypass` is present, which stays hard-blocked so required CI checks (`ci-ok`) are never bypassed. Keep git commits, git pushes, worktree adds, branch creation, PR creation, secret reads, and file edits outside `<ideas>/*.md` hard-blocked. Update `pmClaudeAllow` in `plugin/lib/pm-guard.mjs` to emit dispatch, drain, and merge Bash allow rules only when the corresponding config flags are true.
5. **Docs & changelog (`docs/PM.md`, `docs/CONFIG.md`, `docs/DRAIN.md`, `docs/OPS-MENU.md`, `AGENTS.md`, `changelog.d/`):** Document the `pm` config keys (all default `false`), the main-checkout ceiling rule, and the `--admin` hard block; add a changelog fragment in `changelog.d/`.

## Agent decisions

- Agent decision (2026-12-02, yolo): key PM authority on the caller's `ORBIT_SESSION_ROLE=pm` as specified, and mint the gap that a non-PM agent can set that variable (or `ORBIT_ADMISSION_BY`) on its own command as T-MX5MVL4123LA, a rule-bypass-guard change. Why: the gap predates this task (`ORBIT_ADMISSION_BY=drain` already skips the agent-ancestor check) and the fix belongs in a high-severity guard outside this task's write set. Alternatives: extend plugin/lib/rule-guard.mjs in this pull request (rejected: outside effects.writes, and a guard change on every session deserves its own review and CI cycle); require a signed PM-session marker (rejected: no trustworthy marker exists today; a larger design than this task).
- Agent decision (2026-12-02, yolo): a PM session without `pm.allowDispatch` gets the existing agent-ancestor refusal line unchanged, followed by one line naming `pm.allowDispatch`. Why: the criterion asks for the existing message, and the PM needs to know which flag would allow it. Alternatives: replace the message with a PM-specific one (rejected: the criterion says the existing message); print only the existing line (rejected: gives the PM no route to the setting).
- Agent decision (2026-12-02, yolo): merges through `gh api .../pulls/<n>/merge` stay blocked in PM sessions even under `pm.allowMerge`. Why: only `gh pr merge` passes the rule-bypass guard's required-check and lander checks. Alternatives: allow them under `pm.allowMerge` (rejected: a path around those checks); leave them unguarded as before (rejected: a merge path around the allowMerge gate).
- Agent decision (2026-12-02, yolo): `drain.json`'s `started_by` keeps the first start's value on resume, and the start/resume log event records who ran each (`by`). Why: `started` already keeps the first start on resume. Alternatives: overwrite on each resume (rejected: loses who started it); add a `resumed_by` list (rejected: more state with no reader yet).
- Agent decision (2026-12-02, yolo): `tests/pm-launcher.test.mjs`, which AC2's check names but did not exist, is a new file that runs `orbit pm --print-cmd` over a scratch project and asserts the allowlist and brief per flag. Why: AC2's check must run a real file. Alternatives: rename AC2's check to the existing tests/pm-launch.test.mjs (rejected: changes a criterion); an empty placeholder file (rejected: proves nothing).
