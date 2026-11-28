---
id: T-MW1QPLDL0KH9
title: "Router: pane writes: model off/on and check record/withdraw behind y/N"
kind: feature
tags: [ui]
status: TODO
owner: agent
stream: implement
points: 3
depends_on: [T-MW1M6DF4ALAQ, T-MW1QPL9D683J, EN-MW2S3GG0CVO0]
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-t-mw1m6df4alaq.md", session: 88a0d8bc-70fd-4a1e-bbe5-2e1c22e8d21a }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "A per-machine exclusion store `.orbit/router/excluded.json` (same modes and self-ignore as the gate store) lists `{harness, model, by: operator, at}` entries; `eligibility` (lib/router/eligibility.mjs) excludes a listed configuration with reason code `excluded-by-operator`, and `orbit router request` reports the store in `sources` like the other STORES: a missing file is `none-recorded`, and a malformed one is `unknown` and excludes every candidate with `exclusions-unknown`. `orbit router exclude <harness>/<model>` and `orbit router include <harness>/<model>` write it and refuse inside an agent session, as `gate record` does."
    check: { command: "test -f tests/router-exclusions.test.mjs && grep -q 'excluded-by-operator' tests/router-eligibility.test.mjs && node --test tests/router-eligibility.test.mjs tests/router-exclusions.test.mjs", expected_exit: 0 }
  - id: AC2
    covers: behaviour-test
    text: "In the ROUTER pane, `d` on a model row asks `Switch <model> off? [y/N]` (or `on?` for an excluded one) with `read -q` as YOLO does (ops/ops_menu.zsh:751-752), runs the exclude/include command on y, and the row reads `off` or its eligibility status on the next rebuild; n or any other key changes nothing. The pane never writes `router.mode`."
    check: { command: "grep -q 'd on a model row asks before switching it off or on' tests/ops-router.test.mjs && node --test tests/ops-router.test.mjs", expected_exit: 0 }
  - id: AC3
    covers: behaviour-test
    text: "On the `g` checks page, `r` on a check row offers `Record Check N pass? [y/N]` with the evidence reference pre-filled from the owning task (editable) and an expiry prompt, and `w` offers `Withdraw Check N? [y/N]`; y runs `orbit router gate record <G> pass|fail --evidence <ref> --expires <date> --surface <s>` and the page shows the new record; `x` on G2, G3 or G4 offers `Except Check N on <surface> until <date>? [y/N]` and runs `orbit router gate except` (S11), and G1 and G5-G7 do not offer it; the agent-session refusal still holds, so the keys print `operator only` inside an agent session."
    check: { command: "grep -q 'r and w on a check row ask before recording or withdrawing' tests/ops-router.test.mjs && node --test tests/ops-router.test.mjs tests/router-gates.test.mjs", expected_exit: 0 }
  - id: AC4
    covers: docs-updated
    text: "docs/OPS-MENU.md's ROUTER section documents `d`, `r` and `w` with their confirmations and what each writes; docs/ROUTER.md ('Operator modes', 'The route input') documents `excluded.json`, `orbit router exclude|include`, the reason code, and that a gate may be recorded from the pane."
    check: { command: "grep -q 'excluded-by-operator' docs/ROUTER.md && grep -q 'orbit router exclude' docs/ROUTER.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/router_view.mjs, from: T-MW1QPL9D683J }
    - { kind: doc, ref: docs/plans/router-ops-pane.md, from: T-MW1M6DF4ALAQ }
    - { kind: interface, ref: "orbit router gate except", from: EN-MW2S3GG0CVO0 }
    - { kind: path, ref: lib/router/eligibility.mjs }
    - { kind: path, ref: lib/router/request.mjs }
    - { kind: path, ref: ops/router.mjs }
  outputs:
    - { kind: path, ref: .orbit/router/excluded.json, ac: [AC1] }
    - { kind: interface, ref: "orbit router exclude|include", ac: [AC1] }
    - { kind: interface, ref: "ROUTER pane d key", ac: [AC2] }
    - { kind: interface, ref: "ROUTER checks page r, w and x keys", ac: [AC3] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC4] }
    - { kind: doc, ref: docs/ROUTER.md, ac: [AC4] }
  effects:
    writes: [lib/router/exclusions.mjs, lib/router/eligibility.mjs, lib/router/request.mjs, lib/router/gates.mjs, lib/router/report.mjs, ops/router.mjs, ops/router_view.mjs, ops/ops_menu.zsh, ops/ops_view.sh, lib/operator-help.mjs, docs/OPS-MENU.md, docs/ROUTER.md, changelog.d/t-mw1qpldl0kh9.md, tests/router-exclusions.test.mjs, tests/router-eligibility.test.mjs, tests/router-request.test.mjs, tests/router-report.test.mjs, tests/router-gates.test.mjs, tests/ops-router.test.mjs]
    changes: [ops-view, cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1584)

