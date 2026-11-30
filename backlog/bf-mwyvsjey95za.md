---
id: BF-MWYVSJEY95ZA
title: Use canonical task paths when minting through an internal backlog symlink
type: BF
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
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
route: { class: product, detail: "rule-clash: personal security review is explicitly required before merge. The headless session can publish the tested fix but cannot supply the operator review; leave auto-merge off pending that review and final-head CI." }
actuals: { model: gpt-6-astra, harness: codex, session: 01a22cd7-32fe-7f11-8a91-42348003e362, usage: { input: 84533, cache_read: 3742080, output: 18055 }, context_pct: 41.1 }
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

## Reproduction and root-cause hypothesis (2026-12-01)

Parent runtime: `82c8499afb25bdcc972773e15e904466c726630a`, unchanged when the regression ran.
Command: `node --test --test-name-pattern='mint through a backlog symlink' tests/mint-land.test.mjs`.
Observed exit 1 (0 pass, 1 fail): `mint: mint may change only one new file under the backlog folder`.
The fixture commits `backlog -> tasks`, with a tracked target folder, bare origin and fake gh.

Hypothesis before changing runtime: `containedPath` validates the resolved destination but returns
the lexical path. `create` records `backlog/<id>.md`, while Git reports `tasks/<id>.md`.
The equality at `ops/mint_land.mjs:89` therefore rejects the new file. The same mismatch affects
the staging pathspecs and the recovery prefix at line 140. Resolving the validated Git-facing
identity, while retaining the lexical record for task writes, should fix publication and recovery.
Canonical target bytes and a resumed attempt retaining its ID would confirm this; a remaining
path mismatch or weakened escape/extra-change refusal would refute it.

Additional parent command: `node --test --test-name-pattern='allocation journal gap at task|preserves abandoned extra' tests/mint-land.test.mjs`.
Observed exit 1 (0 pass, 2 fail): recovery rejects the canonical task and the extra-change
case reaches GitHub lookups instead of refusing immediately. The recovery block removes an
abandoned tree even when it cannot recover a task identity. The fix must refuse nonempty,
unrecognised changes before removal and retain the attachment on that failure.

Agent decision (2026-12-01, yolo): retain lexical task records and canonicalise only Git-facing paths. Why: this preserves containment and existing attempt receipts. Alternatives: change containedPath globally (rejected: callers depend on its lexical return contract); store only canonical task paths (rejected: existing write checks and receipts use the configured backlog alias).

The task's personal security review remains an operator requirement before merge; unattended
publication does not waive it. Auto-merge will stay off pending that review.

## Cause, fix and verification

Confirmed: canonicalising the validated Git path fixes initial confinement, staging and commit
pathspecs. Recovery compares Git's target directory, checks the exact ID-derived filename,
then restores the configured alias in the receipt. An unrecognised nonempty abandoned tree
is refused before removal; failure cleanup keeps that attachment and its branch for inspection.
The shared containment helper and lexical write checks are unchanged. Containment is rechecked
each time a Git identity is derived, including after preflight; branch, fork and file-mode
checks still run before publication.

All 11 named symlink regressions pass: exact canonical bytes and a single task/PR; allocation
journal gaps before and after commit; interruptions at cut, push and PR; escaping links;
extra changes, including a preserved abandoned attachment; failed correction and dry-run
rollback followed by a correction using the same ID and a normal child commit.
The full AC1 command passes all 61 mint tests (exit 0). Final `orbit test affected`
selection contains the same 11 files exercised locally; no full suite was run locally.

The ten other affected test files report 192 pass, 1 failure: the PM notice dry-run
assertion at `tests/pm-mint.test.mjs:141` reads a different state root from its writer.
This is the existing T-MX37KFS29K3J dispatch-environment issue: `runMonitor` calls
`appendPmNotice` without the fixture environment. `env -u ORBIT_STATE_DIR node --test
tests/pm-mint.test.mjs` passes all 5 tests. It is not repaired or minted again here.

Sibling search: `ops/backlog_mint.mjs` allocates through the backlog CLI without staging a
task path. `ops/seedling_land.mjs` already resolves its validated Git-facing directory.
`ops/backlog_refresh.mjs:382,467-469,489` retains alias-based detection, staging and rollback;
BF-MWYVSJLQ6701 already tracks that sibling. No duplicate task or unrelated runtime fix.
The current agent reference has no design-domain routing requirement; the containment helper,
the seedling fix and the mint publication review entry in `docs/REVIEW.md` supply the relevant
repository context. A read-only Router child was refused for a symlinked input path; it was
not retried or bypassed, and supplies no evidence for this change.

Proposed closure is conditional on final-head CI and the operator's personal security review.
AC2 stays locally unset; the PR records CI evidence. The durable lesson is the regression:
filesystem aliases and Git identity differ, including across interrupted publication.
