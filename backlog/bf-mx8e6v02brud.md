---
id: BF-MX8E6V02BRUD
title: Record a headless run's state record through an orbit command, so a file-tool write is no longer refused and lost
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-12-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-12-04-yolo-mode-and-migration-revisit.md", session: 3e4c0768-d48b-491b-8432-18fb9c182e3e }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The bug as reported: the state-record brief sends a headless agent to write a path in the main checkout, which YOLO refuses to a file tool. Now `STATE_RECORD_BRIEF` (lib/state-record.mjs) tells the agent to pipe the record to `orbit dispatch record`, and no longer tells it to write `$ORBIT_STATE_DIR/dispatch/$ORBIT_DISPATCH_RUN/final.json` or to expand the variables in its shell. The test 'BF-MX8E6V02BRUD: the state-record brief names orbit dispatch record, not a path to write' in tests/drain-report-back.test.mjs asserts both and fails on the code before the fix."
    check:
      command: "grep -qF 'BF-MX8E6V02BRUD: the state-record brief names orbit dispatch record, not a path to write' tests/drain-report-back.test.mjs && ! grep -q 'expand them in your shell' lib/state-record.mjs && node --test tests/drain-report-back.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    done: true
    covers: regression-test
    text: "`orbit dispatch record`, run as a child process with `ORBIT_STATE_DIR` and `ORBIT_DISPATCH_RUN` naming an existing run folder under a temporary directory and a valid record on standard input, exits 0 and leaves `final.json` in that run folder, which `readStateRecord` reads as `valid`. It writes through a temporary file in the same folder and a rename, so no partial `final.json` and no temporary file is left behind. Unknown keys are dropped and named on its output, as `validateStateRecord` reports them. The test 'BF-MX8E6V02BRUD: orbit dispatch record writes a valid state record into the run folder' in tests/dispatch-headless.test.mjs proves it."
    check:
      command: "grep -qF 'BF-MX8E6V02BRUD: orbit dispatch record writes a valid state record into the run folder' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC3
    done: true
    covers: regression-test
    text: "Failure modes: with `ORBIT_DISPATCH_RUN` unset, with a run folder that does not exist, and with a run id holding `/` or `..`, the command exits non-zero, says it writes only into the current headless run's folder, and writes nothing. An invalid record exits non-zero, names every fault `validateStateRecord` finds, and leaves an existing `final.json` byte for byte as it was. The test 'BF-MX8E6V02BRUD: orbit dispatch record refuses outside a headless run and refuses an invalid record' in tests/dispatch-headless.test.mjs proves each case."
    check:
      command: "grep -qF 'BF-MX8E6V02BRUD: orbit dispatch record refuses outside a headless run and refuses an invalid record' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs"
      expected_exit: 0
      timeout_s: 900
  - id: AC4
    done: true
    covers: regression-test
    text: "The rule guard is unchanged: the branch does not touch plugin/lib/rule-guard.mjs or the guards that call it, and the test 'BF-MX8E6V02BRUD: under yolo a file-tool write to the run folder in the main checkout is still refused' in tests/rule-guard.test.mjs asserts that `judge` refuses a `Write` whose path is `<main>/.orbit/dispatch/<run>/final.json` in a yolo repository, with the main-checkout reason."
    check:
      command: "grep -qF 'BF-MX8E6V02BRUD: under yolo a file-tool write to the run folder in the main checkout is still refused' tests/rule-guard.test.mjs && node --test tests/rule-guard.test.mjs && git fetch -q origin main && git diff --quiet origin/main...HEAD -- plugin/lib/rule-guard.mjs plugin/hooks/rule-bypass-guard.mjs codex/hooks/pre-tool.mjs plugin/antigravity/orbit/hooks/pre-tool.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC5
    done: true
    text: "docs/DRAIN.md, \"The state record\", says the agent records it with `orbit dispatch record` (the record on standard input), that the command refuses outside a headless run, and why the brief does not name a path: under yolo a file-tool edit in the main checkout is refused. The `orbit dispatch` usage in bin/orbit and lib/operator-help.mjs lists `record`."
    check:
      command: "sed -n '/^### The state record/,/^### /p' docs/DRAIN.md | grep -q 'orbit dispatch record' && grep -q 'dispatch record' lib/operator-help.mjs && grep -qE 'dispatch record|= record' bin/orbit && node --test tests/operator-help.test.mjs tests/operator-docs.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC6
    done: true
    text: "changelog.d/bf-mx8e6v02brud.md has one bullet: after the next `orbit update`, a headless dispatch's brief tells the agent to record its state with `orbit dispatch record`, and a run no longer loses its record when the agent would have used a file tool; there is nothing to opt out of, and a record written to the path by hand is still read."
    check:
      command: "test -f changelog.d/bf-mx8e6v02brud.md && grep -q 'orbit dispatch record' changelog.d/bf-mx8e6v02brud.md"
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: "The whole suite passes; the PR body names the final head's ci-ok run id, head SHA and result."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/state-record.mjs }
    - { kind: path, ref: ops/dispatch_headless.mjs }
    - { kind: path, ref: plugin/lib/rule-guard.mjs }
    - { kind: doc, ref: docs/DRAIN.md }
    - { kind: path, ref: backlog/archive/bf-mv99in272tue.md }
  outputs:
    - { kind: interface, ref: "STATE_RECORD_BRIEF names orbit dispatch record and no path to write", ac: [AC1] }
    - { kind: interface, ref: "orbit dispatch record: validates a state record from stdin and writes final.json atomically into the current headless run's folder, refusing anywhere else", ac: [AC2, AC3] }
    - { kind: interface, ref: "the rule guard still refuses a yolo file-tool write to <main>/.orbit/dispatch/<run>/final.json", ac: [AC4] }
    - { kind: doc, ref: docs/DRAIN.md, ac: [AC5] }
    - { kind: doc, ref: changelog.d/bf-mx8e6v02brud.md, ac: [AC6] }
  effects:
    writes: ["lib/state-record.mjs", "ops/dispatch_headless.mjs", "bin/orbit", "lib/operator-help.mjs", "docs/DRAIN.md", "tests/drain-report-back.test.mjs", "tests/dispatch-headless.test.mjs", "tests/rule-guard.test.mjs", "tests/operator-help.test.mjs", "tests/fixtures/review-coverage.json", "changelog.d/bf-mx8e6v02brud.md", "backlog/bf-mx8e6v02brud.md"]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a2402a-53fd-7271-a54d-9c74ea9b69e5, usage: { input: 188808, cache_read: 4820736, output: 19264 }, context_pct: 23.5 }
