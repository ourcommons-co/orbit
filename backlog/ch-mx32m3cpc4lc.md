---
id: CH-MX32M3CPC4LC
title: "Reconcile post-clean-slate backlog ghosts: close already-landed tasks, retired-subsystem tasks, finished initiatives, and stale spec inputs"
type: CH
status: TODO
owner: operator
stream: needs_operator
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-30
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: Confirmed already-landed tasks (EN-MWZ1J45QQ7BE, NF-MWAMERLQGTM2, EN-MWZ1J3Z06Q71, EN-MWYU6DZ9IKXZ, T-MWXIVW7VC0S2) and all-done initiatives (EN-MWSO8TNH9C2U, EN-MWSZHBCBGL0T) are closed DONE with outcomes recorded, and superseded/approved WONTFIX tasks (CH-MW3VR7PCL575, BF-MWY9OKYAUTU5, BF-MWEN52QGNT8O) are closed WONTFIX.
    check:
      command: "grep -q '^status: DONE' backlog/en-mwz1j45qq7be.md && grep -q '^status: DONE' backlog/nf-mwamerlqgtm2.md && grep -q '^status: DONE' backlog/en-mwz1j3z06q71.md && grep -q '^status: DONE' backlog/en-mwyu6dz9ikxz.md && grep -q '^status: DONE' backlog/t-mwxivw7vc0s2.md && grep -q '^status: DONE' backlog/en-mwso8tnh9c2u.md && grep -q '^status: DONE' backlog/en-mwszhbcbgl0t.md && grep -q '^status: WONTFIX' backlog/ch-mw3vr7pcl575.md && grep -q '^status: WONTFIX' backlog/bf-mwy9okyautu5.md && grep -q '^status: WONTFIX' backlog/bf-mwen52qgnt8o.md"
      expected_exit: 0
      timeout_s: 60
  - id: AC2
    done: true
    covers: docs-accurate
    text: Every remaining TODO task among the 13 post-clean-slate stale-input tasks has all declared path/doc/fixture spec.inputs existing on HEAD (or is closed WONTFIX if its premise belonged to a retired subsystem), and `node ops/backlog_cli.mjs lint` passes.
    check:
      command: node ops/backlog_cli.mjs lint && node -e 'import fs from "node:fs"; import { backlogOf, ledger } from "./ops/backlog_cli.mjs"; const l = ledger(backlogOf()); const ids = new Set(["EN-MWX9MM5R4XFD","EN-MW1E5UMS3FSL","EN-MW1GTT08VOEV","T-MVTP1SFJ014Q","T-MW01MN0WF7C3","T-MW1RBO3DWZX6","T-MWM6DSM1GN7T","BF-MWY97XUVF8WX","BF-MWUB8O0GFVBJ","BF-MWM0NUGTONU5","DO-MW1D2UR0XMZP","NF-MVX7Z7BN2APZ","T-MW2WDMVWCOUE"]); const bad = l.rows.filter(r => ids.has(r.id) && r.status === "TODO").filter(r => (r.spec?.inputs ?? []).some(i => ["path","doc","fixture"].includes(i.kind) && !i.from && !i.ref.includes("*") && !fs.existsSync(i.ref))); if (bad.length) { console.error(bad.map(r => r.id)); process.exit(1); }'
      expected_exit: 0
      timeout_s: 60
  - id: AC3
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
kind: docs
spec:
  inputs:
    - kind: path
      ref: ops/backlog_cli.mjs
    - kind: doc
      ref: docs/research/backlog-spec-review.md
  outputs:
    - kind: path
      ref: backlog/en-mwz1j45qq7be.md
      ac:
        - AC1
    - kind: path
      ref: backlog/en-mwso8tnh9c2u.md
      ac:
        - AC1
    - kind: path
      ref: backlog/en-mwx9mm5r4xfd.md
      ac:
        - AC2
  effects:
    writes:
      - backlog/en-mwz1j45qq7be.md
      - backlog/nf-mwamerlqgtm2.md
      - backlog/en-mwz1j3z06q71.md
      - backlog/en-mwyu6dz9ikxz.md
      - backlog/t-mwxivw7vc0s2.md
      - backlog/en-mwybqfjrri8x.md
      - backlog/en-mwso8tnh9c2u.md
      - backlog/en-mwszhbcbgl0t.md
      - backlog/ch-mw3vr7pcl575.md
      - backlog/bf-mwy9okyautu5.md
      - backlog/bf-mwen52qgnt8o.md
      - backlog/en-mwx9mm5r4xfd.md
      - backlog/en-mw1e5ums3fsl.md
      - backlog/en-mw1gtt08voev.md
      - backlog/t-mvtp1sfj014q.md
      - backlog/t-mw01mn0wf7c3.md
      - backlog/t-mw1rbo3dwzx6.md
      - backlog/t-mwm6dsm1gn7t.md
      - backlog/bf-mwy97xuvf8wx.md
      - backlog/bf-mwub8o0gfvbj.md
      - backlog/bf-mwm0nugtonu5.md
      - backlog/do-mw1d2ur0xmzp.md
      - backlog/nf-mvx7z7bn2apz.md
      - backlog/t-mw2wdmvwcoue.md
    changes: []
  capabilities:
    required:
      - node-tests
    tier_hint: standard
  consequence: low
  complexity: ordinary
