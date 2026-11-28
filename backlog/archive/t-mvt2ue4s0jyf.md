---
id: T-MVT2UE4S0JYF
title: AGENT.md's one-shell start skips the open-PR pause under zsh and stops on an empty TASK_IDS under Bash 3.2
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Under zsh 5.9, as under Bash, chain/briefs/AGENT.md section 2's one-shell start exits 0 before `git fetch` and `git worktree add` when `gh pr list` returns an open PR whose `headRefName` matches `RUN_BRANCH_GLOB` (glob `fixture-branch-*`, branch `fixture-branch-1`). A named test in tests/base-verdict.test.mjs, 'T-MVT2UE4S0JYF: the one-shell start pauses on a run's open PR under <shell>', runs the recipe extracted from AGENT.md under bash and zsh with captureStart's fixture and that open-PR answer, and asserts exit 0, a `gh pr list` trace and no `git fetch` trace; it fails on the brief before the fix under zsh (the start reaches `git fetch`). The recipe still runs unchanged under Bash."
    check:
      command: "grep -q \"pauses on a run's open PR under\" tests/base-verdict.test.mjs && node --test tests/base-verdict.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Under macOS's Bash 3.2 with `set -u`, a start resumed with `TASK_IDS=()` (every task dropped) reaches `orbit chain run log \"$RUN\" unit-start` with `\"tasks\":[]`, so the run refuses it and the agent logs `unit-dropped` as the brief says, instead of exiting 1 on `TASK_IDS[@]: unbound variable`; zsh and Bash 5 still reach it too. A named test in tests/base-verdict.test.mjs, 'T-MVT2UE4S0JYF: an empty TASK_IDS reaches unit-start under <shell>', runs the extracted recipe with `TASK_IDS=()` under bash, /bin/bash when it is 3.2, and zsh, and asserts exit 0 and a `unit-start` payload with an empty `tasks` array; it fails on the brief before the fix under Bash 3.2."
    check:
      command: "grep -q 'an empty TASK_IDS reaches unit-start under' tests/base-verdict.test.mjs && node --test tests/base-verdict.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.028944, session: 42813c71-6f1e-4668-b154-0afd11c02cdb, usage: { input: 60, cache_creation: 102742, cache_read: 3230639, output: 28032 } }
---

Found while closing T-MVIBO5UDCNG2 (2026-10-29). That task's brief change states the one-shell start's shell
contract: it runs in the agent's tool shell, Bash or zsh (a Claude tool shell is the login shell, often zsh on
macOS). Two other lines of the same recipe (chain/briefs/AGENT.md section 2) break that contract:

1. **zsh skips the open-PR pause.** `case "$pr_branch" in $RUN_BRANCH_GLOB) exit 0 ;;` relies on Bash treating an
   unquoted expansion in a case pattern as a glob. zsh treats it literally unless GLOB_SUBST is set, so with
   `RUN_BRANCH_GLOB='feat/run-*'` and an open `feat/run-3` the pattern never matches. A zsh start then goes on to
   `git fetch`, creates unit n's worktree and starts the unit while an earlier unit's pull request is still open,
   skipping step 1's finish-first rule and printing nothing about it. Observed 2026-10-29 on macOS: `bash` prints
   `matched`, `zsh` (5.9) prints `nomatch` for the same lines. `[[ $pr_branch == $RUN_BRANCH_GLOB ]]` behaves the
   same way in zsh, so it is not a fix; `${~RUN_BRANCH_GLOB}` is zsh-only (Bash: bad substitution). An `eval`ed
   `case` matched in both shells; a portable option that leaves the glob pinned (ShellCheck SC2254's disable
   comment) is the fix's choice.
