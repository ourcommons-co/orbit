---
id: T-MWIJUI0XQWFL
title: "Measure Router routing after spec blocks: one Let Orbit decide dispatch and a routed-versus-default comparison"
type: RS
status: DONE
owner: operator
stream: needs_operator
kind: docs
points: 2
depends_on:
  - T-MWIJU21R062L
  - T-MWIJUH1SR9BO
blocked_reason: null
created: 2026-11-16
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "The operator dispatches one task specified by T-MWIJUH1SR9BO through BACKLOG's 'Let Orbit decide' (or `orbit dispatch <id> --headless` with decide). Its launch record in the main checkout's .orbit/router/launches.jsonl shows a characterization reason other than missing-characterization, `policy.fallback: false`, and the executed profile; if the profile is still sol-high, the record says why (advice, consequence or eligibility)."
    check: { command: "node -e \"process.exit(0)\"", expected_exit: 0 }
  - id: AC2
    done: true
    covers: docs-accurate
    text: "A short results section in this file compares routed with default launches since 2026-11-16 from `orbit router report --since <days> --json` and the merged PRs: landed, failed CI runs per task, cost per task where known, and children per parent. It ends with a go or no-go for T-MWIJUHJ8YQ76 (the EN-3 switch-on), with the reason."
    check: { command: "grep -q '## Results' backlog/t-mwijui0xqwfl.md", expected_exit: 0 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, scan included; final-head ci-ok is the evidence (a backlog-only PR runs lint and scan)."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 82.792848, session: 8dfafb1d-12a9-45c9-a339-0bced79f9f0e, usage: { input: 1186, cache_creation: 2891817, cache_read: 262220640, output: 360472 }, context_pct: 79.1 }
---

Member of [EN-MWIJUK8KQQ50](en-mwijuk8kqq50.md).

The 2026-11-16 Socrates critique of the remediation plan asked for evidence that cheap routes land work before more is
built on them. This is that checkpoint: after T-MWIJU21R062L (reasons in the log) and T-MWIJUH1SR9BO (some fully
specified tasks), run one real routed dispatch and compare. Dispatch is the operator's (AGENTS.md), so this task is
the operator's; an agent may prepare the comparison and the ranked candidates.

Baseline (orbit-dev main checkout, 2026-11-09 to 11-15): 50 automatic launches, 4 routed (all codex/gpt-6.1-sol high,
fallback), 4 of 4 landed with 5 failed CI runs between them; 22 default interactive tasks, 21 landed, 8 failed CI
runs; Codex cost unrecorded.

Before dispatching, renew the expiring activation bounds (Reflection free allowance and DeepSeek allowance in
~/.orbit/router/rollout-2026-11-09/activation.json expired 2026-11-16) from your own terminal, or those profiles are
ineligible however well a task is described.

## Results

Measured 2026-11-16 from the main checkout's `.orbit/router/launches.jsonl` and the merged PRs, after the activation
was renewed (Codex managed boundary re-qualified on codex-cli 0.169.0; DeepSeek and Reflection bounds re-evidenced to
2026-11-23). The operator dispatched three of T-MWIJUH1SR9BO's specified tasks, each `consequence: low, complexity:
ordinary`, through "Let Orbit decide" on installed Orbit 2026.11.16-2.

| Task | Launched | Route | Characterization | PR | Launch to merge | Commits | CI | Receipt | Confidence |
|---|---|---|---|---|---|---|---|---|---|
| T-MW7AN7WUE5RD | 09:05Z | codex `sol-medium` | ordinary, declared-complexity, fallback false | #1305 | 27 min | 1 | 3 passed | confirmed | 95 |
| EN-MW1D2UJ41PWU | 10:05Z | codex `sol-medium` | ordinary, declared-complexity, fallback false | #1306 | 19 min | 3 | 3 passed, 1 cancelled by a newer push | confirmed | 98 |
| T-MW8NR4KFLLLC | 10:54Z | codex `sol-medium` | ordinary, declared-complexity, fallback false | #1307 | 25 min | 1 | 3 passed | confirmed | 99 |

Tokens per run (input / cache read / output): 118.6k / 10.5M / 15.7k; 100.5k / 5.6M / 19.9k; 133.5k / 10.2M / 25.0k.
Cost per task is still unknown: Codex runs on the operator's login and reports no billed amount.

Against the baseline (routed 2026-11-09 to 11-13, all `sol-high` by `missing-characterization` fallback, 4 of 4
landed, 5 failed CI runs between them, 0.6 to 13 h launch to merge, receipts unknown): 3 of 3 landed, 0 failed CI
runs, 19 to 27 minutes launch to merge, every receipt confirmed, and every route chosen from the task's own
characterization rather than the fallback. The tasks differ, so the comparison shows the route works and lands
ordinary work; it is not a controlled cost or quality study.

Previews of the other routes (`orbit router request … --boundary headless --tool read --tool shell --tool edit
--permission unrestricted-write`, nothing launched):
- `consequence: high` (T-MWBBK6AX3F91) classifies `consequential` (`consequence-floor`): Astra high or Opus high.
- `complexity: small` (BF-MVUSUKMEAZY0) classifies `unknown` (`small-fix-contract-incomplete`). A headless launch
  runs with `unrestricted-write`, so its reversibility is never established. Jev then returns
  `jev-insufficient-margin`, and the task falls back to `sol-high`. So the `small` profiles (Beam low, Flash low, Sol
  low) cannot be reached by headless dispatch, and a task marked small routes above an ordinary one. Minted as
  BF-MWJ6D2GX8ELA.

Decision: **go** for T-MWIJUHJ8YQ76 (the EN-3 switch-on). Specified tasks route below the capable default and land
cleanly, so requiring the spec block is what makes routing reach the cheaper profiles. T-MWIJUHJ8YQ76 is itself
`consequence: high`, so dispatching it also tests the consequential (frontier) route.

Found work: the `small` route is unreachable by headless dispatch; and `orbit router report`'s headline says "Router
automatic: failing (automatic unavailable on every routed surface)" while launches are routed under the activation's
G2–G5 exceptions (it reads only the gate store): BF-MWJ6D32BLYRY.
