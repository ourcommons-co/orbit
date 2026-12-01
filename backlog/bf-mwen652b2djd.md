---
id: BF-MWEN652B2DJD
title: "Keep a project's name out of a seedling task's origin when the brainstorm topic names it"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-11-13
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A BRAINSTORM opened with a topic that contains a name on the generality denylist produces an idea note path, a backlog branch name and a lock reason that pass `scanText` (plugin/lib/generality.mjs): the denylisted word is left out of the slug. A topic that is nothing but such a name falls back to the date and a short id. tests/brainstorm-brief.test.mjs proves it in the test 'a topic that names a project yields a note path, branch and lock reason the scan accepts', using a probe name in a denylist passed to the scanner for the test, never a real one."
    check:
      command: "grep -q \"^test('a topic that names a project yields a note path, branch and lock reason the scan accepts'\" tests/brainstorm-brief.test.mjs && node --test tests/brainstorm-brief.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: plugin/lib/generality.mjs }
    - { kind: path, ref: ops/brainstorm_brief.mjs }
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/backlog_mint.mjs }
  outputs:
    - { kind: path, ref: ops/brainstorm_brief.mjs, ac: [AC1] }
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1] }
    - { kind: path, ref: tests/brainstorm-brief.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/brainstorm_brief.mjs, ops/brainstorm.mjs, ops/backlog_mint.mjs, tests/brainstorm-brief.test.mjs, changelog.d/bf-mwen652b2djd.md]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a22ed8-27ae-7992-aa8d-e0e0db93a0e3, usage: { input: 61995, cache_read: 1066368, output: 9485 }, context_pct: 16.8 }
---

BRAINSTORM names its idea note from the topic's slug (`notePath` in ops/brainstorm_brief.mjs, `slugOf` in
ops/backlog_mint.mjs) and its brief tells the session to mint with
`origin: { by: operator, via: seedling, note: "<the note path>", session }`. The backlog lint requires `note`
whenever `via` is `seedling` (ops/backlog_cli.mjs, `origin.note: the idea note path, required for a seedling`).

