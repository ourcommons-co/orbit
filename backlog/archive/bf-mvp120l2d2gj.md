---
id: BF-MVP120L2D2GJ
title: Count decision lines stamped by a backlog CLI's note command as answers in the /unblock queue
type: BF
kind: bugfix
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    text: "A held task whose body has a decision line behind a note command's date stamp, `**2026-10-20** Operator decision (2026-10-20): keep it blocked.` (and the same with `Agent decision (2026-10-20, yolo): ...`), comes back from `ops/unblock_queue.mjs --json` with `answered: { date: '2026-10-20', by: 'operator' }` (or `by: 'agent'`). The date in the decision's parentheses is the one used, not the stamp. A stamped line that is not a decision (`**2026-10-20** Dependency disposition: ...`) still answers nothing, and fenced or indented stamped lines stay ignored. A named test in tests/unblock.test.mjs fails on the code before the fix and passes after it."
    covers: regression-test
    check:
      command: grep -q 'note add' tests/unblock.test.mjs && node --test tests/unblock.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "plugin/commands/unblock.md, where it explains `answered`, says that a decision line may sit behind a note command's `**YYYY-MM-DD**` date stamp and still counts, so an /unblock session that writes answers through a custom backlog CLI's note command knows they register."
    check:
      command: grep -q '\*\*YYYY-MM-DD\*\*' plugin/commands/unblock.md
      expected_exit: 0
  - id: AC3
    text: The final PR head's required ci-ok check passes; record its run ID, head SHA and result in the PR body and leave the local suite-green mark unset.
    covers: suite-green
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a17cd7-219c-75b1-8faf-bc1a21bb3699, usage: { input: 51102, cache_read: 673024, output: 6361 } }
---

## What is wrong

The /unblock queue (`ops/unblock_queue.mjs`) marks a hold `answered` when the task body's latest decision line
still answers its current state. `decisions()` only recognises a line that starts with
`Operator decision (YYYY-MM-DD...)` or `Agent decision (YYYY-MM-DD...)`, optionally behind a `- ` or `* ` bullet
(the regex at `ops/unblock_queue.mjs:48`).

A project with its own backlog CLI may write body notes through a `note add <id> "<text>"` command that stamps
each note with its date in bold, so an /unblock answer lands as:

```text
**2026-10-12** Operator decision (2026-10-12, unblock session): keep it blocked.
**2026-10-12** Agent decision (2026-10-12, yolo): keep it blocked. Why: ... Alternatives: ...
```

The regex rejects both (checked: it returns false for the first line), so the queue never sees the answer and the
next /unblock run asks the same question again. The operator saw this: answers given on 2026-10-20 came back on
2026-10-26, and they will keep coming back. Trying to make the queue mark one task answered, the operator added a
second, redundant decision line to it by hand. Removing that line is the project's job, not part of this task.

## Root-cause hypothesis

The line-start anchor in `decisions()` allows only a bullet before `Operator|Agent decision`, not a `**YYYY-MM-DD**`
stamp. Confirm by running the AC1 test against the parent commit: the stamped hold should come back without
`answered`. If it does come back answered, the cause is elsewhere (for example `answeredHold`'s git-history
comparison) and needs to be found again before any fix.

Confirmed before changing the parser on parent `8ed4d49ce03eca1f169a6743e1aa37774d9fe6ab`:
`git diff --exit-code HEAD -- ops/unblock_queue.mjs` passed, then
`node --test --test-name-pattern='note add date stamp' tests/unblock.test.mjs` exited 1 (one pass, one failure).
The named regression returned `answered: undefined` instead of `{ date: '2026-10-20', by: 'operator' }`.
The cause is the anchored expression at `ops/unblock_queue.mjs:48`: it cannot consume the bold date stamp,
so `decisions()` returns no note and `answeredHold()` exits before comparing Git history. An answered result
on that unchanged parser would have refuted this hypothesis; the observed failure confirms it.

