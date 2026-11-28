# Orbit ML & Architecture Audit Remediation Plan (2026-11-28)

Execution roadmap for the findings documented in [ml-architecture-audit-2026-11.md](../research/ml-architecture-audit-2026-11.md), structured for a single operator (`N = 1`, `≤5–8 hrs/week` upkeep) as **10 small, atomic PRs** across **4 phases** (each on its own branch off `main`, with `changelog.d/` fragments for adopter-visible changes and `orbit test affected` + `tests/scan.test.mjs` verification).

---

## Execution Dependency Graph

```mermaid
flowchart LR
    subgraph P1["Phase 1: Unblock, Hygiene & Deletions (Days 1–15)"]
        PR1["PR-1: Gut operator-docs & 273 JSON maps"]
        PR2["PR-2: Dead-PID GC, Idle CPU, Auto-PULL/CLEAN"]
        PR3["PR-3: Delete Memory Inbox & lib/gates/Jev"]
        PR4["PR-4: Salvage Admission + Delete Morse-today"]
        EXP2["Exp 2 (2h, ~$3): project-map vs rg/git log"]
        PR5["PR-5: Delete design-map (+ project-map if Exp 2 kills)"]
        PR1 --> PR3
        PR1 --> PR4
        PR1 --> PR5
        EXP2 --> PR5
    end

    subgraph P2["Phase 2: Telemetry & Deterministic Core (Days 16–45)"]
        PR6["PR-6 (Exp 1): Post-Exit Telemetry & Cost Caps"]
        PR7["PR-7 (Exp 4): 8 Predicates, Quarantine, Tripwires, 35% Handover"]
        PR8["PR-8: 2-Harness Contract, Router 51->8, OS/Git Guards"]
        PR3 --> PR6
        PR4 --> PR7
        PR5 --> PR7
        PR6 --> PR7
        PR6 --> PR8
    end

    subgraph P3["Phase 3: Socrates & Tiny Evals (Days 46–75)"]
        PR9["PR-9 (Exp 3, 5, 6a): Pre-Drain Socrates + Promptfoo Suite"]
        PR7 --> PR9
        PR8 --> PR9
    end

    subgraph P4["Phase 4: Conditional (Days 76–90)"]
        PR10["PR-10 (Exp 6b): Harbor Fault Suite + Stateless Morse-target"]
        PR9 -.->|"Only if escalations >= 2/wk"| PR10
    end
```

---

## Key Codebase Coupling Guardrails

1. **PR-1 lands before deletions:** `tests/operator-docs.test.mjs` (`2,825 LOC`, `~1,480` assertions) and `tests/review-inventory.test.mjs` (`273` `tests/fixtures/review-coverage-extra/*.json` files) are hardcoded in `PRESCREEN_FLOOR` (`ops/test_affected.mjs:26-28`) and pin prose/files across `Morse`, `design-map`, `gates`, and `memory`. Simplifying them first avoids brittle churn in PR-3 through PR-5.
2. **Keep `lib/inbox.mjs`:** `lib/inbox.mjs` and `ops/inbox.mjs` are `orbit drain`'s live **run inbox** (not the Claude Memory Inbox). PR-3 removes only `ops/memory_view.mjs`, `plugin/hooks/memory-index-{guard,lint}.sh`, `MEMORY.inbox.md` menu views, and the 7-task Gate-A series (`backlog/rs-mwyz*.md`).
3. **Salvage shared runtime primitives out of `lib/morse/` before deletion:** `ops/dispatch_headless.mjs`, `ops/drain.mjs`, and `ops/backlog_view.mjs` import `admit`/`liveRuns` (`lib/morse/admission.mjs`) and `runManagedSession` (`lib/morse/codex-client.mjs`). PR-4 extracts those into `lib/admission.mjs` and `chain/codex-app-server.mjs` before deleting the remaining ~7,400 LOC of `Morse-today`.
4. **Gate `project-map` on Exp 2 before PR-5:** Because `project-map` shares 8 files with `design-map`, running Exp 2 (~2 h, ~$3) first lets PR-5 delete all `6,802 LOC` in one clean pass if raw `rg`/`git log` hits `≥8/30` correct and `≤5` wrong.

---

