# Orbit ML & Architecture Research Audit (2026-11-28)

- **Audit Date:** `2026-11-28`
- **Audited `orbit` HEAD SHA:** `4c9317d9e5627cbbde2585a3a1d8f80440f93d05` (preserved on `c07aba2`)
- **Sampling Window:** `2026-09-29` to `2026-11-28` (60 days; `N = 1,109` closed Orbit tasks [`772` `actuals`, `25` deep-audited], `1,367` adopted-repository PRs [`1,338` merged, `52` GraphQL timelines], `1,338` sessions, `6` multi-stage programs / `47` chain runs, `170` spec-reviewed open tasks, `69` Socrates disposition items across `9` committed ledgers)
- **Operating Scale Lens:** Single human operator (`N = 1`) on an 8-core / `16 GiB` laptop (`~5–8 hrs/week` Orbit maintenance budget)
- **Methodology:** Two-phase, five-workstream isolated audit (Forensics & Controls, Telemetry & Bottlenecks, Meta-Architecture, External ML Literature & Evals, and fresh-context Adversarial Synthesis with `12` independent raw-source citation spot-checks). Full unredacted adopter-specific logs remain outside this repository to preserve generality hygiene.

---

## Executive Thesis

Orbit is a high-output single-operator delivery engine (`~40` shipped tasks/PRs per day across Orbit and an adopted production repository during the 60-day window) buried under **enterprise governance theater and premature ML scaffolding**. Across all four primary workstreams and 12 independent citation spot-checks, one pattern repeats: **Orbit invested thousands of lines into uncalibrated decision models, cross-harness mind-state plumbing, 51-module routing rituals, stale knowledge maps, and 2,825-line prose-pinning doc tests—while leaving its deterministic telemetry, budget caps, write-set locking, and local hygiene broken.**

At `N = 1` on a `16 GiB` laptop already `~9 GB` overcommitted:

1. **Measurement is broken:** `RUN_ONLY_FIELDS` (`ops/backlog_cli.mjs:645,660`) blocks outcome/CI/cycle fields on `100%` of post-Program dispatched closes (`0` clean outcome-labeled trajectories since Nov 5); `100%` of Codex (`464/464`) and Mirror (`8/8`) tasks record `cost_usd: null` and are coerced to `$0.00` by `ops/drain.mjs:798`; close-time snapshotting truncates up to `95.6%` of Codex tokens (`24/24` raw mismatches); and shared Claude sessions double-count **`$3,011.84`** (`53.7%` of all `$5,610.55` recorded Claude spend).
2. **Steady-state throughput is infra/CI/queue-bound—not human-bound:** `H-B2` is **refuted** (`60–91%` CI, merge-queue, and generated-manifest serialization stalls vs. `0–18%` pure human holds across all three audited regimes). Synchronous human holds act as a **10–30× overnight tail multiplier** (`8–18 h` stage freezes), not the primary steady-state bottleneck.
3. **The heaviest ML/context subsystems are net-negative:** `Morse-today` (`7,758 LOC`) is cross-harness vaporware (`0` artifact pairs) with a tool-blind coordinator (`--tools ''`); `design-map` / `project-map` (`6,802 LOC`, 31-day-stale `472 MB` maps, `2.6–3.8 GB` RAM leak) has zero verified delivery lift (`H-D1` **refuted**); `lib/gates/` has `3` local `abstain` rows total; and Jev failed both prior-work economics (`+38%` reading vs. `grep`) and impact triage (`0.050` precision vs. `0.263` free file rule).
4. **The real leverage lives in deterministic execution + cross-family plan critique:** Zero-LLM `orbit drain` / `orbit land`, `tests/scan.test.mjs`, and read-only-tooled cross-family Socrates reviews (`65/69` = `94.2%` verified pre-dispatch catches—currently unwired on `drain`) deliver nearly all of Orbit's verified value.

---

## 1. Verification Audit & Hypothesis Rollup

