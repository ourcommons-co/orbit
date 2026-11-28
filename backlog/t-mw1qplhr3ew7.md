---
id: T-MW1QPLHR3EW7
title: "Router: dispatch produces a decision in shadow and automatic, and a non-main source may only lower the mode"
kind: feature
status: DONE
owner: agent
stream: implement
points: 8
depends_on: [T-MW1M6DF4ALAQ, T-MW1QPL50NFJN]
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-t-mw1m6df4alaq.md", session: 88a0d8bc-70fd-4a1e-bbe5-2e1c22e8d21a }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "When the effective `router.mode` is `shadow` or `automatic`, BACKLOG dispatch (`task` and the BACKLOG dispatch key in ops/agents.zsh), headless dispatch (ops/dispatch_headless.mjs) and the BATCH run engine (writing the run folder's `router-decision.json` that chain/launch-agent.sh:203 reads) build the route input with `orbit router request <task> --role <role> --out <file> --dispatch <file>` and the decision with `orbit plan route ... --input <file> --out <file>` in the task's worktree, and hand the decision to the launch site (`ORBIT_ROUTER_DECISION` or `--router-decision`); a request or route that fails leaves the launch fixed with reason `no-decision` and its detail, logged by T-MW1QPL50NFJN, and never blocks the launch. A dispatch waits at most 5 seconds for its input, reading cached ledger rows (`orbit router request --ledger-cached`). BACKLOG and headless dispatch launch the decision's harness; a BATCH unit and a bare interactive launch ask with `--harness <h>`, so a decision never names a harness their site cannot launch. In `fixed` mode neither command runs and the launch is byte-identical to today."
    check: { command: "node --test tests/router-dispatch-decision.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The launch site resolves the effective mode as: the main checkout's `router.mode` is the ceiling; a worktree's own config may set a lower mode (automatic → shadow → fixed) and that applies; a worktree config naming a higher mode than main is ignored with reason code `mode-raise-refused` naming both values (stderr and the launch log), and the launch runs at main's mode. A worktree with no config of its own runs at main's mode as today."
    check: { command: "node --test tests/router-launch-sites.test.mjs tests/router-modes.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`orbit router request` reports the effective mode and its source (`main` or `worktree:<branch>`) in its output's `sources`, so a decision file records the mode it was built under."
    check: { command: "node --test tests/router-request.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md ('Using the Router', 'Launch sites', 'Operator modes') says dispatch builds the decision itself in shadow and automatic, which commands it runs and where, the mode ceiling rule and its reason code; docs/CONFIG.md's `router.mode` row states the ceiling rule; the leftover 'worktree config' in docs/plans/router-ops-pane.md is marked settled by this task."
    check: { command: "grep -q 'mode-raise-refused' docs/ROUTER.md && grep -q 'ceiling' docs/CONFIG.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a1acf1-f1e0-72c3-b3a0-ec2f16869cb9, usage: { input: 176439, cache_read: 8714496, output: 35818 }, context_pct: 82.9 }
---

No dispatch path writes a Router decision: only the launch sites read `router-decision.json`, `ORBIT_ROUTER_DECISION`
and `--router-decision` (docs/ROUTER.md:265-269; T-MW1M6DF4ALAQ, "What is established"). The two commands that build
one exist (`orbit router request`, ops/router.mjs; `orbit plan route`, docs/DURABLE-PLAN.md "Dispatch application")
and are proven only by hand and by tests. So `shadow` records nothing at a real dispatch, and `automatic`, once G1–G4
are current, would still run fixed with `no-decision` on every launch. This is the untracked gap between "the Router
is safe and measurable" and "the Router is used"; the launch log (T-MW1QPL50NFJN) has nothing to show until it closes.

The second half is the mode rule. The launch site reads `readConfig(root) ?? readConfig(main)` (lib/router/launch-site.mjs:88),
so a branch that changes `router.mode` changes its own worktree's launches, which is how Orbit trials a config change
before merge (AGENTS.md step 3) and also a hole: an unmerged branch could put a worktree into `automatic`. Evidence
stores stay in the main checkout (launch-site.mjs:94, :99), shared by every worktree.

Decisions from the seedling note (~/orbit-dev-ideas/2026-11-04-t-mw1m6df4alaq.md), verbatim:

Operator decision (2026-11-04): the end state is the Router enabled essentially permanently; the pane's status
indicator exists to say if and when it is failing, not to act as a toggle. How a mode change is tested on a branch is
undecided ("idk").

Agent decision (2026-11-04, yolo): given that end state, the pane offers no mode switch, and a non-main source (a branch's config, any later machine-local switch) may only lower the mode (automatic → shadow → fixed), never raise it; raising always takes a merged pull request. Alternatives: main checkout's mode only (rejected: removes the way to trial `shadow` on a branch before merge, AGENTS.md step 3); a pane key that commits the mode and opens a PR (rejected: a git write path in Ops for a switch the operator never intends to flip).

Operator decision (2026-11-04): no predictor task is minted. The plan already defers that choice to the G4
experiments (D4, E3, E4) after D5 supplies a trusted reviewer; the launch log and shadow data are inputs to E3/E4.

Boundaries this task keeps: BATCH is in scope: chain/launch-agent.sh:203 reads the run folder's `router-decision.json`
and `router-gates.json`, and nothing writes them, so the run engine builds the unit's decision the same way (boundary
`batch-plan`, docs/ROUTER.md "Boundaries and child coverage") before the unit launches, under the run's own
authorisation; AC1's test covers a BATCH unit launch through the stub harness as well. The decision keeps
the incumbent while no predictor is attached (docs/ROUTER.md:86): this task makes shadow record and automatic apply;
it does not make the Router choose differently. `orbit router request` walks the whole ledger (docs/ROUTER.md:110):
measure its time on this repository and, if a dispatch would wait more than the plan's bound, build the input in the
background and let the launch proceed fixed with `no-decision: input pending`. The reason code `mode-raise-refused`
and the `sources` field name are **proposed**; docs/plans/router-ops-pane.md fixes them.

Tests that prove it: headless dispatch as a child process on a fixture project with a temporary HOME in each mode,
asserting which commands ran (a stub `orbit` on PATH recording argv), the decision handed over, the fixed launch
unchanged, and a failing request leaving a logged `no-decision`; the interactive path's zsh pinned at source level and
behind `{ skip: NO_ZSH }` via tests/helpers/router-site.mjs; the mode ceiling over fixture main and worktree configs
in every pairing, with the reason code on the raise; `orbit router request` output carrying mode and source.

Amendment (2026-11-05): the "no predictor task is minted" decision above is superseded by the Router baseline's
[2026-11-05 amendment](../docs/superpowers/specs/2026-11-02-model-routing-design.md#amendments). A rules predictor is slice [S12](../docs/plans/model-routing.md#s12) (EN-MW2S3H09VYVJ), so once it
and the operator's grants (S10) land, a decision built here can choose a configuration other than the incumbent. This
task's scope is unchanged. A launch that ran automatic by operator exception (S11) carries that in its result; pass it
on to the launch log.

Amendment (2026-11-05, second): [docs/plans/router-ops-pane.md](../docs/plans/router-ops-pane.md) ('Proposed execution tasks') fixes the names this task marks **proposed**, and acceptance
criterion AC1 now carries two results from its walk. The bound: `orbit backlog ledger` took 92 seconds on this repository on 2026-11-05, so a live walk is out and the input reads
T-MW1QPL50NFJN's `ledger-rows.json`; with no cache the refresh starts and the launch runs fixed with `no-decision` and the detail `input pending`. The harness: a decision naming another
harness than the site launches starts nothing (`site-harness`, reproduced by hand), which S12's rules would make routine. The walk also confirmed the hole this task closes: with main at
`fixed` and a worktree at `automatic`, that worktree's launch routed.


## Agent decisions

Agent decision (2026-11-06, yolo): Use one dispatch builder, creating a minimal task/run-bound durable plan when none exists and attaching only to a matching active plan. Why: the existing route command requires a writer, binding and stage, and new dispatches must work without manual preparation. Alternatives: duplicate preparation at each launch site (rejected: policy and failure handling would drift); require an operator-created plan (rejected: new dispatches would remain undecided).

Agent decision (2026-11-06, yolo): In shadow and automatic, prepare the BATCH plan's declared unit worktree before deciding and start the unit there; retain fixed mode's launch path. Why: the decision must use the unit's own config ceiling and durable plan, and the brief can reuse the prepared worktree. Alternatives: decide in main (rejected: ignores a unit worktree's lower mode and conflicts with unrelated main plans); prepare worktrees in every mode (rejected: changes fixed launches).

Agent decision (2026-11-06, yolo): Retain fixed execution when a cross-harness headless decision cannot carry explicit provider flags, recording no-decision with the detail. Why: dropping explicit permission settings would change the authorized launch. Alternatives: discard unknown flags on a switch (rejected: silently changes permissions); translate arbitrary provider flags (rejected: no verified equivalent contract exists).

## Validation notes

Local AC1–AC4 checks pass; AC5 remains conditional on final-head ci-ok. The existing macOS PTY HOME startup timeouts are tracked by T-MW2AL9NSKO6T; this task does not change their deadline or skip them.

Lesson: none.