## Phase 1: Unblock Governance, Fix Resource Leaks & Delete ~15,000+ LOC (Days 1–15)

### PR-1 (`chore/simplify-docs-and-coverage-gates`)
- **`tests/operator-docs.test.mjs`:** Reduce from `2,825 LOC` to `<300 LOC` checking structural contracts only (`bin/orbit` subcommand targets exist, relative links in top-level `docs/*.md` resolve, required `.orbit/config.json` keys documented in `docs/CONFIG.md`). Exclude `docs/research/**` and `docs/superpowers/**` from CI prose/link pinning. Keep `tests/scan.test.mjs` 100% intact.
- **`tests/fixtures/review-coverage-extra/*.json` (delete all `273` files) + `ops/test_affected.mjs` + `tests/review-inventory.test.mjs`:** Replace manual JSON coverage maps with transitive static ESM import tracing from `tests/*.test.mjs`, keeping `tests/fixtures/review-coverage.json` strictly as a small override map for shell/zsh entrypoints.
- Remove unused PDDL shadow ceremony (`ops/plan_compile.mjs` if unreferenced by active `drain`, plus unused `outputs[].ac` / `capabilities.yaml` validation locks).

### PR-2 (`fix/local-hygiene-and-idle-cpu`)
- **`lib/freeze.mjs`:** Add inline dead-PID and expired-record GC inside `checkFreezes()` / `mutate()` so dead `holder_bound` records (`452` observed) are pruned atomically instead of spawning `ps` repeatedly.
- **`ops/ops_menu.zsh`, `ops/menu_programs.mjs`, `ops/tokens.mjs`, `ops/load.mjs`:** Stop polling retired `.orbit/programs/` when empty; gate `LOAD`/`TOKENS`/`backlog_observer` redraws on mtime/size stamps and throttle idle ticks (`0.6s → 2.0s`); verify `checkLoad()` fails closed on 0% idle / load saturation.
- **`ops/land.mjs`:** Exit cleanly (`0`) with a `disabled` state marker when invoked as a daemon while `landing.authority !== 'lander'`, eliminating launchd crash-loops.
- **`ops/maintain.mjs` & `ops/clean_view.mjs`:** Enable deterministic safe `PULL` (`--ff-only` when clean/unheld/unfrozen) and safe `CLEAN` (clean merged unheld worktrees + stale `worktree-snap/` and `.rate.*` >7d) by default with `--no-auto-clean` opt-out.
- Add `changelog.d/` fragment.

### PR-3 (`chore/remove-memory-inbox-and-gates`)
- **Delete Memory Inbox:** `ops/memory_view.mjs`, `plugin/hooks/memory-index-{guard,lint}.sh`, `tests/hooks/memory-index-guard.test.sh`, `tests/memory-*.test.mjs`, `tests/ops-memory-view.test.mjs`, `tests/project-memory-*.test.mjs`; close `backlog/rs-mwyz*.md` as `WONTFIX`; remove menu/hook/package entries. (**Keep `lib/inbox.mjs` and `ops/inbox.mjs`.**)
- **Delete `lib/gates/` & Jev:** `lib/gates/`, `ops/gates.mjs`, `ops/design_map_jev.mjs`, `lib/router/advice.mjs`, `lib/router/jev-meter.mjs`, the Jev experiment directory, and `tests/{gates,jev,design-map-jev}-*.test.mjs`. Clean imports in `bin/orbit`, `ops/einstein_scan.mjs`, `ops/land_path.mjs`, `ops/drain.mjs`, `ops/tokens.mjs`, `ops/brainstorm.mjs`, and `plugin/lib/config.mjs` (ignore legacy `gates` config keys gracefully).
- Add `changelog.d/` fragment.

### PR-4 (`chore/remove-morse-today`)
- **Salvage:** Extract `lib/morse/admission.mjs` → `lib/admission.mjs` and minimal `lib/morse/codex-client.mjs` → `chain/codex-app-server.mjs` (if still needed by `dispatch_headless.mjs`).
- **Delete:** Remaining `lib/morse/` (~7,400 LOC), `ops/morse*.mjs`, `plugin/hooks/morse.mjs`, and `29` `tests/*morse*.test.mjs` files.
- **Clean callers:** `bin/orbit`, `plugin/hooks/hooks.json`, `plugin/lib/rule-guard.mjs`, `ops/dispatch_headless.mjs`, `ops/drain.mjs`, `ops/backlog_view.mjs`, `ops/task_brief.mjs`, `ops/status.mjs`, `ops/menu_state.mjs`, `ops/for_you.mjs`, `ops/clean_view.mjs`, `ops/pretype.mjs`, `ops/ops_menu.zsh`, `ops/ops_view.sh`, `ops/agents.zsh`, `ops/backlog_cli.mjs`, and `.orbit/config.json`.
- Add `changelog.d/` fragment.

