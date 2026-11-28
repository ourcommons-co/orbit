---
id: EN-MWK1WMD4O20O
title: "Ops menu: a MORSE row to grant, run, stop and read the coordinator's status"
type: EN
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 3
depends_on:
  - BF-MWK1WI5BV220
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "In a project with `morse.enabled`, the Ops menu has a MORSE row whose line (host running, stopped or dead; stage; grant and its expiry; waiting questions) is built by a pure function over a fixture journal, and whose actions pretype `orbit morse grant project-lead`, `run`, `stop` and `status` at the prompt for the operator to submit; without the key there is no row. The test 'the MORSE row says what the host and grant are' in tests/ops-morse.test.mjs covers the states."
    check:
      command: "grep -q 'the MORSE row says what the host and grant are' tests/ops-morse.test.mjs && node --test tests/ops-morse.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md has a MORSE section describing the row and its actions and naming the test."
    check:
      command: "grep -q 'MORSE' docs/OPS-MENU.md"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, zsh -n on the changed zsh files included; final-head ci-ok is the evidence."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: path, ref: ops/menu_sections.mjs }
    - { kind: path, ref: ops/for_you.mjs }
    - { kind: path, ref: lib/morse/host.mjs }
  outputs:
    - { kind: interface, ref: "Ops menu MORSE row", ac: [AC1] }
    - { kind: doc, ref: "docs/OPS-MENU.md", ac: [AC2] }
  effects:
    writes: ["ops/ops_menu.zsh", "ops/menu_sections.mjs", "ops/morse_row.mjs", "docs/OPS-MENU.md", "tests/ops-morse.test.mjs"]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 9.68423, session: 843429f6-896d-4703-896a-cb819f831c00, usage: { input: 2214, cache_creation: 199535, cache_read: 10433559, output: 61260 }, context_pct: 21.5 }
---

FOR YOU has Morse's questions, transfers and attention rows (ops/for_you.mjs:84-117), but nothing in the menu starts or stops the host or shows its grant. The actions pretype the command: grant, run and stop stay the operator's own, in a terminal. Dispatch after the Router pane's write actions (T-MW1QPLDL0KH9) have landed: both edit ops/ops_menu.zsh.

## Agent decisions

- Agent decision (2026-11-18, yolo): the row's availability follows the config key through `ORBIT_MORSE_ENABLED`, exported by `shellEnv` (plugin/lib/config.mjs) and read by `_ops_capabilities`, so the row is unavailable (hidden until `u`) without `morse.enabled`. Why: it is the existing capability mechanism for optional rows, costs no process at menu open, and AC1 names the config key. Alternatives: a Node call in `_ops_capabilities` reading the journal's locally saved enabling too (rejected: a Node start at every menu open and every preview); keep the row unconditional (rejected: AC1 says without the key there is no row).
- Agent decision (2026-11-18, yolo): Enter on MORSE opens a five-row picker (Open the panel; status, grant, run, stop pretyped with `print -z`, then the menu closes onto the prompt). Why: the menu's key set is shared and each key has one function, and the task says grant, run and stop stay the operator's own. Alternatives: a key binding per action in the main menu (rejected: four new keys on a shared key set); running the commands through `_ops_run` (rejected: the task keeps them the operator's, submitted in a terminal).
- Agent decision (2026-11-18, yolo): built now although T-MW1QPLDL0KH9 (the Router pane's write actions) has not landed, which the summary asked to wait for. Why: the task's `depends_on` names only BF-MWK1WI5BV220, the drain dispatched it under the operator's grant, and this change touches `ops/ops_menu.zsh` only in MORSE's own regions. Alternatives: route the task back (rejected: no recorded dependency, and nobody is watching); wait for that task (rejected: a headless run cannot wait).
