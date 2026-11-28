# Orbit brand implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task by task.

**Goal:** Give Orbit a compact terminal wordmark and a reusable ring-and-dot icon.

**Architecture:** Keep canonical assets in `assets/`; render the text through the existing shell and JavaScript style roles. Wire only install, top-level help and the Ops header. Build the macOS icon with native tools in a temporary directory.

**Tech Stack:** Node.js built-ins, POSIX shell, bash/zsh, SVG, macOS sips/iconutil.

**Spec:** `backlog/archive/nf-mv3iafk5fx90.md`.

## Global constraints

- Wordmark at most 3 lines and 32 columns; mark has a ring and dot, accent colour, no text.
- Honor nonempty NO_COLOR. Hide the Ops wordmark below its visible width.
- No full local suite: final PR ci-ok supplies AC4 evidence. No installed-copy changes.
- Use fixture HOME and strip inherited ORBIT_* variables for child-process tests.

## Review focus

- Exact-width panes show the mark; narrower panes omit it without blank header space.
- C locale counts Unicode glyphs as cells rather than UTF-8 bytes.
- Source-relative assets work when help or install runs from a different directory.
- Topic help and menu rows remain unbranded; result headers remain intact.
- Missing macOS tools skip with a reason; tool failures propagate and clean temporary files.

## Task 1: Assets and their consumers

**Files:** `assets/wordmark.txt`, `assets/mark.svg`, `assets/mark.icns`, `ops/icon.mjs`, `ops/style.mjs`, `ops/style.sh`, `install.sh`, `lib/operator-help.mjs`, `ops/ops_view.sh`, `ops/ops_menu.zsh`, `tests/brand.test.mjs`, `tests/ops-ui.test.mjs`, `docs/STYLE.md`, `README.md`.

**Interfaces:** `wordmark()` returns accented text without a trailing newline; `ops_wordmark [columns]` prints the same text and optionally omits it below its width. `ops_view.sh header` prints the optional mark plus newline. `buildIcon({ source, output, platform, env })` returns `set` or `skip:<reason>`; real conversion failures throw.

- [x] Write brand asset, renderer parity, width-boundary, placement and icon build/skip/failure tests; run them and confirm missing-feature failures.
- [x] Implement the 19-column, three-line wordmark, ring-and-dot SVG, renderers and three placements. Preserve result-line fixtures.
- [x] Implement icon generation, build the checked-in ICNS on macOS, and inspect its rendered PNG.
- [ ] Add the Wordmark section and README text; run brand, help, Ops UI, install and affected tests plus shell checks.
- [ ] Record AC1–AC3, close the task conditional on CI, review and commit explicit paths.
- [ ] Push, open and queue the PR under the yolo grant; record final ci-ok run, SHA and result with CI attempts in its body.
