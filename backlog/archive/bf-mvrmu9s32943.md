---
id: BF-MVRMU9S32943
title: Decide OPS_GIT_COLOR from the piped-output colour rule, not NO_COLOR alone
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: agent, program: 2026-10-27-1, run: 2026-10-27-1-ops-fixes-0-1, unit: 1 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With stdout piped, NO_COLOR unset and colour not forced, sourcing ops/style.sh leaves OPS_GIT_COLOR at `never`, so _wt_preview (ops/agents.zsh:422) and _ops_preview's `__pull__` rows (ops/ops_menu.zsh:86, :93) write no git colour into an unforced pipe; with colour forced (FORCE_COLOR set non-zero, or a terminal) it stays `always`. A named test in tests/ops-tooling.test.mjs, 'shared output style: OPS_GIT_COLOR follows the piped-output rule', fails on the parent commit (always unless NO_COLOR)."
    check:
      command: "grep -q 'shared output style: OPS_GIT_COLOR follows the piped-output rule' tests/ops-tooling.test.mjs && node --test --test-name-pattern='shared output style' tests/ops-tooling.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "T-MVKBJ48KMOHE's cases still pass: piped stdout is plain unless colour is forced, a terminal keeps colour unless FORCE_COLOR=0, and ops_fzf children keep colour through their pipes unless the caller turns it off. This check passes before the change, legitimately: it guards the behaviour the fix must keep."
    check:
      command: node --test tests/ops-tooling.test.mjs tests/ops-contrast.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

**What is wrong.** ops/style.sh:15-16 still sets `OPS_GIT_COLOR=always` unless NO_COLOR is set. T-MVKBJ48KMOHE (PR
#823) made the style roles plain on piped stdout unless colour is forced, but left this one variable on the old rule.
So `_wt_preview` (`git log --color="$OPS_GIT_COLOR"`, ops/agents.zsh:422) and `_ops_preview`'s `__pull__` rows
(ops/ops_menu.zsh:86, :93) write git colour into an unforced pipe, while the style roles around them are plain.

Found by run 2026-10-27-1-ops-fixes-0-1, unit 1 (T-MVKBJ48KMOHE). That unit judged deciding it from OPS_COLOR out of
its scope. Minted at the ops-fixes stage-end boundary of program 2026-10-27-1 (mint slot 16).

**Root-cause hypothesis.** OPS_GIT_COLOR is set before, and apart from, the rule ops/style.sh now uses for its roles.
Confirm with AC1's test on the parent commit.

**Fix shape (the implementer confirms).** Derive OPS_GIT_COLOR from the same decision the style roles use. Where a
caller forces colour into fzf's preview (ops_fzf's FORCE_COLOR), the preview keeps git colour. Check every
`--color="$OPS_GIT_COLOR"` caller still renders as intended in the fzf preview.

## Tests that prove it

- The reported input as its own named case in tests/ops-tooling.test.mjs, beside 'shared output style: ops/style.sh
  piped stdout is plain unless colour is forced': piped stdout, no NO_COLOR, no forcing → OPS_GIT_COLOR is `never`
  (red on the parent commit); forced → `always`.
- A failure mode: FORCE_COLOR=0 on a terminal gives `never`.

## Cause (confirmed 2026-10-29)

Reproduced on the parent commit 13a6eb28 with the AC1 test: `sh -c '. ops/style.sh; printf "<%s>" "$OPS_GIT_COLOR"'`
on a pipe with NO_COLOR and FORCE_COLOR unset printed `<always>`; FORCE_COLOR=0 on a pseudo-terminal printed `<always>`;
an ops_fzf child under FORCE_COLOR=0 printed `<always>`. ops/style.sh:15-16 set OPS_GIT_COLOR from NO_COLOR alone,
before and apart from the OPS_COLOR decision at lines 21-24 that PR #823 gave the style roles. The fix moves the
assignment after that decision and derives it from OPS_COLOR (`never` unless OPS_COLOR is set). Every caller
(`_wt_preview`, ops/agents.zsh:422; `_ops_preview` `__pull__`, ops/ops_menu.zsh:86 and :93) runs in a child that
sources ops/style.sh again under ops_fzf's or ops()'s `FORCE_COLOR=${FORCE_COLOR-1}`, so a picker's preview and the
PULL pane keep git colour; a caller's FORCE_COLOR=0 or NO_COLOR now turns it off there too.

Siblings: none. ops/fzf_style.sh:43 (`OPS_FZF_COLORS=bw` under NO_COLOR) styles fzf's own terminal drawing, not piped
output, and ops/program_viewport.zsh:43 already applies the full rule.

## Agent decisions

Agent decision (2026-10-29, yolo): the new tests live in tests/ops-tooling.test.mjs, as AC1's check requires, although the 'shared output style' cases from T-MVKBJ48KMOHE that the task says to sit beside are in tests/ops-ui.test.mjs. Why: AC1's check greps tests/ops-tooling.test.mjs, and that file already reads ops/agents.zsh and ops/ops_menu.zsh, so it can also pin the callers. Alternatives: tests/ops-ui.test.mjs beside the sibling cases (rejected: AC1's check would fail); both files (rejected: a duplicated contract to keep in step).
