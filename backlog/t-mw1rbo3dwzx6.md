---
id: T-MW1RBO3DWZX6
title: Type the waits that are not dependencies, refuse a dependency-only BLOCKED, and reduce REFRESH to a manual audit
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
tags: [schema]
points: 8
depends_on: [T-MVZSK9Q8E0YG, T-MW1RBM0N7OXX]
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-ideation-does-pull-staging-and-refresh-stale-bac.md", session: 19175240-325d-4e48-a448-87d9d9a507e1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "A row with `waits_for` is handed out only once every wait resolves, computed at read with no file written; an unreadable fact keeps it waiting; lint refuses a new dependency-only BLOCKED; rows without the field behave as before."
    check:
      command: "test -f tests/backlog-typed-waits.test.mjs && node --test tests/backlog-typed-waits.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md describes `waits_for`, docs/OPS-MENU.md describes REFRESH as a manual audit, and changelog.d/t-mw1rbo3dwzx6.md says what the next orbit update changes."
    check:
      command: "grep -q 'waits_for' docs/CONFIG.md && grep -qi 'manual audit' docs/OPS-MENU.md && grep -q 'waits_for' changelog.d/t-mw1rbo3dwzx6.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC4
    done: true
    covers: behaviour-test
    text: "REFRESH is a manual audit: each run records what it found (how many rows in each pile, and which) where the next run and the operator can read it, and offers no unblock for a row whose wait is typed. The test 'a REFRESH run records what it found' in tests/backlog-refresh.test.mjs proves the record's contents over a fixture ledger."
    check:
      command: "grep -q \"^test('a REFRESH run records what it found'\" tests/backlog-refresh.test.mjs && node --test tests/backlog-refresh.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: The whole suite passes; the final PR head's required ci-ok run is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/hand_out.mjs }
    - { kind: path, ref: lib/backlog-source.mjs }
    - { kind: path, ref: ops/backlog_map.mjs }
    - { kind: path, ref: ops/backlog_refresh.mjs }
    - { kind: path, ref: ops/backlog_cli.mjs }
  outputs:
    - { kind: path, ref: ops/hand_out.mjs, ac: [AC1] }
    - { kind: path, ref: tests/backlog-typed-waits.test.mjs, ac: [AC1] }
    - { kind: path, ref: ops/backlog_refresh.mjs, ac: [AC4] }
    - { kind: doc, ref: docs/CONFIG.md, ac: [AC2] }
  effects:
    writes: [ ops/hand_out.mjs, lib/backlog-source.mjs, lib/backlog-state.mjs, lib/backlog-wait-facts.mjs, lib/pm-snapshot.mjs, chain/backlog_records.mjs, ops/backlog_cli.mjs, ops/backlog_map.mjs, ops/backlog_refresh.mjs, ops/backlog_view.mjs, chain/ready.mjs, tests/backlog-typed-waits.test.mjs, tests/backlog-refresh.test.mjs, docs/CONFIG.md, docs/OPS-MENU.md, changelog.d/t-mw1rbo3dwzx6.md ]
    changes: [backlog-schema, cli-surface, ops-view]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: low
  complexity: complex
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a2375a-1375-7753-92b5-5fdce5906999, usage: { input: 116100, cache_read: 2805632, output: 19214 }, context_pct: 56.5 }
---

## Review note (2026-11-27, checked at 8d7d78b2)

Half of the old title is already true. Dependency waits are computed when the backlog is read: in the hand-out
rule (ops/hand_out.mjs, about lines 42-43), in lib/backlog-source.mjs, in the map's `state` and `waits_on`
(ops/backlog_map.mjs) and in REFRESH's piles. What does not exist is `waits_for`: no code names it. The title now
says what is left. Of the five BLOCKED rows today, none waits only on its dependencies; the others wait on a
future CI run, an API key, an external pull request, or tasks not yet minted, which is what typed waits are for.

The operator's two decisions below set the direction. Four details were left open, and a worker cannot ask:

Agent decision (2026-11-27, yolo): a "new" dependency-only BLOCKED row is one created on or after the day this lint rule lands; older rows get a warning. Why: lint already exempts older files by a rollout date when it adds a rule, and the body says to warn on existing rows. Alternatives: refuse every such row at once (rejected: reddens lint on existing files); judge "new" by git history (rejected: lint reads files, not history).

