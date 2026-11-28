# BF-MV81BK42XHKS — manual observation for measurement task #14

This is one manual task/PR observation for RS-MVA7HZQGJ4PK, not a program-stage
sample or a fixed-revision CPU benchmark. All validation attempts, including the
intentional failing reproduction, are retained in the adjacent JSONL file. Times
are UTC; elapsed seconds are monotonic wall time, including command startup.

## Configuration and ownership

- Task branch base: `3716303263c43b5508a8801375d2daedd58d6e1b`.
- Installed runtime: `9346fbba9373fc43fc3392cab3311d49a35b624d`; no install/update.
- Checkpoint B and Socrates S1 apply unchanged. No material design departure;
  S2 and capacity decisions remain measurement-task work.
- Live ownership: sole matching worktree, locked to the dispatched Codex session;
  no competing open task PR, no live batch claims. No other suite process observed.
- Eight logical CPUs; initial load averages 9.42 / 4.76 / 3.18. Installed headroom
  probe reported fit, normal memory, CPU warning (load1 8.65; 0% reported idle,
  sample 81%). The heavy-slot holder and queue were empty. Existing desktop and
  idle agent processes remained running; none was killed to improve results.
- `npm ci` completed in 0.710s command wall time (npm reported 667ms).
- Base platform verdict: green via tree; run 38990539003 on `3716303` proved
  macOS, merged-head run 38989552591 proved Ubuntu on the identical tree.
- Human interruption: the operator supplied this runbook/checkpoint instruction
  before implementation. No later human decision or response wait was required.

## Controlled reproduction and scope

Before changing the age expectations, the parent tests received only a fixture
reader-clock helper and named delayed variants. Events retained their timestamps;
readers ran at event time +61,000ms. Both old assertions failed specifically on
correct `1m ago` text: TOKENS still showed Codex 86%; PROGRAMS still showed pushing,
unit 1 and PR #1141. The reproduction command is recorded as `red` in the JSONL.
The original assertions are at parent tests/ops-tooling.test.mjs:1527 and
tests/ops-chain-watch.test.mjs:516. Production time formatting was not changed.

The final fixtures freeze only the selected CLI reader per subprocess, leaving
real shell polling and deadlines intact. Literal cases cover initial 0/1 minutes
and 1/2 minutes after another 61 seconds. The second change adds no rollout/log
event; byte comparisons prove timestamps were not rewritten. Assertions retain
provider percentages, phase, PR identity, row colors, publication barrier and
strictly increasing generations. Negative checks use actual earlier panes to
reject stale content and an unchanged generation to reject an absent refresh.
No tests, timeouts or timing tolerances were disabled or widened.

Changed implementation paths are tests/ops-tooling.test.mjs,
tests/ops-chain-watch.test.mjs and tests/helpers/reader-clock.mjs. Task records
and this measurement evidence are the only other changes; no kind templates.
Found work BF-MVBQBCTS9FW7 records by-path hold-age siblings without implementing
them. Existing BF-MV87FDAK0OMI remains separate. Lesson: none.

## Validation and publication

The corrected final suite passed. Remote attempt IDs, per-job timings, acceptance
audit and final platform verdict are retained in this task PR body at handoff;
they must not be inferred from a local pass or Linux-only ci-ok. No additional
task was dispatched.

Final test-source SHA-256 (runs were on the uncommitted task diff; JSONL `head` is
the parent revision, not a claim of a clean tested tree):

```json
{
  "tests/helpers/reader-clock.mjs": "c3a4d5b9d580295e15dfb25fea97d5e80b007ddabcf2200b2047487571fda003",
  "tests/ops-chain-watch.test.mjs": "b9f993c789c2e89b34113f54a0b986e4038a3b63da8654f4c79de1c934dce739",
  "tests/ops-tooling.test.mjs": "f215254dbea7185893f497f0daef693bb68841ad24929b99a00f265aa2db0297"
}
```


## Validation correction retained in the sample

The first full-suite attempt reported the backlog well-formedness test failing.
After the earlier successful lint, this worker had changed the new sibling task's
CLI-generated `origin: { by: operator }` to `by: agent`; the latter requires a
program run and unit. A diagnostic lint repeated that exact error (bundled command
wall time 0.606s, not an isolated lint measurement); the measured `metadata-red`
attempt then confirmed exit 1. Restoring the CLI-generated provenance made
`metadata-fixed` exit 0. No fictional run/unit was added and no runtime code or
watcher test changed. The first suite is retained as failed; the final suite on the
corrected metadata satisfied AC2. This retry is worker-induced validation
cost, not attributed to host contention or a watcher failure.


## Final local results

Local environment: macOS 26.3 (25D125), arm64, Node v26.3.0, zsh 5.9,
ShellCheck 0.11.0. CI uses its configured Node 22 runners.

| Attempt | Seconds | Exit |
|---|---:|---:|
| red | 5.114 | 1 |
| ac1 | 15.771 | 0 |
| lint | 0.812 | 0 |
| targeted | 92.550 | 0 |
| metadata-red | 0.741 | 1 |
| metadata-fixed | 0.789 | 0 |
| suite | 691.224 | 1 |
| metadata-regression | 0.959 | 0 |
| suite-final | 690.201 | 0 |
| final-lint | 0.578 | 0 |
| final-record-scan | 17.298 | 0 |

The first suite completed with 2,328 pass / 1 fail / 0 skipped in 691.224s.
The corrected final suite completed with 2,329 pass / 0 fail / 0 skipped in
690.201s. Both used the installed side-priority slot; acquired-minus-request
was 1ms and 0ms respectively, with no queue wait or competing holder. The slot
retained each command until its process group exited. Program-check/program tests
formed the observed long tail; fresh fixture subprocesses confirmed progress.
No aborted attempt or CI attempt is omitted. The extra full run is worker-induced
cost from the metadata correction, not a claim of flaky runtime behavior.
The data represent one accepted manual task with two local suite attempts, not two
independent accepted units. No CPU capacity or local-suite-removal decision follows.
