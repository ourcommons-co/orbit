# BF-MVC2RIQE4V7R: control phase-progress rendering clocks

Base: `0feab98` (merged unit 7). Source revision: `6bc183d`.

Final recovery: run `2026-10-20-1-fixtures-0-3` resumed the same branch and
PR #462 after the operator released the history-lock hold in merged PR #464.
Both criteria now pass; the task is closed in this PR. The source is unchanged.

## Reproduction and correction

The original fixture ran a real 0.8-second child and bounded verdict ages with
`[012]s` / `[01]s`, and spinner ages with one digit. Production correctly
subtracts two `date +%s` readings; scheduling delays can exceed those bounds.

The named controlled-clock cases provide a start reading of 1000 and later
readings of 1003 or 1010. With the original verdict assertions retained, both
Bash 3.2 and zsh 5.9 failed on correct `3s` / `10s` success output:

`env -u CHAIN_REPO_ROOT -u NO_COLOR node --test --test-name-pattern='phase progress: controlled' tests/ops-ui.test.mjs`

Exit 1, all four shell/case combinations failed. Full output:
`BF-MVC2RIQE4V7R-elapsed-red.txt`.

After correcting verdict expectations but retaining the original spinner
assertion, 3s passed and both shells failed on the exact ANSI frames containing
`10s`. Same command, exit 1. Full output: `BF-MVC2RIQE4V7R-spinner-red.txt`.

The final fixture asserts exact stdout, including the failed command's exit 3,
its `boom` output after the verdict, parsed stdout, stderr routing and stdin.
It asserts every spinner frame's exact ANSI bytes, elapsed age and glyph order.
Only rendering date reads are controlled. The real animator still sleeps at its
original cadence; a real child waits for two complete frames with a five-second
watchdog, so its lifetime cannot race a fixed sleep or parent scheduling.
HOME, TMPDIR, clock markers and command outputs are scratch-only. Normal buffer
cleanup is asserted; production `ops/progress.sh` and cancellation tests are
unchanged. No existing timeout was increased.

## Verification and review

- AC1: `env -u CHAIN_REPO_ROOT -u NO_COLOR node --test --test-name-pattern='phase progress' tests/ops-ui.test.mjs`,
  exit 0, 12/12 passed, including Bash/zsh INT/TERM cancellation.
  Output: `BF-MVC2RIQE4V7R-ac1.txt`.
- Complete changed file: `env -u CHAIN_REPO_ROOT -u NO_COLOR node --test tests/ops-ui.test.mjs`,
  exit 0, 118/118 passed. Output: `BF-MVC2RIQE4V7R-ops-ui.txt`.
- Independent read-only review found no Critical, Important or Minor issues.
  Its focused controlled-clock command independently passed 6/6.
  Source is ready for full-suite verification; merge readiness is pending that evidence.
- Scan/review-inventory passed 3/3; backlog lint and `git diff --check` passed.
  An initial scan flagged local paths in untracked raw diagnostics; those
  diagnostics and the archived output were sanitized before the final scan.
- Sibling search found no remaining copies of the old phase-progress duration
  bounds. Adjacent preview and toast clock fixtures already control their clocks.
- No shell source changed. Lesson: none.

## First attempt: external blocker

No unit-8 full suite ran in the first attempt. The required pre/post readings must each append a
load-history sample. The real history lock persists, with mtime
2026-10-20T05:53:15.242Z, before this agent's launch. `orbit load check --json`
returns fit / exit 0 while stderr reports `load history: state lock busy`.
The recorded reading at 1792476023891 is independently absent from history.
Reading, diagnostic and inspection: `BF-MVC2RIQE4V7R-load-blocker.json`.

Existing open task T-MVG3L1VVIZOK owns this missing-history evidence fault.
An empty directory and no observed open descriptor do not establish safe
ownership recovery. No cache lock was removed or bypassed. The unit's authority
does not permit real-cache recovery, so BF-MVC2RIQE4V7R is routed ops, AC1 is
marked done, AC2 remains open, and the prepared change remains a draft PR.

## Recovery: local full suite

The operator inspected and recovered the abandoned lock, then released units
8 and 9 in `83c39dc` (PR #464). This recovery merged that main revision into
the existing branch, restored this task's released ownership, and passed the
unit and base-verdict gates before verification. No cache recovery was performed
by this agent; T-MVG3L1VVIZOK remains separate open work.

- Command: `orbit load run --priority program -- env -u CHAIN_REPO_ROOT -u NO_COLOR npm test`.
- Revision: `a93d4f5179cb9facc2a30ef003ca331d58569c25`; only task ownership was
  uncommitted. Test sources are identical to the final head; closure and evidence
  bookkeeping followed this run.
- UTC start: `2026-10-20T06:20:59.879Z`; end: `2026-10-20T06:29:57.087Z`.
- Exit 0: **2519/2519 passed**, zero failed, cancelled, skipped or todo.
- Pre/post `orbit load check --json`: both exit 0, `fit`, normal memory,
  no refusals, unreadable readings or stderr. Advisory: git-maintenance warning.
- Pre reading at `1792477258934`: CPU idle 64%, GPU 1%, 459/2666 processes.
  Post at `1792477797637`: CPU idle 68%, GPU 0%, 445/2666 processes.
- Each reading independently matched exactly one appended history sample,
  including every reading field; a successful capacity verdict alone was not
  treated as proof of recording.
- Full readings and history verification: `BF-MVC2RIQE4V7R-local-suite.json`.
  Complete output: `BF-MVC2RIQE4V7R-local-suite.txt`. Home paths use placeholders.
- Recovery AC1 rerun: 12/12 passed, including Bash/zsh INT/TERM cancellation.
  Scan/review inventory passed 3/3, backlog lint and diff checks passed.

Retain the launcher environment for chain commands; remove CHAIN_REPO_ROOT only
in the test subprocess. Unit 9 must wait for PR #462 to land.
