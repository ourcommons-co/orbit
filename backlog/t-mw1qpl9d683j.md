---
id: T-MW1QPL9D683J
title: "Router: ROUTER row and pane in the Ops menu, read-only"
kind: ops-view
tags: [ui]
status: TODO
owner: agent
stream: implement
points: 5
depends_on: [T-MW1M6DF4ALAQ, T-MW1QPL50NFJN]
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-t-mw1m6df4alaq.md", session: 88a0d8bc-70fd-4a1e-bbe5-2e1c22e8d21a }
acceptance_criteria:
  - id: AC1
    covers: view-test
    text: "A ROUTER row sits in the CONFIG section beside YOLO, always visible, with the label `ROUTER · Off|Watching|On|On · failing` then a count of `pass` and `excepted` apart (`checks 1 of 4 (codex)`, `checks 1 pass + 3 excepted`), built by a pure function in ops/router_view.mjs over the report JSON, which embeds the gate view and the mode; with no report it reads `ROUTER · Off · no data`."
    check: { command: "grep -q 'the ROUTER row reads state then checks, pass and excepted apart' tests/ops-router.test.mjs && node --test tests/ops-router.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: view-test
    text: "The pane is the locked mock from the seedling note: a header with state and `updated N s ago`; a Mode line (mode, checks per surface, next expiry or the next unmet check and its owner where set); a Models table (model, status: default|granted|proven|expired|unproven|off, with ● or ○ or —, 7-day share, first-pass, rework, cost/task) sorted by share; a Launches block (7-day counts by outcome, applied/mismatch, the TOKENS quota row); a Problems line (count and newest, or `none`); the key line `d off/on  p problems  g checks  j raw report  ? terms`. Every missing value renders `—` or `no data`, never 0; `held` and `refused` are outcomes, not problems. Rendered by pure functions over fixture report, gate and config rows, ANSI stripped in tests, at 100 and 80 columns."
    check: { command: "grep -q 'the ROUTER pane renders the locked mock' tests/ops-router.test.mjs && node --test tests/ops-router.test.mjs", expected_exit: 0 }
  - id: AC3
    covers: view-test
    text: "`g` opens a checks page (each of G1–G7 as `Check N <plain name>`, per surface, showing `excepted` apart from `pass`, with evidence ref, expiry, and the owner from `router.checkOwners` where set), `p` a problems list newest first, `j` prints the raw report path, `?` a glossary (fixed/shadow/automatic, default, proven, granted, check, excepted, held, refused, workerHome, this machine only). In this task `d` is shown but prints `not yet: T-MW1QPLDL0KH9` and writes nothing. The view writes nothing to the repository: a digest of the fixture tree before and after is unchanged."
    check: { command: "grep -q 'the ROUTER pages write nothing and d says not yet' tests/ops-router.test.mjs && node --test tests/ops-router.test.mjs", expected_exit: 0 }
  - id: AC4
    covers: view-test
    text: "No added latency, polling or token spend: a background watch tests the source files' mtimes with no process, runs `orbit router report --json` only when one moved or every 10 minutes, and rewrites `router.row` and `router.pane` in the Ops cache only when their text changes; a cursor move runs no node; tests/ops-latency.test.mjs stays green."
    check: { command: "grep -q 'the router watch rewrites the cache only when its text changes' tests/ops-router.test.mjs && node --test tests/ops-router.test.mjs tests/ops-latency.test.mjs", expected_exit: 0 }
  - id: AC5
    text: "The zsh wiring is pinned twice: source-level assertions on the ROUTER case in ops/ops_menu.zsh and the row in ops/ops_view.sh that always run, and the real functions against a throwaway checkout behind `{ skip: NO_ZSH }`; `zsh -n` passes on every changed zsh file."
    check: { command: "grep -q '__router__' ops/menu_sections.mjs && grep -q '__router__' ops/ops_view.sh && zsh -n ops/ops_menu.zsh", expected_exit: 0 }
  - id: AC6
    text: "UI design evidence: the pull request body carries the record from docs/UI-DESIGN.md ('UI evidence, in every flow') with `Design:` naming the Claude Design artifact, revision and export sha256 selected through `orbit ui-design handoff select`, and `handoff check` reports `selected` before and after implementation; the rendered pane is compared with the selected export at 100 and 80 columns and each mismatch is listed with its fix."
    check: { command: "test -f design/handoffs/T-MW1QPL9D683J/HANDOFF.md && node ops/ui_design.mjs handoff check --task T-MW1QPL9D683J --json | grep -q '\"state\":\"selected\"'", expected_exit: 0 }
  - id: AC7
    covers: docs-updated
    text: "docs/OPS-MENU.md has a ROUTER section (row, pane blocks, keys, the empty and unknown renderings, the cost rule) and its 'Behaviour the tests pin' list names tests/ops-router.test.mjs; docs/ROUTER.md's 'Using the Router' points to the pane."
    check: { command: "grep -qE '^#{2,4} ROUTER' docs/OPS-MENU.md && grep -q 'ops-router.test.mjs' docs/OPS-MENU.md", expected_exit: 0 }
  - id: AC8
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: interface, ref: "orbit router report --json (lib/router/report.mjs)" }
    - { kind: doc, ref: docs/plans/router-ops-pane.md }
    - { kind: path, ref: lib/router/gates.mjs }
    - { kind: path, ref: ops/menu_sections.mjs }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: ops/ops_view.sh }
  outputs:
    - { kind: path, ref: ops/router_view.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/ops-router.test.mjs, ac: [AC1, AC2, AC3, AC4] }
    - { kind: path, ref: ops/ops_menu.zsh, ac: [AC5] }
    - { kind: path, ref: design/handoffs/T-MW1QPL9D683J/HANDOFF.md, ac: [AC6] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC7] }
  effects:
    writes: [ops/router_view.mjs, ops/menu_sections.mjs, ops/ops_view.sh, ops/ops_menu.zsh, plugin/lib/config.mjs, tests/ops-router.test.mjs, tests/ops-menu-sections.test.mjs, tests/config.test.mjs, "tests/fixtures/review-coverage-extra/*.json", "design/handoffs/T-MW1QPL9D683J/**", docs/OPS-MENU.md, docs/ROUTER.md, docs/CONFIG.md, changelog.d/t-mw1qpl9d683j.md]
    changes: [ops-view, config-schema]
  capabilities:
    required: [node-tests, shell-zsh, browser]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1584)

