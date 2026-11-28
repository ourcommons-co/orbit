---
id: T-MVOORT34MAGE
title: Install ripgrep before Ubuntu acceptance evidence checks
type: BF
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Ubuntu installs ripgrep before acceptance evidence executes task check commands. A new regression executes the workflow's dependency setup against controlled package-install boundaries, then runs the real acceptance-evidence CLI over a scratch task whose check uses rg. The current workflow reproduces exit 127; the fixed setup produces a passing criterion. Missing or failed installation remains an explicit setup failure, never a fabricated passing check."
    check:
      command: test -f tests/ci-acceptance-tools.test.mjs && node --test tests/ci-acceptance-tools.test.mjs tests/ci-workflow.test.mjs tests/acceptance-evidence.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "Keep the existing confinement packages, needrestart setting, install order and acceptance-evidence semantics. Prove ripgrep availability in the Ubuntu job before its acceptance step. Do not weaken rg-based task criteria, turn missing-tool errors into passes, or alter the audit's timeout or gating policy."
    check:
      command: test -f tests/ci-acceptance-tools.test.mjs && node --test tests/ci-acceptance-tools.test.mjs tests/ci-workflow.test.mjs tests/acceptance-evidence.test.mjs
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The final PR head's required ci-ok passes; record its run ID, head SHA and result in the PR body. Keep the local suite-green mark unset and use CI for the full suite."
    check:
      command: npm test
      expected_exit: 0
kind: bugfix
unblock: { kind: build, effort: easy }
actuals: { model: gpt-6-astra, harness: codex, session: 01a17645-891b-77e2-b43e-2cf1b8c3c524, usage: { input: 85326, cache_read: 1558144, output: 10717 } }
---

Install the tool required by existing rg-based criterion checks in Ubuntu CI. The
acceptance audit currently records a false documentation failure when the job's
PATH has no ripgrep, even though the documentation exists and the check passes on
a development machine.

Evidence: PR #751, run 40261623141, head
e0072ac8be7663419e67a5cb726337e37745488d, acceptance-evidence artifact for
NF-MVOFH3VEHZ2E. AC1–AC4 each passed, AC6 is covered by the successful ci-ok, but
AC5 (`rg -Fq '## FOR YOU attention rows' docs/OPS-MENU.md`) exited 127 in 2 ms.
The same AC5 command passes locally. The workflow's Ubuntu apt-get package list
in `.github/workflows/test.yml` contains ShellCheck and zsh but no ripgrep.

Confirmed setup failure: the runner does not guarantee ripgrep, and Orbit does not
install it before executing task-supplied checks. Job 121375302248 records
`sh: 1: rg: not found`. Reproduce with a controlled PATH before changing the
workflow. The acceptance artifact is advisory by design; this task fixes its tool
setup, not its gating or timeout policy.

Files: `.github/workflows/test.yml`, `tests/ci-workflow.test.mjs`, and new
`tests/ci-acceptance-tools.test.mjs`. Preserve the existing exact setup-order and
needrestart assertions while adding the package. Register any new runtime file
if one proves necessary; a new runtime helper is not expected.

Tests that prove it: execute the actual extracted setup script with controlled
sudo/apt-get boundaries, followed by the real acceptance-evidence CLI in an
isolated Git repository. Include successful installation, missing executable and
installer failure. Assert the recorded criterion outcome and setup exit status;
do not rely only on a matching package-name string. Keep all fixtures outside the
repository. Observe the regression failing against the parent before the fix.
Run `bin/orbit test affected`, its listed tests, and ShellCheck on changed workflow
shell snippets. The full suite is final-head CI evidence, not a local unit run.

Found after #751 had already auto-merged, when its completed acceptance artifact
became available. No existing open or archived task was found for the missing
ripgrep setup. The operator authorized publishing this existing task on
2026-10-26 after the originating pull request had merged.

Agent decision (2026-10-26, yolo): publish the existing task after the operator authorized its mint. Why: the task already contains the evidence and regression scope, and publication preserves its ID. Alternatives: mint a second task (rejected: duplicates the same defect); implement the CI fix in this mint (rejected: the operator asked to mint the follow-up).

## Reproduction and root-cause hypothesis

Before changing the workflow, `node --test tests/ci-acceptance-tools.test.mjs`
against parent `80804e32ebde4896be25f7c90a633ac572381d62` failed two of three
cases. The extracted setup exited 0, but the real acceptance CLI recorded exit
127, outcome `fail`, and `rg: command not found` for the documented heading.
The missing-executable case also exposed setup exiting 0 instead of 127.
The installer-failure case already passed, preserving exit 100.

Hypothesis: `.github/workflows/test.yml:176` omits ripgrep, and setup never
verifies its executable, so `ops/acceptance_evidence.mjs` faithfully reports a
missing command as a failed criterion. Adding the package and running
`rg --version` after the existing confinement setup should make the success
case pass while missing or failed installation fails setup. A remaining
criterion exit 127 after successful setup would refute this hypothesis.

Confirmed: the same extracted setup and real acceptance CLI now record exit 0
and outcome `pass` after installation, while missing installation exits setup
127 and installer failure preserves exit 100. Both failure cases still record
the missing tool as a failing criterion when the audit is invoked separately
for diagnosis. Replacing the documented heading produces exit 1, not a pass.
All fixtures live in temporary directories outside this repository.

Agent decision (2026-10-26, yolo): add ripgrep and an executable check to the existing Ubuntu setup, then publish and queue the reviewed fix under the repository grant. Why: this fixes the demonstrated setup omission while retaining package order and audit semantics. Alternatives: introduce a runtime dependency helper (rejected: unnecessary for one workflow dependency); change task checks or audit gating (rejected: outside scope and would hide the setup defect).

Sibling search: the workflow has one apt-get installation boundary and one
acceptance-evidence invocation; macOS does not run the audit separately. No
additional instance of this missing-tool setup was found. No found work minted.

Lesson: none; the violated setup invariant is captured by the regression and
the executable check.
