---
id: CH-MXD8FZRE53RD
title: Repair T-MXAB5A9S9HAV Bugbash member specs for pre-drain Socrates findings
type: CH
status: DONE
owner: agent
stream: implement
points: 1
depends_on: []
blocked_reason: null
created: 2026-12-07
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: backlog/{t-mxab57hovolk,t-mxab580tm4rp,t-mxab58ftr9jt,t-mxab58wcqhlk,t-mxab597njb5k,t-mxab59jrsqsg,t-mxab59tzhmu8}.md incorporate all 7 pre-drain Socrates spec repairs: nonexistent lib/config.mjs and ops/router_grant.mjs paths are replaced with plugin/lib/config.mjs and ops/router.mjs; t-mxab597njb5k uses ops/einstein_replay.mjs containment (not ops/socrates_mcp.mjs) and scopes ops/mint_land.mjs + lib/backlog-land.mjs; t-mxab58wcqhlk depends on T-MXAB597NJB5K and uses a hermetic local web-app fixture for AC5 live proof + AC4 endpoint containment; t-mxab59jrsqsg scopes drainPinnedRecoveryDecision, lib/router/modes.mjs, ops/dispatch_headless.mjs, lib/router/completion.mjs, plugin/lib/rule-guard.mjs, ops/land.mjs, unknown-cost budget handling, and per-rung rescue report counts; and node ops/backlog_cli.mjs lint and node ops/backlog_cli.mjs ready T-MXAB57HOVOLK exit 0."
    check:
      command: "! grep -q '\"lib/config.mjs\"' backlog/t-mxab58wcqhlk.md backlog/t-mxab597njb5k.md backlog/t-mxab59jrsqsg.md && ! grep -q 'ops/router_grant.mjs' backlog/t-mxab59jrsqsg.md && ! grep -q 'socrates_mcp.mjs' backlog/t-mxab597njb5k.md && grep -q 'einstein_replay.mjs' backlog/t-mxab597njb5k.md && grep -q 'ops/mint_land.mjs' backlog/t-mxab597njb5k.md && grep -q 'T-MXAB597NJB5K' backlog/t-mxab58wcqhlk.md && grep -q 'completion.mjs' backlog/t-mxab59jrsqsg.md && grep -q 'rule-guard.mjs' backlog/t-mxab59jrsqsg.md && node ops/backlog_cli.mjs lint && node ops/backlog_cli.mjs ready T-MXAB57HOVOLK"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs and tests/backlog-cli.test.mjs included; the final PR head ci-ok run supplies the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: docs
spec:
  inputs:
    - kind: path
      ref: backlog/t-mxab57hovolk.md
    - kind: path
      ref: backlog/t-mxab580tm4rp.md
    - kind: path
      ref: backlog/t-mxab58ftr9jt.md
    - kind: path
      ref: backlog/t-mxab58wcqhlk.md
    - kind: path
      ref: backlog/t-mxab597njb5k.md
    - kind: path
      ref: backlog/t-mxab59jrsqsg.md
    - kind: path
      ref: backlog/t-mxab59tzhmu8.md
  outputs:
    - kind: path
      ref: backlog/t-mxab58wcqhlk.md
      ac:
        - AC1
    - kind: path
      ref: backlog/t-mxab597njb5k.md
      ac:
        - AC1
    - kind: path
      ref: backlog/t-mxab59jrsqsg.md
      ac:
        - AC1
  effects:
    writes:
      - backlog/t-mxab57hovolk.md
      - backlog/t-mxab580tm4rp.md
      - backlog/t-mxab58ftr9jt.md
      - backlog/t-mxab58wcqhlk.md
      - backlog/t-mxab597njb5k.md
      - backlog/t-mxab59jrsqsg.md
      - backlog/t-mxab59tzhmu8.md
    changes:
      - backlog-schema
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { harness: antigravity, session: 102aa91f-8890-4c88-a7fe-507439d762c9 }
---

Operator decision (2026-12-07): Repair all 7 Bugbash specs in one fast backlog-only CH- PR, re-verify critique, and drain all 7 tasks. Why: the 3-seat pre-drain Socrates critique on T-MXAB5A9S9HAV (codex, claude, carbon-sub-high) identified 5 verified deterministic code blockers across members T-MXAB57HOVOLK through T-MXAB59TZHMU8 that would cause mid-drain stalls, host-side uncontained reproducer execution, mint_land.mjs confinement refusals, parallel write collisions, and skipped todo completion digests. Alternatives: drain T-MXAB5A9S9HAV as-is without spec edits; defer browser hunting and ladder tasks.

Agent decision (2026-12-07, yolo): apply all pre-drain critique repairs across backlog/t-mxab57hovolk.md, backlog/t-mxab580tm4rp.md, backlog/t-mxab58ftr9jt.md, backlog/t-mxab58wcqhlk.md, backlog/t-mxab597njb5k.md, backlog/t-mxab59jrsqsg.md, and backlog/t-mxab59tzhmu8.md in one backlog-only PR. Why: backlog-only PRs complete CI in ~35 seconds and prevent deterministic worker failures across all 7 members. Alternatives: split spec edits across multiple PRs (rejected: wastes CI cycles); leave path and containment fixes to worker discovery mid-drain (rejected: spec.effects.writes and AC checks would mismatch real repository paths).

## Exact Spec Repairs to Apply
1. **backlog/t-mxab57hovolk.md (Member 1):**
   - In AC3 text and check.command, require at least 5 non-repository external primary-source `https://` URLs (`grep -Eo 'https://[^ )">]+' "$f" | grep -v 'ourcommons-co/orbit' | wc -l` >= 5) so internal Orbit links cannot satisfy the primary-source count.