The spec block was complete. Three checks and one field changed.

- AC1 and AC3 passed today with nothing done: each names a test file that does not exist yet, and the test runner
  skips a missing file and passes on the other. AC1 now requires the new file and the reason code in the
  eligibility tests; AC3 requires the test 'r and w on a check row ask before recording or withdrawing'.
- AC2 failed today only because tests/ops-router.test.mjs does not exist. T-MW1QPL9D683J creates that file, and
  from then on AC2 would have passed with none of this task's work done. It now requires the test 'd on a model
  row asks before switching it off or on'.
- The tier hint said standard beside a high consequence (it writes under lib/router/); it is now frontier.

All four non-suite checks fail today. It still waits on T-MW1QPL9D683J, which needs an attended session; the two
tasks name the same view module and test file.

The read-only ROUTER pane (T-MW1QPL9D683J) shows which models the Router could pick from, but the operator cannot act
on it: there is no way to take a model off the Router for this machine, and recording a check means leaving Ops for a
terminal. Today eligibility is computed from evidence records only (lib/router/eligibility.mjs:118-150): a
qualification admits, nothing excludes. "Enable" remains a qualification record that only a gate trial writes
(T-MW1GHX9PVIFT, T-MW1EB25ZHDKA): this task adds the operator's **off** switch and the pane path to the existing
gate-record command; it cannot and must not turn an unproven model on.

Decisions from the seedling note (~/orbit-dev-ideas/2026-11-04-t-mw1m6df4alaq.md), verbatim:

Operator decision (2026-11-04): the pane's first job, in priority order: ... (3) show which models are currently
available to be routed to, with enable/disable one by one ...

Operator decision (2026-11-04): checks (gates) may be recorded and withdrawn from the pane, behind `[y/N]`. The `g`
page offers `record pass` with the evidence reference pre-filled from the owning task, and `withdraw`. The existing
agent-session refusal (ops/router.mjs:193-194) still applies: the pane runs in the operator's Ops tab, so the write
reaches the same `orbit router gate record` path.

Agent decision (2026-11-04, yolo): the pane offers no mode switch, and a non-main source may only lower the mode, never raise it; raising always takes a merged pull request (the launch-site half is T-MW1QPLHR3EW7). Alternatives: main checkout's mode only (rejected: removes the way to trial `shadow` on a branch before merge, AGENTS.md step 3); a pane key that commits the mode and opens a PR (rejected: a git write path in Ops for a switch the operator never intends to flip).

Standing decision (2026-10-21, carried from NF-MVHOH10JWQDR via the 2026-11-01 note): a model joins the roster through
an evaluation gate; this task adds no flag that bypasses it.

The exclusion store is per machine like every store under `.orbit/router/` (docs/ROUTER.md:272; lib/router/gates.mjs:40);
the pane's `?` glossary says "this machine only". `excluded.json`, the `exclude|include` verbs and the reason code are
**proposed** names; docs/plans/router-ops-pane.md fixes them before dispatch. A gate pass recorded from the pane is
still the operator's statement (docs/plans/model-routing.md:176); the pre-filled evidence reference is the owning
task's id and its PR, so the record names where the evidence lives rather than asserting the operator reviewed code
(docs/research/router-d5-protocol.md).

Tests that prove it: the store module over hand-built entries and a torn file; `eligibility` with an excluded
configuration (reason code present, nothing else changes); the exclude/include commands as child processes on a fixture
main checkout with a temporary HOME, inside and outside an agent session; the zsh key handlers pinned at source level
and behind `{ skip: NO_ZSH }` with a scripted `read -q` answer of y and of n, asserting the command ran or did not;
the gate record path through the real `orbit router gate record` on the fixture store.

Amendment (2026-11-05): [docs/plans/router-ops-pane.md](../docs/plans/router-ops-pane.md) ('Pages and keys') fixes the keys, prompts and names. Two sentences above are
superseded by the Router baseline's 2026-11-05 amendment. "Enable remains a qualification record that only a gate trial writes": the operator's grant (`orbit router grant
qualification`, S10) writes it too, from the terminal; this task adds no pane key for grants, a deferred item in the plan. And since G2-G4 can now only be covered by exception,
the checks page gains `x`, which is why this task now depends on S11 (EN-MW2S3GG0CVO0). Pre-filled references come from `router.checkOwners` (T-MW1QPL9D683J), and a
blank one is refused as `gateRecord` does.

## Reconciliation, 2026-11-17

The report already reads `excluded.json` (lib/router/report.mjs:132); nothing writes it yet. [EN-MWK1WMD4O20O](en-mwk1wmd4o20o.md) (the Ops MORSE row) also edits ops/ops_menu.zsh and is dispatched after this lands.
