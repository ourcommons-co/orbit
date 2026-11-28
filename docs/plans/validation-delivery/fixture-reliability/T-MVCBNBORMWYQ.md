# T-MVCBNBORMWYQ: keep sibling fzf terminal modes intact

Base: `263d70c` (merged unit 8). Scope: MEMORY topic, NOT LANDED rows,
MINT work-type picker. Runtime changes are limited to those three callers.

## Cause and correction

Each Node producer inherited terminal stdin/stderr before fzf initialized raw
mode, then restored its saved canonical/echo flags when it exited. The three
callers now follow BACKLOG's existing `</dev/null 2> >(cat >&2)` pattern: stdout
streams as before and producer diagnostics still reach the terminal through cat.
The shared fzf style and existing BACKLOG/prompt PTY helpers are unchanged.

MINT also had a trailing `cut -f1` that masked fzf's Escape exit status with its
own success. The type code is now extracted only after checking fzf's status.
The new Escape and producer-error cancellation cases prove that no mint command
or agent tab runs. Successful selection still sends `--type BF` as two words,
passes the literal title, and opens the minting session.

## Regression evidence

Command: `node --test --test-name-pattern='sibling producer:' tests/ops-ui.test.mjs tests/ops-backlog.test.mjs`.

- Final tests with parent runtime files: exit 1, 13/13 fail at
  `producer restored canonical/echo mode beneath fzf`. The fixed source files
  were restored in a finally block before further work.
- Fixed runtime: exit 0, 13/13 pass, no skipped tests. Each producer starts
  before real fzf, waits for the driver's raw-mode acknowledgement, and exits
  before keys are sent. No deadline was widened and no input retried.
- MEMORY's full topic remains visible and Escape returns. A missing snapshot's
  real diagnostic remains visible without an action.
- NOT LANDED opens its selected file through a stub viewer and remains raw,
  resumes with r/R, and returns without resuming on Escape/Enter/q/left.
  Its real configuration-error path remains visible and cancel starts nothing.
- MINT uses real Node/fzf for types; only its earlier title/description and the
  eventual mint/agent launch are stubbed. BF selection, Escape, and a real CLI
  parse error are covered.
- PTYs have a ten-second deadline and bounded draining/reaping teardown.
  HOME and repositories are scratch fixtures; viewers and agents are stubs.

Full output: `T-MVCBNBORMWYQ-parent-red.txt`, `T-MVCBNBORMWYQ-fixed.txt`.
AC1's complete command `node --test tests/ops-ui.test.mjs tests/ops-backlog.test.mjs`
passed 185/185, exit 0. Output: `T-MVCBNBORMWYQ-ac1.txt`.
Both changed zsh files pass individual `zsh -n`; helper JS/Python syntax passes.
Fast scan/review-inventory checks pass 3/3; backlog lint and diff checks pass.

## Review and found work

Independent read-only review found no actionable findings. It checked shell
status and descriptor inheritance, real producer/fzf ordering, diagnostics,
cancellation and bounded teardown. No deferred minor issues.

Ruling on the review's excluded surfaces: other streaming pipelines remain
outside this task's three callers; existing BACKLOG/fzf behavior remains covered
by its unchanged tests and the complete AC1 run. The sibling survey separately
confirmed UNBLOCK's same race on a controlled real producer error path. Program
slot 8 minted BF-MVGBTJ7MX432 for UNBLOCK and individual investigation of the
remaining TOKENS/LOAD/PROGRAMS/configured MERGE QUEUE streams. No prerequisite
or dependency was added to this unit. The follow-up records canonical source
references and a reproduction using the new dedicated helper.

Lesson: none. The terminal ownership invariant is captured in tests and docs.

## Local full suite

- Command: `orbit load run --priority side -- env -u CHAIN_REPO_ROOT -u NO_COLOR npm test`.
- Source revision: `f339998a3eb994535e5d4718a188398755baa33a`; its tree was clean at start.
- UTC start: `2026-10-20T06:55:58.486Z`; end: `2026-10-20T07:04:41.265Z`.
- Exit 0, **2532/2532 passed**, no failures, skips or cancellations.
- Pre/post load checks both returned fit / exit 0 with no stderr. Each independently
  matched exactly one appended sample, including every field of its reading.
  The git-maintenance warning was advisory; no cache state was changed directly.
- Full readings and history verification: `T-MVCBNBORMWYQ-local-suite.json`.
  Full output: `T-MVCBNBORMWYQ-local-suite.txt`. Local paths use placeholders.
- The explicit task requires the installed side-priority slot, which outranks
  the batch brief's default. CHAIN_REPO_ROOT and NO_COLOR were removed only in
  the test child; the launcher environment remained intact for chain commands.
- Runtime and test source were unchanged after this run. Task closure and
  evidence/cursor bookkeeping followed; the first CI publication includes both.
