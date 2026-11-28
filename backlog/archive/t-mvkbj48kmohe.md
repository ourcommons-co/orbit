---
id: T-MVKBJ48KMOHE
title: ops/style.sh emits SGR escapes to piped stdout unless NO_COLOR is set
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-23
origin: { by: agent, program: 2026-10-23-1, run: 2026-10-23-1-bf-ops-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With NO_COLOR and FORCE_COLOR unset and stdout not a TTY, sourcing ops/style.sh from sh, bash or zsh leaves every OPS_SGR_* role (OPS_OK, OPS_RESET, OPS_ACCENT and the rest) empty; with FORCE_COLOR=1 (or a TTY) they carry SGR codes; a nonempty NO_COLOR always wins, and FORCE_COLOR=0 turns colour off, matching ops/style.mjs. A named test in tests/ops-ui.test.mjs, 'shared output style: ops/style.sh piped stdout is plain unless colour is forced', sources the file in each available shell with stdout piped and asserts byte 0x1b absent unforced, present under FORCE_COLOR=1, absent under FORCE_COLOR=0 and under NO_COLOR=1 with FORCE_COLOR=1. It fails on the code before the fix."
    check:
      command: "test -z \"$(env -u NO_COLOR -u FORCE_COLOR sh -c '. ./ops/style.sh; printf %s \"$OPS_OK$OPS_RESET\"')\" && test -n \"$(env -u NO_COLOR FORCE_COLOR=1 sh -c '. ./ops/style.sh; printf %s \"$OPS_OK$OPS_RESET\"')\" && grep -q 'ops/style.sh piped stdout is plain unless colour is forced' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Interactive shell producers whose styled rows reach fzf, a cache file or a preview through a pipe keep their colour by selecting it explicitly (FORCE_COLOR defaulted within their function scope, as ops/backlog.zsh, ops/agents.zsh and ops/ops_menu.zsh already do for the Node side), and the shell fixtures in tests/ops-ui.test.mjs and tests/ops-tooling.test.mjs that assert escapes under a piped stdout set FORCE_COLOR=1 themselves; both files pass."
    check:
      command: node --test tests/ops-ui.test.mjs tests/ops-tooling.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-27-1-ops-fixes-0-1, unit: 1, model: "claude-opus-5-5[1m]", harness: claude, reason: "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27", pr: 823, cost_usd: 9.45, cycle_minutes: 86, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

ops/style.sh, the sh/bash/zsh side of the shared Ops palette, decides colour from NO_COLOR alone:
`ops_sgr` (ops/style.sh:17-20) prints `\033[<n>m` whenever NO_COLOR is empty, and every OPS_SGR_* role is built
from it at source time. So a shell-rendered Ops row written to a file, a pipe or a scheduled tick carries escapes
unless the caller sets NO_COLOR. BF-MV60OAWALZ9T fixed the same defect in ops/style.mjs (merged in #598, program
2026-10-23-1, bf-ops unit 1) and listed this sibling as found work, out of its scope.

Reproduced on main at 0b90f4f (2026-10-23): `env -u NO_COLOR -u FORCE_COLOR sh -c '. ./ops/style.sh; printf %s
"$OPS_OK$OPS_RESET"' | od -An -c` prints `033 [ 3 2 m 033 [ 0 m` in sh, bash and zsh alike.

Root-cause hypothesis: the `[ -z "${NO_COLOR:-}" ]` test in `ops_sgr` is the whole decision; nothing checks
whether stdout is a terminal or reads FORCE_COLOR. Confirm with AC1's first command before the fix (it prints the
escapes, so `test -z` fails).

Two traps for the fix:

- Decide once at source time, before the `$(ops_sgr ...)` substitutions: inside a command substitution stdout is
  always a pipe, so a `[ -t 1 ]` inside `ops_sgr` would turn colour off everywhere. Keep the same precedence as
  ops/style.mjs: nonempty NO_COLOR off, FORCE_COLOR=0 off, other nonempty FORCE_COLOR on, else `[ -t 1 ]`.
