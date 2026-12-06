---
id: T-MW30UALEB0FT
title: "Independent seat: a hidden, one-pass review of High and Medium changes on a frozen head"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on:
  - BF-MXBURT7H6CX5
  - T-MW30UA5A22JX
  - T-MW30UAH95DFY
unblock: { kind: build, effort: hard }
blocked_reason: null
created: 2026-11-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-05-when-should-a-parent-agent-hand-work-to-a-child.md", session: 1bad4e94-a63b-40ff-ac24-59cfbb7a4792 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit router seat run <pr>` on a High or Medium PR reviews an immutable snapshot of the PR's head against the task's contract, in one read-only pass, on a provider other than the author's, with no parent-written framing, and records head SHA, contract hash, tier, reviewer, verdict and structured findings with stable identifiers. A Routine PR starts no reviewer."
    check: { command: "node --test tests/independent-seat.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The report is hidden and holds nothing: the record is written only to a private store under .orbit/router/ (dir 0700, file 0600), no finding reaches stdout, a PR comment or a check, the command's exit code does not depend on the verdict, and the seat changes no file in the repository."
    check: { command: "node --test tests/independent-seat.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "A review that cannot run or finish is recorded as unavailable with its reason, never as accepted: no eligible reviewer (Mirror cannot review, Codex on Codex is refused), an unreadable head or contract, a spend or time cap hit, or a tier of 'unknown'. Asking for the same head twice returns the first record."
    check: { command: "node --test tests/independent-seat.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: behaviour-test
    text: "The chosen launch trigger starts the seat for a PR opened from a Claude, Codex and Mirror session alike, is off unless project config turns it on, and its off state starts nothing."
    check: { command: "node --test tests/independent-seat.test.mjs", expected_exit: 0 }
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md documents the seat, its store, its reviewer pairing and that at this stage it prevents no defect; docs/CONFIG.md documents the switch and caps; a changelog fragment (changelog.d/t-mw30ualeb0ft.md) says how to opt out."
    check: { command: "grep -q 'orbit router seat' docs/ROUTER.md && grep -qi 'seat' docs/CONFIG.md && grep -qi 'seat' changelog.d/t-mw30ualeb0ft.md", expected_exit: 0 }
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: doc, ref: docs/ROUTER.md, from: T-MW30UA5A22JX }
    - { kind: interface, ref: "lib/router/severity.mjs tier of a change", from: T-MW30UAH95DFY }
    - { kind: path, ref: ops/socrates.mjs }
    - { kind: path, ref: ops/router.mjs }
    - { kind: path, ref: chain/harnesses.mjs }
  outputs:
    - { kind: interface, ref: "orbit router seat run", ac: [AC1, AC3] }
    - { kind: path, ref: .orbit/router/seat/, ac: [AC2] }
    - { kind: interface, ref: "seat launch trigger and its project config switch", ac: [AC4] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC5] }
    - { kind: doc, ref: docs/CONFIG.md, ac: [AC5] }
    - { kind: doc, ref: changelog.d/t-mw30ualeb0ft.md, ac: [AC5] }
  effects:
    writes: [lib/router/seat.mjs, lib/router/seat-trigger.mjs, ops/router.mjs, ops/socrates.mjs, lib/router/severity.mjs, plugin/lib/config.mjs, lib/operator-help.mjs, docs/ROUTER.md, docs/CONFIG.md, changelog.d/t-mw30ualeb0ft.md, tests/independent-seat.test.mjs, tests/config.test.mjs, tests/socrates.test.mjs]
    changes: [cli-surface, config-schema]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: high
  complexity: consequential
actuals: { harness: antigravity, session: f18db1e7-9ba7-420c-b7ca-31a3f8ce2aa4 }
---

Orbit's only requirement for landing is `ci-ok`, and an agent can merge its own change to a guard. Add an independent
seat on flagged work. It starts as evidence-gathering: **it prevents no defect until a tier moves to holding**, and that
switch is not part of this task.

Build on `ops/socrates.mjs`'s provider plumbing (`reviewTurn`), but it is not this seat as it stands: it critiques a
document against a checkout and stores reports by document path. A snapshot file does not freeze the repository it reads,
hide the report or bind it to a PR head. This task adds those.

Decide and record as agent decisions:

- **What triggers the launch across session types.** Orbit has no landing command, and agents run `gh pr create`
  themselves. Options include a non-required CI job (needs provider credentials in CI), a local process, or a harness hook
  (Claude-only, so not enough alone). It must cover all three harnesses.
- **The reviewer pairing.** Another provider, on a snapshot (PHCF86BCBC8DC0C63A66E0-S1-INDEPENDENT_REVIEW_OTHER_PROVIDER).
  Mirror has no read-only mode (`sandbox` in chain/harnesses.mjs), so it can be reviewed but cannot review. Codex under
  Codex failed on nested sandboxes (PHC737BD763DBF06637D28-S1-REFUSE_CODEX_UNIT_CODEX_REVIEWER).
- **Spend and concurrency caps.** Start from the lower of $1 or 10% of the unit's cost
  (PH3C9DB0AD033D275CDCB2-S1-INDEPENDENT_REVIEW_GATED_BOUNDED, thresholds proposed). The $0.78 from D5 is no budget for an
  arbitrary PR. A heavy local run goes through the load slot.

Boundaries: the reviewer edits nothing and does not re-run the author. It sees the contract and repository, not the
author's framing (ADP-04-PRODUCER_CRITIC_SEPARATION), yet can reach raw sources
(PH8A1AED2995CE089190B7-S1-REVIEWER_SAW_INLINED_TEXT_ONLY). Hidden means no channel Orbit provides shows the report to the
author; a same-user process could still read a private file, and the docs say so. No operator reads reports.

Operator decision (2026-11-05): when a signal fires, the independent seat reports only at first; its verdict holds nothing. Considered and not chosen: must run with proof required to block (the agent's recommendation), any rejection routes to the operator, any rejection blocks. So no independent-seat enforcement exists until a later operator switch, and a flagged change can still land on CI alone in the meantime.

Operator decision (2026-11-05): the seat's report stays hidden from the author until its signal holds work: stored against the PR and shown only in the report's totals. A flagged fault lands as it would today, so the seat protects nothing until then. Repair work must start recording defect links. Considered: shown to the author, randomly showing half.

Operator decision (2026-11-05): keep every seat report hidden, with no exception. The amendment records that this departs from fix-before-landing during report-only, and a real guard hole could stay unseen until a repair. Considered: routing a High-tier finding with a reproduced failing test to the operator (the agent's recommendation), holding the PR on that trigger.

Operator decision (2026-11-05): after Socrates, build the High and Medium tiers together. Considered: High first with Medium parked (Socrates' suggestion and the agent's recommendation), guidance first only.

Tests that prove it: tests/independent-seat.test.mjs runs the command as a child process with stub provider binaries on
PATH, a stub `gh`, a scratch repository and a temporary HOME. It asserts the record, file modes, stdout, exit code for
accept and reject alike, and each unavailable case.

## Reconciliation, 2026-11-17

The changelog criterion now names the fragment under changelog.d/: CI refuses a direct edit to CHANGELOG.md's [Unreleased]. The seat's trigger is still an open decision: a CI job or a plugin hook would add .github/workflows/** or plugin/hooks/** to the write-set; amend the spec block when it is chosen.

## Agent decisions

Agent decision (2026-12-07, yolo): Use a local read-only PR-polling trigger (`orbit router seat poll` and `orbit router seat watch`, implemented in `lib/router/seat-trigger.mjs`) gated by `router.seat.enabled` (default `false`, read authoritatively from the main checkout's `.orbit/config.json`) via read-only `gh pr list`. Why: It discovers open PRs opened from Claude, Codex, Mirror and Antigravity sessions uniformly without requiring provider credentials in CI or harness-specific hooks, keeps the private `.orbit/router/seat/` store strictly local, and stays completely inert (zero `gh` calls, zero store creation) unless explicitly opted in. Alternatives: non-required GitHub Actions job (rejected: requires placing provider API credentials in CI and cannot keep reports inside the local private `.orbit/router/` store); harness PostToolUse/PreToolUse hook (rejected: Mirror runs no Orbit hooks and hooks do not cover ad-hoc `gh pr create` uniformly across all harnesses).

Agent decision (2026-12-07, yolo): Enforce strict cross-provider read-only reviewer pairing via `HARNESS_PROVIDER` (`claude` -> `codex` then macOS activated `antigravity`; `codex` -> `claude` then `antigravity`; `mirror` -> `claude`, `codex`, then `antigravity`; `antigravity` -> `claude`, `codex`), refusing Mirror as a reviewer (`sandbox: null`), refusing same-provider pairs (including Codex on Codex) and Codex launched inside a Codex sandbox/session (`CODEX_SANDBOX`/`CODEX_THREAD_ID`), and failing closed on unknown author (`author-unknown`). Why: Preserves provider independence (PHCF86BCBC8DC0C63A66E0), prevents nested Codex sandbox failures (PHC737BD763DBF06637D28), and prevents Mirror from reviewing without a read-only sandbox; any unresolvable pairing records `verdict: "unavailable"` and never `"accept"`. Alternatives: allowing same-provider fallback when another binary is absent (rejected: breaks cross-provider independence); allowing Mirror to review in a read-only directory (rejected: Mirror has no read-only sandbox mode in `chain/harnesses.mjs`).

Agent decision (2026-12-07, yolo): Cap each seat review via `router.seat` defaults at the lower of `$1` (`maxBudgetUsd: 1`) and `10%` of the unit's observed cost (`maxCostShare: 0.1`, falling back to `maxBudgetUsd` when unit cost is unknown), `600s` wall clock (`timeoutSeconds: 600`), `1` concurrent review per checkout (`maxConcurrent: 1`), `60s` poll interval (`pollSeconds: 60`), and route actual reviewer model turns through `orbit load run --priority side` (`useLoadSlot: true`) while skipping the load slot for Routine, cached, and preflight-unavailable runs. Why: Keeps per-PR review cost bounded proportionally to unit spend (PH3C9DB0AD033D275CDCB2) with both pre-turn (`--max-budget-usd` for Claude) and post-turn observed-cost enforcement, prevents runaway local reviewer processes via hard wall-clock termination, and coordinates heavy local turns with the machine load slot without blocking cheap skips. Alternatives: fixed flat budget such as D5's $0.78 without unit-cost scaling (rejected: too rigid across small and large PRs); unbounded local concurrent runs outside the load slot (rejected: risks saturating host resources alongside active drains/tests).
