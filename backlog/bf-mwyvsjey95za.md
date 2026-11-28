---
id: BF-MWYVSJEY95ZA
title: Use canonical task paths when minting through an internal backlog symlink
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: Mint accepts a valid draft through a committed internal backlog symlink, publishes exactly its canonical task path, and safely resumes an interrupted attempt. Escaping links and extra changed files are refused before publication.
    check:
      command: "grep -q 'mint through a backlog symlink' tests/mint-land.test.mjs && node --test tests/mint-land.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
spec:
  effects:
    writes: [ops/mint_land.mjs, tests/mint-land.test.mjs]
  inputs:
    - { kind: path, ref: ops/mint_land.mjs }
    - { kind: path, ref: plugin/lib/paths.mjs }
  outputs:
    - { kind: path, ref: ops/mint_land.mjs, ac: [AC1] }
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

## Summary

The sibling search for BF-MWXCPRALNLO3 found that mint confinement compares Git target paths to the lexical record.file (ops/mint_land.mjs:81-94), staging uses that same alias, and abandoned-attempt recovery filters by p.backlog.dir (line 140). With an internal symlink, a newly created task is reported by Git under its target and is rejected as an extra change. Canonicalise only the Git-facing task identity while preserving containment and retry safety.

Found by the BF-MWXCPRALNLO3 execution session under the repository's yolo found-work grant.
This is static source evidence; the successor must reproduce the reported behavior before fixing it.
Personal security review required before merge.

## Tests that prove it

Add a named `mint through a backlog symlink` regression in the existing scratch repository fixture with a
committed relative symlink to a tracked internal task folder, bare origin and fake gh.
Run it on the parent and record the failing command and output before changing runtime code.
Assert canonical target bytes and publication calls on success, and unchanged remote refs,
no publication calls and preserved/restored task state on failure. Cover the retry/rollback
boundary described above, not just initial writes. Keep containment and unrelated-change checks.

## How

Follow the bugfix template: reproduce, record a root-cause hypothesis and its confirming/refuting
evidence, consult routed design domains, fix minimally, rerun targeted checks, search for siblings,
and record the cause. Leave whole-suite evidence to CI.