- fzf rows, previews and cache files are produced through pipes. The Node producers now get colour from
  `local -x FORCE_COLOR=${FORCE_COLOR-1}` in ops/backlog.zsh:41, ops/agents.zsh:689,1280,1305 and
  ops/ops_menu.zsh:923; check that every shell producer sourcing ops/style.sh (ops/fzf_style.sh, ops/progress.sh,
  ops/ops_view.sh, ops/agents.zsh, ops/backlog_refresh.mjs's shell call) sources it inside such a scope, or
  re-sources it there, so interactive views keep colour (AC2).

Out of scope, list as found work if they misbehave: `OPS_GIT_COLOR` (ops/style.sh:13), which colours git
previews that fzf renders through a pipe, and `OPS_CLEAR_LINE`, a control sequence rather than a colour.

Tests that prove it: the AC1 named test next to 'shared output style: piped stdout is plain unless colour is
forced, with NO_COLOR taking precedence' in tests/ops-ui.test.mjs, looping over sh, bash and zsh (skip zsh when
absent, as the NO_ZSH tests do), run once against the parent commit to see it fail; and the existing shell
fixtures in tests/ops-ui.test.mjs and tests/ops-tooling.test.mjs, given FORCE_COLOR=1 where they assert escapes.

Agent decision (2026-10-23, yolo): mint this as a separate agent-owned BF task at the bf-ops boundary rather than reopening BF-MV60OAWALZ9T. Why: that task's fix is merged and its route concerns only its own AC1 check, while the shell side has its own file, fixtures and callers. Alternatives: widen BF-MV60OAWALZ9T (rejected: it is routed to the operator and its unit has ended); record it as found-held only (rejected: a mint slot was granted and the cause is reproduced, so the task is ready to plan).

Cause (2026-10-28, run 2026-10-27-1-ops-fixes-0-1 unit 1): confirmed. AC1's first command failed on ee7608d5 (sh,
bash and zsh printed `033 [ 3 2 m 033 [ 0 m` to a pipe), and the new named test failed there on `sh, piped default:
escape byte` and on `sh, forced off on TTY` (FORCE_COLOR=0 still coloured a terminal). `ops_sgr`'s
`[ -z "${NO_COLOR:-}" ]` was the whole decision. The fix reads the decision once at source time into `OPS_COLOR`
(nonempty NO_COLOR off, FORCE_COLOR=0 off, any other FORCE_COLOR on, else `[ -t 1 ]`) and `ops_sgr` reads that flag,
so the `$(ops_sgr ...)` pipes no longer decide. With it, fzf children that re-source the palette went plain where no
caller had selected colour (WORKTREES' reload `_wt_list` and preview `_wt_preview` when `wt` runs outside ops), so
`ops_fzf` now defaults FORCE_COLOR for every picker; ops and BACKLOG already did for their caches. Four zsh fixtures
that call the menu producers directly, outside ops, and tests/ops-contrast.test.mjs's shell cases now set
FORCE_COLOR=1 themselves; ops-contrast's assertion that "shell still selects styling from NO_COLOR alone" pinned this
bug and now expects FORCE_COLOR=0 to be plain.

Agent decision (2026-10-28, yolo): an empty FORCE_COLOR turns shell colour on, as ops/style.mjs and ops/program_viewport.zsh do, although the trap note above says "other nonempty FORCE_COLOR on". Why: AC1 asks the shell to match ops/style.mjs, and tests/ops-contrast.test.mjs pins an empty FORCE_COLOR as colour for JavaScript. Alternatives: treat an empty FORCE_COLOR as unset (rejected: the two modules would disagree in one environment); treat it as off (rejected: neither module nor the FORCE_COLOR convention does).
Agent decision (2026-10-28, yolo): AC2's fzf children get colour from one `local -x FORCE_COLOR=${FORCE_COLOR-1}` in ops_fzf rather than a scope in each picker. Why: every picker's fzf draws on the terminal with --ansi, and its reloads, previews and footers reach it through pipes; one line in the shared picker also covers the next picker. Alternatives: a FORCE_COLOR scope in each picker that lacks one (_wt_pick, the brainstorm engine picker, the engine picker) (rejected: each new picker would have to remember it); forcing colour inside each reload and preview command string (rejected: more binding strings changed for the same rule).
Agent decision (2026-10-28, yolo): fixtures that call menu producers directly set FORCE_COLOR=1 per run, not in zshFixture's shared env. Why: AC2 asks the fixtures that assert escapes to select colour themselves, as ops does. Alternatives: FORCE_COLOR in zshFixture's env (rejected: every zsh fixture would run forced and hide the plain default); a FORCE_COLOR scope in _ops_menu_state (rejected: production reaches it only through ops, which already selects colour).
