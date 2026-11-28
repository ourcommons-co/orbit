---
id: RS-MWU26VSLVDHS
title: Live-qualify ordered tab placement, the Ops hold, a Dock badge and Orbit's icon on Ghostty 1.4
type: RS
status: TODO
owner: operator
stream: needs_operator
kind: docs
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-24
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: >-
      Review item: docs/research/ghostty-tabs-qualification.json records one operator-run session on a
      disposable Ghostty window (never the operator's own tabs): the Ghostty version, the macOS version and the
      commit; for a tab opened with `new tab in <window>` then `move_tab`, the index before and after, which tab
      was selected and whether the bar flickered; the same with another tab selected between the two calls;
      after a drag of Ops and after a drag of another tab into slot 1, which tab was selected, and whether
      `move_tab` on that selected tab put Ops back with focus unchanged. Each step has its exact stderr or the
      word observed. The substance is reviewed in the pull request, not proven by the check.
    check:
      command: "node -e \"const r=JSON.parse(require('fs').readFileSync('docs/research/ghostty-tabs-qualification.json','utf8')); for (const k of ['ghostty','macos','commit','placement','placement_race','hold_ops_dragged','hold_other_dragged']) if (!(k in r)) process.exit(1); if (String(r.ghostty).indexOf('1.4.') !== 0 || String(r.commit).length !== 40) process.exit(1)\""
      expected_exit: 0
  - id: AC2
    covers: docs-accurate
    text: >-
      Review item: the same record says, from a throwaway stay-open applet and from Ghostty itself: whether a
      stay-open osacompile applet shows a Dock badge it sets through NSDockTile, with "Badge application icon"
      on and off; what it does after sleep and after a resign; whether Ghostty's own bell badge shows with the
      shipped bell-features and clears on focus; and whether macos-icon = custom with assets/mark.icns changes
      the Dock icon, running and quit. The substance is reviewed in the pull request, not proven by the check.
    check:
      command: "node -e \"const r=JSON.parse(require('fs').readFileSync('docs/research/ghostty-tabs-qualification.json','utf8')); for (const k of ['applet_badge','bell_badge','custom_icon']) if (!(k in r)) process.exit(1)\""
      expected_exit: 0
  - id: AC3
    covers: docs-accurate
    text: >-
      Review item: docs/research/ghostty-fork-decision.md has a "## Live qualification" section that states each
      result from the record and changes any verdict the record contradicts; a test in tests/operator-
      docs.test.mjs pins the record's outcomes to that section. The substance is reviewed in the pull request,
      not proven by the check.
    check:
      command: "grep -q '^## Live qualification' docs/research/ghostty-fork-decision.md && grep -q 'ghostty-tabs-qualification' tests/operator-docs.test.mjs && node --test tests/operator-docs.test.mjs"
      expected_exit: 0
  - id: AC-SUITE
    covers: suite-green
    text: The final PR head passes the required ci-ok run; its run id, head SHA and result are in the PR body.
    check: { command: npm test, expected_exit: 0 }
route: { class: ops, detail: "access: the operator at the machine for the live Ghostty 1.4 run (Operator decision 2026-11-26). Swept by DO-MWXJLF7QVFTQ." }
spec:
  inputs:
    - { kind: path, ref: ops/agent-deck.applescript }
    - { kind: path, ref: ghostty/config.ghostty }
    - { kind: fixture, ref: docs/research/aristotle-inline-bar-qualification.json }
    - { kind: doc, ref: docs/research/ghostty-fork-decision.md }
  outputs:
    - { kind: fixture, ref: docs/research/ghostty-tabs-qualification.json, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/research/ghostty-fork-decision.md, ac: [AC3] }
  effects:
    writes: [docs/research/ghostty-tabs-qualification.json, docs/research/ghostty-tabs-live.applescript, docs/research/ghostty-fork-decision.md, tests/operator-docs.test.mjs]
  capabilities:
    required: [macos-only, node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1582)

Still wanted. The review changes no status, and leaves the owner, the stream, the route and every decision line as they are. A spec block was added.

Ghostty 1.4.0 is installed; no record exists and the fork-decision document has no live-qualification section.
Three tasks wait on this one (EN-MWU26VYHTANH, EN-MWU26WAT7PC8, EN-MWU26WTU66A8), and each edge is real: their
designs depend on what the record shows.

**What an agent writes first, with nobody at the machine:** the run script (it records the version and commit,
opens tabs, moves them, reads their order, pauses for each drag and keeps each step's error output), a throwaway
badge applet built in a temporary folder, the record's shape (modelled on the Aristotle qualification record) and a
named test. **The operator's step** is the run itself in a disposable window: dragging tabs, watching for flicker,
switching the Dock badge setting, sleeping and waking the machine, and relaunching with the custom icon set.
Afterwards an agent writes the section and applies the fallback if the record shows flicker or a wrong tab moved.

A caution on AC1 and AC2: they checked only that the record's keys exist, so a skeleton written beforehand would
pass them. AC1 now also requires a Ghostty 1.4 version and a full commit id. Whether each step says it was
observed, or carries its error output, is reviewed in the pull request. All three checks fail today. The record and
the run script are created by this task.

Selected by NF-MWU197UTO06S; the evidence and the reasons are in docs/research/ghostty-fork-decision.md ("Tab groups and colour", "Feature by route").

Needs a person at the machine, as T-MWM592452M7Z does: an agent writes the run scripts, the record's shape and the test;
the operator runs the scripts in a disposable window, and the record holds what that run printed, never a guess. The
applet is a throwaway in a temporary folder; nothing is installed and no shipped config changes.

Source reading of Ghostty 1.4.0 says `move_tab` moves the window's selected tab, whatever terminal it is sent to, so a
hold that never moves focus can act only when the tab to move is the selected one. That, and whether a badge shows, is
what no fixture can settle.

Operator decision (2026-11-26): approved as is, on unblock: it stays TODO and the prerequisite of EN-MWU26VYHTANH, EN-MWU26WAT7PC8 and EN-MWU26WTU66A8, with the operator at the machine for the run.

Sweep (2026-11-27, DO-MWXJLF7QVFTQ): operator, routed ops so an unattended grant does not launch it. Evidence: Operator decision (2026-11-26) above keeps it TODO with the operator at the machine for the run; the run needs a live Ghostty 1.4 window, which no headless worker has.