2. **Bash 3.2 stops on an empty TASK_IDS.** The brief says "with none retained, step 3's refused `unit-start` leads
   to its `unit-dropped` line", so a resumed start runs the tail with `TASK_IDS=()`. Under `set -u`, Bash before
   4.4 (macOS's /bin/bash is 3.2.57) fails `for task in "${TASK_IDS[@]}"` with `TASK_IDS[@]: unbound variable`
   and exits 1 before `backlog-refreshed`. `${TASK_IDS[@]+"${TASK_IDS[@]}"}` iterated nothing on the empty array
   and both elements of `(a 'b c')` under Bash 3.2 and zsh 5.9 in the same probe. The same pattern was fixed for
   ops_fzf in BF-MVSRDMHZEF4E.

Tests that prove it: in tests/base-verdict.test.mjs, beside T-MVIBO5UDCNG2's `captureStart` cases, extend that
fixture so its `gh` stub can answer one open PR on the run's branch glob and its `TASK_IDS` can be empty. Run each
named case against the brief before the fix first: AC1's zsh case reaches `git fetch`; AC2's Bash 3.2 case exits 1
with `unbound variable`. Keep a failure mode: an open PR on an unrelated branch still lets the start reach
`unit-start` under both shells. Only section 2 of the brief changes; CH-MVRU3BNCMZEH also edits section 2, so the
two land serially, one brief section per pull request.

## Investigation

Reproduced 2026-10-29 on the parent commit 4791f638 with
`node --test --test-name-pattern=T-MVT2UE4S0JYF tests/base-verdict.test.mjs` (macOS, zsh 5.9, /bin/bash 3.2.57):
the open-PR case fails under zsh (`git fetch after the open PR`: the trace has `git fetch rc=0`), and the empty
TASK_IDS case fails under `bash` and `/bin/bash` (`line 128: TASK_IDS[@]: unbound variable`, exit 1). The
unrelated-branch case and the zsh empty case pass.

Hypothesis (one root cause per symptom, both in chain/briefs/AGENT.md section 2's recipe):
1. Line 156, `$RUN_BRANCH_GLOB) exit 0 ;;`: zsh uses the value of an unquoted parameter expansion in a case pattern
   as literal text unless GLOB_SUBST is set (Bash always uses it as a pattern), so `fixture-branch-*` never matches
   `fixture-branch-1`. Confirmed if `setopt glob_subst` under zsh alone makes the zsh case pause before `git fetch`;
   refuted if it still reaches it.
2. Line 172, `for task in "${TASK_IDS[@]}"`: Bash before 4.4 reports an empty array's `[@]` expansion as unbound
   under `set -u`. Confirmed if `${TASK_IDS[@]+"${TASK_IDS[@]}"}` lets Bash 3.2 reach `unit-start` with
   `"tasks":[]`; refuted if 3.2 still stops.

## Cause

Both hypotheses held. (1) With `if [ -n "${ZSH_VERSION:-}" ]; then setopt glob_subst; fi` before the open-PR loop,
zsh 5.9 matches `fixture-branch-1` against `fixture-branch-*` and exits 0 before `git fetch`, as Bash does; Bash never
runs the line, and `other-branch-1` and `feat/fixture-branch-1` still miss the anchored glob in both shells. (2) With
`for task in ${TASK_IDS[@]+"${TASK_IDS[@]}"}`, /bin/bash 3.2.57 iterates nothing on `TASK_IDS=()` and logs
`unit-start` with `"tasks":[]`, so the run's refusal and the brief's `unit-dropped` line are reachable again. A probe
with GLOB_SUBST on showed the guarded loop keeps `(a 'b c')` as two words and leaves `'zz-*'` and `'$HOME'` unglobbed
in both shells, so the two fixes do not interact. Evidence: the seven T-MVT2UE4S0JYF cases in
tests/base-verdict.test.mjs fail as described on 4791f638 (zsh open-PR case; `bash` and `/bin/bash` empty cases) and
pass after the change; the extracted recipe passes `shellcheck -S warning` and `zsh -n`.

Siblings: none. `BACKLOG` is always set non-empty; no other brief, skill or tracked shell file matches against a glob
held in a variable; the only other bare `[@]` hits are a historical zsh plan under docs/superpowers/plans/.

Agent decision (2026-10-29, yolo): match the plan's glob in zsh by turning on GLOB_SUBST behind a `ZSH_VERSION` test, keeping the `case` line and its SC2254 comment unchanged. Why: one code path for both shells, and GLOB_SUBST gives zsh Bash's reading of unquoted expansions, which every other expansion in the recipe already quotes. Alternatives: an `eval`ed `case` (rejected: git allows `$(`, `;` and `)` in branch names, so a plan's branch would be run as code or break the statement); splitting the glob into a prefix and suffix around `*` (rejected: changes the brief's `RUN_BRANCH_GLOB` contract and the plan's matching rule for one shell's sake).
