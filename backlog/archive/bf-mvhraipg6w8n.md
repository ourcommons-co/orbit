---
id: BF-MVHRAIPG6W8N
title: BATCH supervisor passes an unlisted --permission-mode default
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Outside yolo, the BATCH supervisor's launch (chain/start.mjs) passes a --permission-mode value that `claude --help` lists (Claude Code 2.1.306 lists acceptEdits, auto, bypassPermissions, manual, dontAsk and plan), or none; a test in tests/start.test.mjs pins the value against that list and fails on `default`. docs/PROVIDERS.md's note on `--permission-mode default` and its pin in tests/operator-docs.test.mjs follow the change."
    check:
      command: "node --test tests/start.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-legibility-0-1, unit: 6, model: "claude-opus-5-5[1m]", harness: claude, pr: 569, cost_usd: 3.86, cycle_minutes: 14, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

`chain/start.mjs` sets `SUPERVISOR_PERMISSION_MODE = "default"` and starts the BATCH supervisor outside yolo with
`claude --permission-mode default`. Claude Code 2.1.306 no longer lists `default` among the `--permission-mode`
choices; it lists `manual` and still accepts `default` as a hidden value (checked 2026-10-21: a bogus value is
refused, `default` runs a turn). If a later release drops the hidden value, every non-yolo BATCH start fails at
launch. Choose the listed equivalent (probably `manual`, after confirming it means the same ask-before-acting mode
in the permission-modes documentation linked from https://code.claude.com/docs/llms.txt), or omit the flag so the
user's settings decide, and record the choice.

Found while writing docs/PROVIDERS.md (DO-MVHOHDAUL3DS).

## Agent decisions

- Agent decision (2026-10-22, yolo): the BATCH supervisor outside yolo passes `--permission-mode manual`. Why: the installed `claude --help` (Claude Code 2.1.307) lists `manual` among the choices and not `default`, and the permission-modes page says "The mode that reviews every action is named **Manual** in the CLI, in `claude --help` ... Its config value is `default` ... The CLI accepts `manual` as an alias wherever you type the value, for example `claude --permission-mode manual`", so it is the same ask-before-acting mode under its listed name; the yolo start (`bypassPermissions`) is unchanged. Alternatives: omit the flag (rejected: the session would start in the user's own mode, auto with v2.1.283 or later, which is the 2026-10-02 failure the pin exists to prevent); keep `default` (rejected: unlisted, so a later release may refuse it at launch).
