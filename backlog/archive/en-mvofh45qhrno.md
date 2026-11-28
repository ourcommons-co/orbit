---
id: EN-MVOFH45QHRNO
title: Give FOR YOU rows a detail preview with a compact overview below it
type: EN
status: DONE
owner: agent
stream: implement
points: 3
depends_on:
  - NF-MVOFH3VEHZ2E
blocked_reason: null
created: 2026-10-25
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    text: Pure preview formatting uses for_you.json to show '✋ waiting on you · <role tab>', task head, status, worktree and Acceptance n/m with ✓/· marks, reusing backlog_view.mjs previewText/criterion semantics. Verified shortcuts use 'enter jumps to its tab · answer there · ⌘1 back'; missing task or terminal has an explicit fallback. Queue and memory details name the blocking fact and next step; the FOR YOU list is not repeated.
    covers: view-test
    check:
      command: test -f tests/for-you-preview.test.mjs && node --test tests/for-you-preview.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: The bottom of the visible preview holds a dim '── overview · <project> · HH:MM ──' rule and agents / backlog / programs / merge q / budgets / machine / main lines, with info labels padded to 10 cells. Existing cache snapshots supply all values; absent facts read unavailable/loading rather than zero. No live probes or repository writes occur during preview.
    check:
      command: test -f tests/for-you-preview.test.mjs && node --test tests/for-you-preview.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    text: Render within FZF_PREVIEW_COLUMNS and FZF_PREVIEW_LINES using terminal cell widths and ANSI-aware clipping. At normal height pad or truncate the detail to keep the overview visible at the bottom; at short heights compact or omit overview lines in a documented order without overflow. Long criteria, paths, Unicode and resize cannot push the overview below the viewport. Other menu previews keep their content and behaviour.
    check:
      command: test -f tests/for-you-preview.test.mjs && node --test tests/for-you-preview.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    text: docs/OPS-MENU.md has '## FOR YOU detail preview', lists the source cache files, dimensions and missing-data/short-pane behaviour, and names the new tests.
    covers: docs-updated
    check:
      command: rg -Fq '## FOR YOU detail preview' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC5
    text: The final PR head's required ci-ok check passes. Record its run ID, head SHA and result in the PR body; leave local suite-green unset until evidence exists. Follow AGENTS.md for affected tests and shell checks.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
kind: ops-view
actuals: { model: gpt-6-astra, harness: codex, session: 01a1764e-3d3d-72d3-9cee-5be55307b08a, usage: { input: 145956, cache_read: 7556864, output: 39625 } }
---

Give waiting items enough detail to act, with a compact project overview that remains visible.

Design target: [Ops menu v2 handoff](../design/ops-menu-v2/README.md) and its offline mock. The reviewed decisions in the handoff take precedence over sample values in the mock.

Checks name a new regression file explicitly listed below: create it with the implementation. The file-existence guard deliberately fails until then; it prevents an unchanged existing suite or an unmatched test-name filter from certifying new behaviour. Write assertions through real entry points over isolated fixtures. Run `bin/orbit test affected` after the last change and the listed suites; run ShellCheck on changed sh/bash and `zsh -n` on changed zsh. Register new runtime files in the review coverage map. Full suite evidence comes from final-head CI, not a unit's local `npm test`.

Files: extend `ops/for_you.mjs` with a pure preview renderer and `ops/ops_menu.zsh` / `ops/ops_view.sh` for cached preview routing; create `tests/for-you-preview.test.mjs`; update docs. Consume NF-MVOFH3VEHZ2E's version-1 snapshot. Reuse task/criterion data already gathered by BACKLOG; do not run a backlog command per selection or per preview line.

Overview sources: existing agent snapshot, backlog counts, `batch.count`, `mq.row`, `tokens.row`, `load.row`, and ahead/behind state. Document any adapter required by their actual formats. Use project name and injected render clock, not the mock's project/time. Keep detail and overview in one height-bounded render; fzf's top sticky-preview mechanism is not a bottom-pin implementation.

Tests: pending/complete/missing criteria; missing task; unknown terminal; queue stop; memory proposal; missing/partial caches; fixed clock; wide glyphs; ANSI/NO_COLOR; tall/short panes and resize; unchanged non-attention previews. Digest the fixture repository before/after to prove viewing writes nothing there.

Agent decision (2026-10-26, yolo): replace placeholder criteria with the kind-required tags, focused future regression checks and explicit documentation coverage, leaving all done marks unset. Why: a task must tell its implementer what evidence will prove the change. Alternatives: retain the draft behaviour tag (rejected: it misses required kind coverage); use only an unchanged existing suite (rejected: it can pass before the feature exists).

Consume the retained <cache>/backlog/ledger.json and live.json supplied by NF-MVOFH3VEHZ2E; use previewText directly with those snapshots. If detail is absent, show that fact rather than invoking backlog_view.mjs preview/full, which may call the backlog CLI fallback. Honour source freshness/capturedAt from for_you.json. Collection, refresh and cleanup belong to the rows task, not the preview renderer.

Agent decision (2026-10-26, yolo): reserve at least four detail rows before progressively omitting overview facts from the bottom, and fit task text once by grapheme cells after the pure BACKLOG formatter. Why: the overview remains visible and joined emoji cannot be split by earlier wrapping. Alternatives: use fzf sticky preview headers (rejected: they pin the top, not the bottom); prebuild a fixed-height pane (rejected: it cannot follow selection-time dimensions and resize).

Found work: T-MVOQ597P4KA1 — Allow Ops module imports from Node stdin entry points. The existing stranded_tasks.mjs entry guard resolves Node's '-' stdin marker as a file and throws before imported renderers can run.