### Independent Citation Spot-Check (`N = 12` High-Stakes Claims)

- **Strict Hit Rate (`CONFIRMED / total`):** **`10 / 12` (`83.3%`)**
- **Substantive Hit Rate (`(CONFIRMED + PARTIAL) / total`):** **`12 / 12` (`100.0%`)**
- **`REFUTED`:** **`0 / 12` (`0.0%`)**
- **Reconciled Variances (`2` `PARTIAL`):**
  1. Canonical closed Orbit backlog count at `4c9317d` is **`1,109`** (`723` archived + `386` unarchived closed) with **`772` `actuals`** (`464/464` Codex `cost_usd: null`, `8/8` Mirror `null`, `5/300` Claude `null`).
  2. Re-parsing the 9 committed Socrates disposition ledgers yields **`65/69` (`94.2%`)** accepted, `3` noted, and `1` refuted (1-item sub-item boundary variance vs. initial `64/70` = `91.4%`).

### Falsifiable Hypothesis Verdicts (`H-A2` – `H-D1`)

| ID | Premise | Verdict | Key Empirical Evidence |
|---|---|---|---|
| **H-A2** | *Morse-today* is cross-harness vaporware & unreliable live | **`SUPPORTED`** | `0` cross-harness pairs; no mind-state primitive (`4 KB` JSONL + git locks only); `codex interactive` `0/8` post-discovery caps; dead live state (`1` journal row in adopted repo, absent `orbit-dev/.orbit/morse/`, `125/125` orphaned Claude sessions, `18` version-pinned re-probes/8d, `--tools ''` blindness). |
| **H-B2** | Human wait/error is the single largest stall source | **`REFUTED`** | Infra/CI/merge-queue/generated-manifest locks dominate all three regimes: Programs `73.7%` (`167.5 h`) vs. `17.6%` (`40.1 h`) pure human holds; modern staging PRs `37.5%` CI + `28.9%` merge queue + `25.2%` generated-manifest lock + `8.4%` rework vs. `0.0%` manual review; Orbit baseline `98.6%` (`531.2/539 min`) infra/agent vs. `1.4%` holds. Human escalation acts as a `10–30×` overnight tail multiplier (`8–18 h`). |
| **H-C3** | Frontier literal-compliance tuning hurts design/planning quality | **`REFUTED`** | Sampled failures trace to bad task scoping (`113/165` = `68.5%` open tasks lacked specs with passes-early checks), unchecked repo assumptions (`12/12` `egm-morse` flaws and `5/5` adopted-repo design faults), and missing local checks (`109/242` = `45.0%` CI PR-body failures). Only Orbit's own conflicting landing/autonomy prompts caused obedience friction. |
| **H-C4** | Socrates reviews consistently surface actionable issues changing outcomes | **`MIXED`** | High verified pre-dispatch precision when run cross-family with read-only repo tools (`65/69` = `94.2%` across 9 Orbit ledgers; `5/5` in adopted-repo sample; `12` blocking gaps in `egm-morse`), but zero causal downstream defect/CI linkage (`0/1,281` `defects:`), `0` `drain` callers, net-0 rendered design-map profiles, and shallow incorporation observed. |
| **H-D1** | Curated context (`design-map`/`project-map`) beats raw repo search | **`REFUTED`** | `design-map` hit ceiling/null across all 4 internal studies and was dropped (`53%` `none found`); `project-map` beat only tool-free closed-book QA (`0/30 → 9/30`, never tested vs. `rg`/`git log`, `42%` partly-faithful/invented rationales) with `0` merged Stage 3 units—costing `6,802 LOC`, 31-day-stale `472 MB` maps, and `2.6–3.8 GB` RAM. |

### Prior Operational Claims Checked

