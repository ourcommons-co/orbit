---
id: T-MWM6DSM1GN7T
title: "OSC 8 links in the fzf panes: HOME, FOR YOU and BACKLOG previews"
type: T
status: DONE
owner: agent
stream: implement
kind: ops-view
points: 2
tags: [ui]
depends_on:
  - EN-MWLIA2KXVLJT
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: view-test
    text: "The Ops menu's fzf panes carry Orbit's OSC 8 links (ops/style.mjs taskLink, prLink, pathLink): HOME's AGENTS task ids, FOR YOU's detail and BACKLOG's preview. The links appear when the menu draws in a terminal that shows them (Ghostty, with fzf 0.36 or later passing OSC 8 in previews), through an explicit signal from the menu to the pane builders (for example ORBIT_LINKS=1 set by ops_menu.zsh after checking fzf's version), never by guessing from a pipe. Under NO_COLOR, `--json` or an fzf that drops OSC 8, they stay plain. A test, 'the fzf panes link ids only when the menu says the terminal shows links', in tests/ops-ui.test.mjs renders a pane with and without the signal and asserts the links, their absence and unchanged widths."
    check:
      command: "grep -q 'the fzf panes link ids only when the menu says the terminal shows links' tests/ops-ui.test.mjs && node --test --test-name-pattern='the fzf panes link ids only when the menu says the terminal shows links' tests/ops-ui.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/STYLE.md's 'Links' and docs/OPS-MENU.md's 'Links in the views' say the fzf panes carry links, under which signal, and drop the note that they stay plain."
    check:
      command: "grep -q 'ORBIT_LINKS' docs/STYLE.md && grep -q 'ORBIT_LINKS' docs/OPS-MENU.md && ! grep -q 'stay plain until fzf previews carry links' docs/OPS-MENU.md"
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
    - { kind: interface, ref: "taskLink, prLink, pathLink and linksOn (ops/style.mjs)", from: EN-MWLIA2KXVLJT }
    - { kind: path, ref: ops/ops_menu.zsh }
    - { kind: doc, ref: docs/STYLE.md }
  outputs:
    - { kind: path, ref: ops/style.mjs, ac: [AC1] }
    - { kind: doc, ref: docs/STYLE.md, ac: [AC2] }
  effects:
    writes: [ ops/style.mjs, ops/ops_menu.zsh, ops/backlog_view.mjs, ops/for_you.mjs, tests/ops-ui.test.mjs, docs/STYLE.md, docs/OPS-MENU.md ]
    changes: [ops-view]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.2-astra, harness: codex, session: 01a23780-18b9-73a1-8633-d5a41ea1ea28, usage: { input: 116095, cache_read: 3018112, output: 15956 }, context_pct: 57.5 }
---

## Review note (2026-11-27, checked at the head after #1584)

Still wanted; nothing is done. A spec block was added and both checks tightened.

The link helpers have landed (EN-MWLIA2KXVLJT, #1364) and the pane builders already call them; what is missing is
the switch. `linksOn` still requires a terminal, which an fzf preview is not, and docs/OPS-MENU.md still says the
fzf panes "stay plain until fzf previews carry links".

**One fact below is wrong.** fzf has passed OSC 8 links through previews since 0.55.0, not 0.36. It makes no
difference to the work: Ops already requires fzf 0.73 or later, so a version check is redundant wherever the menu
runs.

AC1 ran the whole of tests/ops-ui.test.mjs after its grep, which takes over three minutes and cannot be relied on
inside the check's bound; it now runs the named test. AC2 checked docs/STYLE.md only; it now also requires the
variable in docs/OPS-MENU.md and the "stay plain" sentence gone. AC1's text offers `ORBIT_LINKS` "for example";
AC2's check pins that name, so use it. Both fail today.

It carries the `ui` tag, so its brief includes the UI design procedure, but no criterion needs a new handoff: a
small fix reuses the existing selected design (docs/UI-DESIGN.md).

EN-MWLIA2KXVLJT added OSC 8 links for task ids, pull requests and paths, drawn only where colour is on and stdout is a terminal. Most Ops panes (HOME, the FOR YOU detail, BACKLOG's preview) are rendered by node behind fzf's preview, whose stdout is a pipe, so they call the link helpers but always print plain text. Only the Morse console, which writes to its own terminal, shows links today. fzf 0.74 is installed here, and fzf has passed OSC 8 through its previews since 0.36. The panes can carry links once the menu tells the pane builders that its terminal shows them. That signal has to be explicit: the AC's rule that a pipe is plain must keep holding for every other pipe. Found while doing EN-MWLIA2KXVLJT.


## Clean-slate reconciliation (2026-11-30)

The 2026-11-29/30 clean slate retired Morse, Project-Map/Design-Map and PROGRAM. Retired runtime inputs and write targets are removed from the active spec; surviving scope and checks remain TODO. Earlier references to retired subsystems are historical; the front-matter spec and criteria define the surviving scope. Do not recreate retired subsystems to satisfy historical examples.

## Agent decisions

Agent decision (2026-12-03, yolo): Detect Ghostty on the menu's stdout and pass ORBIT_LINKS only to the preview builders and BACKLOG picker. Why: the menu owns the terminal before its children redirect output, and its existing fzf floor supports OSC 8. Alternatives: enable links for every FORCE_COLOR pipe (rejected: ordinary redirected output would contain hyperlinks); probe fzf on every open (rejected: the existing minimum already requires link support).

The existing Links design in docs/STYLE.md supplies the labels and destinations. On success a displayed task id or worktree opens its recorded target. Loading, empty, unavailable and permission messages have no new targets. A refresh restores links with the data. Clipping and resizing must keep the same visible cells, graphemes and keyboard actions in both modes. Colour-disabled output and JSON carry no link frames.