Agent decision (2026-11-27, yolo): the hand-out rule stays pure; each caller passes it the facts it gathered for `pr` and `ci-run` waits (through `gh`), and a fact that could not be read keeps the row waiting. Why: the rule is called from four places, some with no network, and AC1 already says an unreadable fact keeps waiting. Alternatives: let the rule call `gh` itself (rejected: a pure function becomes a network client, and the view would stall); cache facts in a file (rejected: the criterion says no file is written).

Agent decision (2026-11-27, yolo): a `date` wait resolves by the reader's clock, in UTC, and an `operator` wait resolves only when the operator removes it from the task. Why: both are the simplest rules that need no stored state. Alternatives: a date in the machine's local zone (rejected: two machines would disagree for hours); resolve an operator wait from a route's removal (rejected: ties two fields together that mean different things).

AC4 is new: nothing checked that REFRESH records what a run found, which is the evidence the second decision asks
for. AC1 ran a file that does not exist (Node skips it silently) and now requires it; AC2's changelog half is the
fragment. All checks fail today. Points: 8: a schema field, four callers of the hand-out rule, a lint rule and
REFRESH's record. It needs `gh` for the `pr` and `ci-run` facts. Files this task creates:
tests/backlog-typed-waits.test.mjs and changelog.d/t-mw1rbo3dwzx6.md.

**The edge to T-MW1RBM0N7OXX** is an ordering edge, not a test prerequisite: this task's first criterion never
touches REFRESH's piles. It is kept because both tasks rewrite the BLOCKED branch of `piles` in
ops/backlog_refresh.mjs, and that task's own text says to land it first. The edge to T-MVZSK9Q8E0YG (DONE) stays
as history. Other writers of ops/backlog_refresh.mjs: BF-MWAO0YH8QP8H, BF-MWAO0YZMH4MC, BF-MWYBSBJVBYLC; of the
backlog schema: T-MW30UAPFFGWB, T-MWLNU11QVDX4. None is a prerequisite.

REFRESH sweeps stored status that should not need sweeping. A dependency wait is already computed at read (`ops/hand_out.mjs:41`, `state` in `map --json`), but a row is also marked BLOCKED, so the stored status goes stale when the dependency lands. Other waits sit in free text (T-MVG44YQFNNVZ waits for a CI run), so no machine can tell when they end.

Schema touch, built-in backlog only: an optional `waits_for` of typed waits (`pr`, `ci-run`, `task`, `date`, `operator`). Reads compute resolution with no write, no PR and no CI run: the row shows as ready when its waits resolve, and an unresolvable fact keeps it waiting (fail closed). `hand_out` is the one rule. Lint refuses a new BLOCKED whose only reason is its dependencies, and warns on existing rows. REFRESH's unblockable pile should then empty, leaving REFRESH a manual audit: it records what each run found so that retiring it can be decided on evidence. A project with its own backlog CLI or `commands.refresh` is unaffected.

Tests that prove it: tests/backlog-typed-waits.test.mjs: each wait kind resolved, unresolved and unreadable through `hand_out` and `map --json`; lint's refusal and warning; existing files with no `waits_for` unchanged.

Decisions from the brainstorm note that bear on this task:

- Operator decision (2026-11-04): Do not choose among automating REFRESH's piles. "The fact that its piling up says to me its not being run frequently enough, or maybe its not the right solution at all. The answer may well be that there is a better way to accomplish what REFRESH does." Examine git + PR as currently structured; "Speed vs reliability may not be mutually exclusive." Considered: both piles opt-in, unblock only, notify only.
- Operator decision (2026-11-04): Derive first, research the log. Dependency waits become computed, other waits become typed, REFRESH becomes a manual audit; a separate research task tests an off-branch event log against real needs (the drain loop, claims, closing after CI), with no migration until there is evidence. Considered: move lifecycle state off-branch now (large migration, a second source of truth, loses close-lands-with-work, and backlog PRs already land in about 3 minutes); keep the state and schedule REFRESH (rows waiting on free text still need judgement).


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Do not recreate retired subsystems to satisfy historical examples.


Agent decision (2026-12-03, yolo): Use kind and ref for each wait, with an optional repository for GitHub targets, and release on a merged PR or a successful completed run. Why: These are explicit positive results that a read-only gh call can verify. Alternatives: release on any closed PR (rejected: an abandoned PR would release work); release on any completed run (rejected: failed CI would release work).

Agent decision (2026-12-03, yolo): Append one JSON line per completed manual scan to orbit/refresh-audit.jsonl in the common Git directory. Why: All worktrees share the history and a run with no picks still leaves durable evidence. Alternatives: commit a report on each run (rejected: an empty audit would trigger a PR and CI); record menu previews too (rejected: polling would inflate the evidence of operator use).
