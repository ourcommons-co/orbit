---
id: EN-MVOFH50MV0LE
title: Show agent state glyphs in Ghostty tab titles
type: EN
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-25
origin:
  by: operator
acceptance_criteria:
  - id: AC1
    done: true
    text: Persistent role tabs display '🟠 Claude ✋' / '🟣 Codex ✋' while waiting, ⏳ while working and ↩ when their view exits, with no state glyph when idle. 🟢 Ops never changes. Titles are pinned through the existing set_tab_title path to the launch terminal, never whichever terminal currently has focus.
    covers: behaviour-test
    check:
      command: test -f tests/agent-tab-glyphs.test.mjs && node --test tests/agent-tab-glyphs.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: Task tabs retain task identity, failed/interrupted/done/not-landed distinctions and existing spoken/bell cues. Distinguish persistent role tabs from task tabs explicitly; do not collapse all watcher states into the three design examples. Failed exits must not present as an ordinary view exit.
    check:
      command: test -f tests/agent-tab-glyphs.test.mjs && node --test tests/agent-tab-glyphs.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    text: Ghostty's already-present window-new-tab-position = end is preserved and regression-tested, so additional agent tabs follow the three role tabs. Missing/stale terminal IDs and vanished sessions cannot retitle an unrelated tab; idle/working/waiting/exited transitions are covered.
    check:
      command: test -f tests/agent-tab-glyphs.test.mjs && node --test tests/agent-tab-glyphs.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    text: docs/OPS-MENU.md contains '### Persistent role tab glyphs', explains role versus task titles and exit/failure states, and names the new tests.
    covers: docs-updated
    check:
      command: rg -Fq '### Persistent role tab glyphs' docs/OPS-MENU.md
      expected_exit: 0
  - id: AC5
    text: The final PR head's required ci-ok check passes. Record its run ID, head SHA and result in the PR body; leave local suite-green unset until evidence exists. Follow AGENTS.md for affected tests and shell checks.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
kind: feature
unblock:
  kind: build
  effort: easy
actuals: { model: gpt-6-astra, harness: codex, session: 01a17721-ae36-7cb2-a41f-1f9350c46a8a, usage: { input: 140747, cache_read: 7674368, output: 33022 } }
---

Apply the design's small state glyphs without losing existing task status information.

Design target: [Ops menu v2 handoff](../design/ops-menu-v2/README.md) and its offline mock. The reviewed decisions in the handoff take precedence over sample values in the mock.

Checks name a new regression file explicitly listed below: create it with the implementation. The file-existence guard deliberately fails until then; it prevents an unchanged existing suite or an unmatched test-name filter from certifying new behaviour. Write assertions through real entry points over isolated fixtures. Run `bin/orbit test affected` after the last change and the listed suites; run ShellCheck on changed sh/bash and `zsh -n` on changed zsh. Register new runtime files in the review coverage map. Full suite evidence comes from final-head CI, not a unit's local `npm test`.

Files: modify `ops/tab_status.mjs`, `ops/agents.zsh` and docs; preserve `ghostty/config.ghostty`'s existing new-tab setting. Create `tests/agent-tab-glyphs.test.mjs` and update real title/watcher fixtures in `tests/ops-ui.test.mjs`. The draft's `tests/tab-status.test.mjs` is not an existing suite.

Produce a documented optional role-tab context for the title formatter/watcher; legacy calls without it retain task-tab formatting. EN-MVOFH5ALM0M1 consumes that role context when its persistent view returns. No new background polling mechanism. Test the public formatter and fake-session watcher, plus stale IDs, title pinning after focus changes and preservation of mint not-landed state.

Agent decision (2026-10-26, yolo): apply the simplified suffix glyphs to persistent role tabs and retain richer task-tab outcomes. Why: the source examples describe role tabs and must not hide failures or unlanded work. Alternatives: replace every tab's state vocabulary (rejected: drops shipped failure/landing information); apply glyph changes only to static launcher titles (rejected: those cannot show live state).

Agent decision (2026-10-26, yolo): replace placeholder criteria with the kind-required tags, focused future regression checks and explicit documentation coverage, leaving all done marks unset. Why: a task must tell its implementer what evidence will prove the change. Alternatives: retain the draft behaviour tag (rejected: it misses required kind coverage); use only an unchanged existing suite (rejected: it can pass before the feature exists).

Agent decision (2026-10-26, yolo): add explicit optional role arguments to the existing formatter, watcher and shell helpers, require a known terminal for role watchers, and disable retitles after a missing terminal handoff. Why: persistent views need suffix glyphs without inheriting task outcomes or targeting later focus. Alternatives: infer role context from AGENT_ROLE (rejected: task and mint tabs already set it); add a separate role watcher (rejected: duplicates the existing polling and terminal ownership).
