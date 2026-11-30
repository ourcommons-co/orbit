---
id: BF-MWXLJTB63BL1
title: Keep Aristotle listening titles when backlog show exceeds 64 KiB
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In tests/aristotle-speech.test.mjs, a named fixture case measures a valid show --json answer larger than 65,536 bytes and verifies the listening copy speaks its short title. Run the test on the parent and record the unresolved title."
    check:
      command: "grep -q 'BF-MWXLJTB63BL1: large task title lookup' tests/aristotle-speech.test.mjs && node --test --test-name-pattern='BF-MWXLJTB63BL1: large task title lookup' tests/aristotle-speech.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "A missing CLI still produces the explicit unresolved-task fallback, as tested alongside the large answer. This criterion guards behaviour that exists today, so its check passes before the fix by design."
    check:
      command: node --test --test-name-pattern='task names resolve from configured backlog and unavailable lookup is explicit' tests/aristotle-speech.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: ops/aristotle_listening.mjs }
    - { kind: path, ref: tests/aristotle-speech.test.mjs }
  outputs:
    - { kind: path, ref: ops/aristotle_listening.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/aristotle-speech.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [ops/aristotle_listening.mjs, tests/aristotle-speech.test.mjs, docs/ARISTOTLE-VOICE.md, changelog.d/bf-mwxljtb63bl1.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22ccf-be16-78d1-876c-135a12c49444, usage: { input: 49076, cache_read: 520704, output: 2809 }, context_pct: 12 }
---

## Review note (2026-11-27, checked at 8d7d78b2)

Still present. ops/aristotle_listening.mjs line 14 runs the backlog CLI with `maxBuffer: 65536`; a larger answer
fails the status check at line 16, the lookup returns nothing, and line 71 then speaks "unresolved task
identifier". One task's `show --json` answer is 145,158 bytes today (T-MVVZKNIS2F01).

It can be proven with no terminal window and no audio: the lookup is a spawn against a stand-in CLI plus a pure
function. Fixture: the test file's backlog project, with a stand-in CLI that prints an answer the test wrote, a
valid `show --json` body whose summary pads it past 65,536 bytes. Assert the answer's size, that the title
resolves, and that the listening copy speaks the title.

AC1 fails today (its named test does not exist). AC2 passes early by design: it runs the existing test for the
missing-CLI fallback, which the fix must not break. Files this task creates: changelog.d/bf-mwxljtb63bl1.md.

Aristotle speaks “unresolved task identifier” for an existing task with a short title and a large body.
On `2f86f7a7`, `ops/backlog_cli.mjs show T-MVVZKNIS2F01 --json | wc -c` measured 145,158 bytes.
Calling `taskTitles` with that ID and the same CLI returned `{}`. In ops/aristotle_listening.mjs the
64 KiB synchronous stdout buffer applies to the entire answer before the title is extracted.

Read large answers from the adopted backlog CLI while preserving the lookup deadline, limit on IDs,
title validation and fallback for genuine lookup failures. Use the backlogProject fixture in
tests/aristotle-speech.test.mjs and pad a valid answer, keeping the title short. Scope this change to listening.

## Investigation

Parent production code: 4e49d80a99d29753925c20507e8ae0c2a9dda77a. Before any runtime change,
`node --test --test-name-pattern='BF-MWXLJTB63BL1: large task title lookup' tests/aristotle-speech.test.mjs`
failed (exit 1): actual `Do unresolved task identifier.`, expected `Do Make tea.`. The fixture writes
valid JSON with a short title and a 145,158-character summary and asserts its UTF-8 size exceeds 65,536 bytes.

Root-cause hypothesis: `maxBuffer: 65536` in ops/aristotle_listening.mjs:14 rejects the complete
JSON response before title extraction; the status check at line 16 then discards the result. Confirmation:
the same fixture resolves after increasing only that buffer. Refutation: a larger buffer still leaves
the title unresolved, which would require investigating the CLI result or validation instead.

Agent decision (2026-12-01, yolo): increase the listening lookup buffer to 16 MiB, retaining a finite bound. Why: this accommodates large task bodies with the same buffer size already used by Aristotle's git reads and changes only the failing limit. Alternatives: remove the buffer limit (rejected: unbounded CLI output could exhaust memory); introduce file-backed output (rejected: temporary-file lifecycle adds unnecessary complexity for this reported input).

Confirmed cause: a subprocess probe with the same response size and the old limit returned
`status: null`, `error: ENOBUFS`; raising only the buffer makes the regression resolve and speak
`Make tea`. The two-second deadline, 32-ID cap and 512-character title validation are unchanged.
The existing missing-CLI test passes both before and after the fix. The listening guide now
documents the new subprocess bound; the source-text bound remains 64 KiB.

Sibling search: checked Aristotle's CLI spawns, the taskTitles caller in ops/aristotle_audio.mjs,
and nearby backlog code. No second title lookup with the same 64 KiB response limit was found;
other Aristotle subprocesses already use larger bounds. No separate found-work task is needed.

Closure is proposed conditional on the final PR head's required ci-ok passing. AC3's local
suite-green mark stays unset; CI evidence belongs in the PR body, with no evidence-only commit.