Still wanted; nothing is done. A spec block was added and six checks tightened: one passed with nothing done and
one would have passed on a placeholder.

Neither the view module nor its test file exists. Its inputs do: the gate view, and `orbit router report --json`,
whose report embeds the mode, the gates and the models. `router.checkOwners` exists nowhere in code; the plan
gives it to this task, validated in plugin/lib/config.mjs.

**It needs an attended Claude session with a browser, and that is still so.** The step is AC6: the design is
selected in Claude Design, which only an interactive session can run, and the export comes from the artifact in a
desktop browser before `orbit ui-design handoff select`. The operator decided on 2026-11-04 that this task runs
attended (the text below, and docs/plans/router-ops-pane.md). Everything else here, the pure view, the zsh wiring,
the watch and the docs, needs nobody. The spec names the `browser` capability for that reason; an unattended
worker should not take it. T-MW1QPLDL0KH9 waits on this task, and names the same view module and test file.

One precedent the operator may weigh: another task's handoff records "a local terminal specification, not a
Claude Design artifact", and the tool accepts any export file. Waiving Claude Design here would make this task
unattended. That is their decision; nothing here assumes it.

**The checks.**

- AC1 to AC3 shared one command, which any one passing test satisfied. Each now names its own test: 'the ROUTER
  row reads state then checks, pass and excepted apart', 'the ROUTER pane renders the locked mock', and 'the
  ROUTER pages write nothing and d says not yet'.
- AC4 passed today: with the new test file missing, the runner skipped it and ran the latency file alone. It now
  requires the test 'the router watch rewrites the cache only when its text changes'.
- AC6 called a bare `orbit`, which is the installed copy, and passed once a handoff was merely started. It now
  runs the repository's own tool and requires the state "selected".
- AC7's grep for "ROUTER" in docs/OPS-MENU.md already passed, on a link. It now requires a ROUTER heading.

All seven fail today. `ops/router_view.mjs` falls under a pattern on the Router's high severity list, and
plugin/lib/config.mjs is on the medium one: `consequence: high`. A new test file needs its entry in the coverage map (tests/fixtures/review-coverage-extra/).

The Router is reachable only through `orbit router` commands. The operator wants one glance in Ops to answer "is it
on, and is it working?", then which models it can pick from and how each is doing. This task is the read-only pane;
its writes are T-MW1QPLDL0KH9. It reads the report from T-MW1QPL50NFJN and the gate view (`orbit router gate show
--json`, lib/router/gates.mjs `gateView`) and the project's `router.*` config; it computes nothing itself.

The design is locked in the seedling note's "Pane mock (locked)" section (~/orbit-dev-ideas/2026-11-04-t-mw1m6df4alaq.md)
and carried into docs/plans/router-ops-pane.md ('Pane design') by T-MW1M6DF4ALAQ. Reproduced:

```text
ROUTER   ● On                                                              updated 12 s ago

Mode        automatic                       all 4 checks pass · next expiry 10 Jan 2027 (Check 2)

Models      model                    status      7d share   first-pass   rework   cost/task
            Claude Opus 5.5 (1M)     proven  ●     52%         91%         9%      $4.10
            GPT-6.1 Sol              proven  ●     31%         88%        12%      $2.30
            Claude Fable 5.1 (1M)    proven  ●     12%         94%         6%      $6.80
            GPT-6 Astra              proven  ○      5%         71%        29%      $1.90
            Beam 1.0 via Mirror      off     —       —           —          —         —
            Beam 1.0 via Codex       unproven —      —           —          —         —

Launches    7d  42   routed 30 · kept default 8 · held 3 · refused 1
            applied 29 · mismatch 1                      Claude 62% · Codex 90% · Mirror —  quota

Problems    1   13:40  headless  T-…  decision file unreadable

d off/on   p problems   g checks   j raw report   ? terms
```

