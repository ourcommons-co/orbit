---
id: T-MWBBK6AX3F91
title: Run Orbit Ubuntu CI on 26.04 by loading the bwrap AppArmor profile from its new location
type: CH
status: DONE
owner: operator
stream: needs_operator
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The 'install Linux encoder confinement runtime' step in .github/workflows/test.yml (pre-screen and test matrix) loads the bwrap-userns-restrict profile on Ubuntu 26.04, where apparmor-profiles 5.0.2 no longer ships /usr/share/apparmor/extra-profiles/bwrap-userns-restrict, and on 24.04. It fails setup if no profile is found, rather than skipping confinement. tests/ci-workflow.test.mjs proves it in the test 'the Linux confinement step loads bwrap-userns-restrict from either location and fails setup when neither exists', which runs the step's script with a stand-in apparmor_parser over three cases: only the old path present, only the new one, and neither (a non-zero exit)."
    check: { command: "grep -q 'the Linux confinement step loads bwrap-userns-restrict from either location and fails setup when neither exists' tests/ci-workflow.test.mjs && node --test tests/ci-workflow.test.mjs tests/ci-prescreen.test.mjs", expected_exit: 0, timeout_s: 600 }
  - id: AC2
    done: true
    covers: regression-test
    text: "The pre-screen and Ubuntu shard jobs run on ubuntu-26.04 or ubuntu-latest again, with matrix.os and the job names unchanged. A pull request run on the new image passes the confinement tests (for example 'actual encoder subprocess cannot read sources or map, write model/map/outside scratch, or use TCP/UDP' in tests/design-map-*.test.mjs). The run id goes in the PR body. No pin of ubuntu-24.04 is left in the workflow, in the two tests that pin the image, or in docs/BATCH.md. Review item: the passing run on the new image is evidence in the pull request; the check proves the pins are gone."
    check: { command: "! grep -q 'ubuntu-24.04' .github/workflows/test.yml tests/ci-workflow.test.mjs tests/ci-prescreen.test.mjs docs/BATCH.md && node --test tests/ci-workflow.test.mjs tests/ci-prescreen.test.mjs", expected_exit: 0, timeout_s: 600 }
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: .github/workflows/test.yml }
  outputs:
    - { kind: path, ref: .github/workflows/test.yml, ac: [AC1, AC2] }
    - { kind: path, ref: tests/ci-workflow.test.mjs, ac: [AC1, AC2] }
  effects:
    writes: [.github/workflows/test.yml, tests/ci-workflow.test.mjs, tests/ci-prescreen.test.mjs, tests/ci-acceptance-tools.test.mjs, docs/BATCH.md]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: high
  complexity: complex
actuals: { model: gpt-6-astra, harness: codex, session: 01a22c23-3cf2-7250-b0b5-e6f283e3be73, usage: { input: 78947, cache_read: 2018816, output: 11299 }, context_pct: 37.5 }
---

## Review note (2026-11-27, checked at 43cd7f01)

The sweep (DO-MWXJLF7QVFTQ) found both non-suite checks passing with nothing done: they ran two test files that
pass while the workflow still pins the old image. Both now fail today: AC1 on its named test, AC2 on the pins.

Where things are: `.github/workflows/test.yml` names `ubuntu-24.04` four times and loads the profile only from
`/usr/share/apparmor/extra-profiles/bwrap-userns-restrict` (lines 243 and 295). tests/ci-workflow.test.mjs and
tests/ci-prescreen.test.mjs each pin the image once, and tests/ci-workflow.test.mjs pins the step's exact command
list; docs/BATCH.md names 24.04 once. Change the pins with the workflow.

