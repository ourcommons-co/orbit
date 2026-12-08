---
id: T-MXDRQ00P4C1Y
title: "bugbash approve: give a re-triaged BF member its pending-reproducer criterion"
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on:
  - T-MXAB59JRSQSG
blocked_reason: null
created: 2026-12-07
origin: { by: agent, via: drain, drain: t-mxab5a9s9hav }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "An approval that includes a re-triaged open BF with a confirmed bugfix finding appends, besides its `## Bugbash finding` section, a regression criterion running its committed pending reproducer (`node --test <test> && ! grep -q bugbash-pending <test>`), so the bash drain's ladder (lib/router/attempts.mjs bugbashPolicy) reaches it. Named test in tests/bugbash-approve.test.mjs: 'a re-triaged BF gets its pending-reproducer criterion'; it fails before the fix because the appended update leaves the BF's criteria unchanged."
    check:
      command: grep -q 'a re-triaged BF gets its pending-reproducer criterion' tests/bugbash-approve.test.mjs && node --test tests/bugbash-approve.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/bugbash_approve.mjs }
    - { kind: path, ref: ops/mint_land.mjs }
    - { kind: path, ref: plugin/lib/bugbash-reproducer.mjs, from: T-MXAB59JRSQSG }
  outputs:
    - { kind: path, ref: ops/bugbash_approve.mjs, ac: [AC1] }
    - { kind: path, ref: tests/bugbash-approve.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/bugbash_approve.mjs, ops/mint_land.mjs, tests/bugbash-approve.test.mjs, docs/BUGBASH.md]
    changes: [cli-surface]
  capabilities:
    required: [node-tests]
    tier_hint: standard
  consequence: low
  complexity: ordinary
actuals: { harness: antigravity, session: e3da14d3-58da-43a9-aaa3-a754b5ecf1c7 }
---

`orbit bugbash approve` mints a new BF with a regression criterion that runs its pending reproducer
(`mintPayload` in ops/bugbash_approve.mjs), but a re-triaged existing BF only gets an appended `## Bugbash finding`
section (`updates`), and its acceptance criteria are left as they were. The bash's ladder (T-MXAB59JRSQSG,
docs/BUGBASH.md "Bash") climbs only a member whose criteria name its pending reproducer, so such a member keeps the
ordinary two attempts even though its reproducer is committed and approved. Found while building the ladder: the
Socrates panel on docs/superpowers/specs/2026-12-08-bugbash-ladder-design.md (finding F2, codex and antigravity).

Fix: let the approval's update of an existing BF also add the regression criterion (under `ops/mint_land.mjs`'s
`bugbashExtras` confinement, which today allows only an appended section), or record why it cannot and say so in
docs/BUGBASH.md.

## Root-cause hypothesis (before production edits)

Reproduced on parent `b21ba08`: `node --test --test-name-pattern="a re-triaged BF gets its pending-reproducer criterion" tests/bugbash-approve.test.mjs` failed with `AssertionError [ERR_ASSERTION]: expected regression criterion for tests/bugbash/2026-12-08-static-records-1a2b3c4d-f2.test.mjs, got []`.

Localisation:
- `ops/bugbash_approve.mjs:280` (`proposal`) already attaches `pending` (`{ test, reproducer, marker }`) to an `existing-bf` member with `f.reproducer && f.kind === 'bugfix'`, and `ops/bugbash_approve.mjs:395-398` (`mintPayload`) emits the pending test and reproducer files.
- `ops/bugbash_approve.mjs:399-403` (`mintPayload`) emits only `{ id: m.task, append: ... }` into `updates` for `m.kind === 'existing-bf'` and skips building the regression criterion (`lines 405-407`).
- `ops/mint_land.mjs:104-139` (`bugbashExtras` and `updatedBf`) confines `updates` to `{ id, append }` and appends only Markdown body text, leaving front matter (`acceptance_criteria`, `kind`, `spec.outputs`) unchanged.
- `lib/router/attempts.mjs:99-109` (`bugbashPolicy`) therefore finds `reproducer === null` on the updated BF and refuses ladder escalation.