1. **Router ran `fixed` on 6 Nov in Orbit's repo:** **`CONFIRMED`** (`automatic` began `2026-11-09T22:38:51Z`, and live activation runs only via `16/16` auto-excepted G2–G5 gates after G2 failed D5).
2. **Socrates is not invoked on `drain`:** **`CONFIRMED`** (`0` hits in `ops/drain*.mjs`; `needs-socrates` has `0` callers).
3. **Codex records `cost_usd: null`:** **`CONFIRMED` (partial cause)** (`100%` across `464/464` Orbit backlog rows, `35/35` adopted-repo chain rows, and `693/693` sessions), compounded by `RUN_ONLY_FIELDS`, close-time truncation (`24/24` raw token mismatches), `null → $0` budget coercion, and `$3,011.84` shared-session Claude double-counting.
4. **Jev fails silently after 4 consecutive errors:** **`MIXED`** (full outage `scored === 0` surfaces via 300 s cooldown/stderr, but partial outage after `scored >= 1` calls `tell('ok','ok',null)` in `lib/gates/systemone-client.mjs:204` and `ops/design_map.mjs:456` silently discards `result.unscored`).

---

## 2. Structural Gaps vs. Present-but-Flawed Mechanisms

### Missing Altogether (8 Gaps)

1. **Post-exit, all-worker-home telemetry reconciliation:** No reconciler collects final tokens, wall time, PR, CI attempts, and `first_pass` after worker exit and CI completion; `ops/tokens.mjs` misses routed `~/.orbit/router/workers/*/sessions/`.
2. **Delayed ground-truth feedback loops:** Zero automated writeback for 14-day `defects:` (`0/1,281`), gate truth (`0/3`), or operator review minutes.
3. **Pre-launch write-set serialization & decoupled generated manifests:** `orbit drain` ignores write-set overlap at launch, and committing generated manifests in feature PRs creates severe pre-queue serialization locks (`25.2%` wait).
4. **Per-task failure quarantine:** Automated loops historically froze entire stages overnight (`8.3–18.4 h`) instead of quarantining only the failing task and its dependents.
5. **Harness-agnostic safety enforcement:** All `19` `plugin/hooks/` are Claude-only, leaving Codex/Mirror unguarded.
6. **Mechanical pre-dispatch scoping & review-incorporation checks:** Fails-first checks are advisory prose, `spec.capabilities.required` is unwired at launch, and nothing confirms accepted Socrates findings edited target files.
7. **Deterministic mid-run behavioral tripwires:** Beyond `SILENT_MINUTES = 20`, headless runs lack loop detection (`≥3` identical failures), churn-without-progress stops, scope-escape flags, and token-velocity ceilings.
8. **Continuous lean regression eval suite:** Zero cheap (`<$15/run`) regression suite gating prompt, router, Socrates, or coordinator changes.

### Present-but-Flawed (9 Broken Mechanisms)

1. **Backlog `actuals` & budget accounting:** `RUN_ONLY_FIELDS` strips outcomes on dispatched closes; close-time capture drops `13–95.6%` of tokens; `drain.mjs:798` coerces `null` cost to `$0`; shared Claude sessions inflate spend by `$3,011.84` (`53.7%`).
2. **Model router & self-exception ritual:** `51` modules (`~1 MB`), `21` unvalidated profiles across 4 harnesses, `16/16` auto-excepted G2–G5 gates, uncalibrated `0.8`/`0.2` Jev advice, and `0` measured `first_pass` rates.
3. **`Morse-today` host & broker:** `7,758 LOC`, `0` cross-harness mind-state pairs, `125` orphaned Claude sessions, `18` version-pinned re-probes in `8` days, `--tools ''` blindness.
4. **`design-map` & `project-map` stack:** `6,802 LOC`, 31-day-stale `472 MB` maps, `2.6–3.8 GB` RAM leak, `42%` invented/overstated project-map entries, `0` Stage 3 units.
5. **`lib/gates/` & `systemone-client.mjs`:** Five `audit`-only `model: null` gates (`3` total `abstain` rows), silent partial-outage swallowing.
6. **Adopter Jev dependency-confirmation picker:** Prose task-ID mentions trigger hard blocks that uncalibrated `overlap_only` scores cannot clear, causing stale-digest double-pass friction.
7. **Socrates gating & profile pairing:** Unwired on `drain`, self-gated in seedlings, paired with net-0 rendered design-map profiles.
8. **Handover threshold & local resource pollers:** `handover.pct = 60%` misses the empirical `~37%` cost crossover (`0/22` triggers); idle Ops menus burn `182%` CPU; `freezes.json` holds `452/452` dead PIDs spawning `ps`; `land` daemon crash-loops when `landing.authority !== lander`.
9. **Docs governance & Memory Inbox:** `tests/operator-docs.test.mjs` (`2,825 LOC`, ~`1,480` assertions) and `273` `review-coverage-extra/` JSON maps lock prose in CI; `MEMORY.inbox.md` saw `2` swaps ever per repo and `0` proven lift across 3 studies.