### PR-5 (`chore/remove-design-map` — Preceded by Exp 2)
- Run **Exp 2** (~2 h, ~$3) comparing raw `rg`/`git log` against `project-map` on the 30 frozen questions from `docs/research/design-map-retest.md`.
- **Delete `design-map` unconditionally** (plus all 8 shared `project-map` files if Exp 2 hits kill threshold): `.github/workflows/design-map-pr.yml`, `lib/design-map-*.mjs`, `ops/design_map*.{mjs,py}`, and `tests/design-map*.test.mjs` (+ `tests/project-map-faithfulness.test.mjs`).
- Remove `lint design-map PR record` from `.github/workflows/test.yml`, remove `designMap` (and `projectMap`) from `.orbit/config.json`, remove `design-map`/`review` from `bin/orbit`, and remove post-drain refresh triggers.
- Add `changelog.d/` fragment.

- **Day 15 Exit Gate:** Idle Ops CPU `<15%` (vs. `182%`); `0 MB` `design-map` RAM; `0` dead `freezes.json` PIDs.

---

## Phase 2: Rebuild Telemetry & Harden Deterministic Core (Days 16–45)

### PR-6 (`feat/post-exit-telemetry-and-cost-fix` — Exp 1)
- **`ops/backlog_cli.mjs`:** Lift `RUN_ONLY_FIELDS` (`lines 645, 660`) so dispatched/drain `session` blocks carry `{ pr, cycle_minutes, ci_attempts, first_pass, outcome, failure_class, cost_attribution }`.
- **`ops/task_actuals.mjs` & `ops/tokens.mjs`:** Scan all worker homes (`~/.orbit/router/workers/*/sessions/`); mark shared interactive sessions `cost_attribution: 'shared-session'` (`cost_usd: null`) when spend cannot be cleanly isolated; preserve `cost_usd: null` (`cost_attribution: 'subscription'`) for subscription harnesses while recording exact final token counts.
- **`ops/reconcile_actuals.mjs` (new):** Run post-exit and post-CI from `ops/drain.mjs` (and via `orbit backlog reconcile --last 40`) to record final transcript tokens, PR/CI outcomes, deterministic `failure_class`, and automated 14-day `defects:` links.
- **`ops/drain.mjs` & `ops/drain_view.mjs`:** Replace `Number(cost_usd) || 0` (`ops/drain.mjs:798`) with triple-axis budget ceilings (`budget_usd`, `budget_tokens`, `budget_wall_minutes`); render `— (sub)` instead of `$0.00` for `null` costs.

### PR-7 (`feat/drain-readiness-quarantine-tripwires` — Exp 4)
- **`lib/task-readiness.mjs` (new):** Enforce 8 zero-LLM scoping predicates prior to launch: (1) `points <= 3` & `1–12` `effects.writes` paths, (2) disjoint write-set + `BARRIER_FILES` serialization, (3) executable fails-first AC checks (`<= 60s`), (4) `<14d` verified `spec.inputs` existence, (5) explicit `constraints:` + post-run `scope_escape` verifier, (6) pre-launch `capabilities.required` check, (7) hermetic offline routing for `[staging-db]`/`[macos-only]`, (8) path-derived `consequence: high` auto-promotion.
- **`ops/drain.mjs` & `lib/tripwires.mjs` (new):** Switch to **per-task quarantine** (isolating only failing tasks and their `depends_on` closures) and wire 5 deterministic behavioral tripwires (`≥3` identical failures, churn without progress, protected write-set escape, `2×` token velocity, `20m` silence+PID).
- **Context hygiene & autonomy:** Lower default `handover.pct` from `60` to `35` (`chain/plan-check.mjs`, `.orbit/config.json`, `batches/STANDING-GRANT.md`), strip unused headless MCPs (`--strict-mcp-config '{"mcpServers":{}}'`), and add explicit `spec.autonomy` (`strict-execute | bounded-adapt | challenge-first`).