## Fix

Fix it in Orbit's queue, not in the CLI's note format: Orbit does not own a project's CLI, and other projects may
stamp notes the same way. Let `decisions()` accept an optional `**YYYY-MM-DD**` stamp (a valid date, followed by
whitespace) before the optional bullet or decision, and keep everything else as it is: fence and 4-space-indent
exclusion, date validation, `raw` comparison in `answeredHold` (the `raw` value is the whole trimmed line, so a
stamped line still matches itself across git versions). The date that counts is the one in the decision's
parentheses. A stamped line without `Operator decision` or `Agent decision` right after the stamp answers nothing.

Then update the `answered` paragraph of `plugin/commands/unblock.md` (line 13) to say the stamped form counts.
Do not change step 25's instruction for the line /unblock writes.

## Tests that prove it

In `tests/unblock.test.mjs`, next to `answered holds use the latest decision and survive unrelated edits, ...`,
add a named test, for example `a decision line behind a note add date stamp answers the hold`, using that test's
fixture shape (a BLOCKED task created in the built-in backlog fixture, edits written to its file, the queue run
with `--json`):

Inputs, one per case (the expected result follows each block):

```text
**2026-10-20** Operator decision (2026-10-20): keep it blocked.
```

→ `answered: { date: '2026-10-20', by: 'operator' }`.

The same line added later with `2026-10-21` for both dates, `Agent` for `Operator` and `, yolo` after the
decision's date → `by: 'agent'`, date `2026-10-21`.

```text
**2026-10-22** Operator decision (2026-10-19): keep it blocked.
```

alone → date `2026-10-19`: the decision's date counts, not the stamp's.

Failure modes, each leaving the hold unanswered: a stamped line that is not a decision
(`**2026-10-20** Dependency disposition: {...}`); a stamped decision inside a fenced block or indented by four
spaces; a stamp with an invalid date (`**2026-99-99** ` before an otherwise valid operator decision).

- A committed state change after a stamped answer clears `answered`, as for an unstamped one.

Run the new test against the parent commit once before committing the fix, and record the failure in the PR body.

## Related

- EN-MV53FFUF5L20 (archived) added `answered` holds and `decisions()`.
- BF-MVHEJBKQ2JWQ (archived) is about the decision-line lint rule, which uses `plugin/lib/yolo-decisions.mjs`'s
  `decisionLines()`. That function already finds `Agent decision (` anywhere in a line, so it is not affected.

Operator decision (2026-10-26): fix it in Orbit's queue parser (ops/unblock_queue.mjs decisions()) and document the stamped form in plugin/commands/unblock.md; the project's note format stays as it is.

## Resolution

The parser now accepts the optional bold date stamp before the optional bullet, validating both dates with
the existing UTC round-trip rule. It keeps the whole trimmed line as `raw` and reports the decision's date,
so the existing Git-history comparison continues to invalidate answers after hold-state changes.
The named regression and malformed-note cases pass; all 28 unblock tests and the 124 other affected tests pass.
AC1 and AC2 pass locally. AC3 remains unset locally; closure is proposed conditional on the final PR head's
required `ci-ok` result and merge.

The sibling search found no other affected parser: `plugin/lib/yolo-decisions.mjs` already finds decisions
anywhere in a line, and `ops/found.mjs` reads structured JSON decisions. Found work: BF-MVQJ7X35F1EW,
Allow project-history citations outside routed design domains in check-pr, captures a separate local
PR-record validation failure discovered during closeout; its implementation is outside this fix.

Agent decision (2026-10-27, yolo): validate both dates with the existing UTC round-trip rule inside decisions(). Why: this rejects malformed stamps while preserving decision-date and raw-line history semantics. Alternatives: strip the stamp from the stored raw line (rejected: changes history comparison identity); accept any date-shaped stamp (rejected: admits invalid calendar dates).

Lesson: none; the violated parser invariant is captured by the regression tests.
