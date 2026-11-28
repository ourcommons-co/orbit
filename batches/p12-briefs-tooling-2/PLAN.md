---
plan_version: 1
batch: p12-briefs-tooling-2
title: "base-verdict's exit agreement, retried from the original sessions' transcripts"
engine:
  provider: codex
  model: "gpt-6.1-sol"
  reason: "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
briefs:
  unit: chain/briefs/BACKLOG-UNIT.md
cursor:
  path: batches/p12-briefs-tooling-2/CURSOR.md
workspace:
  worktree: ".claude/worktrees/p12-briefs-tooling-2-unit-{unit}"
  branch: "feat/p12-briefs-tooling-2-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: none
  production: never
limits:
  unit_cap: 1
  wall_clock_hours: 24
  budget_usd_per_agent: 50
  agent_minutes: 60
  ack_timeout_minutes: 10
  hang_minutes: 60
handover:
  pct: 60
units:
  - id: t-mvibo5udcng2
    title: "base-verdict green with a nonzero exit pauses a unit's start: the verdict's status and its exit code agree"
    scope:
      tasks: [T-MVIBO5UDCNG2]
    acceptance:
      - "On the reproduced path, every acceptance criterion of T-MVIBO5UDCNG2 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs."
      - "T-MVIBO5UDCNG2 is closed in the unit's pull request, or routed with the evidence on the not-reproduced path below."
      - "The unit's pull request is merged with its checks green."
      - "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own."
      - "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
      - "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
      - "chain/briefs/AGENT.md's one-shell start is the reader of the verdict; the fix makes the status and the exit code agree in chain/base-verdict.mjs and leaves the brief's rule as it is unless the task says otherwise."
      - "Read first: the task body, its Investigation (the previous unit's child-process coverage of all four status/exit pairs through `node` and `orbit`, its large-payload case, and the late-finalisation case it ruled on) and its \"Boundary review (2026-10-24)\" section naming program 2026-10-21-3's two session transcripts (throughput units 4 and 5, under the dev checkout's project directory in `~/.claude/projects/`). Extend that evidence; do not repeat its characterisation tests, and do not reintroduce the output-callback change it rejected unless the regression answers its counterexample. Do not route again for the historical evidence: it is on the machine."
      - "The transcripts establish a failed one-shell start after a printed green verdict, not that base-verdict itself exited nonzero. Investigate first, bounded to this unit: run the actual chain/briefs/AGENT.md one-shell start (the same shell, `set -euo pipefail`, on macOS) against a controlled verdict as large as the reported one (about 30 KB of `detail`), capturing separately the shell's identity, raw stdout and stderr, the command substitution's exit (`base_rc`), the `jq -er .status` exit and each later command's exit."
      - "Two completion paths, and only these. Reproduced: the failing boundary is named in the task with its evidence, a regression fails before the fix and passes after it, the fix is made only there (chain/base-verdict.mjs, or the brief's start if the failure is the consumer's), and AC1 to AC3 are met and the task closed. Not reproduced: no runtime change; the task body records the capture above and each ruled-out cause with its evidence, AC1 and AC2 stay unmarked, and the task is routed `product` with the options and a recommendation, ending routed rather than closed; the pull request lands the investigation, its captured-exit test and the task body only."
    checks:
      - "node --test tests/base-verdict.test.mjs"
      - "node --test tests/scan.test.mjs"
      - "node ops/backlog_cli.mjs lint"
---

# p12-briefs-tooling-2

Stage plan of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md), stage `briefs-tooling-2`, inserted by the
re-plan of 2026-10-24 with `replaces: briefs-tooling`: one unit, T-MVIBO5UDCNG2, which briefs-tooling's unit 5
routed ops/access and the boundary returned to agents with the transcript evidence (#660). The program file holds
the why.
