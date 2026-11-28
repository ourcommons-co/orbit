---
id: BF-MVTLJR7BE2V9
title: Apply hermetic Git configuration to Aristotle test repositories
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The existing R2 fixture-git guard passes with the Aristotle bar, brief and launcher fixtures: each of their four git init calls configures maintenance.auto=false and gc.auto=0 through hermeticGit before any commit or push. The guard is unchanged and rejects the parent tree's four missing calls."
    check:
      command: "node --test --test-name-pattern='R2: fixture git is hermetic' tests/static-safety.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

Found while validating RS-MV5XYQXD91FS in PR #918. CI run 40881853277 fails on Ubuntu and macOS in
`R2: fixture git is hermetic`: tests/aristotle-bar.test.mjs:65, tests/aristotle-brief.test.mjs:180 and
tests/aristotle.test.mjs:51-52 each initialize a repository without hermeticGit. The R2 guard landed in
T-MVNF9MICCBND (#915) after the Aristotle fixtures landed in NF-MV8RZEJAF8X2 (#917). Both related tasks
are already merged; this correction has no outstanding task dependency.

Root-cause hypothesis: the fixtures retain Git's default automatic maintenance and gc configuration because
they missed the new helper during concurrent landing. The unchanged R2 check failing on those four calls
before the fix and passing after same-line hermeticGit calls confirms the hypothesis. Keep the guard intact.

Apply tests/helpers/hermetic-git.mjs immediately after each init, passing the fixture's temporary environment,
including the launcher's bare origin. Change only the three fixture files. No application behavior changes.

Tests: reproduce with the AC1 command before editing; then run tests/static-safety.test.mjs and all three
converted test files. R2 already includes negative cases for missing configuration and configuration after a
commit, so use that regression rather than weakening it or duplicating its samples. The complete suite is
discharged by the final PR head's required ci-ok run, leaving the local suite-green mark unset.

Design map: not applicable for this correction; it follows the existing R2 helper and guard without a new
design choice. Search of the backlog, archive and fixture history found the two related merged tasks above,
with no open duplicate for these four missed calls.

Validation (2026-10-30): before the fix, the named R2 check exited 1 and listed exactly the four init calls
above. After the helper calls it exited 0. All 52 tests in the three converted fixture files plus
tests/static-safety.test.mjs passed. The confirmed cause was the missing per-repository configuration;
the existing helper now sets it before any commit or push. The full-tree R2 scan found no remaining siblings.

Main integration: PR #914 independently landed the same four helper calls while this branch's corrected CI
run was in progress. The merge retains the explicit temporary fixture environment on the brief's helper call;
the other three calls now match main. This task records the reproduced failure and correction without claiming
that all four helper calls are new in the final PR diff.

Agent decision (2026-10-30, yolo): fix the four missed fixture configurations in the assigned PR as a CI integration correction. Why: the newly merged R2 guard blocks suite-green and its existing helper gives a small, test-only repair. Alternatives: suppress the guard (rejected: that would leave automatic maintenance enabled); leave a separate task unimplemented (rejected: the current PR would remain blocked by a known four-call correction).
