---
id: CH-MV9F0FMXJBYP
title: "The Ubuntu jobs run on a self-hosted ephemeral Linux runner chosen by the CI_RUNNER repository variable, with the provisioning doc and a check script for the box"
type: CH
status: DEFERRED
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - RS-MVA7HZQGJ4PK
blocked_reason: "Conditional option: await RS-MVA7HZQGJ4PK evidence that additional CPU capacity is needed and operator selection of self-hosting. No VM purchase is authorised."
created: 2026-10-15
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-15-modernised-validation-architecture.md", session: "e9be1203-9873-4b26-9484-dd461a2365ed" }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "In .github/workflows/test.yml the Ubuntu `test` shards and the `backlog` job run on `${{ vars.CI_RUNNER || 'ubuntu-latest' }}`, while `scope`, `tree-equal`, `ci-ok` and the macOS job keep their hosted runners (a verdict must still appear when the self-hosted box is down). Every setup step of the moved jobs works on both: the bubblewrap and AppArmor install step is skipped when `bwrap` and the `bwrap-userns-restrict` profile are already present and otherwise runs under `sudo -n`; setup-node and `npm ci` stay as they are. tests/ci-workflow.test.mjs pins which jobs read the variable, the fallback, and the conditional install."
    check:
      command: "grep -qF 'the Ubuntu shards and the backlog job read vars.CI_RUNNER with the hosted fallback' tests/ci-workflow.test.mjs && node --test tests/ci-workflow.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: behaviour-test
    text: "A check script for the box, ops/ci_runner_check.sh (with its row in docs/REVIEW.md's inventory and its entry in tests/fixtures/review-coverage.json), exits 0 only when every requirement holds and otherwise prints each failing one and exits 1: node 22 or later, git, shellcheck, zsh, bwrap, apparmor_parser with the bwrap-userns-restrict profile available, `python3 -m venv`, at least 8 CPUs, at least 20 GB free under the runner's work folder, and a GitHub Actions runner service that is active, registered to this repository with `--ephemeral`, and carrying the label named in its argument. tests/ci-runner-check.test.mjs drives it with a fake PATH and stubbed commands, one failing case per requirement and one passing case; it passes shellcheck -S warning."
    check:
      command: node --test tests/ci-runner-check.test.mjs && shellcheck -S warning ops/ci_runner_check.sh
      expected_exit: 0
  - id: AC3
    covers: docs-updated
    text: "docs/BATCH.md has a 'Self-hosted runner' section under the CI concurrency budget: the box is the operator's (an 8-core-or-more Linux VM; Orbit never provisions it); the runner is registered to the repository with `--ephemeral` and relaunched by a systemd unit after each job, so every job starts in a fresh runner process with a clean work folder (GitHub's ephemeral-runner docs, linked); the packages the jobs need; the repository variable `CI_RUNNER` set to the runner's label to use the box and unset (or `ubuntu-latest`) to fall back to hosted runners when it is down; that a job queued on an offline self-hosted runner never starts and base-verdict's `past_bound` (the `base-pending` stop) is how a unit notices; and how to run ops/ci_runner_check.sh on the box. docs/REVIEW.md and tests/operator-docs.test.mjs stay consistent. Cleanup must reset the actual job environment, not only restart the runner process; document automated re-registration and its credential boundary. Explain the 24-hour GitHub queue bound, that a hosted aggregate still waits on dependencies, and that fallback requires handling already queued jobs separately."
    check:
      command: grep -q 'CI_RUNNER' docs/BATCH.md && grep -q 'CI_RUNNER' .github/workflows/test.yml && grep -q 'ci_runner_check' docs/BATCH.md
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: doc, ref: docs/research/validation-after-optimisation.md }
    - { kind: path, ref: ops/macos_runner_check.mjs }
    - { kind: path, ref: .github/workflows/test.yml }
  outputs:
    - { kind: path, ref: .github/workflows/test.yml, ac: [AC1] }
    - { kind: path, ref: ops/ci_runner_check.sh, ac: [AC2] }
    - { kind: doc, ref: docs/BATCH.md, ac: [AC3] }
  effects:
    writes: [.github/workflows/test.yml, tests/ci-workflow.test.mjs, ops/ci_runner_check.sh, tests/ci-runner-check.test.mjs, docs/BATCH.md, docs/REVIEW.md, tests/fixtures/review-coverage.json]
    changes: [ci-workflow]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1580)

