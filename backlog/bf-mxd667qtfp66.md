---
id: BF-MXD667QTFP66
title: Keep agy approval prompts for interactive NOT LANDED and WORKTREES Gemini resume on subscription accounts
type: BF
status: TODO
owner: agent
stream: implement
points: 3
depends_on:
  - EN-MXD3VYB8VWEG
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: geminiResumePlan (ops/router_dispatch_choice.mjs) and _gemini_resume (ops/agents.zsh) pass the verified explicit prompting agy --mode on subscription worker homes while preserving AGY_CLI_FORCE_FILE_TOKEN_STORAGE=1 from EN-MXD3VYB8VWEG and leaving buildPmLaunch (ops/pm.mjs) untouched; zsh -n ops/agents.zsh and the new case "gemini resume pins a prompting agy mode" in tests/router-dispatch-choice.test.mjs pass.
    check:
      command: zsh -n ops/agents.zsh && grep -q "gemini resume pins a prompting agy mode" tests/router-dispatch-choice.test.mjs && node --test tests/router-dispatch-choice.test.mjs
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: docs/PROVIDERS.md (_gemini_resume launch-table row and Soft denial and auto mode bullet) documents the explicit agy --mode and live evidence collected with AGY_CLI_DISABLE_AUTO_UPDATE=true, pinned by "interactive Gemini resume docs name their agy mode" in tests/operator-docs.test.mjs, plus a changelog.d/ fragment.
    check:
      command: grep -q "interactive Gemini resume docs name their agy mode" tests/operator-docs.test.mjs && node --test tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC3
    covers: regression-test
    text: "backlog/t-mx8kooasr9tz.md is marked status: WONTFIX with an explicit superseding note pointing to this task (_gemini_resume) and the central PM seat-permissions task (buildPmLaunch), and node ops/backlog_cli.mjs lint passes."
    check:
      command: 'grep -q "^status: WONTFIX$" backlog/t-mx8kooasr9tz.md && node ops/backlog_cli.mjs lint'
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes; the final PR head ci-ok run supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
spec:
  inputs:
    - kind: path
      ref: ops/agents.zsh
    - kind: path
      ref: ops/router_dispatch_choice.mjs
    - kind: doc
      ref: docs/PROVIDERS.md
    - kind: path
      ref: backlog/t-mx8kooasr9tz.md
  outputs:
    - kind: path
      ref: ops/router_dispatch_choice.mjs
      ac:
        - AC1
    - kind: doc
      ref: docs/PROVIDERS.md
      ac:
        - AC2
    - kind: path
      ref: backlog/t-mx8kooasr9tz.md
      ac:
        - AC3
  effects:
    writes:
      - ops/agents.zsh
      - ops/router_dispatch_choice.mjs
      - tests/router-dispatch-choice.test.mjs
      - tests/operator-docs.test.mjs
      - docs/PROVIDERS.md
      - backlog/t-mx8kooasr9tz.md
    changes:
      - cli-surface
  capabilities:
    required:
      - node-tests
      - macos-only
    tier_hint: standard
  consequence: high
  complexity: ordinary
---

Operator decision (2026-12-07): narrow T-MX8KOOASR9TZ to the NOT LANDED / WORKTREES Gemini resume and drop its PM half; the central PM permission policy decides the Antigravity PM prompts instead. Why: keeping approval prompts in the Antigravity PM conflicts with the decision that an unattended PM should not stall on routine prompts. Alternatives: close the whole task WONTFIX; keep it unchanged beside the central PM policy.

Agent decision (2026-12-07, yolo): implement the narrowed _gemini_resume prompting --mode fix after EN-MXD3VYB8VWEG and close T-MX8KOOASR9TZ as WONTFIX in the same pull request. Why: ops/mint_land.mjs refuses overwriting existing backlog files during mint, and closing T-MX8KOOASR9TZ inside this implementation PR avoids an extra backlog-only PR while serializing cleanly after EN-MXD3VYB8VWEG edits to geminiResumePlan and _gemini_resume. Alternatives: dispatch a separate backlog-edit PR first (rejected: costs an extra CI cycle for zero runtime benefit); close T-MX8KOOASR9TZ without fixing _gemini_resume (rejected: leaves subscription _gemini_resume auto-approving commands without a PM guard).

## Root cause and live check
A Google subscription account starts agy in auto mode, where agy internal monitor approves routine shell commands and file writes without prompting even when --dangerously-skip-permissions is omitted. Before shipping argv changes, probe agy 1.5.24 under a subscription home with AGY_CLI_DISABLE_AUTO_UPDATE=true (HOLD_RELEASE; never =1) and /usr/bin/open denied under Seatbelt to confirm which explicit --mode preserves approval prompts for both commands and file edits, and record the versioned result in docs/PROVIDERS.md. Leave buildPmLaunch (ops/pm.mjs) untouched.