2. **backlog/t-mxab580tm4rp.md (Member 2):**
   - Add `tests/fixtures/review-coverage.json` to `spec.effects.writes`, and note in AC2 that coverage-map entries and routed worker-home skill visibility (`BF-MXAA9YWXINZK`) are verified.
3. **backlog/t-mxab58ftr9jt.md (Member 3):**
   - In AC2, explicitly specify that `ops/brainstorm.mjs` (`markdownOnlyDenies(runDir)` and `Edit` deny globs) is updated so parent markdown-only denies do not block non-Markdown writes inside `<runDir>/reproducers/` and `<runDir>/evidence/`.
4. **backlog/t-mxab597njb5k.md (Member 5 — runs before T-MXAB58WCQHLK):**
   - **Containment fix (AC1 & spec.inputs):** Replace `ops/socrates_mcp.mjs` (which runs host-side read-only outside containment) with `ops/einstein_replay.mjs` (`replayCommand` under Seatbelt `sandbox-exec` with network denied and scratch-dir confinement) so hunter-written reproducers never execute uncontained on the host.
   - **Mint confinement & panel-gate fix (AC3, spec.inputs, spec.outputs, spec.effects.writes):** Add `ops/mint_land.mjs`, `lib/backlog-land.mjs`, and `tests/mint-land.test.mjs` to `spec` so `orbit bugbash approve` extends or shares a narrowly confined bugbash-approve landing transaction permitting (a) new EN/BF/RS task files, (b) member/evidence updates on explicitly selected existing open `backlog/bf-*.md` files, and (c) pending reproducer test files under the project test root, while satisfying `socrates.specPanelGate` (or operator TTY approval provenance). Require AC3 test coverage in `tests/bugbash-approve.test.mjs` for an end-to-end mint (including restart) with 1 new BF, 1 existing open BF, and 1 pending `todo` test under `socrates.specPanelGate: true`.
   - **Path fix:** Replace nonexistent `lib/config.mjs` with `plugin/lib/config.mjs` (plus `tests/config.test.mjs`) in `spec.effects.writes`.
5. **backlog/t-mxab58wcqhlk.md (Member 4 — serialized after T-MXAB597NJB5K):**
   - **Serialize parallel write collision:** Add `T-MXAB597NJB5K` to `depends_on` (`[T-MXAB58FTR9JT, T-MXAB597NJB5K]`) so `T-MXAB58WCQHLK` and `T-MXAB597NJB5K` never collide concurrently on `ops/bugbash.mjs`, `plugin/lib/config.mjs`, `docs/BUGBASH.md`, and `docs/CONFIG.md`.
   - **Path fix:** Replace nonexistent `lib/config.mjs` with `plugin/lib/config.mjs` (plus `tests/config.test.mjs`) in `spec.effects.writes`.
   - **Process-level endpoint containment (AC4):** Require named test `cli-api probing permits declared target and blocks undeclared endpoint` in `tests/bugbash-runtime.test.mjs`.
   - **Hermetic live proof (AC5):** Replace the unprovided operator-named external web-app requirement in AC5 with a completed live browser + CLI/API hunt run against a hermetic local web-app + CLI fixture project whose `PLAN.md` passes `validatePlan` (0 or >=1 findings valid; failed launches fail the check), recorded in `docs/BUGBASH.md` `## Live proof` alongside external-project operator usage instructions.
6. **backlog/t-mxab59jrsqsg.md (Member 6):**
   - **Path fixes:** Replace nonexistent `ops/router_grant.mjs` with `ops/router.mjs` and nonexistent `lib/config.mjs` with `plugin/lib/config.mjs` (plus `tests/config.test.mjs`) in `spec.effects.writes`.
   - **Full 2-attempt cap & harness-pinning scope (AC1, AC3, spec):** Include `drainPinnedRecoveryDecision` (`lib/router/attempts.mjs`), `lib/router/modes.mjs` (`G5` `max_attempts`), and `ops/dispatch_headless.mjs` (`--provider auto` cross-vendor climbs, explicit `--profile` pin precedence, and exception withdrawal across restarted drains).
   - **Reproducer `todo` digest & landing-guard enforcement (AC4, spec):** Add `lib/router/completion.mjs` (`freezeAcceptance` / `verifyCompletion` so un-marking a pending `todo` test verifies active execution rather than skipping on `check_digest` mismatch) and `plugin/lib/rule-guard.mjs` + `ops/land.mjs` (enforcing landing refusal when a reproducer remains `todo` or its assertion was altered).
   - **Unknown-cost budget hold & rescue metrics (AC5, AC6):** When a non-Claude rung reports `cost_usd: null`, estimate from token usage / profile rate or hold the next escalation rung (`cost-unknown-budget-hold`) rather than counting unknown spend as `$0`, and record eligible failures, attempted escalations, and verified rescues per rung in the drain report.
7. **backlog/t-mxab59tzhmu8.md (Member 7):**
   - Clarify in title/AC3 that `docs/BUGBASH.md` (created in `T-MXAB580TM4RP`) is completed into one unified guide here, and ensure `WORK` menu placement alongside `EINSTEIN` and `ARISTOTLE` updates `docs/OPS-MENU.md` and `tests/ops-menu-sections.test.mjs` consistently.
8. **Record `Operator decision (2026-12-07):` lines** in each edited Bugbash task file and verify `node ops/backlog_cli.mjs lint` and `node ops/backlog_cli.mjs ready T-MXAB57HOVOLK` pass.
