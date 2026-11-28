---
id: BF-MWYVSJLQ6701
title: Keep backlog refresh staging and rollback correct through an internal symlink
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
    text: Refresh through a committed internal backlog symlink detects pre-existing dirty target tasks, stages only the intended canonical task paths on success, and restores target task bytes and index on a forced pre-publication failure. Escaping links are refused without publication.
    check:
      command: "grep -q 'refresh through a backlog symlink' tests/backlog-refresh.test.mjs && node --test tests/backlog-refresh.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check: { command: npm test, expected_exit: 0 }
spec:
  effects:
    writes: [ops/backlog_refresh.mjs, tests/backlog-refresh.test.mjs]
  inputs:
    - { kind: path, ref: ops/backlog_refresh.mjs }
    - { kind: path, ref: plugin/lib/paths.mjs }
  outputs:
    - { kind: path, ref: ops/backlog_refresh.mjs, ac: [AC1] }
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: ordinary
---

## Summary

The sibling search for BF-MWXCPRALNLO3 found that changedUnder and rollBack pass the configured lexical backlog.dir to Git (ops/backlog_refresh.mjs:344-366,390), while apply stages task file paths returned through the alias (lines 462-466). Git reports paths under the internal symlink target, so the initial cleanliness check and rollback can miss changes and staging can reject alias paths. Reproduce both successful apply and failure rollback before choosing the fix.

Found by the BF-MWXCPRALNLO3 execution session under the repository's yolo found-work grant.
This is static source evidence; the successor must reproduce the reported behavior before fixing it.
Personal security review required before merge.

## Tests that prove it

Add a named `refresh through a backlog symlink` regression in the existing scratch repository fixture with a
committed relative symlink to a tracked internal task folder, bare origin and fake gh.
Run it on the parent and record the failing command and output before changing runtime code.
Assert canonical target bytes and publication calls on success, and unchanged remote refs,
no publication calls and preserved/restored task state on failure. Cover the retry/rollback
boundary described above, not just initial writes. Keep containment and unrelated-change checks.

## How

Follow the bugfix template: reproduce, record a root-cause hypothesis and its confirming/refuting
evidence, consult routed design domains, fix minimally, rerun targeted checks, search for siblings,
and record the cause. Leave whole-suite evidence to CI.
