---
id: BF-MX5XH4D8HIYW
title: Fix Ops BACKLOG cold-start false error and the unbounded unknown-lanes wall on custom-CLI projects
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-02
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: 'Five regressions fail on the parent commit (06188c1) and pass after the fix: (1) `readLanes` on a project with its own backlog CLI whose `list --json` answers open rows only, with DONE and WONTFIX task files under `docs/backlog/archive/**` on the base and exit-0 runs whose worktrees CLEAN UP removed, returns rows where `lanesUnavailable` is empty and `failedLanes` is `[]` (tests/orbit-status.test.mjs); (2) a removed worktree is never called landed without proof: a branch with commits the base lacks, a remote branch ahead of a landed local one, and no branch left with the task still open each stay `unknown` and `needs_operator`, a folder that still exists keeps "not supplied", and an open CLI row outranks an archived DONE (tests/orbit-status.test.mjs); (3) `laneOutcomes` gives `ended` for an exit 0 in a gone, landed worktree and `unknown` with "the worktree is gone and its branch is not known to have landed" otherwise, and a registry job for a gone worktree adds no missing-launch row (tests/lane-outcomes.test.mjs); (4) `lanesUnavailable` names five unknown lanes and counts the rest as `+N more`, through `lanesRow` and `lanesText` too (tests/for-you.test.mjs); (5) `publish` with the agents source `missing` leaves `unavailable.__backlog__` and `unavailable.__worktrees__` empty and `ops_view.sh pane` shows the loading spinner, while `failed` and `expired` still write "Local snapshot unavailable; waiting for a local refresh." (tests/for-you.test.mjs).'
    check:
      command: node --test tests/orbit-status.test.mjs tests/lane-outcomes.test.mjs tests/for-you.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes; final-head ci-ok is the evidence.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - kind: path
      ref: ops/lane_status.mjs
    - kind: path
      ref: lib/lane-outcomes.mjs
    - kind: path
      ref: ops/for_you.mjs
    - kind: path
      ref: ops/ops_view.sh
  outputs:
    - kind: path
      ref: ops/lane_status.mjs
      ac:
        - AC1
    - kind: path
      ref: lib/lane-outcomes.mjs
      ac:
        - AC1
    - kind: path
      ref: ops/for_you.mjs
      ac:
        - AC1
  effects:
    writes:
      - ops/lane_status.mjs
      - lib/lane-outcomes.mjs
      - ops/for_you.mjs
      - docs/DRAIN.md
      - docs/OPS-MENU.md
      - tests/orbit-status.test.mjs
      - tests/lane-outcomes.test.mjs
      - tests/for-you.test.mjs
  capabilities:
    required:
      - node-tests
    tier_hint: frontier
  consequence: low
  complexity: ordinary
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 12.46505, session: 0b579eff-a271-440f-aee8-19a848dcbb37, usage: { input: 100, cache_creation: 172395, cache_read: 6554950, output: 49224 }, context_pct: 18.5 }
---

Reported as issue #172. In an adopted project that keeps its own backlog CLI and archives closed task
files under its backlog folder, the Ops menu's BACKLOG preview shows two false errors in a row each time Ops opens or
returns from BACKLOG:

1. "Local snapshot unavailable; waiting for a local refresh." for the two to six seconds before the first local
   collection ends, where the loading spinner belongs.
2. Then `lanes: unavailable` followed by every old dispatch in the state folder (about 230 of them), each with "the
   worktree's state was not supplied": an unbounded block of failure-coloured text across the pane and the header.

## Root cause (BF-MX5XH4D8HIYW, recorded by the executing agent)

Hypothesis, stated before the fix: neither message reports a failure. Each comes from a reader that hands a later
stage less than that stage's contract asks for. Refuted if the regression tests built from the reported inputs passed
on the parent commit. Each of the five tests below failed on the parent (06188c1) and passes with the fix. Read-only
against the reporting project's state folder, the parent gave 223 of 240 lanes `unknown` and a 12,263-character
summary; the fix gives none and an empty summary, in the same read time (about 3.5 s, within the noise).

