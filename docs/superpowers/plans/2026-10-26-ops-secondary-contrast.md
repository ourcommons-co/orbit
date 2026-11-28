# Explicit Ops secondary colour implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan inline.

**Goal:** Render secondary facts in #737aa2 without terminal faint.
**Architecture:** Keep escape generation in the shared shell/JS modules. Extend `paint` to accept semantic role names while keeping numeric SGR arguments literal, then migrate audited secondary consumers to `paint('dim', text)`.
**Tech stack:** Existing shell, JavaScript, Node test runner.
**Spec:** [Reviewed Ops menu v2 handoff](../../../design/ops-menu-v2/README.md), [task](../../../backlog/archive/en-mvofh4qcjvdx.md).

## Constraints and reference lock

- Preserve RGB 115,122,162, glyphs, text, layout, outcome colours and literal compatibility helpers.
- Preserve NO_COLOR and JavaScript TTY/FORCE_COLOR behaviour; shell still depends on NO_COLOR alone.
- Fzf info/footer/ghost share dim; borders/separators/scrollbars stay #3b4261.
- Close semantic dim with foreground reset; `undim` also clears legacy faint.
- Report opaque sRGB contrast separately for the base, role tints and selection. No 4.5:1 claim.
- Use the dispatched worktree; local targeted tests, final-head CI for suite evidence.

## Review focus

- A gutter followed by a styled line or partial prompt must not leave dim foreground active.
- Faint compatibility and red failure output must keep their literal codes.
- Forced pipes and NO_COLOR must keep identical text and glyphs.
- Long wrapped markdown and program labels must not split RGB escape sequences.
- A failing child must still report its output and return its exit code.

## Work

- [x] Add `tests/ops-contrast.test.mjs`: shell/JS parity, fzf argv, reset boundaries, colour preferences, real consumer output and a failed child fixture. Update expected dim escapes in existing UI, markdown, token and program tests. Run to confirm the old implementation fails.
- [x] Update `ops/style.sh` and `ops/style.mjs`; migrate faint secondary uses in backlog, cleanup, chain/program watches, Einstein, load, tokens and scroll. Preserve literal SGR helpers and combined outcome codes.
- [x] Document the semantic/literal distinction, reset contract, call-site audit and measured contrasts in `docs/STYLE.md`; connect the new suite through review coverage.
- [ ] Run criterion commands, affected suites and ShellCheck; mark local ACs, propose task closure, review, commit explicit paths, publish PR and record final-head CI before completion.

## Design map

Queries (project first, then routed domains):
- Project: Why was semantic dim chosen for Ops secondary text and what broke when shared SGR resets changed?
- architecture-and-boundaries: Prefer shared semantic style roles over per-view escape codes when changing secondary terminal text colours
- interfaces-and-apis: Preserve literal SGR compatibility helpers and FORCE_COLOR contracts when semantic dim becomes explicit RGB
- testing-and-verification: Prefer real renderer and command outputs over source matching when testing terminal colours resets and plain output

Applied: PHB1E386FE5AC641AE1C4A-S1-COLOUR_ESCAPES_SCATTERED_ACROSS_SURFACES (shared modules); PH5832C585D431F38316F1-S1-ESCAPE_LED_LINES_LEFT_ALONE (gutter boundary); MSAD-10A-COLOR_AFTER_FORMAT (plain text/glyph parity); SEAG-13B-PREFER_REAL_IMPLEMENTATIONS (real fixtures). No additional fitting architecture-domain result. The initial project CLI attempt lacked installed dependencies; the same query succeeded after `npm ci`.