Still DEFERRED; the review changes no status, and the `blocked_reason` above is unchanged. Its condition has
resolved the other way: RS-MVA7HZQGJ4PK is DONE, and its decision (docs/research/validation-after-optimisation.md)
is "Insufficient-evidence ... self-hosting remains deferred. No VM or larger-runner purchase is selected." So the
operator has not selected self-hosting, and nothing un-defers this task today.

If it is ever taken up, three things in the text below are out of date and need the operator's word first:

- The workflow has changed. Pull requests run scope, a pre-screen and `ci-ok`; there is no `tree-equal` job; the
  shards are three and already read `matrix.runner`.
- A later rule says a self-hosted runner never runs a pull request's code (the CI reduction research), which
  contradicts this task's end state of running the Ubuntu shards there.
- The macOS sibling landed with a Node check script (ops/macos_runner_check.mjs) and the `CI_MACOS_RUNNER`
  variable; this task asks for a shell script. Either is acceptable; the Node pattern is the precedent.

The project's history says to document the CI configuration that measurement selected and to label optional
self-hosted infrastructure as proposed (PH8A44EC40700231D5F14F-S1-DOCS_MEASURED_CI_NOT_MANDATORY_VM); the docs
criterion below should follow that wording.

AC1 used to pass with nothing done (the existing workflow test passes). It now requires a named test first. AC2
and AC3 fail today as written. The workflow is on the Router's high severity list and is a control surface:
`consequence: high`, `complexity: complex`. Points: 5. It needs a person to provision the machine, which the
task already says Orbit never does.

**Prime directive: increase the speed at which changes merge, without defects, into the codebase.** In Orbit
every pull request waits for `ci-ok`, and after CH-MV9F0FMRN54S that wait is the Ubuntu shards. The suite is
CPU-bound and node's runner parallelises by file (JCAP-S004-PARALLELISM_FIT_SCENARIOS: parallelism pays for
CPU-heavy independent work), so the machine under the shards sets the wait: a hosted 2-core runner is the slowest
machine in the whole loop. This task puts the gate on a machine with cores, at no per-minute charge, without
making it a shared pet.

## Why

This is the optional self-hosted implementation for step 4, not a prerequisite for relieving local contention. Do not start unless RS-MVA7HZQGJ4PK identifies a remaining capacity bottleneck and the operator selects self-hosting. Current hosted CI or a managed larger runner may meet the remote gate without this task. Timings and savings below are hypotheses to test, not a demonstrated outcome on a new VM.

