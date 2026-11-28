---
id: EN-MVOFH4QCJVDX
title: "Raise secondary text contrast with an explicit #737aa2 dim role"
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
    text: "Shared shell OPS_DIM and JavaScript roles.dim emit explicit RGB 115,122,162 (#737aa2), without SGR 2 faint, when styling is enabled. Fzf info/footer/ghost use that colour; border/separator/scrollbar remain #3b4261. Palette and shell/JS parity assertions agree."
    covers: behaviour-test
    check:
      command: test -f tests/ops-contrast.test.mjs && node --test tests/ops-contrast.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: All secondary-fact call sites intended to use the dim role adopt the new shared semantic style, including markdown and child-output gutters. Audit raw paint('2')/sgr('2') and OPS_SGR_2 uses individually. Literal compatibility SGR helpers and outcome colours retain their documented meaning. Reset/undim closes the foreground colour as well as faint when ending the new role, so ordinary following text is not accidentally dim.
    check:
      command: test -f tests/ops-contrast.test.mjs && node --test tests/ops-contrast.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    text: "NO_COLOR disables styling and emphasis; JavaScript's TTY/FORCE_COLOR behaviour remains intact. Styled, plain and piped fixtures pin foreground resets, no extra faint effect, unchanged glyphs/text and shell/JS parity. Contrast is documented as approximately 4.1:1 against #1a1b26, with role tints/selection measured separately; no unsupported 4.5:1 compliance claim."
    check:
      command: test -f tests/ops-contrast.test.mjs && node --test tests/ops-contrast.test.mjs tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC4
    done: true
    text: docs/STYLE.md contains '### Explicit secondary text colour', updates the dim palette and exception to the legacy-SGR policy, and explains semantic dim versus literal faint compatibility helpers.
    covers: docs-updated
    check:
      command: rg -Fq '### Explicit secondary text colour' docs/STYLE.md
      expected_exit: 0
  - id: AC5
    text: The final PR head's required ci-ok check passes. Record its run ID, head SHA and result in the PR body; leave local suite-green unset until evidence exists. Follow AGENTS.md for affected tests and shell checks.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
kind: feature
actuals: { model: gpt-6-astra, harness: codex, session: 01a176a1-eefd-79e1-84b1-c8b6b6e2d8a0, usage: { input: 146387, cache_read: 5642624, output: 23107 } }
---

Make secondary facts use the handoff's predictable colour instead of terminal-dependent faint styling.

Design target: [Ops menu v2 handoff](../../design/ops-menu-v2/README.md) and its offline mock. The reviewed decisions in the handoff take precedence over sample values in the mock.

Checks name a new regression file explicitly listed below: create it with the implementation. The file-existence guard deliberately fails until then; it prevents an unchanged existing suite or an unmatched test-name filter from certifying new behaviour. Write assertions through real entry points over isolated fixtures. Run `bin/orbit test affected` after the last change and the listed suites; run ShellCheck on changed sh/bash and `zsh -n` on changed zsh. Register new runtime files in the review coverage map. Full suite evidence comes from final-head CI, not a unit's local `npm test`.

Files: modify `ops/style.sh`, `ops/style.mjs`, `docs/STYLE.md` and secondary-fact consumers discovered by a scoped call-site search; create `tests/ops-contrast.test.mjs`, update colour assertions in `tests/ops-ui.test.mjs` and affected markdown/gutter tests. `ops/fzf_style.sh` consumes the shared palette; avoid duplicating tokens there.

Agent decision (2026-10-26, yolo): use true-colour #737aa2 for the semantic dim role in both shared style modules, with a foreground reset when the role ends. Why: the requested colour must be stable and faint would darken it again. Alternatives: recolour only fzf chrome (rejected: secondary facts stay terminal-dependent); retain faint and tune the terminal theme (rejected: affects unrelated output and cannot guarantee this role's colour).

This is kind feature, not refactor: it intentionally changes visible behaviour. The supplied approximate contrast was inaccurate; preserve the specified hex and report measured contrast, rather than silently selecting a different colour. Preserve the existing FORCE_COLOR contract; adjacent tasks BF-MV60OAWALZ9T and T-MVKBJ48KMOHE concern output detection, not this palette change.

Agent decision (2026-10-26, yolo): replace placeholder criteria with the kind-required tags, focused future regression checks and explicit documentation coverage, leaving all done marks unset. Why: a task must tell its implementer what evidence will prove the change. Alternatives: retain the draft behaviour tag (rejected: it misses required kind coverage); use only an unchanged existing suite (rejected: it can pass before the feature exists).

Agent decision (2026-10-26, yolo): let shared JavaScript paint accept semantic role names and migrate secondary consumers to paint('dim', text), keeping numeric arguments literal. Why: existing view wrappers and state maps can use the shared role without duplicating escapes or changing outcome styles. Alternatives: reinterpret paint('2') as semantic dim (rejected: breaks literal compatibility); duplicate RGB codes in consumers (rejected: allows shell/JS and per-view palette drift).

Agent decision (2026-10-26, yolo): track the isolated backlog-map timing failure as T-MVOUATGG0HE9 and republish this PR once without runtime changes. Why: all functional jobs passed and the same 1000 ms check passed locally at 886 ms after CI measured 1615 ms. Alternatives: raise the timing budget (rejected: weakens an unrelated contract); modify the map algorithm in this palette task (rejected: no confirmed root cause and outside the assigned scope).