route: { class: product, detail: "premise: AC1 requires DONE for EN-MWZ1J3Z06Q71 whose pinned-only criterion contradicts current routing, and EN-MWYU6DZ9IKXZ whose required native receipt remains mismatch; retain both TODO and reconcile their closure requirements." }
---

Stage 0 backlog hygiene pass following the 2026-11-29/30 clean-slate architecture changes (retirement of Morse, Project-Map/Design-Map, PROGRAM, Memory Inbox, and self-hosted macOS runners) plus features already landed on main.

## Scope

1. **Verify and close already-landed tasks as DONE** (run each task's non-suite criteria checks first to confirm every criterion holds on HEAD; if any criterion is still open on EN-MWYBQFJRRI8X, leave it TODO with a brief note):
   - EN-MWZ1J45QQ7BE (pinned Gemini drain + paid-bound)
   - NF-MWAMERLQGTM2 (--provider auto headless dispatch & drain)
   - EN-MWZ1J3Z06Q71 (Gemini 4 Neon xhigh profile)
   - EN-MWYU6DZ9IKXZ (background Claude task session as Router parent)
   - T-MWXIVW7VC0S2 (resume Gemini conversation in interactive agy tab)
   - EN-MWYBQFJRRI8X (check remaining criteria; close if met)
2. **Close finished initiatives as DONE** (write each Outcome table referencing landed PRs, then run backlog_cli.mjs done):
   - EN-MWSO8TNH9C2U (13/13 members DONE)
   - EN-MWSZHBCBGL0T (25/25 members DONE)
3. **Close superseded / retired-subsystem tasks as WONTFIX**:
   - CH-MW3VR7PCL575 (chain/program.mjs and ops/program_watch.mjs already removed)
   - BF-MWY9OKYAUTU5 (tests/program-dry-launch.test.mjs already removed)
   - BF-MWEN52QGNT8O (Operator decision 2026-11-30: close as WONTFIX; never triggered across 13 Codex drain runs, reopen if it recurs)
4. **Fix stale retired-subsystem spec.inputs / spec.effects.writes on open Wave 2 tasks** (remove deleted paths such as ops/morse.mjs, lib/morse/*, ops/design_map_*, lib/design-map-*, tests/program-*, tests/morse-*, ops/morse_home.mjs, tests/jev-retrieval.test.mjs, or close WONTFIX if the task's entire premise belonged to a retired subsystem):
   - EN-MWX9MM5R4XFD, EN-MW1E5UMS3FSL, EN-MW1GTT08VOEV, T-MVTP1SFJ014Q, T-MW01MN0WF7C3, T-MW1RBO3DWZX6, T-MWM6DSM1GN7T, BF-MWY97XUVF8WX, BF-MWUB8O0GFVBJ, BF-MWM0NUGTONU5, DO-MW1D2UR0XMZP, NF-MVX7Z7BN2APZ, T-MW2WDMVWCOUE.

Do not touch any Wave 1 member tasks.


## Agent decisions

Agent decision (2026-11-30, yolo): retain surviving Wave 2 work with retired inputs, write targets and acceptance clauses removed; close the Jev-only routing task WONTFIX. Why: active Einstein, Seedling, backlog, UI and identity work survives the clean slate, while the entire Jev runtime and test tree is removed. Alternatives: close every mixed-scope task (rejected: discards active work); remove only spec inputs (rejected: leaves impossible retired checks and write targets).

## Verification exception

EN-MWYU6DZ9IKXZ cannot close as requested: its AC3 heading check passes, but the recorded native child receipt is mismatch and the existing prerequisite T-MWZ0GD8QMW4F remains TODO. The task already explicitly requires accepted native and managed receipts and records a decision to leave AC3 open. AC1 of this reconciliation therefore remains unmet; the remaining hygiene can land independently. This is a premise exception, not permission to weaken the original criterion. Historical initiative PR/run numbers are preserved with their source-release provenance; old Actions runs cannot be queried in the new repository (HTTP 404).

EN-MWZ1J3Z06Q71 also cannot close under its original criteria: AC1's pinned-only test name is absent, and current PREFERENCES.complex/consequential explicitly include neon-xhigh. The task's old no-automatic-selection requirement contradicts the implemented routing policy. Its failed check and the current policy are recorded in that task; no policy or acceptance claim is rewritten to manufacture DONE.

## Local results

Verified closures: EN-MWZ1J45QQ7BE, NF-MWAMERLQGTM2 and T-MWXIVW7VC0S2 pass every non-suite criterion command; EN-MWSO8TNH9C2U and EN-MWSZHBCBGL0T pass their member/outcome, drain-view and version-tag checks. The three approved retired/superseded tasks and the Jev-only T-MVTP1SFJ014Q are WONTFIX. The other twelve Wave 2 tasks retain active scope with retired targets removed. Wave 1 members are untouched. AC2 passes; AC1 remains unmet for the two premise conflicts above, so this task remains TODO and routed. AC3 and all local suite-green marks stay unset pending final-head ci-ok evidence in the pull request body.
