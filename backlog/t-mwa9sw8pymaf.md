---
id: T-MWA9SW8PYMAF
title: Dispatch picker offers DeepSeek (via Codex) as its own row
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - T-MW33LMXRX82X
blocked_reason: null
created: 2026-11-10
origin: { by: operator }
type: EN
kind: feature
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "The 'who works on it' picker (ops/agents.zsh, the engine list near the orbit-auto row) shows a 'DeepSeek (via Codex), headless' row, with a preview naming the profile it launches, that DeepSeek runs inside Codex's dedicated DeepSeek worker home, and what it needs. Choosing it dispatches headless on Codex with the DeepSeek profile pinned (pro-high by default, the same profile record the Router uses), through the same adapter, activation, build, budget and paid-ledger checks as a routed launch; it never touches the operator's ~/.codex."
    check:
      command: "node --test tests/dispatch-headless.test.mjs tests/router-dispatch-choice.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit dispatch <id> --headless --provider codex --profile <flash-low|pro-high>` (or an equivalent flag) is the scripted form the picker row calls. When the DeepSeek profile is not ready (no current activation, unqualified Codex build, no DeepSeek allowance, missing worker home or DEEPSEEK_API_KEY), the dispatch refuses before cutting a worktree and names the missing piece and the command that fixes it; it never falls through to OpenAI or Claude."
    check:
      command: "node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md (dispatch picker rows) and docs/ROUTER.md describe the DeepSeek row: what it runs, that it bypasses Router selection but not its checks, and how it shows in orbit router report and TOKENS."
    check:
      command: "node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/agents.zsh }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: lib/router/profiles.mjs }
    - { kind: path, ref: lib/router/launch.mjs }
    - { kind: path, ref: bin/orbit }
  outputs:
    - { kind: interface, ref: "who works on it picker, DeepSeek (via Codex) row", ac: [AC1] }
    - { kind: interface, ref: "orbit dispatch --headless --provider codex --profile", ac: [AC1, AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC3] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC3] }
  effects:
    writes: [ops/agents.zsh, ops/dispatch_headless.mjs, ops/router_dispatch_choice.mjs, bin/orbit, lib/operator-help.mjs, docs/OPS-MENU.md, docs/ROUTER.md, docs/PROVIDERS.md, changelog.d/t-mwa9sw8pymaf.md, tests/dispatch-headless.test.mjs, tests/router-dispatch-choice.test.mjs, tests/operator-docs.test.mjs, tests/fixtures/review-coverage-extra/deepseek-dispatch.json]
    changes: [ops-view, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: gpt-6-astra, harness: codex, session: 01a1fe2a-ee28-7d70-932f-03b3040f028a, usage: { input: 135618, cache_read: 6682624, output: 21489 }, context_pct: 61.5 }
---

The dispatch picker lists programs (Claude, Codex, Mirror) plus "Let Orbit decide". DeepSeek is only reachable when
the Router happens to choose a DeepSeek profile (`flash-none`, `flash-low`, `pro-high` in `lib/router/profiles.mjs`,
harness `codex`, provider `deepseek`), so the operator cannot pick it deliberately, for example to try it on a task.
The operator wants it chosen at the picker, running through Codex as today (DeepSeek's own `dsh` harness was
considered and set aside on 2026-11-10: developer preview, no documented unattended mode).

Reuse, don't fork: the picker's `orbit-auto` branch already calls `_task_headless "$id" codex ...`, and
`ops/dispatch_headless.mjs` already applies a routed Codex assignment (`codexLaunch` with the provider's worker home
from the activation). The new row should hand that path a fixed DeepSeek choice instead of a Router decision, so the
activation's build check, paid admission (`admitPaidLaunch`) and ledger settlement still apply.

Tests that prove it: `tests/dispatch-headless.test.mjs` (DeepSeek profile pins codex + deepseek worker home and
model; refusals for missing activation, unqualified build, missing key, no allowance; never OpenAI fallback),
`tests/router-dispatch-choice.test.mjs` (picker row and preview), `tests/operator-docs.test.mjs`.

## Agent decisions

Agent decision (2026-11-10, yolo): default the row to pro-high and let a flag pick flash-low, rather than one row per DeepSeek profile. Why: one row keeps the picker short and pro-high is the profile the Router uses for ordinary work. Alternatives: a row per profile (rejected: three near-identical rows crowd the picker); a follow-up model prompt after choosing DeepSeek (rejected: adds a second picker step the other rows don't have).

Sequenced in EN-MWQ2ZKMTWCUI (2026-11-21): depends on T-MW33LMXRX82X for ordering only (both write ops/dispatch_headless.mjs; ops/agents.zsh and tests/router-dispatch-choice.test.mjs, which earlier lane members write, are ordered through it). It needs none of that task's behaviour.


Agent decision (2026-11-22, yolo): require the existing automatic activation and stop pinned-profile attempts without automatic model recovery. Why: the explicit DeepSeek choice must retain current launch checks and never escalate to OpenAI or Claude. Alternatives: permit profiles in fixed mode (rejected: paid admission currently depends on automatic activation); allow Router recovery selection (rejected: it can replace the explicitly selected provider).
