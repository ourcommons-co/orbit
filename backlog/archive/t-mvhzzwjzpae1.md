---
id: T-MVHZZWJZPAE1
title: orbit test affected misses tests/jev-retrieval.test.mjs for a change that names the jev experiment
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-2, run: 2026-10-21-2-affected-loop-0-1, unit: 2 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A change to a file outside experiments/jev/, tests/jev-*, tests/helpers/jev-* and backlog/** whose new text matches the test's pattern (experiments/jev or jev/cli.mjs) selects tests/jev-retrieval.test.mjs. A named CLI case in tests/ops-test-affected.test.mjs (for example a coverage-map row spelling experiments/jev/cli.mjs) fails before the fix and passes after it; a change that does not name the experiment does not select it."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-affected-loop-2-0-1, unit: 4, model: gpt-6.1-sol, harness: codex, pr: 561, cycle_minutes: 13, ci_attempts: 1, first_pass: true, outcome: accepted, refusals: 0 }
---

Found by unit 2 of run 2026-10-21-2-affected-loop-0-1 (T-MVHB6MHIH3OW, PR #530), recorded in its unit-end:
"tests/jev-retrieval.test.mjs reads the text of every tracked file to keep the jev prototype unreferenced, but no
map row selects it for a change outside the experiment, so a row or line spelling its path anywhere passes
`orbit test affected` and fails first in CI (PR #530's first run)."

Verified at the program boundary on 75407c1: the test at tests/jev-retrieval.test.mjs:224-232 lists every tracked
and untracked file with `git ls-files` and fails on any file outside its allowlist whose text matches
`/experiments\/jev|jev\/cli\.mjs/`. A path-keyed map row cannot express that, since the trigger is the changed
text, not the changed path; PR #530's first CI attempt failed on it.

The selection must read what the change adds (or the changed files' contents) for that pattern; keep the pattern
in one place, shared with the test or pinned against it, so they cannot drift.

## Tests that prove it

- A named CLI case in tests/ops-test-affected.test.mjs: a scratch change adding a line that spells
  experiments/jev/cli.mjs to a non-allowlisted file selects tests/jev-retrieval.test.mjs; run it red first.
- The failure mode: a change that does not name the experiment does not select it, and an unreadable changed file
  (deleted, binary) is skipped without an error.

## Investigation

Root-cause hypothesis before the fix: `affectedTests` passes only changed paths to `selectAffected`, while the
manual-only guard checks file contents. A new reference in an unmapped document therefore selects nothing.
The eight named CLI cases (both reference spellings in untracked, unstaged, staged and committed files) confirm
this on parent 1a30cc8: each returns `[]` instead of `tests/jev-retrieval.test.mjs`. Command:
`node --test --test-name-pattern='CLI (selects the jev guard|does not select the jev guard|uses the jev guard)' tests/ops-test-affected.test.mjs`.
The unrelated/deleted/binary and allowlist cases already pass; they constrain the content rule's scope.

Confirmed cause: the path-only selection had no content rule. The fix reads changed working files, skips read
errors and NUL-containing binary data, and selects the manual-only guard when the shared `referencesJev`
predicate matches. The original guard now uses that same predicate, preserving its pattern and full allowlist.
Its new runtime dependency has an extra-map row. Nearby content readers were checked; the earlier docs walk and
test-text selections remain covered, with no new sibling gap found.

Agent decision (2026-10-22, yolo): share the existing reference pattern and allowlist through a predicate in ops/test_affected.mjs. Why: the guard and selector cannot drift and no new runtime module is needed. Alternatives: duplicate the check with a source pin (rejected: maintains two copies); add a separate shared runtime module (rejected: adds inventory and import surfaces for one predicate).
