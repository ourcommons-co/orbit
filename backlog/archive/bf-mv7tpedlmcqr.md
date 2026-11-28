---
id: BF-MV7TPEDLMCQR
title: "Design map lint rejects the chapter part letter the segmenter gives a split chapter, so 4,346 entries of the first build fail the code rule"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-14
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "`ops/design_map.mjs lint` accepts a code whose chapter part carries one trailing letter (`TEST-2A-SPLIT`, the distiller's key for a long chapter split into windows) and a segment-index code (`TEST-S003-WINDOW`), and still refuses two letters (`TEST-2AB-SPLIT`); a named test in tests/design-map.test.mjs fails on the code before the fix and passes after it; docs/DESIGN-MAP.md's code rule names the part letter."
    check:
      command: node --test tests/design-map.test.mjs && grep -q 'part letter' docs/DESIGN-MAP.md
      expected_exit: 0
  - id: AC2
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found when the shipped lint (NF-MV7HZXB5PHQ2, PR #294) first ran over the operator's built map on 2026-10-14:
4,346 of 10,995 entries failed with "code must match <BOOK>-<CHAPTER>-<SLUG> and file name". Their codes are of
the form `WELC-25A-...`: the distill stage windows a chapter longer than 60,000 characters into parts and keys them
`<CODE>-<NN><part letter>` (NF-MV7HZXFISUYO's criteria say so), while the lint's rule `^[A-Z0-9]+-(?:[0-9]+|S[0-9]+)-`
allowed only digits or an `S` index after the book code. The two tasks were written on the same day and the lint's
author read the docs page, which said "a numeric chapter", not the distill task.

Reproduced: `lint --dir <map>` on the built map, 4,346 faults of that one kind (the other faults, 76 directives
over 40 words and four units the build now refuses, are a different matter, listed in the build report). The
regression test puts `TEST-2A-SPLIT` and `TEST-S003-WINDOW` into the fixture map and expects the lint to pass, and
`TEST-2AB-SPLIT` to be refused; it failed on 7737551 and passes with the rule widened to `[0-9]+[A-Z]?`.

Cause: a contract stated in one task and not in the docs page the other task implemented from. Fix: the rule
accepts one optional letter after the chapter number, and the docs page says so. Siblings: `split`, `search`,
`render` and `list` read codes as opaque strings and need no change; the starter entries use single-digit chapters.

Agent decision (2026-10-14, yolo): widen the lint rather than rename the built entries. Why: the part letter is the distiller's documented key, 4,346 files would otherwise change, and a code must never change once cited. Alternatives: rename the entries to drop the letter (rejected: collisions between parts of one chapter, and codes are citations); accept any suffix after the digits (rejected: a looser rule hides real faults, such as two letters or a missing dash).