---

A headless dispatch's brief asks the agent for a state record, and tells it where to write one:
`$ORBIT_STATE_DIR/dispatch/$ORBIT_DISPATCH_RUN/final.json`, "both variables are set in this session's environment;
expand them in your shell" (`STATE_RECORD_BRIEF`, lib/state-record.mjs:32). Unless `--state` or `ORBIT_STATE_DIR`
says otherwise, that folder is in the main checkout: `dispatchDir` defaults to `<main>/.orbit/dispatch`
(ops/dispatch_headless.mjs:109-116), and `sessionEnv` sets `ORBIT_DISPATCH_RUN` (:180). An agent that writes the
file with its file tool (Write, Edit, Codex's apply_patch) meets YOLO's main-checkout rule: the rule guard refuses a
file-tool edit whose path is in the main checkout (plugin/lib/rule-guard.mjs:221, applied to the file tools at
:416-418). The guard judges a Bash command only when it is `git`, `gh pr merge` or an orbit worktree command
(:365-413), so the same write through a shell redirect is never looked at. Whether the record arrives depends on
which tool the agent happens to pick.

Observed on one machine's yolo log, read 2026-12-04: three refusals of a file-tool write to
`<main>/.orbit/dispatch/<run>/final.json`, on 2026-11-27 (Write), 2026-11-30 and 2026-12-01 (apply_patch). Of 158
headless run folders, 3 had no `final.json`: 141 of 144 Codex runs had one, and 14 of 14 Claude runs. The drain
treats a missing record as reported, not fatal (docs/DRAIN.md, "The state record"), so the loss was silent.

## The fix

Add `orbit dispatch record`: it reads the record as JSON on standard input, checks it with `validateStateRecord`,
and writes it atomically (a temporary file in the run folder, then a rename) to `final.json` in the folder that
`ORBIT_STATE_DIR` and `ORBIT_DISPATCH_RUN` name. It refuses when either variable is unset, the run folder does not
exist, or the run id is not a plain folder name. `bin/orbit` routes `dispatch record` the way it routes
`dispatch status` today (to `ops/dispatch_headless.mjs`). `STATE_RECORD_BRIEF` names the command instead of the path,
for example `orbit dispatch record <<'EOF' ... EOF`, and docs/DRAIN.md says the same. The drain's reader
(`readStateRecord`) is unchanged, so a record written by hand is still read.

The guard stays as it is. This follows the precedent in BF-MV99IN272TUE (backlog/archive/bf-mv99in272tue.md, its
agent decision of 2026-10-15): state in the main checkout is recorded through a command, "keeping the guard as it
is", and an exemption for a folder of the main checkout was rejected because it opens the main checkout to agent
writes.

A shell redirect is not the fix. Telling the agent to `cat > ... <<EOF` would work only because the guard does not
judge shell writes; it would make the brief depend on a gap in the guard.

## Root cause to confirm first

Hypothesis: every lost record is a file-tool write refused by the main-checkout rule. Confirm it by writing the AC1
test against the parent commit, and by reading the three refusals' `reason` field in the yolo log, which should
carry the main-checkout reason from rule-guard.mjs:221. If a lost record has another cause (the run folder under
`--state`, a malformed record the drain marked `invalid`), say so in the PR body; it does not widen this task.

A new runtime file, if one is added, must be mapped in tests/fixtures/review-coverage.json (ops/test_affected.mjs
reports an unmapped one). Run `orbit test affected` as you work.

## Decisions

Operator decision (2026-12-04): fix both: the same limits on what an agent may touch in every harness, enforced by Orbit, and the same prompt behaviour in every harness. Why: the operator's answer to the three options offered ("We should fix both 1 & 2"). Alternatives: limits only; prompt behaviour only; neither, fixing just the badge wording and the stale table.

Agent decision (2026-12-04, yolo): the command is `orbit dispatch record`, reading the record on standard input. Why: the record belongs to a headless dispatch's run folder, `orbit dispatch status` already reads those folders through ops/dispatch_headless.mjs, and standard input lets the agent pass the record without writing any file first. Alternatives: a new top-level verb such as `orbit state-record` (rejected: a second command family for one write into a dispatch folder); `orbit drain record` (rejected: a headless dispatch the operator starts by hand has a run folder too, and no drain); a `--file <path>` argument only (rejected: the agent would first have to write that file somewhere a file tool may write, which is the step that fails today).

## What this task does not do

It does not change the rule guard, exempt any folder of the main checkout, or teach the guard about shell
redirects; extending the guard to file writes outside a session's roots is the parked phase 3 of the plan in the
idea note. It does not move the dispatch folder out of the main checkout or change how the drain reads a record.

Related: BF-MV99IN272TUE (the precedent), EN-MX8EHPJ8QG94, the initiative that lists this task with the rest of the YOLO plan.

## Investigation and reproduction

Root-cause hypothesis (before runtime changes): the brief directs file-tool writes into the main checkout, where YOLO refuses them. Confirmation requires AC1 failing on the parent and all three historical refusals naming the main-checkout rule; a different reason would refute this explanation for that run.

Confirmed on parent cc702d93327eb0fc070b2aef491721964583f6e1: `node --test --test-name-pattern=BF-MX8E6V02BRUD tests/drain-report-back.test.mjs` exited 1, because STATE_RECORD_BRIEF did not match /orbit dispatch record/. lib/state-record.mjs:32 names the path; ops/dispatch_headless.mjs dispatchDir defaults to the main checkout; plugin/lib/rule-guard.mjs:221 refuses it. Read the yolo log through readLog: the refusals at 2026-11-27T14:18:29.738Z (Write), 2026-11-30T13:14:04.387Z and 2026-12-01T21:20:32.279Z (apply_patch) all say “is the main checkout: in yolo, work only in a worktree you created (EnterWorktree)”. This confirms the refusal mechanism, without claiming it was the only obstacle: the latter two reports also describe sandbox write restrictions.

The fix validates stdin and atomically replaces the current run's final.json through dispatch record, leaving readStateRecord and the guard unchanged.

## Implementation decisions

Agent decision (2026-12-04, yolo): write a compact JSON temporary file directly in the run folder, then rename it over final.json, and refuse symlinked run folders. Why: the shared writeAtomic helper follows an existing final.json symlink and pretty printing or an appended newline can push a valid record beyond the reader's 64 KiB limit. Alternatives: reuse writeAtomic unchanged (rejected: follows the destination outside the run folder); pretty print the record (rejected: increases bytes beyond what validateStateRecord checked).

Regression cases cover replacement of a destination symlink and an exactly 64 KiB record.

## Found work

Sibling search covered lib/, ops/, chain/, plugin/, docs/ and tests/. The production brief has a single shared source; nearby test stubs deliberately write final.json by hand and retain reader compatibility coverage. docs/plans/backlog-spec-review.md:49 also instructs copying a review evidence store into a dispatch folder. That specialised review workflow is outside this initiative's state-record fix, so it is noted here without minting under the drain's scope restriction.

## Verification and proposed closure

AC1–AC6 check commands pass: drain report-back 19/19; headless dispatch 95/95 for each of AC2 and AC3; rule guard 43/43 and unchanged-guard diff; operator help/docs 24/24; changelog check exit 0. ShellCheck at warning level and git diff --check pass. The first affected run caught trailing prose on the new decision line; moving it to a separate paragraph fixed the format and backlog-lint passed 67/67. The affected selection completed 167 files: 4470 passed and the one decision-format failure above was corrected, with the final backlog-lint rerun passing 67/67. No new runtime file was added, so no coverage-map entry is needed.

AC7's local mark stays unset. Proposed DONE is conditional on the final head's ci-ok and PR merge; CI evidence belongs in the PR body without another commit.
