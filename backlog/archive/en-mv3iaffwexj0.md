---
id: EN-MV3IAFFWEXJ0
title: Share one style module across every Ops surface, and write the style guide
type: EN
status: DONE
owner: agent
stream: implement
kind: refactor
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-11
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "ops/style.sh (sourced by ops/progress.sh, ops/fzf_style.sh, ops/ops_view.sh and ops/agents.zsh; plain sh, bash 3.2 and zsh read it the same) and ops/style.mjs (imported by every ops/*.mjs and lib/*.mjs that colours output) are the only files in bin, lib, ops, zsh and plugin that contain a raw escape sequence (`\\033[`, `\\e[`, `\\x1b[`). They export the TokyoNight palette (ops/fzf_style.sh's OPS_FZF_COLORS) as named roles: accent, ok, warn, fail, info, dim, bold, reverse, and the glyphs ▸ ✓ ✗ ○ ⚠ ▶ and the braille spinner frames. The tests that covered each caller before the change (tests/ops-ui.test.mjs, tests/ops-backlog.test.mjs, tests/ops-worktrees.test.mjs, tests/ops-chain-watch.test.mjs, tests/ops-tokens.test.mjs, tests/ops-load.test.mjs, tests/ops-program-watch.test.mjs, tests/install.test.mjs) pass unchanged: no assertion was edited to make them pass."
    check:
      command: "node --test tests/ops-ui.test.mjs tests/ops-backlog.test.mjs tests/ops-worktrees.test.mjs tests/ops-chain-watch.test.mjs tests/ops-tokens.test.mjs tests/ops-load.test.mjs tests/ops-program-watch.test.mjs tests/install.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-unchanged
    text: "tests/ops-ui.test.mjs has a static rule, like its ops_fzf flag rule, that fails when any file under bin, lib, ops, zsh or plugin other than ops/style.sh and ops/style.mjs contains a raw escape sequence; and a test that with NO_COLOR set (https://no-color.org) every role in both modules is empty and the glyphs stay, so a view renders plain."
    check:
      command: "node --test tests/ops-ui.test.mjs && ! grep -rlE '\\\\(033|e|x1b)\\[' bin lib ops zsh plugin --include='*.mjs' --include='*.sh' --include='*.zsh' | grep -v -e ops/style.sh -e ops/style.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    text: "docs/STYLE.md is the style guide: the palette roles and their hex values (one table, the same values as ops/style.sh), when each role is used (accent for the thing the operator acts on, dim for a child process's output, warn and fail as the toast uses them), the glyph set and what each means, the spinner, counter and bar conventions from ops/progress.sh and ops/chain_watch.mjs, the header and footer rules ops_fzf enforces, and where the wordmark goes once NF-MV3IAFK5FX90 lands. Every path and role it names exists. Review item: the guidance is reviewed in the pull request; the check proves only that the headings and the hex values are there."
    check:
      command: "for s in Palette Glyphs Progress Layout; do grep -q \"^## $s\" docs/STYLE.md || exit 1; done && for h in $(grep -oE '#[0-9a-f]{6}' ops/style.sh | sort -u); do grep -q \"$h\" docs/STYLE.md || exit 1; done"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes, shellcheck -S warning on ops/style.sh and zsh -n on the changed zsh files included."
    check:
      command: "npm test && shellcheck -S warning ops/style.sh"
      expected_exit: 0
---

Every Ops surface colours its own output: ops/backlog_view.mjs:350, ops/clean_view.mjs:61, ops/load.mjs:21,
ops/chain_watch.mjs:325, ops/tokens.mjs:417 and the zsh files each define their own bold/dim/colour helpers, and raw
escapes sit in eleven files. The only shared style is OPS_FZF_COLORS in ops/fzf_style.sh:23, which matches the
Ghostty theme. So a colour chosen in one pane drifts from the next, nothing honours NO_COLOR, and there is nowhere
to write down what the glyphs and colours mean. This task is the base for the premium-feel work: the wordmark
(NF-MV3IAFK5FX90) and the shared Markdown renderer (EN-MV3IAG6AWQ82) build on it.

Surfaces: ops/style.sh (new), ops/style.mjs (new), docs/STYLE.md (new), every ops/*.mjs, ops/*.sh and ops/*.zsh
that colours output, lib/operator-help.mjs if it does, tests/ops-ui.test.mjs.

Agent decision (2026-10-11, yolo): two files, one per language, not a generator. Why: ops_view.sh runs as plain
`sh` twice a second and cannot call node for its palette, and the .mjs views cannot source sh; two files that a
test keeps equal (the hex set in each must match) is the smallest shape. Alternatives: generate style.sh from
style.mjs at `orbit update` (rejected: a generated file in the installed copy the guard then has to explain);
one JSON file both read (rejected: sh would need jq on every tick).

Agent decision (2026-10-11, yolo): kind refactor, with the style guide as a docs criterion. Why: nothing the
operator sees changes in this task; the visible changes come in the tasks that depend on it.

Agent decision (2026-10-12, yolo): keep existing SGR and prompt-token output through the shared modules,
including a shared formatter for the terminal hint whose source contract is pinned by an unchanged test.
Why: this unit is a refactor and its predecessor assertions must remain intact. Alternatives: recolour all
callers with true-colour escapes or rewrite the source assertion (rejected: visible change or broken unit rule).
Nonempty NO_COLOR also disables emphasis and forces plain Git previews, as the task's plain-view criterion requires.

Agent decision (2026-10-12, yolo): the premise question is withdrawn and the two source pins are rewritten. Why:
AC1's "no assertion was edited" names eight test files, and the plan's style-module rule names the same files;
tests/ops-brainstorm.test.mjs and tests/ops-tooling.test.mjs are not among them, so both rules permit replacing
their two `\033[..m` row pins with pins on the same rows coloured through ops/style.sh (`${OPS_BRIGHT_WARN}`,
`${OPS_INFO}`). The rendered bytes are unchanged and still asserted by the rows' output tests. Alternatives: ask
the operator (rejected: a plan-rule reading, not a product question); drop the raw-escape rule (rejected: it is
the point of the task). Finished from the unit's branch feat/p3-ops-surfaces-unit-1 (PR #211) by the program
session, and EN-MV3IAG6AWQ82, NF-MV3IAFK5FX90 and EN-MV3IAFOHJG2B are un-routed with it.

Source: the 2026-10-11 brainstorm "Explore how to make orbit redeployable and productised"
(~/orbit-dev-ideas/2026-10-11-explore-how-to-make-orbit-redeployable-and-produ.md), thread 3.