Hypothesis: extending `mintPayload` (`ops/bugbash_approve.mjs`) to attach the confined pending-reproducer `criterion` (and `suite`) on `existing-bf` updates with `m.pending`, extending `bugbashExtras` (`ops/mint_land.mjs`) to validate that the criterion runs a `pendingCriterion` test included in `bugbash.tests` (with `expected_exit: 0` and optional `covers: 'regression-test'`), and updating `updatedBf` to append the criterion to `acceptance_criteria` (plus `kind: bugfix` and `suite-green` if missing, and mapping `spec.outputs` when `spec` is present) will pass `tests/bugbash-approve.test.mjs` (including `backlog lint` and `bugbashPolicy`) while preserving confinement and keeping existing non-reproducer BF updates untouched. Refutation: if `backlog lint`, `backlog ready`, or `bugbashPolicy` still fails after these changes, or an unedited non-reproducer BF changes front matter.

## Cause

Confirmed: `mintPayload` in `ops/bugbash_approve.mjs` emitted pending reproducer test files for re-triaged `existing-bf` members (`m.pending` from `proposal()`), yet omitted the regression criterion from `updates`, and `bugbashExtras`/`updatedBf` in `ops/mint_land.mjs` accepted and appended only Markdown body text. As a result, `acceptance_criteria` remained empty or unchanged, so `bugbashPolicy` (`lib/router/attempts.mjs`) saw `reproducer === null` and withheld ladder escalation.

The fix shares `regressionCriterion` between `new-bf` and `existing-bf` in `ops/bugbash_approve.mjs`, confines `update.criterion` in `ops/mint_land.mjs` (`bugbashExtras`) to single-line `pendingCriterion` commands targeting a test file in the same approval's `bugbash.tests` (with `expected_exit: 0`, optional `covers: regression-test`, and allowed `suite` values `'npm test'`/`'node --test'`), and updates `updatedBf` (`appendTaskFrontMatter`) using line-preserving edits verified by `parseTask` + `isDeepStrictEqual` so `origin`, points, and existing fields remain untouched while `backlog lint`, `backlog ready`, `backlog ac`, `reproducersTouched`, and `bugbashPolicy` all succeed. Non-reproducer updates (`kind: investigation` or operator-included exclusions) omit `criterion` and leave front matter unchanged.

Agent decision (2026-12-08, yolo): confine re-triaged BF front-matter updates in `bugbashExtras`/`updatedBf` to appending the `pendingCriterion` regression criterion (plus `kind: bugfix` and `suite-green` when missing, preserving existing non-bugfix `kind`, and mapping `spec.outputs` when `spec` is already present) via line-preserving edits verified with `isDeepStrictEqual`. Why: re-triaged BFs must satisfy `backlog lint`, `backlog ready`, `backlog ac`, `reproducersTouched`, and `bugbashPolicy` across bare and already-specced BF tasks without allowing arbitrary front-matter or command edits. Alternatives: append only the regression criterion without setting `kind`, `suite-green`, or `spec.outputs` (rejected: fails `backlog lint` on bare BFs with `kind`/`suite-green` errors and stalls `drain` with `output_unmapped` on specced BFs); leave existing BFs unchanged and document the limitation in `docs/BUGBASH.md` (rejected: prevents confirmed re-triaged BFs with approved pending reproducers from climbing the bugbash ladder).

Found sibling work: `orbit bugbash approve` emits `kind: bugfix` without `spec:` on new BFs (and spec-less re-triaged BFs), which fails `backlog lint` (`spec_missing`) when `backlog.requireSpec: true` (as in Orbit's own config); minted as `BF-MXDYOL2NNO1C` (`backlog/bf-mxdyol2nno1c.md`).