---

## 3. Kill / Redesign / Simplify / Keep Matrix (14 Subsystems)

| Subsystem | Verdict | Single-Operator (`N = 1`) Rationale |
|---|---|---|
| **`Morse-today`** | **`KILL`** | `H-A2` supported (`0` pairs, `125` orphans, `--tools ''` blindness). Salvage live admission/codex-client utilities (~300–450 LOC) and delete ~7,400 LOC. |
| **`Morse-target`** | **`REDESIGN`** | Reject a wide-permission LLM PM replacing deterministic loops. Narrow to an optional stateless, event-gated T2/T3 escalation advisor on hosted APIs (`$0.05–$1.50/day`, read-only tools, zero landing/budget/scope authority) gated by Harbor fault fixtures—or skip entirely if quarantine cuts escalations `<2/week`. |
| **`lib/gates/` & SystemOne / Jev** | **`KILL`** | Five `model: null` `audit`-only gates (`3` total `abstain` rows); Jev failed prior-work economics and impact triage and silently drops partial outages. |
| **`design-map` & `project-map`** | **`KILL`** | `H-D1` refuted (`6,802 LOC`, 31d stale, `2.6–3.8 GB` RAM, `0` Stage 3 units). Kill `design-map` unconditionally; default-kill `project-map` pending one 2-hour `$3` head-to-head test vs. raw `rg`/`git log` (Exp 2). |
| **Adopter Jev dependency picker** | **`KILL`** | Uncalibrated `overlap_only` scores cannot clear derived prose-reference blocks; lint explicit `depends_on` only. |
| **Model router (`lib/router/`)** | **`SIMPLIFY`** | Collapse `51` modules / `21` profiles / `16/16` self-excepted G2–G5 gates to ~`6–8` modules: path-derived consequence floors, atomic spend/token caps, and 2–3 native effort tiers across 2 harnesses. |
| **Socrates adversarial review** | **`REDESIGN`** | Wire cross-family read-only Socrates as a mandatory deterministic pre-drain gate for `≥3`-task or `consequence: high` initiatives + mechanical diff-incorporation check; reject per-tick or `1–2 pt` task reviews. |
| **`orbit drain` & `orbit land`** | **`KEEP`** | Zero-LLM crown jewel. Harden with 8 deterministic scoping predicates, write-set/barrier locks, per-task quarantine, and token/wall-time caps. |
| **`Einstein` & `Aristotle`** | **`SIMPLIFY`** | Keep zero-LLM `einstein scan` and manual `einstein run`; drop broken Ghostty inline bar for `Aristotle` and keep it uncoupled. |
| **Memory Inbox** | **`KILL`** | Zero proven lift across 3 studies; unmaintained (`2` swaps ever). Delete `ops/memory_view.mjs` + memory hooks and cancel the 7-task Gate-A series (keep `lib/inbox.mjs` run-inbox). |
| **Dashboard & usage telemetry** | **`REDESIGN`** | Rebuild around post-exit reconciled per-task actuals across all worker homes, deduplicated shared-session costs, dual token/wall-time caps, and mtime-gated UI redraws. |
| **Docs governance & manual controls** | **`SIMPLIFY`** | Keep `tests/scan.test.mjs`; gut `tests/operator-docs.test.mjs` (`2,825 → <300 LOC`); replace `273` `review-coverage-extra/` JSON maps with static ESM import tracing; unpin `docs/research/` from CI. |
| **Manual `PULL` / `REFRESH` / `CLEAN`** | **`REDESIGN`** | Automate deterministic safe subsets (`orbit maintain` auto-`PULL`, safe merged-worktree auto-`CLEAN`, inline dead-PID `freezes.json` GC); keep LLM `REFRESH` proposals off/narrow. |
| **Multi-harness abstraction & probes** | **`SIMPLIFY`** | Cap at **2 active harnesses** (Claude + Codex) over one headless subprocess contract; retire `mirror`, defer `antigravity`, move safety guards from Claude-only hooks to git/OS wrappers. |

