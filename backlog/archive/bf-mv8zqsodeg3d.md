---
id: BF-MV8ZQSODEG3D
title: "MINT's description prompt under the Ops menu fails with vared: ZLE not enabled and mints with no description"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Run from the Ops menu with no $VISUAL or $EDITOR (the zsh context `_wt_mint` actually runs in there, where ZLE is not enabled), `_wt_mint_desc` (ops/agents.zsh:373) reads a multi-line description from the terminal, or, when it cannot, says so and offers the editor path. It never prints `vared: ZLE not enabled` and goes on to mint with an empty description. A test in tests/ops-backlog.test.mjs runs `_wt_mint_desc` under a non-ZLE zsh with the real `vared` (the existing case at :887 stubs `vared`, which is why this was never caught) and asserts the description reaches REPLY, or that a refusal names the editor route; it fails on the code before the fix."
    check:
      command: node --test tests/ops-backlog.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Seen in the operator's Ops activity log (MINT, 22:42:47, the night BF-MV6M3S1L7B6R was minted):

```
Describe it (optional): what is wrong or wanted, and what done looks like. A paste keeps its line breaks;
alt-enter starts a new line, enter mints, enter on an empty line skips it. (Set $EDITOR to write it in your editor.)
_wt_mint_desc:vared:6: ZLE not enabled
minting: a worktree from origin/main, its dependencies, then the backlog task…
```

`vared` (ops/agents.zsh:380) needs the zsh line editor, which is off when the function runs from the Ops menu's
loop (fzf's execute, or a non-interactive subshell). It fails, `text` stays empty, and `_wt_mint_desc` returns 0
with an empty REPLY, so MINT goes on as if the operator skipped the description. The code's own comment
(:369-371) explains why the description matters: a cut description once made a minting session build a criterion
from a fragment (BF-MV3FHHWZD479). The test at tests/ops-backlog.test.mjs:887 replaces `vared` with a stub, so the
suite never runs the real builtin.

Root-cause hypothesis: the Ops menu runs actions where `[[ -o zle ]]` is false. Confirm by printing `$options[zle]`
at the top of `_wt_mint_desc` from the menu.

Possible fixes, for the implementer to choose and record: enable ZLE for the prompt (`zmodload zsh/zle` and an
interactive read on /dev/tty), fall back to a plain multi-line `read` loop on /dev/tty ending at an empty line or
EOF, or default to an editor (`${VISUAL:-${EDITOR:-vi}}`) when ZLE is off.

## Root cause (confirmed 2026-10-16)

The Ops menu runs every action through `_ops_run` (ops/ops_menu.zsh), which puts the action on the left side of a
pipeline (`{ "$@" } 2>&1 | node activity.mjs record`). zsh forks that side as a subshell and turns its line editor
off there (`entersubsh` sets `opts[USEZLE] = 0`) while the shell stays interactive, and `vared` refuses exactly that
combination: `if ((interact && unset(USEZLE)) || ...) zwarnnam(name, "ZLE not enabled")` (zsh 5.9,
Src/Zle/zle_main.c, bin_vared). `setopt zle` cannot undo it: the subshell has no `shout`, so `dosetopt` refuses
the option (Src/options.c). `_wt_mint_desc` then ignored vared's status and returned 0 with REPLY empty, so MINT
went on as if the description had been skipped. The hypothesis above (`[[ -o zle ]]` is false there) holds.

Evidence: on a pseudo-terminal, `zsh -f -i -c '{ print $options[zle]; vared text } | cat'` prints `off` and
`vared: ZLE not enabled`; with `setopt zle` first, `can't change option: zle`. The regression tests
(tests/ops-backlog.test.mjs: "R7: MINT under the Ops menu…" and "MINT description with no terminal to ask on…")
reproduced the activity log line for line on the parent commit (8023ea2): `_wt_mint_desc:vared:6: ZLE not enabled`,
then `minting: …` with no description. Command: `node --test --test-name-pattern BF-MV8ZQSODEG3D tests/ops-backlog.test.mjs`.

Fix: `_ops_vared` (ops/agents.zsh). Where ZLE is on, the shell's own vared. Where it is off and /dev/tty opens, a
non-interactive `zsh -f -c` child runs the same vared: a non-interactive shell skips the check above and, with no
terminal of its own, its vared opens /dev/tty itself (bin_vared's `SHTTY == -1` branch). A 3 KB single-line paste
with a blank line in it arrived whole through it on a pseudo-terminal. With no terminal at all it returns 2 and
`_wt_mint_desc` cancels the mint, naming $VISUAL/$EDITOR; vared failing for another reason returns 1 and cancels
the same way. The test at :887 now stubs `_ops_vared`, and the two tests above run the real vared.

## Agent decisions

Agent decision (2026-10-16, yolo): keep the vared prompt and run it in a non-interactive zsh child on /dev/tty where ZLE is off; with no terminal, cancel the mint and name the editor route. Why: the operator's flow stays as documented (a paste keeps its line breaks, alt-enter, enter on an empty line skips) and ZLE has no line-length limit, so nothing is cut. Alternatives: a plain `read` loop on /dev/tty ending at an empty line or EOF (rejected: a blank line ends a paste with paragraphs early, and canonical-mode input cuts a line at 1024 bytes on macOS, the cut class of BF-MV3FHHWZD479); defaulting to `${VISUAL:-${EDITOR:-vi}}` when ZLE is off (rejected: forces vi on an operator who set no editor and loses enter-to-skip); `setopt zle` in the subshell (rejected: zsh refuses it there, verified).

## Siblings

The no-fzf fallbacks `new task name:` (_wt_mint), `brainstorm topic:` and `claude or codex:` (_wt_brainstorm),
`program_plan, program_status or run_status:` (_wt_batch) and `consolidate, review or swap:` (_ops_memory,
ops/ops_menu.zsh) call vared bare and ignore its status. They would fail the same way under _ops_run, but only
without fzf, and the menu itself needs fzf to open; from the shell (`wt mint`) ZLE is on. Found work: CH-MV9LQ8JDTX5F.
