---
id: T-MVI3JWIGDX6E
title: Remove the frozen tests/fixtures/review-coverage-extra.json once every installed copy reads the extra-map directory
type: CH
status: DONE
owner: agent
stream: implement
kind: refactor
points: 1
depends_on: []
blocked_reason: null
unblock: { kind: external, effort: easy }
created: 2026-10-21
origin: { by: agent, program: 2026-10-21-2, run: 2026-10-21-2-affected-loop-0-1, unit: 7 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "tests/fixtures/review-coverage-extra.json, its row in tests/fixtures/review-coverage-extra/repository.json, the R16 frozen-copy test in tests/review-inventory.test.mjs (LEGACY_EXTRA) and its entry in tests/operator-docs.test.mjs's coverageMaps are gone, and ops/test_affected.mjs no longer reads EXTRA; the selection and inventory tests that covered the directory before pass unchanged, and `orbit test affected` from the dev copy selects the same tests for a chain/launch.mjs-only change as before (chain-isolation, chain-usage, design-map-study, program-dry-launch, program, ready, run)."
    check:
      command: node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/operator-docs.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-unchanged
    text: "No tracked file names the single file any more, outside backlog/ and batches/ history."
    check:
      command: "! git grep -n 'review-coverage-extra\\.json' -- ':!backlog' ':!batches'"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6-astra, harness: codex, session: 01a1885d-5d20-7d61-9208-c18a06dfb24c, usage: { input: 74085, cache_read: 1155328, output: 9825 } }
---

Found by unit 7 of run 2026-10-21-2-affected-loop-0-1 (CH-MVHVEQ9A9D2D, PR #541), recorded in its unit-end: "the
single tests/fixtures/review-coverage-extra.json is frozen only for orbit test affected copies older than the
extra-map directory; once every installed copy is past this unit's merge, delete it with its R16 frozen-copy test,
its row and the coverageMaps entry in tests/operator-docs.test.mjs."

Verified at the program boundary on 13215cd: ops/test_affected.mjs:12-15 keeps `EXTRA` beside `EXTRA_DIR` "for a
reader older than the directory"; tests/review-inventory.test.mjs:30 names it `LEGACY_EXTRA`;
tests/operator-docs.test.mjs:160 lists it in `coverageMaps`; tests/fixtures/review-coverage-extra/repository.json:17
rows it. PR #541's first paragraph says the installed reader sees the frozen file only, until `orbit update`.

**Blocked until** the operator has run `orbit update` on every machine after #541, so no installed reader depends on
the file. Then it is a pure removal: the directory's union already equals the single file row for row (126 rows, 0
mismatches, PR #541). Until then, rows go in the directory only; the frozen file is never edited.

## Tests that prove it

- The existing selection cases in tests/ops-test-affected.test.mjs (the `chain/launch.mjs` and docs/BATCH.md R16
  cases) and the directory's R16 cases in tests/review-inventory.test.mjs pass unchanged after the removal.
- AC2's grep: nothing outside history names the removed file.

Operator decision (2026-10-28): resolved: every machine's installed copy has run `orbit update` past #541 (13215cd), so no installed reader depends on the frozen file; remove it.

Agent decision (2026-10-30, yolo): Move legacy fixture inputs to directory maps and retain non-backlog historical records using descriptive map names. Why: retire every live dependency and satisfy AC2 while preserving behavior assertions and historical evidence. Alternatives: keep single-file fixtures (rejected: they exercise the retired input format); delete historical records (rejected: unnecessary loss of incident evidence).
