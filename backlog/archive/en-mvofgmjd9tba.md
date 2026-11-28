---
id: EN-MVOFGMJD9TBA
title: Group the Ops menu into FOR YOU, WORK, MAINTAIN and CONFIG with 1-4 section keys
type: EN
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-25
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    text: Pure row/section functions produce FOR YOU only when nonempty, then WORK (BACKLOG, MINT, SEEDLING, EINSTEIN, PROGRAMS, UNBLOCK), MAINTAIN (PULL, WORKTREES, MERGE QUEUE, REFRESH, MEMORY, conditional NOT LANDED and UPDATE), and CONFIG (TOKENS, LOAD, TERMINAL, YOLO). Existing availability guards and action keys survive. Divider labels are bold info, FOR YOU warn, rules border, and section digits accent.
    covers: view-test
    check:
      command: test -f tests/ops-menu-sections.test.mjs && node --test tests/ops-menu-sections.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: Keys 1–4 move to the first actionable row in their section without executing it. Key 1 is a no-op if FOR YOU is absent. Up/down skip separators; enter/double-click cannot dispatch separators, including after reloads, Home/End and mouse selection. No per-action number shortcuts remain.
    check:
      command: test -f tests/ops-menu-sections.test.mjs && node --test tests/ops-menu-sections.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    text: The footer's final copy is '↑↓ move · enter run · 1-4 section · ? keys & glossary · a activity · esc terminal'. Keep the help hint once help is available, dropping optional rightmost hints first. Until the independent help task lands, omit the inactive help hint. Small-width fallback keeps '?' when the full help text cannot fit.
    check:
      command: test -f tests/ops-menu-sections.test.mjs && node --test tests/ops-menu-sections.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    text: The wordmark is centred within the list pane when it fits, with no checkout subtitle. PULL includes the configured base, origin/base counts and home-relative checkout path; the mock's branch/path are examples. LOAD uses 💻, EINSTEIN uses 🔬, and labels align by terminal cell width. Narrow rows shorten from the right; no fzf '··' clipping. The loader drops 'it fills in by itself'; NO_COLOR remains readable.
    check:
      command: test -f tests/ops-menu-sections.test.mjs && node --test tests/ops-menu-sections.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC5
    done: true
    text: docs/OPS-MENU.md contains a '## Grouped Ops menu' section with the new order, numeric navigation, conditional rows and behaviour-test references; stale per-row number instructions in affected operator guides are corrected.
    covers: docs-updated
    check:
      command: rg -Fq '## Grouped Ops menu' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC6
    text: The final PR head's required ci-ok check passes. Record its run ID, head SHA and result in the PR body; leave local suite-green unset until evidence exists. Follow AGENTS.md for affected tests and shell checks.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
kind: ops-view
unblock:
  kind: build
  effort: hard
actuals: { model: gpt-6-astra, harness: codex, session: 01a175a9-9994-71a0-8cc8-156568e628d7, usage: { input: 243271, cache_read: 13934208, output: 56442 } }
---

Restructure the existing Ops menu while preserving every shipped action. This task supplies the section structure and cache consumption boundary; the next task supplies live FOR YOU data.

Design target: [Ops menu v2 handoff](../../design/ops-menu-v2/README.md) and its offline mock. The reviewed decisions in the handoff take precedence over sample values in the mock.

Checks name a new regression file explicitly listed below: create it with the implementation. The file-existence guard deliberately fails until then; it prevents an unchanged existing suite or an unmatched test-name filter from certifying new behaviour. Write assertions through real entry points over isolated fixtures. Run `bin/orbit test affected` after the last change and the listed suites; run ShellCheck on changed sh/bash and `zsh -n` on changed zsh. Register new runtime files in the review coverage map. Full suite evidence comes from final-head CI, not a unit's local `npm test`.

Files: modify `ops/ops_view.sh` (pure sh renderer and pick/keys/name helpers), `ops/ops_menu.zsh` (bindings and cache assembly), and operator docs; use a focused pure `ops/menu_sections.mjs` helper for section membership/navigation fixtures as required by the ops-view kind. Create `tests/ops-menu-sections.test.mjs`; update existing menu/PTY assertions in `tests/ops-ui.test.mjs`.

Interface for the successor: retain hidden action IDs (tab-separated ID and visible label); separators use `__sep_for_you__`, `__sep_work__`, `__sep_maintain__`, `__sep_config__`. Read optional `<cache>/for_you.rows` as an opaque list of already formatted rows; absent/empty omits its section. Preserve `--id-nth=1` tracking and don't hard-code visible indices. A reload that removes the current row selects the next valid row or WORK's first row. Dynamic IDs are owned by NF-MVOFH3VEHZ2E.

Fzf has no interleaved nonselectable-header facility in the existing wrapper: use tested 0.73-compatible navigation transforms and a dispatch guard. Include unavailable rows, empty attention data, separators at boundaries, consecutive separators and 40/60/80-column fixtures. A terminal has whole rows: use one blank spacer before later dividers when height permits, otherwise none. Escape data as data, never as fzf action text.

Related parallel task: NF-MVOFH4FU2X33 owns the help view and help invocation; coordinate changes to shared footer/binding tests rather than taking an artificial dependency.

Agent decision (2026-10-26, yolo): replace placeholder criteria with the kind-required tags, focused future regression checks and explicit documentation coverage, leaving all done marks unset. Why: a task must tell its implementer what evidence will prove the change. Alternatives: retain the draft behaviour tag (rejected: it misses required kind coverage); use only an unchanged existing suite (rejected: it can pass before the feature exists).

Agent decision (2026-10-26, yolo): use fzf displayed-row snapshots for section navigation and defer removed-row recovery to the load event, storing only the target ID in the cache. Why: real fzf 0.73 tests showed an immediate reload-sync plus pos chain could select a different surviving row. Alternatives: hard-coded visible indices (rejected: unavailable and attention rows shift them); immediate positional recovery after reload-sync (rejected: the PTY regression selected TOKENS instead of the next surviving MINT row).

Found work: BF-MVOJV9N9C63J — Fix openViewFixture teardown racing a suppressed worktree picker publication. The initial local Ops UI run saw ENOTEMPTY in that separate fixture's after-hook; its isolated rerun passed. Captured with reproduction context and a future deterministic regression, without changing the harness here.

Lesson: none. The reload and cache-assembly findings are enforced by regression tests.
