---
id: BF-MX4KRPE43MX2
title: "Fix multi-provider --provider auto dispatch: cross-harness locks, brief, recovery, Gemini eligibility and Opus preference"
type: BF
status: TODO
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
    covers: regression-test
    text: Worktree lock reservation under `--provider auto` (`decide`) uses `orbit:launch=<ms>` so routed Claude and Antigravity sessions claim the worktree without `rule-guard` denial; task brief reflects the resolved harness (`inside=1`, `CLAUDE.md` vs `AGENTS.md`).
    check:
      command: zsh -n ops/agents.zsh && node --test tests/dispatch-headless.test.mjs tests/worktree-owner.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "Under `orbit-best-guess-v1` with YOLO `unrestricted-write`, `consequence: low` tasks in an isolated git worktree with declared write scope infer `reversibility: 'reversible'`; `activationPreview` includes `neon-sub-xhigh` and `neon-xhigh` in `trusted` (`incumbents`, `consequence: 'high'`); `PREFERENCES` ranks `opus-high` ahead of `astra-high`/`sol-high` on `consequential`/`complex` and ahead of `fable-medium` on `ordinary`; `RECOVERY` escalates cross-provider."
    check:
      command: node --test tests/router-practical.test.mjs tests/router-eligibility.test.mjs tests/router-grants.test.mjs
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: "Bounded recovery after a failed `--provider auto` `antigravity` attempt escalates without throwing on missing `--profile`; non-pinned `--provider auto` `antigravity` build mismatch/timeout falls back (`refused: false`) while pinned `--provider antigravity --profile ...` still refuses."
    check:
      command: node --test tests/dispatch-headless.test.mjs tests/router-launch-site.test.mjs
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes, `zsh -n ops/agents.zsh` included; final-head `ci-ok` is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: ops/dispatch_headless.mjs
    - kind: path
      ref: ops/task_brief.mjs
    - kind: path
      ref: lib/router/activation.mjs
    - kind: path
      ref: lib/router/characterization.mjs
    - kind: path
      ref: lib/router/profiles.mjs
    - kind: path
      ref: lib/router/launch-site.mjs
    - kind: path
      ref: plugin/lib/worktree-owner.mjs
    - kind: doc
      ref: docs/ROUTER.md
  outputs:
    - kind: path
      ref: ops/agents.zsh
      ac:
        - AC1
    - kind: path
      ref: ops/dispatch_headless.mjs
      ac:
        - AC1
        - AC3
    - kind: path
      ref: lib/router/activation.mjs
      ac:
        - AC2
    - kind: path
      ref: lib/router/characterization.mjs
      ac:
        - AC2
    - kind: path
      ref: lib/router/profiles.mjs
      ac:
        - AC2
    - kind: path
      ref: lib/router/launch-site.mjs
      ac:
        - AC3
  effects:
    writes:
      - ops/agents.zsh
      - ops/dispatch_headless.mjs
      - ops/task_brief.mjs
      - lib/router/activation.mjs
      - lib/router/characterization.mjs
      - lib/router/profiles.mjs
      - lib/router/launch-site.mjs
      - lib/router/check-upgrades.mjs
      - lib/router/upgrade-evidence.mjs
      - docs/ROUTER.md
      - changelog.d/*.md
      - tests/dispatch-headless.test.mjs
      - tests/worktree-owner.test.mjs
      - tests/router-practical.test.mjs
      - tests/router-eligibility.test.mjs
      - tests/router-grants.test.mjs
      - tests/router-launch-site.test.mjs
    changes:
      - cli-surface
      - run-log
  capabilities:
    required:
      - node-tests
      - shell-zsh
    tier_hint: frontier
  consequence: high
  complexity: complex
---

Audit of `--provider auto` headless dispatch identified five structural bugs preventing multi-provider execution plus the operator's routing policy updates (2026-12-01, decisions 1B + 1A + 2A):

1. **Cross-harness worktree lock deadlock (`bin/orbit:171-172`, `ops/agents.zsh:2630`, `plugin/lib/worktree-owner.mjs:238-255`):** `--provider auto` (`decide=decide`) currently passes `--codex` to `_wt_take`, locking the worktree as `orbit:session=codex:<ms>`. When the Router switches to `claude` or `antigravity`, neither harness's `SessionStart` hook claims a `codex:<ms>` lock, so `rule-guard` hard-blocks every edit and mutating `git` command (`exit 2` / `hook_denied`). Reserve with generic `orbit:launch=<ms>` when `decide` is set (claimed cleanly by Claude, Codex and Antigravity `SessionStart` hooks), and re-key to `orbit:session=mirror:<ms>` only if Router selects Mirror.
2. **Cross-harness headless brief (`ops/agents.zsh:2616-2618`, `ops/dispatch_headless.mjs`, `ops/task_brief.mjs:39-94`):** Render or refresh the task brief for the resolved harness after routing (including `inside=1`, `CLAUDE.md` vs `AGENTS.md`, Antigravity one-turn / `GH_TOKEN` guidance, and matching `inboxBrief`) rather than hardcoding Codex before routing.
3. **Antigravity recovery crash (`ops/dispatch_headless.mjs:350, 428, 485, 660-663`):** When a `--provider auto` (`requested.pinned === false`) launch runs attempt 1 on `antigravity` and triggers bounded recovery, `completeWorker` calls `launch({ provider: run.provider, routerHarness: true })` without `profile`, which throws at line 350 before `recoveryDecision` can escalate. Pass `run.requested.harness` (or permit `routerHarness: true` without `profile` on recovery) so escalation to `opus-high` / `astra-high` executes cleanly.
4. **`antigravity` build-drift fallback (`lib/router/launch-site.mjs:78-91`, `lib/router/check-upgrades.mjs`, `lib/router/upgrade-evidence.mjs`):** Under `--provider auto` (`routerHarness`), an `antigravity` version mismatch or `--version` timeout falls back (`refused: false`) instead of aborting the launch, while pinned `--provider antigravity --profile ...` keeps hard refusal. Extend `check-upgrades.mjs` / `upgrade-evidence.mjs` for `antigravity` where appropriate.
5. **Eligibility Catch-22 (`1B` + `1A`, `lib/router/activation.mjs:170-178`, `lib/router/characterization.mjs:21`, `lib/router/eligibility.mjs:103-107`):**
   - Decision `1B`: add `neon-sub-xhigh` and `neon-xhigh` to `trusted` (`incumbents`, `consequence: 'high'`, `fallbacks`) in `lib/router/activation.mjs` so frontier Gemini profiles qualify for `consequential` and `complex` tiers upon re-activation.
   - Companion `1A`: in `lib/router/characterization.mjs`, infer `reversibility: 'reversible'` when `consequence === 'low'`, declared `scope` is non-empty, and `context.gitWorktree` is true even under YOLO `unrestricted-write`, so non-trusted low-consequence profiles (`hydrogen-sub-*`, `carbon-sub-medium`, `sol-low`, `fable-low`) are not blocked by `consequence-not-covered`.
6. **Preference and recovery ladders (`2A`, `lib/router/profiles.mjs:33-51`):**
   - `consequential`: `['opus-high', 'neon-sub-xhigh', 'astra-high', 'neon-xhigh']` (Claude Opus 5.5 first, Gemini Neon xhigh subscription second ahead of `astra-high`).
   - `complex`: `['neon-sub-xhigh', 'opus-high', 'neon-xhigh', 'neon-sub-high', 'neon-high', 'sol-high', 'astra-high']`.
   - `ordinary`: move `opus-high` ahead of `fable-medium` (`['hydrogen-sub-xhigh', 'carbon-sub-medium', 'hydrogen-xhigh', 'carbon-medium', 'sol-medium', 'opus-high', 'fable-medium', 'pro-high']`, keeping DeepSeek entries intact until DeepSeek retirement lands).
   - `RECOVERY`: cross-provider escalation (`sol-medium`/`sol-high` -> `['opus-high', 'neon-sub-xhigh', 'astra-high']`; `astra-high` -> `['opus-high', 'neon-sub-xhigh']`; `opus-high` -> `['neon-sub-xhigh', 'astra-high']`; `neon-*`/`carbon-*`/`hydrogen-*` -> `['opus-high', 'astra-high']`).
7. Update `docs/ROUTER.md` and add a changelog fragment in `changelog.d/` noting the routing order change and that re-running `orbit router activate` updates `trusted` grants.