Recorded timings (tests/fixtures/ci-timings.json, run 38556100187): the files sum to 650 s on Ubuntu; the two
longest are tests/program-check.test.mjs at 200 s and tests/program.test.mjs at 115 s. Unsharded on a 2-core
hosted runner the test step took 802 s; on the hosted macOS runner 327 s; on the operator's loaded 8-core Mac
514 s. With 8 or more cores the suite lands near four minutes, floored by the longest file. GitHub charges
nothing for self-hosted runner minutes (GitHub's billing page, read 2026-10-15), so the Ubuntu part of every run,
about 18 hosted minutes today, becomes a flat VM rental.

## End state

- The Ubuntu shards and the backlog lint run on the self-hosted box when `vars.CI_RUNNER` names it, and on
  hosted runners when it is unset; the small required jobs stay hosted so a verdict always appears.
- Every job on the box starts in a fresh runner process with a clean work folder (`--ephemeral`, relaunched by
  systemd), so nothing leaks from one job to the next.
- The operator can verify the box in one command and flip one variable when it is down.

## Architecture map

```
pull_request → scope (hosted) → Ubuntu shards on ${{ vars.CI_RUNNER || 'ubuntu-latest' }} → ci-ok (hosted, required)
push to main → scope (hosted) → Ubuntu shards (as above) + test-macos (hosted)             → ci-ok

the box:  systemd unit → actions runner --ephemeral → one job → de-registered → unit restarts and re-registers
          packages: node 22, git, shellcheck, zsh, bwrap + bwrap-userns-restrict, python3-venv
          ops/ci_runner_check.sh <label>   exit 0 = ready

the knob: repository variable CI_RUNNER = <label> | unset
          box down → jobs queue up to the GitHub queue bound → base-verdict past_bound → base-pending stop → operator flips the variable
```

The box is a bulkhead for CI compute (JCAP-S006-BULKHEAD_ISOLATE_RESOURCES): the gate's minutes no longer draw on
the Mac, on the account's hosted pool, or on the macOS cap. Hermeticity comes from the ephemeral runner, not from
trusting the host to stay clean (SEAG-23-HERMETIC_TESTS_DETERMINISM_ISOLATION).

## Plan

1. **`runs-on` from the variable** on the shards and the backlog job only. Prime directive: the gate moves to the
   fast machine; `scope`, `tree-equal` and `ci-ok` stay hosted so a down box shows as a pending matrix, never as
   a missing required check that blocks every merge.
2. **Setup steps that work on both runners.** Skip the apt install when bubblewrap and the profile are present;
   otherwise `sudo -n`. Prime directive: the same workflow must stay green on hosted runners, or the fallback is
   not a fallback.
3. **The check script.** One command on the box that fails fast with every missing requirement named
   (RI-S004-FAIL_FAST_VERIFY_BEFORE_WORK), tested over stubbed commands. Prime directive: a half-provisioned box
   would fail jobs mid-run and cost fix rounds; the check moves that failure to before the first job.
4. **The doc.** Provisioning, the ephemeral unit, the variable, the down-box procedure, the check.
   Prime directive: the operator can bring the box up or fall back without reading the workflow.
5. **First measured run, then the shard plan.** After the box takes its first runs, read the per-file timings and
   choose the shard count for the cores (one shard on 8 cores may beat two 2-core shards); record the choice as
   an agent decision in the pull request. Prime directive: the wait is floored by the longest file, so splitting
   tests/program-check.test.mjs is the next lever once the box exists, not part of this task.
6. **Operator steps, outside the task:** provision the VM, register the runner with the label, run the check
   script, set `CI_RUNNER`, watch the first runs. Prime directive: the gate moves only when the operator flips the
   variable after the check passes, so a half-ready box never takes a unit's pull request.

## Mistakes to avoid

- A hard-coded `self-hosted` label: a down box can leave jobs queued for up to 24 hours, and queue time does not count toward job execution timeout (RI-S001-SLOW_FAILURE_WORSE_THAN_FAST: a hang is worse than a refusal).
- A long-lived runner process with a shared work folder: state leaks between jobs and flakes become
  unattributable. Ephemeral, relaunched, clean work folder.
- Moving `ci-ok` or `scope` to the box: the required check must exist and conclude whether or not the box is up.
- Trusting the box because it was once provisioned: the check script is the only evidence, and it runs before
  the variable is set.
- Adding a PAT so the workflow can probe runner status: a standing admin credential in Actions for a convenience.

## How success is measured

- **Throughput:** pull request `ci-ok` wall clock from about 8 to 13 minutes to about 4 to 5 (from
  `gh run list --event pull_request --json createdAt,updatedAt`), and Ubuntu minutes billed per month to zero
  (organisation Actions usage). The lane's PR-to-merged block (14 minutes at the median in the speed design)
  shrinks by the difference.
- **Stability:** flake rate on the box no worse than hosted (SEAG-11-FLAKY_TESTS_COST: alert well before 1%),
  measured as CI attempts per pull request against the 1.17 baseline; zero `base-pending` stops caused by a
  stalled runner (program run logs).
- **Lead time:** accepted units per elapsed hour and cost per accepted unit (docs/research/delivery-baseline.md,
  the measures the program already reports) move in the right direction; those are ESF-14's throughput
  components in Orbit's own terms.
- **Conditional follow-through:** record this trial's speed, queueing and quality in the RS-MVA7HZQGJ4PK measurement report. EN-MV9GSKJYWB8L can proceed only after its complete provider-neutral stage gate is met. Acceptance evidence and reference documentation no longer require this optional task to land.

## Decisions

- Agent decision (2026-10-16): Apply the revised sequence: self-hosting is conditional on measured need, not assumed to solve Mac contention. Any remote configuration may satisfy the later affected-tests gate. Fresh runner registration needs actual job-environment cleanup and re-registration; one runner serialises the two existing shards, so benchmark the whole gate and shared-repository queues. Keep scope/ci-ok hosted but do not claim they bypass pending dependencies. The prior automatic go for downstream work is replaced by RS-MVA7HZQGJ4PK and the affected-tests release gate. Alternatives: provision a VM before measuring (rejected: CI is already remote and the residual bottleneck is unknown); remove local full runs immediately (rejected: the remote speed and quality gate has not been demonstrated).

- Operator decision (2026-10-15): the Ubuntu jobs move to a self-hosted ephemeral Linux runner that the operator provisions (an 8+ core VM, one fresh job environment at a time); Orbit documents and checks it, and does not create the VM. Options considered: the GitHub runner per push as the validator (rejected: cost, about USD 0.54 per run on a private repository); `claude --cloud` or Codex cloud per unit (rejected: shares the subscription quota, one-way handoff, no chain code for it); local Docker with CPU caps (rejected: removes contention but keeps every minute on the Mac).
- Agent decision (2026-10-15, yolo): the workflow picks the Ubuntu runner from a repository variable (`vars.CI_RUNNER`, default `ubuntu-latest`), not by probing runner status. Why: `GITHUB_TOKEN` has no permission to list self-hosted runners, and a job queued on an offline self-hosted runner can wait up to 24 hours; a variable the operator flips is one knob, and base-verdict's `past_bound` already stops a unit when CI stalls. Alternatives: a PAT secret and an availability probe job (rejected: a long-lived admin credential in Actions for a convenience); hard-coded `self-hosted` labels (rejected: CI hangs when the box is down).

## Sources and corpus entries relied on

- GitHub, ephemeral runners (read 2026-10-15): register with `--ephemeral` on `config.sh`; GitHub assigns one job then de-registers the runner; use automation to provide a clean environment per job. https://docs.github.com/en/actions/hosting-your-own-runners/managing-self-hosted-runners/autoscaling-with-self-hosted-runners
- GitHub, billing for Actions (read 2026-10-15): self-hosted runner usage is free; Linux USD 0.006/min, macOS USD 0.062/min on private repositories.
- SEAG-23-HERMETIC_TESTS_DETERMINISM_ISOLATION, JCAP-S006-BULKHEAD_ISOLATE_RESOURCES, JCAP-S004-PARALLELISM_FIT_SCENARIOS, RI-S004-FAIL_FAST_VERIFY_BEFORE_WORK, RI-S001-SLOW_FAILURE_WORSE_THAN_FAST, SEAG-11-FLAKY_TESTS_COST, ESF-14-CD_INDICATOR_STRUCTURE.

Depends on RS-MVA7HZQGJ4PK, which follows the local lock and CI changes. Only activate this option after the measurement and operator selection.