1. Cold start. Leaving BACKLOG runs `_ops_cache_stop`, which removes the cache, and `_ops_cache_start` publishes
   before the first `_ops_local_collect` ends. `freshness()` (ops/for_you.mjs:28) reads the absent agents source as
   `{ available: false, reason: 'missing' }`, and `publish()` wrote the unavailable message for anything not
   available. `ops_view.sh` shows a non-empty `unavailable.<key>` ahead of its loader. Fix: `publish()` leaves the
   file empty for `missing`, so the pane falls through to the spinner; `failed` (a collection that failed or timed
   out) and `expired` still write the message. HOME already read `missing` as "reading" (ops/for_you.mjs `sourceState`).
2. Closed tasks. `laneOutcomes` asks for every task as the base holds it, closed ones too. `readLanes`
   (ops/lane_status.mjs) read the base's task files only for the built-in backlog; for a project CLI it passed
   `list --json`, which may answer open rows only. Every archived task then read as orphaned and its DONE never
   cleared a verdict. Fix: for a project CLI with `backlog.dir`, also read `id` and `status` from the front matter of
   each Markdown file under that folder on `origin/<base>` and join the two, the CLI's row winning. The base read is
   lenient there (a project names and writes its files as it likes) and its failure leaves the CLI's answer as it was.
3. Removed worktrees. `laneOutcomes` asks for `gone` and `landed` on a worktree that is no longer one. `readLanes`
   supplied only what `git worktree list` holds, so an exit 0 in a worktree CLEAN UP had removed found no facts and
   read "not supplied"; the reader's `tree.gone && tree.landed` branch was unreachable. Fix: after a first read of
   the records, a worktree a record names that Git does not list and whose folder is gone is supplied as gone, and
   as landed only on proof: the task is DONE on the base, or a branch is still held for the run (the one the record
   names, else those naming its task id), locally or on origin, and every such branch is merged into
   `origin/<base>`. No branch and no DONE proves nothing and stays `unknown`, now saying the worktree is gone.
4. Unbounded summary. `lanesUnavailable` joined every unknown lane into one line, which the header and the pane
   print whole. Fix: it names five and counts the rest.

Siblings searched: the other `readLanes` callers (`orbit status`, `orbit dispatch status`) read through the same
function and get the corrected rows; no other reader takes `list --json` for the whole backlog
(ops/einstein_brief.mjs already says `list` leaves the archive out); `freshness`'s other reader of `missing`
(`sourceState`) already treats it as reading. In `laneOutcomes`, the registry-job pass matched worktrees by branch
and would have invented a "launch record is missing" row for a gone worktree once those are supplied, so it now
skips them. No found work minted.

Agent decision (2026-12-02): a worktree Git still lists but whose folder was deleted by hand (prunable) is left as it was, "the worktree's state could not be read". Why: the report is about worktrees CLEAN UP removed, which Git no longer lists, and the reporting project has none of the other kind. Alternatives: treat a listed, missing folder as gone too (rejected: a different cause with its own remedy, `git worktree prune`, and no evidence it occurs); prune such entries during the read (rejected: the lane read writes nothing).
Agent decision (2026-12-02): WONTFIX on the base does not clear a verdict; only DONE does, as before. Why: a WONTFIX task whose worktree is gone settles through its branch, and the clearing rule belongs to `laneOutcomes`, which this task leaves alone. Alternatives: clear on any closed status (rejected: it would hide an unlanded branch of an abandoned task, which is work an operator may want back); call a gone worktree landed when no branch is left (rejected: a deleted branch is not proof its commits reached the base).
Agent decision (2026-12-02): the base read for a project CLI swallows its own failure and keeps the CLI's rows. Why: before this task those rows were the whole answer, so a project whose base ref is missing must read no worse than it did. Alternatives: fail the lane read as the built-in backlog does (rejected: it would turn a working read into `lanes: unavailable` for a project that never had the folder on its base); skip the read unless the folder exists on the base (rejected: a second Git call to predict what the first one reports).
