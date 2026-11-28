---
id: T-MW4MLK980RH3
title: "Gate registry with rules first: decide() writes one ledger row per decision, audit mode by default"
type: T
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on:
  - T-MW4MLK56TW53
blocked_reason: null
created: 2026-11-06
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: lib/gates/registry.mjs defines ci-failure-class, macos-only-class, risk-tier, needs-socrates and stuck-worker with 2–5 described options, canonical order, ordered rule predicates, a null model slot, a fallback and a truth source; decide(gate, state) returns { verdict, q, layer, policy_version, abstained } and appends a row to the gates ledger; in audit mode callers get the verdict but nothing acts on it.
    check:
      command: test -f tests/gates-registry.test.mjs && node --test tests/gates-registry.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: docs/GATES.md lists the five gates, their rules, truth sources and the audit → enforce rule.
    check:
      command: grep -q 'ci-failure-class' docs/GATES.md && grep -q 'audit' docs/GATES.md
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes in CI on the final head (the ci-ok run named in the PR body).
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.757426, session: 31b456fe-c8b7-46ca-b34e-5e28fba7466c, usage: { input: 24, cache_creation: 108871, cache_read: 1016210, output: 34156 }, context_pct: 12.4 }
---

**Why.** Gates go rule → decision model → fallback, and every gate starts with rules alone ("embed in code first"). A
decision model only answers a gate whose truth is later observable and where a confident wrong answer costs a wasted
call, never a hidden regression (on Jev's most confident errors 96% of LLM verdicts repeat the same wrong answer, Rao &
Callison-Burch). Orbit's own Jev trial (`docs/research/jev-results.md`) sets the discipline: frozen gates, paired economics
against Haiku and code. §3 of [docs/plans/target-architecture.md](../docs/plans/target-architecture.md).

**What.** The registry and `decide()`; ledger `<state>/gates/decisions.jsonl` with `{gate, layer, verdict, q,
policy_version, inputs_hash, truth?}`; rules: failing test on quarantine → flake; fails on tip too → pre-existing;
runner-acquire error → infrastructure; RRR ≥ 0.5 over ≥3 cause entries → reroute family (Honest Lying); 2 attempts → operator.
`needs-socrates` takes the plan append detector's verdict as input (that task may land later; accept `unknown`).
Mode per gate in config, `audit` default; `enforce` is EN-3's switch-on after ≥100 judged decisions.

Agent decision (2026-11-08, yolo): `ci-failure-class` has the options flake, pre-existing, regression, infrastructure and abstain, with the plan's `environment` folded into `infrastructure`. Why: the task's rules need a `pre-existing` verdict and a gate has at most five options. Alternatives: keep `environment` and drop `abstain` (rejected: abstain always escalates, and the fallback needs it); answer pre-existing as `abstain` with a note (rejected: the rule would have no verdict of its own to judge).
Agent decision (2026-11-08, yolo): RRR is the share of cause entries that repeat an earlier entry, computed from `causes` by `repeatRate`. Why: the repository names RRR but does not define it, and `## CI attempts` causes are what T-MW4MLLNMF9TJ will read. Alternatives: take a finished `rrr` number from the caller (rejected: the threshold would judge a number nothing in Orbit computes yet); count only the longest run of one cause (rejected: it misses causes that alternate).
Agent decision (2026-11-08, yolo): the pure table and `evaluate` are in `lib/gates/registry.mjs` and `decide` with its ledger write in `lib/gates/decide.mjs`, the ledger under `orbitStateDir` (`~/.config/orbit/gates/`). Why: the project map's rule on pure gate decisions, and `orbitStateDir` is the existing per-machine state helper the yolo log already uses. Alternatives: one module with both (rejected: the table would import the file system); `~/.cache/orbit` beside `gates-state.json` (rejected: a cache may be cleared, and the ledger is evidence).