When the operator's topic names an adopting project, the note's file name contains that name, and a task file
carrying it fails tests/scan.test.mjs ("a denylisted name"), which runs on backlog-only pull requests too. Seen
2026-11-13: the session's tasks could not carry the seedling origin, and were minted with
`origin: { by: operator }` and the note's date and session in the body instead, so `actuals --origin
via:seedling` does not count them.

## Fix

Drop denylisted words when the slug is built (the scanner is hashed, so check each word with it), for the note's
file name, the backlog branch and the lock reason alike. A topic that is nothing but such a name falls back to the
date and a short id.

## Where the code is (checked at 43cd7f01, 2026-11-27)

None of the slug functions consults the denylist. `topicSlug` (ops/brainstorm_brief.mjs line 46) feeds `notePath`
(line 58); the backlog lock reason and the branch name in ops/brainstorm.mjs use `slugOf` (ops/backlog_mint.mjs).
`topicSlug` is also called by ops/aristotle_brief.mjs and ops/einstein.mjs, so a change to it reaches their note
names too: keep their existing tests passing. `scanText(text, denylist)` (plugin/lib/generality.mjs line 72)
takes the list as an argument, and tests/scan.test.mjs already calls it with a probe list.

The test belongs in tests/brainstorm-brief.test.mjs, the pure test file where `notePath` and `topicSlug` are
tested, not in tests/ops-brainstorm.test.mjs (the zsh file, slow, and written by two other open tasks). The test
passes a probe denylist to the slug functions, which therefore take one as a parameter defaulting to the real
list, and asserts `scanText` returns nothing for the note path, the branch name and the lock reason, and that a
probe-only topic yields the date and a short id. The earlier wording "passes the backlog lint" proved nothing: lint
needs only a non-empty `note`. The check greps for the named test at the start of a line, so it fails today.
Files this task creates: changelog.d/bf-mwen652b2djd.md.

## Edge cases

- A note already saved under an old name for the same topic today: found and continued, not duplicated.
- A long name found inside a longer word: the scanner already handles it; use the scanner, not a word list.
- The note's own text may still name the project: it lives outside the repository and is not scanned.

Agent decision (2026-11-13, yolo): the tasks of this session carry `origin: { by: operator }` and name the idea note by its date and session in their bodies. Why: the note's file name contains an adopting project's name, so the seedling origin's required `note` path fails the generality scan on the backlog pull request, and the repository's rule (AGENTS.md, "Keep Orbit general") outranks the brief's instruction. Alternatives: the seedling origin with the real path (rejected: it fails the scan, so the backlog pull request could not land); a made-up or altered path (rejected: untrue, and the note could not be found from it).

Source: the seedling idea note of 2026-11-13 (session 6c8f88ba-ee26-47fd-b0c8-1b0bb5bb534d), under initiative EN-MWEN53FDRT8P.

## Investigation and validation

Reproduction on parent 1e1dde574e83f9cc937e63a4e64ddbc2807558e1, before runtime edits:
`node --test --test-name-pattern='a topic that names a project' tests/brainstorm-brief.test.mjs`
failed with a denylisted-name hit in the probe note path (exit 1).

Root-cause hypothesis: topicSlug (ops/brainstorm_brief.mjs:42-44) and slugOf
(ops/backlog_mint.mjs:30) normalize and truncate without consulting the scanner;
brainstorm.mjs:238 and :256 copy the unsafe slug into the lock and branch. The failing
probe path confirms the first link. Scanner-clean outputs after filtering with the
same probe scanner will confirm the hypothesis; a remaining hit would refute it.

Agent decision (2026-12-01, yolo): share scanner-based slug filtering and move an existing legacy note to its safe path when continuing it. Why: note contents survive and seedling provenance can use the real safe path. Alternatives: keep using the legacy path (rejected: provenance still fails the scan); create a second note (rejected: splits the same topic's history).

Confirmed cause: both builders passed the normalized probe word through unchanged.
topicSlug now scans each word before truncation and scans the assembled candidate
for names spanning separators or exposed by truncation. slugOf delegates to that
builder with its existing 40-character limit; backlogLockReason forwards the probe
denylist to the same builder. An all-filtered topic uses a deterministic short hash
with the date, and launch continues a legacy note at its safe filename.

AC1's exact grep-and-node command passes (21 tests). The regression failed before
the fix and now passes with the same probe. Legacy continuation is idempotent,
preserves content, refuses to overwrite an existing safe note, and propagates a
rename failure while leaving the original intact. The generality scan passes
(13 tests). AC2 remains conditional on final-head CI; no local full suite was run.

Sibling search: Aristotle and Einstein use topicSlug; MINT, PM MINT, mint landing,
and seedling ownership use slugOf. They share the corrected builder without caller
edits; their affected tests are included in local validation. No separate sibling
runtime fix was identified. The invariant is retained in the regression tests.

Found work BF-MX3XMFF8OBRV: Repair the PTY cleanup failure stub for the
deadline-aware snapshot signature. The affected run and an isolated reproduction
both fail because the pre-existing no-argument stub rejects snapshot's deadline
keyword before reaching its intended controlled failure. The parent has the same
stub and helper signature. The one-line fixture repair is included to unblock
local validation, with its own regression and conditional task closure.

Agent decision (2026-12-01, yolo): include the one-line PTY failure-stub compatibility repair with its found-work task in this pull request. Why: it is a reproduced baseline blocker of the required affected validation and preserves the intended safety assertions. Alternatives: change the cleanup helper (rejected: its deadline contract is correct); leave the validation failure for another pull request (rejected: prevents a clean local verification and costs another CI cycle).

Final affected validation: all 45 selected files ran (1697 tests, 1693 passed,
four failures before the fixture repair). The repaired PTY file passes 5/5. The
other three failures are the existing inherited ORBIT_STATE_DIR leak tracked by
T-MX37KFS29K3J and BF-MX35OZ2AC5XX: both PM files pass 8/8 unchanged under
tests/helpers/hermetic-env.mjs. A separate temporary-state reproduction confirms
the same three failures without touching the launcher's state. No additional
defect was minted for that known issue. The complete Ops UI file passed. Final
backlog lint and generality scan after the found-task closure pass 80/80.

Agent decision (2026-12-01, yolo): validate the known PM fixture failures through the repository's hermeticEnv wrapper and reuse their existing tasks. Why: a controlled inherited-state reproduction confirms fixture leakage and both files pass unchanged with clean state. Alternatives: repair PM isolation in this pull request (rejected: already tracked and outside the slug fix); rerun against the live launch state (rejected: the fixtures can read and write it).