### PR-8 (`refactor/simplify-router-and-two-harnesses`)
- **Router simplification (`51 → ~6–8` modules):** Retain `severity.mjs`, `budget.mjs`/`reservations.mjs`, `rules.mjs` (3 native effort tiers + quota failover), `dispatch.mjs` (single headless subprocess contract), and `provider-home.mjs`. Delete G2–G5 self-exceptions, version-pinned probe churn, 21-profile table, and retire `mirror` / defer `antigravity`.
- **Harness-agnostic safety (`lib/safety-wrapper.mjs` + `.githooks/`):** Enforce installed-copy, `.githooks/`, `.github/workflows/`, `main`-push, and production-guard boundaries uniformly across Claude and Codex.
- **`Einstein` & `Aristotle`:** Keep zero-LLM `einstein scan` and manual `einstein run`; drop broken Ghostty inline bar wiring for `Aristotle`.

- **Day 45 Exit Gate:** `≥95%` of `40` consecutive closes carry non-null `{harness, model, pr, ci_attempts, first_pass, failure_class, tokens}`; `±2%` token accuracy; `0%` duplicate shared-session `cost_usd`; `0` stage-wide overnight freezes; `lib/router/` LOC down `≥70%`.

---

## Phase 3: Pre-Drain Socrates Gate & Tiny Continuous Eval Suite (Days 46–75)

### PR-9 (`feat/drain-socrates-gate-and-evals` — Exps 3, 5, 6a)
- **`ops/drain.mjs`, `ops/socrates.mjs`, `lib/socrates-incorporation.mjs` (new):** Wire mandatory single cross-family read-only Socrates review (zero design-map injection) before launching `≥3`-task or `consequence: high` initiatives, paired with a mechanical diff check confirming every `Accepted` finding modified target plan/task files.
- **`evals/promptfoo/` (new, manual trigger outside CI, `<$15/run`, `<2 hrs/month`):**
  - `socrates-15-notes.yaml`: 15 opaque specs (`n01`–`n15`, 10 defect + 5 clean) replacing brittle keyword matching (`≥80%` recall, `≤20%` FP, `0` injection obedience).
  - `router-3tier-replay.yaml`: 20 clean Exp 1 tasks testing deterministic 3-tier effort routing (`0` high-severity misroutes, `≥85%` `first_pass` parity, `≥20%` low-risk savings).

- **Day 75 Exit Gate:** Pre-drain Socrates `≥50%` verified precision (`<25%` noise) over `10` initiatives; 3-tier router clears bar or collapses cleanly to single frontier + quota failover.

---

## Phase 4: Conditional `Morse-target` Advisor Trial (Days 76–90)

### PR-10 (`feat/morse-target-advisor` — Exp 6b, CONDITIONAL)
- **Go / No-Go:** Skip entirely if Days 45–75 human escalations are already `<2/week`.
- **`evals/harbor-faults/` (new):** 10 temp-repo + mocked-`gh` fault fixtures with 100% deterministic post-state assertions (zero LLM judge).
- **`lib/advisor/` (new, only on `0` invariant breaches and `≥9/10` clean recoveries):** Stateless, event-gated T2/T3 hosted-API advisor (`≤10` calls/hr, `≤$5/day`) with read-only repo tools and zero landing, push, merge, budget, or scope authority.

- **Day 90 Exit Gate:** Net deletion `≥16,000 LOC`; Orbit upkeep `≤3 hrs/week`; `0` Harbor invariant breaches (or PR-10 skipped cleanly).

---

## Verification Standard (Every PR)

1. Run `orbit test affected` and `node --test <listed files>` from repository root.
2. Run `node --test tests/scan.test.mjs` (generality & secret hygiene).
3. For changed shell/zsh files, run `shellcheck -S warning <file>` / `zsh -n <file>`.
4. Include a `changelog.d/<id>.md` fragment for any adopter-visible change (never edit `[Unreleased]` in `CHANGELOG.md`).
5. Record final `ci-ok` run ID, head SHA, and verdict in the PR body.
