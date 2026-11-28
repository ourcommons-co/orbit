---
id: EN-MVEUZHA0NGL4
title: Program dry runs reach run.mjs in-process and skip the launcher's guard watch and hold loop, with their decisions unchanged
type: EN
status: DONE
owner: agent
stream: implement
kind: refactor
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-unchanged
    text: "A program dry run (`program supervise --dry-run`, and the dry runs `ready` and CLI `init` make) reaches the same decisions and outcome as before: the same event sequence, unit outcomes, budget ends and refusals. tests/program.test.mjs and tests/program-check.test.mjs pass without edits to their assertions; any test of the stub's process model that changes is replaced by one asserting the new contract. A refused CLI `init` checks the grant before paying for the dry run."
    check:
      command: node --test tests/program.test.mjs tests/program-check.test.mjs tests/batch-briefs.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    text: "Review item: the task body has a '## Measured' section with, from ordinary runs only, the per-file seconds of tests/program.test.mjs and tests/program-check.test.mjs on each Ubuntu shard and macOS, and run-created to ci-ok, for this pull request's final run beside the last main-side run before it, plus one dry run's wall time and node process count before and after (the counting preload the outside review used). The substance is reviewed in the pull request."
    check:
      command: "f=backlog/en-mveuzha0ngl4.md; test -f $f || f=backlog/archive/en-mveuzha0ngl4.md; grep -q '^## Measured' $f"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
---