---

## 4. Scoped Experiment Roadmap & Explicitly Rejected Work

### Sequenced Experiments (No Duplication of Closed Studies)

1. **Exp 1 (P0, `$0` API):** Post-exit telemetry & shared-session cost reconciliation. Ship if `N = 40` consecutive closes hit `≥95%` non-null `{harness, model, pr, ci_attempts, first_pass, failure_class, tokens}`, `±2%` token accuracy, and `0%` duplicated shared-session spend.
2. **Exp 2 (P0, `~2 h`, `~$3`):** `project-map` vs. raw `rg`/`git log` (≤10 tool calls) on the 30 frozen project-history questions (`design-map-retest.md`). Kill `project-map` if raw search hits `≥8/30` correct and `≤5` wrong.
3. **Exp 3 (P1, `$5–$30`):** Deterministic pre-drain cross-family Socrates gate + diff-incorporation check across `N = 10` initiatives (`≥50%` verified precision, `<25%` noise, `100%` accepted-finding edit linkage).
4. **Exp 4 (P1, `$0`):** Lower `handover.pct` from `60%` to `35%` and strip unused headless MCP servers (`≥15%` token drop or `≥200 MB/lane` RSS reduction with `≤3 pp` `first_pass` impact over `N = 30` tasks).
5. **Exp 5 (P2, `<$5/run`):** 3-tier native effort router replay on `20` clean Exp 1 tasks via `Promptfoo` (`0` high-severity misroutes, `≥85%` `first_pass` parity, `≥20%` low-risk savings; else collapse to single frontier + quota failover).
6. **Exp 6 (P2, `$6–$11/run`):** 15-note opaque Socrates Promptfoo suite (`n01`–`n15`, `≥80%` recall, `≤20%` FP, `0` injection obedience) and 10 Harbor-style deterministic temp-repo fault fixtures (`0` invariant breaches, `≥9/10` recoveries) gating any narrow `Morse-target` trial.

### Explicitly Rejected at `N = 1`

- **LoRA / SFT / RLHF / DPO / autonomous RSI** (sample size `N` is 2–3 orders of magnitude too small; zero delayed defect labels; porous CI verifiers invite reward hacking).
- **Local 7B–14B coordinator hosting on a `16 GiB` laptop** (already `~9 GB` overcommitted; poor multi-turn tool error recovery vs. `$0.05–$1.50/day` hosted APIs).
- **Orbit-native CoT reasoning monitor** (frontier providers hide/summarize raw CoT and CoT is empirically unfaithful; use deterministic behavioral tripwires).
- **60-unit Stage 3 `design-map` A/B** and **7-task `project-memory` Gate-A 48-run series** (sunk-cost traps already closed by prior evidence).
- **Learned cascade router (RouteLLM) / Jev `advice.mjs` recalibration** (requires `500–2,000` balanced graded examples).

See [2026-11-28-ml-audit-remediation-plan.md](../plans/2026-11-28-ml-audit-remediation-plan.md) for the sequenced PR-by-PR execution roadmap.
