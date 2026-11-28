# Handoff: Ops menu v2 (Agent Deck)

[Documentation index](../../docs/README.md)

Status: reviewed implementation handoff; the seven feature tasks remain TODO.

## Overview
A restructure of Orbit's Ops menu and Agent Deck so the operator always returns to 🟢 Ops: urgent items collect in a FOR YOU section, actions are grouped into WORK / MAINTAIN / CONFIG with 1–4 section keys, a `?` view explains every key and term, and the three deck tabs persist.

## About the design files
`mock.html` (self-contained, opens offline) is an **HTML design reference**, not code to ship. Recreate the behaviour in Orbit's own stack: `ops/ops_view.sh` (plain sh rows), `ops/ops_menu.zsh` (bindings, cache build), `ops_fzf` in `ops/fzf_style.sh`, Node views under `ops/*.mjs`, `ops/style.sh`/`style.mjs` roles, `ops/agent-deck.applescript`, `ghostty/config.ghostty`. Open `mock.html`; the buttons above the window toggle each proposal (before/after).

## Fidelity
High fidelity for structure, copy, glyphs, roles and colours. Pixel sizes are a browser approximation of the 13px Ghostty cell; implement in columns and rows.

## 1. Menu sections (task: grouped menu)
```
              █▀█ █▀█ █▀▄ ▀█▀ ▀█▀            (centred in the list pane)
  FOR YOU  4 waiting ──────────────── key 1
▶ ✋  Claude · BF-… waiting on you   enter → ⌘2      (warn / orange)
  ✋  Codex · BF-… waiting on you    enter → ⌘4      (spinner / purple)
  🚦  MERGE QUEUE · fix · 1 PR has red checks       (bold warn)
  🧠  MEMORY · 20/20 · consolidate                   (bold spinner)
  WORK ─────────────────────────────── key 2
  📋  BACKLOG  12 ready · 9 for you · …
  ＋  MINT a new backlog task
  💡  SEEDLING (brainstorm)
  🔬  EINSTEIN: run now and qualify proposals
  🧭  PROGRAMS · 1 live runs
  🔓  UNBLOCK: ranked holds and dry run
  MAINTAIN ─────────────────────────── key 3
  ⬇  PULL main · 3 behind origin/main · ~/orbit-dev  (reverse accent while behind)
  🧹  WORKTREES: map and clean up
  🚦  MERGE QUEUE …   ♻  REFRESH stale backlog rows   🧠  MEMORY …
  CONFIG ───────────────────────────── key 4
  📊  TOKENS …   💻  LOAD: machine load   ⌨  TERMINAL: the Ops pane's shell   🔥  YOLO …
```
- Divider: two spaces, LABEL in bold uppercase (info #7aa2f7; FOR YOU in warn #ff9e64), for FOR YOU a dim count, then ─ in border #3b4261 to the width, then dim "key" + bold accent digit. One blank row above each divider except the first when height permits.
- FOR YOU rows have no number; they sit on a faint warn band in the mock (optional in the terminal).
- Rows without a number key keep the icon column: narrow glyphs (⬇ ♻ ⌨) take one column plus a space, emoji and fullwidth ＋ take two; labels align.
- ARISTOTLE gets no row until it ships (glossary only).

## 2. FOR YOU data (task: for you rows)
Sources: `ops/tab_status.mjs` / `ops/agent_holds.mjs` (waiting agents), joined to the existing WORKTREES terminal map, `<cache>/mq.row` (fix|stop), `<cache>/memory.count` (pending ≥ trigger). Claude = warn role, Codex = spinner role (matches 🟠/🟣 tab emoji). Enter on an agent row focuses its terminal (`tell application "Ghostty" to focus terminal id …`, as WORKTREES does).

## 3. Preview for FOR YOU rows (task: preview)
Top: item detail (agent: "✋ waiting on you · 🟠 Claude · ⌘2", task head, status line, worktree, "Acceptance n/m" with ✓/· marks, "enter jumps to its tab · answer there · ⌘1 back"). Bottom, pinned: dim rule "── overview · orbit-dev · 12:04 ──" and lines `agents / backlog / programs / merge q / budgets / machine / main` (labels info, 10 cols). Other rows keep their current panes.

## 4. ? keys & glossary (task: help view)
ops_fzf title "keys & glossary", prompt "find", half preview, footer "↑↓ move · type to filter · tab keys/glossary · esc back". Header: lens bar (current lens bold reverse, uppercase) + dim description. KEYS rows: group (dim, 6 cols) · key (accent, 17 cols) · action. GLOSSARY rows: term (bold, 21 cols) · short (fg dark #a9b1d6); preview: term (bold accent), "where: …" (dim), full text. Data: `docs/GLOSSARY.json` (reviewed during handoff preparation).

## 5. Contrast (task: contrast)
Secondary text #565f89 → #737aa2 (4.097:1 on #1a1b26). Borders stay #3b4261.

## 6. Tab glyphs (task: glyphs)
`🟠 Claude ✋` waiting · `⏳` working · `🟣 Codex ↩` view exited. New agent tabs open after ⌘3 (`window-new-tab-position = end`).

## 7. Deck persistence (task: deck)
Store all three tab ids; recreate missing tabs on launch; AGENT_RUN loop with "↩ wt exited · enter reopens wt · esc shell"; "back to Ops: ⌘1 · ⌘esc" in role tabs; `keybind = cmd+escape=goto_tab:1`. Decision: retain existing close-confirmation defaults and local overrides; recover missing role tabs on launch.

## Design tokens
accent #7dcfff · ok #9ece6a · warn #ff9e64 · fail #f7768e · info #7aa2f7 · spinner #bb9af7 · fg #c0caf5 · fg dark #a9b1d6 · dim #565f89 (→ #737aa2) · selected #292e42 · border #3b4261 · bg #1a1b26 · tints ops #161f1c, claude #221b17, codex #1d1a2e. Glyphs ▸ ✓ ✗ ○ ⚠ ▶ ↩ ✋ ⏳. Font: Ghostty default (JetBrains Mono) 13px.

## Files
- `mock.html` — the proposal, bundled with the design system it uses.
- Source of the mock (in the Orbit Design System project): `ui_kits/agent-deck-proposals/` (AppP.jsx state and keys, OpsMenuP.jsx rows and dividers, Overview.jsx preview, HelpView.jsx, AgentTabs.jsx, proposals-data.js) on top of `ui_kits/agent-deck/`.
- `../../docs/GLOSSARY.json` — reviewed glossary data, integrated by the help task.
- `../../backlog/` — the seven CLI-minted tasks linked below.

## Reviewed implementation decisions (2026-10-26)

This is the repository-local implementation reference for seven TODO tasks. The
offline [mock](mock.html) is unchanged from the supplied handoff and is a visual
reference only. This section resolves gaps in the original proposals and takes
precedence where they disagree. The reviewed [glossary](../../docs/GLOSSARY.json)
is data awaiting integration by the help task; its section/deck wording describes
the target design, not a claim that the new UI has already shipped.

- **Reference lock:** preserve the supplied TokyoNight palette, compact monospaced
  terminal layout, four-section hierarchy, role badges and detail/overview split.
  Browser pixels become terminal cells. Use one whole blank row between sections
  when space permits, otherwise none; terminals cannot render a blank half-row.
- **Existing actions:** keep conditional NOT LANDED and UPDATE after MEMORY in
  MAINTAIN. The original mock omitted them, but both are shipped actions. Preserve
  configuration/availability guards. No ARISTOTLE action until its separate task
  ships (related NF-MV8RZEJA9Y3W and NF-MV8RZEJAF8X2).
- **Navigation:** 1–4 move without executing; 1 is a no-op when FOR YOU is absent.
  Guard separator activation through every selection route, not just arrow keys.
  Derive positions from current rows so live refresh cannot dispatch the wrong action.
- **Help integration:** grouped menu and help can be developed independently, but
  they share bindings/footer code. Omit an inactive help hint until the help handler
  exists. Once it exists, keep the help hint while trimming optional hints; degrade
  to `? help`, then `?`, at widths that cannot fit its full copy. In the help view,
  typing filters the active lens and the query survives lens switches.
- **Waiting identity:** AGENT/HOLD records contain session/worktree state, not a
  Ghostty terminal ID. Reuse the existing terminal-map join and WORKTREES focus
  path. Never guess a terminal from its title or show a shortcut number that was
  not verified. ⌘1–⌘8 select those positions; ⌘9 means the last tab, not an
  arbitrary ninth tab, and further tabs get a generic enter-to-tab hint. Missing
  identities produce an honest unavailable state.
- **Snapshot ownership:** the rows task retains BACKLOG ledger.json/live.json in
  the menu cache, scheduling existing local collectors every 10 seconds inside
  the current background worker, one collection at a time. Remote cadence stays
  unchanged; failed fetches cannot block local refresh. Snapshots older than
  30 seconds are unavailable. Agent identity includes session/start and PID;
  external sessions remain covered. Preview performs no collection or CLI fallback.
- **Preview fit:** bottom placement is a height-bounded render using both preview
  dimensions, not fzf's top sticky-header mechanism. Clip the detail with an
  omitted-content indication to leave room for the overview; at short heights
  reduce the overview explicitly. Never hide it below the viewport.
- **Colour:** dim becomes explicit RGB `115,122,162` (`#737aa2`) in both shared
  style modules, without SGR 2 faint. Audit role-closing resets and legacy
  `paint('2')` consumers. Keep the literal compatibility helpers and outcome roles
  distinct. New FOR YOU surfaces use the supplied palette hex values through shared
  styling; existing ANSI warn (SGR 33) alone is not proof of `#ff9e64`.
  Preserve NO_COLOR and the existing JavaScript TTY/FORCE_COLOR contract.
- **Measured contrast:** `#737aa2` is 4.097:1 against `#1a1b26` (not the draft's
  approximately 4.4:1); 4.038:1 on Ops tint, 4.069:1 on Claude tint, 4.062:1 on
  Codex tint, and 3.220:1 on selected `#292e42`. These are opaque sRGB calculations,
  not a claim about terminal translucency or a 4.5:1 compliance result.
- **Tab semantics:** simplify persistent role-tab glyphs, retain task labels and
  failed/interrupted/done/not-landed distinctions in task tabs. Additional tabs
  already open at the end; preserve and test that setting.
- **Deck recovery:** persist all role IDs, migrate legacy single-ID state, find a
  deck from any surviving role, and restore positions 1/2/3 without closing surviving
  tabs. Verify the supported Ghostty reorder API/action. Scope restart loops to
  explicitly persistent role views; task dispatch also uses AGENT_RUN today.
  Keep existing close-confirmation defaults and local overrides rather than
  setting `confirm-close-surface = always`. Deck estimate is 5 points (draft: 3)
  to cover migration, reordering and the persistent-view boundary.
- **Glossary review:** removed the synthetic `__tokens__` entry and obsolete Ops
  row numbers; retained the original 27 meaningful terms and added UPDATE for full
  menu coverage (28 total). Corrected BACKLOG to Enter-open then d-dispatch, conditional
  landing consent under YOLO, configured-base wording, REFRESH behaviour, the
  unknown queue state and ARISTOTLE's unshipped status. SEEDLING may mint in its
  assigned backlog worktree when configured, so its label no longer promises
  blanket read-only access. Adoption runs in the project using the installed
  command. Do not pad short copy to a
  fixed word count.

## Tasks and dispatch order

Dispatch remains the operator's. Independent work may proceed concurrently in
separate task worktrees; shared file changes still need integration.

| Task | Points | Must land first |
|---|---:|---|
| [EN-MVOFGMJD9TBA](../../backlog/en-mvofgmjd9tba.md) — grouped | 5 | — |
| [NF-MVOFH3VEHZ2E](../../backlog/nf-mvofh3vehz2e.md) — rows | 5 | EN-MVOFGMJD9TBA |
| [EN-MVOFH45QHRNO](../../backlog/en-mvofh45qhrno.md) — preview | 3 | NF-MVOFH3VEHZ2E |
| [NF-MVOFH4FU2X33](../../backlog/nf-mvofh4fu2x33.md) — help | 3 | — |
| [EN-MVOFH4QCJVDX](../../backlog/archive/en-mvofh4qcjvdx.md) — contrast | 2 | — |
| [EN-MVOFH50MV0LE](../../backlog/en-mvofh50mv0le.md) — glyphs | 2 | — |
| [EN-MVOFH5ALM0M1](../../backlog/en-mvofh5alm0m1.md) — deck | 5 | EN-MVOFH50MV0LE |

Start grouped menu, then FOR YOU rows, then preview in that order. Help, contrast
and glyphs are independent roots; deck follows glyphs. Do not dispatch from the
original randomly generated IDs. The tasks link here so no builder needs a
Downloads folder.

## Verification contract

Each task names the new focused regression file it must create and the actual
existing suites it extends. In particular, title tests live in
`tests/ops-ui.test.mjs`, and deck tests in `tests/agent-deck.test.mjs`;
`tests/tab-status.test.mjs` and `tests/deck.test.mjs` were only draft suggestions.

The new-file guard in each behaviour check is intentional: until implementation,
the check must fail rather than accidentally certify the feature by running only
an unchanged suite. No acceptance criterion is marked done. Kind-required
`view-test`/`behaviour-test`, `docs-updated` and `suite-green` are explicit.
Run affected tests and non-suite checks locally; use final PR-head ci-ok evidence
for suite-green, with run ID, SHA and result in the PR body. Do not run the full
suite directly as a unit.

Useful source references for implementation:
[fzf transforms](https://github.com/junegunn/fzf/blob/master/ADVANCED.md),
[Ghostty configuration](https://ghostty.org/docs/config/reference),
[Ghostty AppleScript](https://ghostty.org/docs/features/applescript).
Current documentation was consulted through Context7 during handoff review.