Today's rendering is the same layout with `○ Off`, `Mode fixed · checks 1 of 4 · next: Check 2 → T-MW1GHX9PVIFT`,
every non-default model `unproven —`, `Launches 7d 42 all default`, `Problems none`. Shadow is `◐ Watching` with one
extra Launches line `Router would differ 9 of 38`. `On · failing` appears when problems in the last 24 h exceed the
threshold the plan sets. Gate plain names come from docs/plans/model-routing.md:168-174 (Check 1 the plumbing works,
Check 2 the judge can tell good from bad, Check 3 trials were watched and accepted, Check 4 it actually helped on
real work, G5–G7 likewise). Status: proven = a current qualification record; ● eligible now; ○ eligible but quota
exhausted or held; off = operator exclusion (T-MW1QPLDL0KH9); unproven = `registered-only` (lib/router/eligibility.mjs).

Decisions from the seedling note, verbatim:

Operator decision (2026-11-04): the end state is the Router enabled essentially permanently; the pane's status
indicator exists to say if and when it is failing, not to act as a toggle.

Operator decision (2026-11-04): the locked design is the future-state pane (the Router working), with today's state
as its empty rendering; terse rows with plain labels, no sentences; the models table is the centre and holds the
diagnostics (7-day share, first-pass, rework, cost per task); checks, quota detail and a glossary sit behind keys.

Operator decision (2026-11-04): the spec (docs/plans/router-ops-pane.md) is handed to Claude Design for the design
assets, which come back to the task agent for implementation. The pane task is tagged `ui`, follows the handoff
record (`orbit ui-design handoff init|select|check`, docs/UI-DESIGN.md:95-110), and runs in an attended Claude
session since Claude Design has no API or Codex surface (docs/UI-DESIGN.md:58-61). The export is a visual target the
monospace pane adapts (ANSI, fixed width), compared at the agreed terminal widths.

Operator decision (2026-11-04): mint five tasks ... Placement CONFIG beside YOLO.

How this task runs: an attended Claude session (not Codex, not headless). It runs `orbit ui-design handoff init --task
T-MW1QPL9D683J --input note:<the seedling note> --input spec:docs/plans/router-ops-pane.md --input map:AAEG-16-THREE_UX_SURFACES`,
makes the alternatives in `/design` in its tab for the states the note's "Design handoff" section lists (Off, Watching,
On, On · failing; no-data, partial, full; the g, p, ? pages; the y/N confirmations), exports into
`design/handoffs/T-MW1QPL9D683J/`, selects the target, then implements from it with the existing TOKENS and EINSTEIN
pane idiom (docs/OPS-MENU.md:1765-1804, :2002-2024), running `handoff check` before and after. Refero research is
recorded if the session is signed in, else `Refero: skipped: terminal UI`.

Constraints: the Ops menu sections are `[id, LABEL, [keys]]` tuples in ops/menu_sections.mjs:9-14 and the footer
hard-codes `1-4 section` (:100), so the row joins CONFIG rather than opening a section; previews dispatch by key in
`_ops_preview` (ops/ops_menu.zsh:97, :180-183); Enter is the case at ops/ops_menu.zsh:1262; a row that never hides
follows EINSTEIN (ops/ops_view.sh:220). The 25 ms handler budget and the no-node-on-cursor-move rule are
docs/OPS-MENU.md:219, :2437-2439 (PHD341D3D934BBCCAB3C99-S1-OPS_PANE_NO_OVERHEAD,
PHBEDA898740F6028C809D-S1-PANE_REBUILDS_MUST_NOT_REFETCH). The row key `__router__` and the module name
ops/router_view.mjs are **proposed**.

Tests that prove it: pure functions over fixture report/gate/config rows (row label per state, each pane block, the
empty and unknown renderings, both widths), ANSI stripped; the zsh wiring pinned twice (source assertions plus the
real functions behind `{ skip: NO_ZSH }`, as tests/ops-backlog.test.mjs and tests/ops-ui.test.mjs do); "view writes
nothing" by digesting the fixture tree; the watch rewriting the cache only on changed output; tests/ops-latency.test.mjs.

Amendment (2026-11-05): [docs/plans/router-ops-pane.md](../docs/plans/router-ops-pane.md) ('Pane design') is the spec for this task, and the acceptance
criteria above now carry its changes. It reproduces the locked mock, adds the rendering after the Router baseline's 2026-11-05 amendment, and lists
what the code corrects in the mock: seven roster rows; `applied` is `confirmed`; `next: Check 2 → T-MW1GHX9PVIFT` is stale (that task is `DONE`) and
Orbit names no project, so a check's owner comes from `router.checkOwners` in the project's config; the count is per surface; `Problems` says `no data`
without a log. The plan fixes the failing rule and each **proposed** name above, holds nine given-when-then examples for the view tests, and records the
Refero references. The gate plain names above cite a line range that has moved: use the plan's checks page.