The technical half of option A2 (docs/research/validation-after-optimisation-options-comparison.md; the outside
review's section 5), minted by the reassessment in docs/plans/validation-delivery/next-steps/PLAN.md. The receipt
variant (`init` trusting `ready`'s result) stays the operator's decision and is not part of this task.

**Why now.** A1 (CH-MVEMUCE0J54R, #418) moved setup-only inits in-process and cut program-check (Ubuntu 164 to 114 s,
macOS 204 to 96 s), but program.test did not move (Ubuntu 229 to 224 s) and shard 2, which holds it, stayed the
critical path: its time is the dry-run, `ready` and `supervise` tests themselves. The lever is the dry run's cost.
The outside review measured one dry run of the fixture program at about 13 s and 59 node processes, about 46 of them
`run.mjs` invocations spawned by chain/dry-agent.mjs (`spawnSync(process.execPath, [RUN, ...])`), plus the
launcher's guard watch (`pgrep` and `sleep 1` per second, chain/launch-agent.sh) and hold-release loop. That
measurement is outside evidence; this task's own runs are the measurement.

**Design constraint: what the dry run proves.** The dry run exists so the program's decisions are the ones a real
boundary session acts on (docs/PROGRAM.md, the dry-run section), and chain/launch-agent.sh's header says the guard
watch "runs as usual" in it (docs/BATCH.md describes its event ordering). Skipping the guard watch and calling run.mjs in-process lowers that fidelity. Before implementing, take
a cross-provider Socrates critique of the chosen design: which launch-path behaviour the dry run must still exercise
(the stand-in guard case, CHAIN_DRY_GUARD=1, keeps a path that does), and how run.mjs's exported `main`
(chain/run.mjs `export async function main`) is called in-process given chain/plan-check.mjs fixes `REPO_ROOT` at
import. Record the critique's dispositions here and update the two docs' wording.

## Tests that prove it

- The existing program tests, assertions unchanged, as the behaviour-unchanged proof.
- A test that a dry run with CHAIN_DRY_GUARD=1 still exercises and stops a stand-in guard, so the launch path keeps a
  covered case.
- A refused-grant CLI `init` test asserting it fails without starting a dry run.

Agent decision (2026-10-19, yolo): mint A2's technical half now. Why: A1's measurement showed the remaining critical-path cost is the dry-run tests themselves, which A1 kept by design. Alternatives: a third shard alone (rejected: program.test is one file and caps its shard regardless of how many shards there are); drop dry-run tests from the suite (rejected: removes the coverage the dry run exists to give).

## Design critique and dispositions

Cross-provider Claude Socrates reviews preceded the relevant implementation: [initial critique](../../docs/plans/program-dry-run/SOCRATES.md)
and [timeout follow-up](../../docs/plans/program-dry-run/SOCRATES-FOLLOWUP.md), against the [plan](../../docs/plans/program-dry-run/PLAN.md).

- **Timeout ownership / never-acking stub:** accepted. The dry supervisor awaits an asynchronous launcher with
  an overall deadline and, after publication, an ack deadline. It kills the launcher group; a missed ack still
  logs `ack-timeout` and recovers. Tests cover a blocked pre-publication stub, a published never-acking stub and
  supervisor termination. The initial blocking `spawnSync` design was rejected.
- **Receipt, stderr and crash semantics:** accepted. The fast stub keeps launch receipts on stdout, publication
  failures on stderr, and duty output in its agent log. It catches post-publication failures and returns a
  successful launch receipt, leaving recovery to the supervisor. The existing crash/recovery and failed-publication
  assertions remain; the slow-publication test now delays the real event append instead of intercepting a removed
  Node invocation. The independent code review additionally reproduced abnormal process exit after publication
  and SIGINT cleanup regressions: publication now decides launch success even on an abnormal exit, with a
  fallback guard result, and SIGTERM/SIGINT/SIGHUP all terminate the owned group. Dedicated regression tests
  failed before these fixes and passed after; Linux zombie states count as terminated, not live.
- **fd 3 / lock lifetime:** accepted. The exec retains fd 3; the stub writes `published` and closes it immediately
  after logging its own PID, before ack. Real and stand-in launches keep the held shell and watcher.
- **Import-time repository root:** resolved by process ownership, not environment swapping. Only the dedicated
  stub imports and calls run.main; the launcher fixes its environment before startup. The program driver keeps
  its per-root command/supervisor subprocesses. No globally cached module is reused across project roots.
- **Stage and measure first:** accepted. The same fixture measured 19.151 s / 59 Node processes before and
  9.325 s / 29 after only the in-process commands (46 to 16 run.mjs processes). Removing the remaining four
  launch polling/watch paths is still the assigned technical half; its final measurement follows below.
- **Fidelity wording:** accepted in docs/PROGRAM.md, docs/BATCH.md and both launcher/stub comments. The original
  task misattributed "runs as usual" to BATCH.md; corrected here. The stand-in guard is actually stopped in tests.
- **Self-referential final CI evidence:** follow A1's existing evidence convention: commit the final runtime
  change's ordinary run here; report the subsequent evidence/closure publication's final timings in the PR body.
  A commit cannot contain its own future CI completion time. No synthetic timing or extra benchmark suite.

Agent decision (2026-10-19, yolo): retain one dedicated process per stub, publish its launch in-process, and asynchronously supervise that launch with separate ack and overall deadlines. Why: it removes polling and per-command startup while retaining launch ordering, recovery and bounded cleanup after the Socrates findings. Alternatives: reuse the program driver's imported modules by swapping environment (rejected: cached repository roots and concurrent lanes would share process state); return immediately through a one-shot publication pipe (rejected: changes the launcher's completion contract and adds pipe lifecycle state); leave the guard watch in every dry run (rejected: the intermediate measurement still pays its per-launch polling cost).

## Verification follow-up

The first hosted publication (39240024638) exposed the old timeout fixture's process-cost assumption: on Ubuntu and macOS,
the newly cheap program completed in less than its two-second timeout, so the unchanged `dry-timeout` assertion
failed. The fixture now deliberately stalls a published stub before ack through a test-only preload. All existing
assertions in program.test and program-check remain unchanged; only this timeout setup changed, replacing an
implicit slowness assumption with an actual active-worker cleanup case. No delay was added to product code.

Final local verification: AC1's exact three-file command passed all 460 tests. The full suite through
`orbit load run --priority side --wait 120 -- npm test` exited 0: **2,422 passed**, no failures, skips or
cancellations, **611.996 s**. The preceding full run passed every functional test but rejected organization
names in this task's source URLs; those references now use run IDs, with clickable sources in the PR body.
The corrected scan passed separately before the green full run. ShellCheck and the whitespace check passed.

## Measured

Local fixture: `program supervise plans/fixture-program/PROGRAM.md --dry-run`, two stages, two units per stage,
default 100% context (four stub sessions), fresh temporary fixture HOME/project, Node 26.3.0 on macOS.
The counting preload appends one JSON line per Node startup, including PID, parent PID and argv, through inherited
`NODE_OPTIONS=--require=<count.cjs>`. The outside review's source preload was not present in this checkout;
this reproduces its startup-counting method and independently matches its 59 total / 46 run.mjs process count.
Fixture setup and the measuring parent are excluded, all dry-driver descendants included. These are ordinary
single dry runs, not a stress benchmark; the before run overlapped another session's ordinary suite, so wall-time
differences are observations rather than isolated effect estimates.

| Fixture dry run | Wall seconds | Node processes | run.mjs processes | Outcome |
|---|---:|---:|---:|---|
| Before, a260010 | 19.151 | 59 | 46 | program-complete |
| In-process commands only | 9.325 | 29 | 16 | program-complete |
| Final runtime change | 10.380 | 21 | 8 | program-complete |

The final dry run removes 38 of 59 Node startups (64.4%). Its full program and both member-run event sequences
match the captured before run. All event fields and outcomes also match after excluding session/attempt IDs,
PIDs and clock readings; unit outcomes and cost fields are unchanged. The final wall time is 45.8% below the
before observation, but above the intermediate one under different shared-machine load: no isolated attribution
is claimed. Only eight run.mjs processes remain (two run initializations, two supervisors and four preflights).

The exact preload used for all three observations was:

```js
require('node:fs').appendFileSync(process.env.NODE_COUNT_LOG,
  JSON.stringify({pid: process.pid, ppid: process.ppid, argv: process.argv}) + '\n');
```

Hosted observations below are from ordinary runs, using emitted `CI_TIMING` file durations and workflow/job
timestamps. The last main push before PR #431 was `39218602525`
(`a260010`, created 2026-10-19 07:50:32 UTC): **23 s** from run-created to successful `ci-ok`. That run reused
verified test evidence from main-side PR #429's `39217699345`
(`e3530e1`, created 07:42:18 UTC); it did not execute the functional files again. The before column is that
supplying run, not invented timings for the reuse-only push.

The after column is PR #431's final runtime/test-change run
`39240980358` (`056518c`, created 10:55:59 UTC),
which passed all three Ubuntu shards, macOS and `ci-ok`. A dash means the file was not assigned to that shard,
not zero elapsed time. All values below are seconds.

| Platform | program.test before | program.test after | program-check before | program-check after |
|---|---:|---:|---:|---:|
| Ubuntu shard 1 | 202.399 | 108.365 | — | — |
| Ubuntu shard 2 | — | — | 111.908 | 22.138 |
| Ubuntu shard 3 | — | — | — | — |
| macOS | 202.514 | 115.773 | 95.524 | 34.559 |

| Ordinary CI observation | Before: supplying #429 run | After: final implementation run |
|---|---:|---:|
| Ubuntu shard 1 functional step | 355 | 270 |
| Ubuntu shard 2 functional step | 388 | 265 |
| Ubuntu shard 3 functional step | 295 | 374 |
| macOS functional step | 388 | 303 |
| Run-created to successful ci-ok | 476 | 416 |

Program.test fell 46.5% on Ubuntu and 42.8% on macOS; program-check fell 80.2% and 63.8%. The new launch
regression file took 13.831 s on Ubuntu shard 3 and 13.940 s on macOS. Shard 3 became the longest functional
step in this observation, so the file savings did not translate one-for-one to gate time (60 s / 12.6% lower
than the supplying main-side run). Shared-runner variation remains visible; these are observations, not a
benchmark or a promise of the same percentage on subsequent runs.

Independent review checked these timings and percentages against the saved CI JSON/logs, the startup counts
against all three preload logs, and the normalized before/after event comparison. It found no corrections and
confirmed that the existing program assertions are unchanged.

Publishing this evidence and closing the task necessarily creates a later CI run. Per the critique disposition,
this task records the final implementation run; the PR #431 body
records the final evidence/closure publication's per-file timings and run-created-to-ci-ok as well. No manual
rerun or extra benchmark suite was used to choose a faster sample.