Not verified: where Ubuntu 26.04 ships the profile. Reports for 25.04 put it in the `apparmor` package at
`/etc/apparmor.d/bwrap-userns-restrict`. Confirm it on the runner (the pull request's own run does that) before
fixing the second path in the step, and say what was found in the pull request. If no hosted 26.04 image exists
yet, `ubuntu-latest` is the criterion's other option; if neither offers the newer release, route the task with
that fact instead of guessing.

A change to `.github/workflows/test.yml` runs the full Ubuntu matrix, not the pre-screen (AGENTS.md), so expect a
longer CI run. The workflow is on the Router's high severity list and is a control surface, hence
`consequence: high`, `complexity: complex`, the `ci-workflow` surface and a frontier hint. It needs `gh` to read the
run. No other open task writes the workflow or these two tests.

On 2026-11-10, GitHub moved `ubuntu-latest` from Ubuntu 24.04 to 26.04. Batch run 42915713295 (`Image: ubuntu-26.04`)
failed on all three shards in "install Linux encoder confinement runtime". apparmor-profiles
5.0.2-0ubuntu1~26.04.1 installed, then:

```
File /usr/share/apparmor/extra-profiles/bwrap-userns-restrict not found, skipping...
##[error]Process completed with exit code 2.
```

PR #1245 pinned the pre-screen and shards to `ubuntu-24.04` (a new `matrix.runner`, with `matrix.os` kept for the job
names) to unblock landing. That pin will stop working once GitHub retires the 24.04 image, so this task moves CI to
26.04 properly.

Find where AppArmor 5 on 26.04 ships the bwrap user-namespace profile: it may be in `/etc/apparmor.d/` from the
`apparmor` package, or behind a different name. Load it from there, and check that the confinement tests still see
child capabilities denied. Then point both jobs back at the newer image and drop the pin's comments.

AC1 and AC2 name existing test files that will hold the new assertions, so their check commands pass before the
change is made.

## Agent decisions

Agent decision (2026-11-11, yolo): pin to 24.04 first (#1245) and move to 26.04 in this task. Why: every Ubuntu run was failing, and the 26.04 profile location is unverified. Alternatives: fix for 26.04 in #1245 (rejected: unverified, and it would keep every PR blocked while being worked out); stay pinned indefinitely (rejected: GitHub retires old images, so the failure would come back without warning).

## Implementation evidence

Root-cause hypothesis (2026-11-30): both Linux setup steps assume that apparmor-profiles owns the profile at
/usr/share/apparmor/extra-profiles/bwrap-userns-restrict (.github/workflows/test.yml:242 and :307 on parent
825393d427b264eef5012590e13da2d66d2521ac). Moving the same profile into the apparmor package makes that absolute
parser argument fail before the suite starts. Running the real step against old-only, new-only and missing
profile fixtures confirms this if old-only succeeds and new-only fails; success in both would refute it.
The cited historical Actions run is unavailable in this repository (gh run view 42915713295 returns HTTP 404).

Agent decision (2026-11-30, yolo): discover the exact named profile from installed apparmor and apparmor-profiles package inventories and log the selected path, using ubuntu-26.04 while retaining matrix.os. Why: GitHub lists the image as available and package discovery avoids fixing an unverified second path before runner evidence. Alternatives: hard-code the reported /etc path immediately (rejected: the review requires runner confirmation first); keep the older runner (rejected: it leaves the requested image migration undone).

Reproduction before the workflow fix: `node --test --test-name-pattern='the Linux confinement step loads'
tests/ci-workflow.test.mjs` exited 1 against the unchanged parent workflow. Both old-location subtests passed,
both /etc-location subtests failed (parser exit 1 instead of 0), and both missing-profile subtests passed.
This confirms the path assumption, not installation order, as the cause. The fix queries both installed package
inventories, selects an existing file with the exact profile basename, and fails closed if none exists or reload
fails. No second absolute location is assumed; the runner's setup log reports the location it actually found.

Sibling search: both workflow setup steps and both image assertions are covered here. `rg` found no other
runtime uses of the hard-coded profile path in .github, tests or ops. No additional found work.

Agent decision (2026-11-30, yolo): verify real child capability denial in ci-workflow.test.mjs on Linux Actions runners and update the setup-script fixture in ci-acceptance-tools.test.mjs. Why: commit b4842f1 retired the design-map engine and its encoder tests, while the remaining fixture executes this changed setup script. Alternatives: claim the removed encoder test passes (rejected: it no longer exists); restore the retired engine (rejected: unrelated functionality exceeds this task).

The direct runtime check requires the enforced unpriv_bwrap child profile and EPERM from a mount attempt inside
bwrap's private mount namespace, even when bwrap is asked to retain capabilities. It skips on local non-Actions
hosts, so local fixture results do not stand in for real Linux runner evidence.
