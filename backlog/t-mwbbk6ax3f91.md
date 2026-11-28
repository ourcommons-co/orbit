---
id: T-MWBBK6AX3F91
title: Run Orbit Ubuntu CI on 26.04 by loading the bwrap AppArmor profile from its new location
type: CH
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-11
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "The 'install Linux encoder confinement runtime' step in .github/workflows/test.yml (pre-screen and test matrix) loads the bwrap-userns-restrict profile on Ubuntu 26.04, where apparmor-profiles 5.0.2 no longer ships /usr/share/apparmor/extra-profiles/bwrap-userns-restrict, and on 24.04. It fails setup if no profile is found, rather than skipping confinement. tests/ci-workflow.test.mjs proves it in the test 'the Linux confinement step loads bwrap-userns-restrict from either location and fails setup when neither exists', which runs the step's script with a stand-in apparmor_parser over three cases: only the old path present, only the new one, and neither (a non-zero exit)."
    check: { command: "grep -q 'the Linux confinement step loads bwrap-userns-restrict from either location and fails setup when neither exists' tests/ci-workflow.test.mjs && node --test tests/ci-workflow.test.mjs tests/ci-prescreen.test.mjs", expected_exit: 0, timeout_s: 600 }
  - id: AC2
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
    writes: [.github/workflows/test.yml, tests/ci-workflow.test.mjs, tests/ci-prescreen.test.mjs, docs/BATCH.md]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: high
  complexity: complex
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
