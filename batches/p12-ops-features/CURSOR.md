# Cursor: p12-ops-features

Run 2026-10-23-1-ops-features-0-1 (program 2026-10-23-1). Last unit done: 7, `t-mvis4rqr05c7` (the plan's last).

## Unit 1, en-mv3iag6awq82

- EN-MV3IAG6AWQ82: DONE through PR #679. New `ops/markdown_view.mjs` (`renderMarkdown`, `paragraphs`, `layout`,
  `excerpt`, and the text layout `textCols`/`cut`/`wrap`, re-exported by `ops/backlog_view.mjs`).
- Found: tests/ops-ui.test.mjs `stranded tasks: every task file on a branch or in a worktree but not on origin/staging` fails locally when the session exports ORBIT_BASE=main (and other ORBIT_* vars); it passes with them unset, so the fixture env does not isolate the caller's Orbit env.

## Unit 2, nf-mv3iafk5fx90

- Dropped: NF-MV3IAFK5FX90, already DONE (ac8abca, archived); its plan checks pass on main 21586e2. No PR:
  unit-end logged with `pr: null`, nothing to land.
- Found: chain/briefs/AGENT.md has no path for a unit whose every task drops at refresh (no PR to carry its cursor, so unit 2 logged unit-end with pr null and its drop is recorded only in unit 3's cursor).

## Unit 3, en-mv3iafohjg2b

- EN-MV3IAFOHJG2B: DONE in the unit's branch (closure conditional on the PR's `ci-ok`). `compileDeck` copies
  `assets/mark.icns` over `applet.icns`, removes osacompile's `Assets.car` and `CFBundleIconName` (macOS shows the
  catalog over the .icns), and re-signs the applet ad hoc (`ORBIT_CODESIGN`, else `codesign`) when osacompile
  signed it. The mark is in the content hash. `deckCommand` adds `orbit deck --open` (`ORBIT_OPENER`, else
  `open`); install.sh ends with "To start" lines. AC1 to AC3 marked; AC4 (suite-green) is the PR's CI.
- Found: none. Routed: none. Minted: none (plan `mint: none`).

## Unit 4, nf-mv8s57rusflf

- NF-MV8S57RUSFLF: DONE through PR #681. `orbit dispatch <id>
  --headless --provider claude|codex [--note <file>]` (bin/orbit) runs `_task_headless` (ops/agents.zsh: Ops'
  `_main_sync`, `_backlog_guard`, `_bg_wt`, `_task_brief`, `_wt_take`; `_task_existing` now shared with `_task_pick`),
  then `ops/dispatch_headless.mjs launch` starts a detached monitor logging to `<state>/dispatch/<run>/`;
  `orbit dispatch status` reads runs as running, silent or exited. `task_brief.mjs` takes an 8th `headless` arg.
  AC1 to AC3 marked; AC4 (suite-green) is the PR's CI.
- Found: none. Routed: none. Minted: none (plan `mint: none`).

## Unit 5, nf-mv64mqq8n2h1

- NF-MV64MQQ8N2H1: DONE through PR #682. New `ops/socrates_mcp.mjs`:
  the seedling's `socrates` MCP server (host-side, fixed to the session's note and the other provider), one `review`
  tool taking only `file`; `brainstorm.mjs` launch adds it for both providers (`review` arg of claudeArgs/codexArgs,
  `brainstormServers` allows it). `socrates.mjs --deny-credentials` denies the reviewer's tools the login files.
  The brief's Socrates section now calls the tool; tests/templates.test.mjs brainstorm digests moved with a note.
  AC1 to AC3 marked; AC4 (suite-green) is the PR's CI.
- Found: none. Routed: none. Minted: none (plan `mint: none`).

## Unit 6, nf-mvfzlfhgdp7f

- NF-MVFZLFHGDP7F: DONE through PR #683. ops/tab_status.mjs gains
  `spokenName`, `cueFor`, a BEL on `--tty`, speech through `OPS_TAB_SPEAKER` under `tab-speech.lock`
  (`$ORBIT_STATE_DIR`, else `~/.cache/orbit`), and a merged watch for non-mint tabs with an upstream.
  `_tab_watch` passes `--tty` and `--agent-label`. ghostty/config.ghostty sets `bell-features`. The ops-ui and
  ops-codex watcher harnesses set `OPS_TAB_SPEAK=off`. AC1 to AC7 marked; AC8 (suite-green) is the PR's CI.
- Found: none. Routed: none. Minted: none (plan `mint: none`).

## Unit 7, t-mvis4rqr05c7

- T-MVIS4RQR05C7: DONE in the unit's branch (closure conditional on the PR's `ci-ok`). ops/program_watch.mjs gains
  `completionDetail` (headline, Routed to you from `status.surfaced` plus cleared `unit-end.routed` tasks, Run stats,
  Tasks closed, Found work, Faults and recoveries); `renderProgramStatus` shows it for a terminal program in place
  of the live-state lines, keeping the Budget and Updated lines and the plan; `browserDetail` reads the backlog
  records for a terminal program. AC1 to AC4 marked; AC5 (suite-green) is the PR's CI.
- Found: a live boundary session can show as `stalled: boundary gone`, because `pidAlive` (chain/run.mjs) allows 2 s between the lease time and the process start while the real gap is about 60 s (named, unminted, in T-MVIS4RQR05C7's body).
- Routed: none. Minted: none (plan `mint: none`).

## For the next unit

- The plan is complete after unit 7: no unit is left.
- A test harness that runs the real tab watcher sets `OPS_TAB_SPEAK=off`, or its fake osascript sees the focus lookup.
- A brief change moves tests/templates.test.mjs digests: update them with a note naming the task, after checking the diff is only that section.
- docs/PROVIDERS.md pins `ops/agents.zsh` line numbers (tests/operator-docs.test.mjs): an insertion above them moves them.
- `.claude/worktrees/p12-ops-features-unit-2` (branch `feat/p12-ops-features-unit-2`, no commits) is left on disk: the
  rule-bypass guard refused its removal as unowned (its start shell exited nonzero, so no claim). Leave it to the
  supervisor's cleanup.
- Unset ORBIT_* before running tests/ops-ui.test.mjs locally (unit 1's Found line).
- Width in zsh: a non-terminal zsh has `COLUMNS=0`; pass a fallback (`$(( COLUMNS > 24 ? COLUMNS - 4 : 80 ))`).
- Raw escapes live only in ops/style.mjs and ops/style.sh (tests/ops-ui.test.mjs): build codes from `ansiPrefix`.
