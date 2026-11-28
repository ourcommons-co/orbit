---
id: EN-MWK1WO8GA1P1
title: "Morse: the coordinate stage reads a custom backlog and launches through the project's dispatch"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - EN-MWK1WIG2P3TI
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In a fixture project with `backlog.cli` and an adapter (docs/ADAPTER.md), `orbit morse schedule --check` lists the eligible tasks the custom backlog reports (ready, dependencies done, not excluded, not operator-routed, no live run), and a launch goes through the same headless dispatch `orbit drain` uses there, under the project's drain cap as well as the grant's workers. The test 'schedule orders a custom backlog and launches through its dispatch' in tests/morse-schedule.test.mjs covers it, with a custom CLI that fails (nothing launched, the reason reported)."
    check:
      command: "grep -q 'schedule orders a custom backlog and launches through its dispatch' tests/morse-schedule.test.mjs && node --test tests/morse-schedule.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/MORSE.md's 'Launches' says what an adopter with a custom backlog needs for the coordinate stage, or that nothing extra is needed."
    check:
      command: "grep -q 'custom backlog' docs/MORSE.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/morse/schedule.mjs }
    - { kind: path, ref: ops/drain.mjs }
    - { kind: path, ref: plugin/lib/config.mjs }
    - { kind: doc, ref: "docs/ADAPTER.md" }
  outputs:
    - { kind: interface, ref: "orbit morse schedule", ac: [AC1] }
    - { kind: doc, ref: "docs/MORSE.md", ac: [AC2] }
  effects:
    writes: ["lib/morse/schedule.mjs", "ops/morse.mjs", "docs/MORSE.md", "tests/morse-schedule.test.mjs"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: high
  complexity: ordinary
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 3.199961, session: 3bd90673-edff-4949-b427-d256714ab833, usage: { input: 108, cache_creation: 149405, cache_read: 6040046, output: 39814 }, context_pct: 16.4 }
---

Unverified, so investigate first: `orbit morse schedule` and its backlog view may read only Orbit's built-in ledger, while an adopter can have its own backlog CLI, adapter and dispatch scripts. `orbit drain` already works in such a project, so compare how ops/drain.mjs lists and launches (it goes through the adapter) with lib/morse/schedule.mjs. If schedule already goes through the same path, write the test and the docs line and record that no code change was needed; the test still fails without the fixture path being exercised.

Finding (2026-11-18): a code change was needed. `orbit morse schedule` and the host read only the task files in
`backlog.dir` (`ledger(backlogOf())`), never ran a custom `backlog.cli`, ignored the adapter's `handOut` and the drain
cap. The launch already went through `orbit dispatch --headless` with the shared admission, as a drain's does.

Agent decision (2026-11-18, yolo): read a custom backlog by running its CLI (`list --json`, and `blockers --json` for dependencies it no longer lists), as the dispatch guard reads it. Why: a custom backlog need not keep Orbit task files, and a failing CLI must launch nothing and be reported. Alternatives: read the task files as `orbit drain` does (rejected: a custom store is invisible and a broken CLI goes unnoticed); use the CLI's `ledger --json` (rejected: optional in the contract, most CLIs answer USAGE)
Agent decision (2026-11-18, yolo): hold a custom row without `acceptance_criteria` as not ready, as `orbit drain` does. Why: Morse launches unattended, like a drain. Alternatives: launch it with a readiness-unknown warning as the BATCH pre-flight does (rejected: no operator watches a Morse launch); skip readiness for custom rows (rejected: diverges from the drain the criterion names)
Agent decision (2026-11-18, yolo): the ceiling is the grant's workers or the drain grant's `terms.atMost.workers` (2 when absent, as drain reads it), whichever is lower, only when the project records a drain grant, and the admission gets that ceiling. Why: the drain cap is the project's recorded limit on unattended runs. Alternatives: always cap at the drain default of 2 (rejected: a project with no drain grant has no drain cap); leave the cap to the admission alone (rejected: the plan would list launches the admission then refuses)
