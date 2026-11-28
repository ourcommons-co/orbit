# Program 2026-10-21-1 report

Status snapshot at 2026-10-21T05:12:48.069Z. Accounting and coverage are as reported by `program status --json`; outstanding settlement remains explicit.

## Status and metrics

```json
{
  "program": "2026-10-21-1",
  "title": "Unit turnaround: cut the gap from a pull request's ci-ok to the next unit's start in the chain loop, measured first, then three brief changes and one chain change, one unit at a time",
  "outcome": "The turnaround reading, the close-out in one shell, the unit start in one shell, the 30-second merge poll and the boundary inside the launch land one unit at a time, and the stage report reads each unit's turnaround by phase against program 2026-10-20-2's 246 s baseline as one observation, saying which changes it could observe in-stage and which the next program observes after orbit update, with the collector's table, publications by cause, the attempts-per-PR reading since EN-MV9GSKJYWB8L and whether the stage ran unattended through program-stop.",
  "decision": {
    "action": "end",
    "reason": "program-complete",
    "next_wake": null
  },
  "admissions": [],
  "lanes": [
    {
      "stage": "turnaround",
      "lane": 0,
      "plan": "batches/p9-turnaround/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p9-turnaround",
        "title": "Unit turnaround: the turnaround reading, the close-out in one shell, the unit start in one shell, the 30-second merge poll, then the boundary inside the launch",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p9-turnaround/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p9-turnaround-unit-{unit}",
          "branch": "feat/p9-turnaround-unit-{unit}"
        },
        "authorisation": {
          "merge": "coordinator",
          "migrations": "none",
          "mint": "none",
          "production": "never"
        },
        "limits": {
          "unit_cap": 10,
          "wall_clock_hours": 24,
          "budget_usd_per_agent": 50,
          "agent_minutes": 60,
          "ack_timeout_minutes": 10,
          "hang_minutes": 60
        },
        "handover": {
          "pct": 60,
          "max_lines": 60
        },
        "stop": {
          "extra": []
        },
        "engine": {
          "provider": "codex",
          "model": "gpt-6.1-sol"
        },
        "units": [
          {
            "id": "turnaround-reading",
            "title": "The turnaround reading: chain/turnaround.mjs, its test, the baseline fixture and the report line",
            "scope": {
              "tasks": [
                "EN-MVHE446NTQ2U"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVHE446NTQ2U holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVHE446NTQ2U is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-1 (batches/2026-10-21-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The pull request body says whether `node chain/turnaround.mjs 2026-10-20-2-ci-levers-0-1` reproduced the committed baseline fixture from the run root's own logs, and if not, why. The fixture's values are the task's table.",
              "`orbit chain program report` and `program status` are unchanged: the reading is a script the stage-end session runs by path from its worktree, so it reads within this stage; the chain/briefs/PROGRAM.md line is read by the next program's boundary sessions.",
              "The new runtime file has its docs/REVIEW.md inventory row and its tests/fixtures/review-coverage.json entry, so `orbit test affected` selects tests/turnaround.test.mjs for it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/turnaround.test.mjs tests/program-brief.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "close-out-one-shell",
            "title": "Agent brief: draft the handover during the CI wait and close the unit out in one shell after the merge",
            "scope": {
              "tasks": [
                "CH-MVHE44B5PLFQ"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MVHE44B5PLFQ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "CH-MVHE44B5PLFQ is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-1 (batches/2026-10-21-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "This unit's own close-out follows the agent brief as it read it at launch, the old order: its cycle is the last on the old close-out, and units 3 to 5 are the first on the new one. The brief change keeps every command tests/batch-briefs.test.mjs pins, keeps the boundary decision (`context-pct`, `boundary --pct`) between `unit-end` and the handover so `continue` and `stop` still reach a Claude agent and a last unit, and the queued-handover and Codex cap paths keep their own order.",
              "Only chain/briefs/AGENT.md and tests/batch-briefs.test.mjs change (the backlog and cursor aside): nothing under chain/ but the brief, so the installed copy's runtime is untouched."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/batch-briefs.test.mjs tests/yolo-briefs.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "unit-start-one-shell",
            "title": "Agent brief: start a unit in one shell after the ack, from the gate to unit-start",
            "scope": {
              "tasks": [
                "CH-MVHE44FJD8NV"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MVHE44FJD8NV holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "CH-MVHE44FJD8NV is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-1 (batches/2026-10-21-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Every rule of AGENT.md section 2 steps 1 to 3 still holds as written (the gate's directives read before the unit starts, dropped tasks named in the cursor, the readiness command on the built-in backlog, a resumed successor's worktree reused); the one shell orders the commands, it removes none, and it reads the gate's JSON answer (`stop`, `wait`, `pending`, `red` are successes, not failures) before it creates a worktree or logs `unit-start`. Units 4 and 5 are the first on the new start; this unit's own start was on the old one.",
              "Only chain/briefs/AGENT.md and tests/batch-briefs.test.mjs change (the backlog and cursor aside): nothing under chain/ but the brief."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/batch-briefs.test.mjs tests/yolo-briefs.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "merge-poll-30s",
            "title": "Agent brief: a member unit polls its pull request's merge state every 30 seconds",
            "scope": {
              "tasks": [
                "CH-MVHE44JZ54HR"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MVHE44JZ54HR holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "CH-MVHE44JZ54HR is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-1 (batches/2026-10-21-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The `gh pr checks <pr> --watch --interval 60 --fail-fast` line and its once-a-minute reason stay in the agent brief for standalone runs and bases without required checks, so the planning and mint briefs' pinned interval is untouched; the 30-second poll is the member exception, with the pool arithmetic on the GraphQL pool (`gh api rate_limit`, `.resources.graphql`), its 500-point floor and the wait for the pool's reset on a rate-limit error beside it. Unit 5 is the first on the new poll.",
              "Only chain/briefs/AGENT.md and tests/batch-briefs.test.mjs change (the backlog and cursor aside): nothing under chain/ but the brief."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/batch-briefs.test.mjs tests/yolo-briefs.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "boundary-in-launch",
            "title": "The launch of a member run's successor performs the program boundary for the ended unit itself",
            "scope": {
              "tasks": [
                "EN-MVHE44OFXYJS"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVHE44OFXYJS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVHE44OFXYJS is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-1 (batches/2026-10-21-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The launch still refuses on STOP (exit 3) and on a HOLD (exit 4), still logs `agent-launched` before releasing the agent, and never starts while the ended agent's pid is alive: `next` answers `wait` until it is gone. A supervisor on the old brief that runs the boundary first gets a no-op second call.",
              "The pull request body says that this change runs from the installed copy and is observed by the next program after the operator's `orbit update`, not by this stage: the stage report reads this unit's own cycle on the old launch.",
              "`.github/**` and tests/helpers/ci-shard.mjs are untouched; a change there would show as `surface-check.outside`."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/batch-briefs.test.mjs tests/run.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "turnaround-reading",
          "tasks": [
            "EN-MVHE446NTQ2U"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 1,
            "pr": 499,
            "merge_sha": "a876d978a8763b1637ba32342d7ca57c55904645",
            "closed": [
              "EN-MVHE446NTQ2U"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 3,
            "usage": {
              "input": 96691,
              "cache_creation": 0,
              "cache_read": 2961664,
              "output": 13814
            },
            "cost_usd": null,
            "ts": "2026-10-21T03:35:40Z",
            "event": "unit-end",
            "session_id": "01a15c7b-064c-7e82-b501-ed7ee32298c8",
            "run_id": "2026-10-21-1-turnaround-0-2"
          },
          "task_titles": {
            "EN-MVHE446NTQ2U": "Turnaround reading: per unit, the seconds from ci-ok to unit-end, to agent-launched, to agent-start and to unit-start, from the run log, the program log and GitHub, against program 2026-10-20-2's baseline"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "close-out-one-shell",
          "tasks": [
            "CH-MVHE44B5PLFQ"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 2,
            "pr": 501,
            "merge_sha": "ece5f0ecb783538ce323a00dd211a6ceda47c1a3",
            "closed": [
              "CH-MVHE44B5PLFQ"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 152947,
              "cache_creation": 0,
              "cache_read": 6200576,
              "output": 31516
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-21T03:55:27Z",
            "event": "unit-end",
            "session_id": "01a15c88-4823-7551-8190-cc1767df91db",
            "run_id": "2026-10-21-1-turnaround-0-2"
          },
          "task_titles": {
            "CH-MVHE44B5PLFQ": "Agent brief: draft the handover during the CI wait and close the unit out in one shell once the pull request has merged"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "unit-start-one-shell",
          "tasks": [
            "CH-MVHE44FJD8NV"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "CH-MVHE44FJD8NV"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 3,
            "pr": 502,
            "merge_sha": "db1223b65b72f703169ed7ecf6748e3a010e5b0a",
            "ci_attempts": 1,
            "usage": {
              "input": 130721,
              "cache_creation": 0,
              "cache_read": 5843840,
              "output": 23705
            },
            "cost_usd": null,
            "ts": "2026-10-21T04:14:12Z",
            "event": "unit-end",
            "session_id": "01a15c9a-b158-7a03-960d-65a56781b6e4",
            "run_id": "2026-10-21-1-turnaround-0-2"
          },
          "task_titles": {
            "CH-MVHE44FJD8NV": "Agent brief: start a unit in one shell after the ack, from the gate through the worktree, npm ci and the backlog refresh to unit-start"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "merge-poll-30s",
          "tasks": [
            "CH-MVHE44JZ54HR"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "CH-MVHE44JZ54HR"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 503,
            "merge_sha": "66c2e0e592cf7e9e31d85e41fa382a7eb8708213",
            "ci_attempts": 1,
            "usage": {
              "input": 120636,
              "cache_creation": 0,
              "cache_read": 3851520,
              "output": 19918
            },
            "ts": "2026-10-21T04:28:22Z",
            "event": "unit-end",
            "session_id": "01a15cab-56c3-7240-be5d-c47467b1dfdd",
            "run_id": "2026-10-21-1-turnaround-0-2"
          },
          "task_titles": {
            "CH-MVHE44JZ54HR": "Agent brief: a member unit polls its pull request's checks and merge state every 30 seconds instead of every minute"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "boundary-in-launch",
          "tasks": [
            "EN-MVHE44OFXYJS"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVHE44OFXYJS"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 5,
            "pr": 504,
            "merge_sha": "4145a39b3bac71df2441ca90c23d8a71d821a9dd",
            "ci_attempts": 2,
            "usage": {
              "input": 261589,
              "cache_creation": 0,
              "cache_read": 19026304,
              "output": 59866
            },
            "cost_usd": null,
            "ts": "2026-10-21T05:04:07Z",
            "event": "unit-end",
            "session_id": "01a15cb8-3fd6-7d22-bc03-c385afb4eaf2",
            "run_id": "2026-10-21-1-turnaround-0-2"
          },
          "task_titles": {
            "EN-MVHE44OFXYJS": "One supervisor command from handover-ready to agent-launched: the launch of a member run's successor performs the program boundary for the ended unit itself"
          },
          "task_depends": {}
        }
      ],
      "pending": [],
      "live": [],
      "starting": [],
      "freezes": [],
      "holds": [],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false
    }
  ],
  "budget": {
    "settled": 10.724995,
    "outstanding": 0,
    "remaining": 49.275005,
    "cost_unknown": true,
    "uncovered_launches": 0,
    "invocations": [
      {
        "kind": "agent",
        "id": "2026-10-21-1-turnaround-0-1:01a15c5a-6358-7753-bebd-e4e813973a4d",
        "stage": "turnaround",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-21-1-turnaround-0-1",
        "stage": "turnaround",
        "settled": true,
        "cost_usd": 0.485547,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-1-turnaround-0-2:01a15c7b-064c-7e82-b501-ed7ee32298c8",
        "stage": "turnaround",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-1-turnaround-0-2:01a15c88-4823-7551-8190-cc1767df91db",
        "stage": "turnaround",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-1-turnaround-0-2:01a15c9a-b158-7a03-960d-65a56781b6e4",
        "stage": "turnaround",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-1-turnaround-0-2:01a15cab-56c3-7240-be5d-c47467b1dfdd",
        "stage": "turnaround",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-1-turnaround-0-2:01a15cb8-3fd6-7d22-bc03-c385afb4eaf2",
        "stage": "turnaround",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-21-1-turnaround-0-2",
        "stage": "turnaround",
        "settled": true,
        "cost_usd": 1.040389,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 1,
        "stage": null,
        "settled": true,
        "cost_usd": 0.557745,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 2,
        "stage": null,
        "settled": true,
        "cost_usd": 0.641314,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 3,
        "stage": null,
        "settled": true,
        "cost_usd": 8,
        "cost_unknown": true
      }
    ]
  },
  "forecast": {
    "cost_per_accepted_unit": null,
    "overhead_usd": 0.544999,
    "interval": null,
    "forecast_usd": null,
    "open_units": 0,
    "samples": 0,
    "unknown": 0,
    "breach": false
  },
  "limit": 1,
  "holds": [],
  "next_wake": null,
  "metrics": {
    "program": {
      "accepted_units": 5,
      "interventions_recorded": 0,
      "messages": {
        "questions": 0,
        "answered": 0,
        "failed": 0,
        "timed_out": 0,
        "open": 0,
        "answers": 0,
        "answers_by_via": {
          "run-dir": 0,
          "resume": 0
        },
        "answers_by_outcome": {
          "answered": 0,
          "no-transcript": 0,
          "hook-failed": 0,
          "budget-exhausted": 0,
          "late": 0,
          "unavailable": 0
        }
      },
      "cost_per_accepted_unit": 2.144999,
      "cycle_time": [
        {
          "stage": "turnaround",
          "lane": 0,
          "unit": 1,
          "seconds": 735
        },
        {
          "stage": "turnaround",
          "lane": 0,
          "unit": 2,
          "seconds": 1043
        },
        {
          "stage": "turnaround",
          "lane": 0,
          "unit": 3,
          "seconds": 963
        },
        {
          "stage": "turnaround",
          "lane": 0,
          "unit": 4,
          "seconds": 739
        },
        {
          "stage": "turnaround",
          "lane": 0,
          "unit": 5,
          "seconds": 2043
        }
      ],
      "first_pass_share": 0.8,
      "retries": 1,
      "skipped_units": 0,
      "surface_mismatches": 0,
      "conflicts": 0,
      "escalations": {},
      "plan_churn": {
        "attempted": 0,
        "landed": 0,
        "failed": 0
      },
      "cache_rate": 0.9825556744303048,
      "usage_coverage": {
        "covered_runs": 2,
        "runs": 2,
        "covered_launches": 5,
        "launches": 6
      }
    },
    "stages": {
      "turnaround": {
        "accepted_units": 5,
        "interventions_recorded": 0,
        "messages": {
          "questions": 0,
          "answered": 0,
          "failed": 0,
          "timed_out": 0,
          "open": 0,
          "answers": 0,
          "answers_by_via": {
            "run-dir": 0,
            "resume": 0
          },
          "answers_by_outcome": {
            "answered": 0,
            "no-transcript": 0,
            "hook-failed": 0,
            "budget-exhausted": 0,
            "late": 0,
            "unavailable": 0
          }
        },
        "cost_per_accepted_unit": 0.3051872,
        "cycle_time": [
          {
            "stage": "turnaround",
            "lane": 0,
            "unit": 1,
            "seconds": 735
          },
          {
            "stage": "turnaround",
            "lane": 0,
            "unit": 2,
            "seconds": 1043
          },
          {
            "stage": "turnaround",
            "lane": 0,
            "unit": 3,
            "seconds": 963
          },
          {
            "stage": "turnaround",
            "lane": 0,
            "unit": 4,
            "seconds": 739
          },
          {
            "stage": "turnaround",
            "lane": 0,
            "unit": 5,
            "seconds": 2043
          }
        ],
        "first_pass_share": 0.8,
        "retries": 1,
        "skipped_units": 0,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {},
        "plan_churn": {
          "attempted": 0,
          "landed": 0,
          "failed": 0
        },
        "cache_rate": 0.9825556744303048,
        "usage_coverage": {
          "covered_runs": 2,
          "runs": 2,
          "covered_launches": 5,
          "launches": 6
        }
      }
    }
  },
  "interventions": [],
  "shared": [
    "backlog/**"
  ],
  "stages": [
    {
      "id": "turnaround",
      "title": "Unit turnaround: the reading, the close-out in one shell, the unit start in one shell, the 30-second poll, then the boundary inside the launch",
      "outcome": "Five units land one after another; the stage-end report prints each unit's turnaround by phase from the run log, the program log and GitHub against the baseline, beside the collector's table."
    }
  ],
  "admission_holds": [],
  "boundary": {
    "lease": 3,
    "session_id": "1e2cbb35-7a6e-4fa2-8657-5a2c1b409ea8",
    "pid": 34421,
    "since": "2026-10-21T05:04:59.394Z",
    "cost_before": 1.260358,
    "worktree": "<worktrees>/program-2026-10-21-1-boundary"
  },
  "boundary_alive": false,
  "worktree_wait": null,
  "waiter": null,
  "waiter_alive": false,
  "stopping": null,
  "terminal": null,
  "last_event": {
    "stage": "turnaround",
    "units_done": 5,
    "cost_usd": 4.73,
    "clean": false,
    "report": "report-turnaround.md",
    "ts": "2026-10-21T05:12:40.507Z",
    "event": "stage-end",
    "session_id": "1e2cbb35-7a6e-4fa2-8657-5a2c1b409ea8"
  }
}
```

## Stage reports

- [turnaround](report-turnaround.md)

## Intake

### critical

- none

### minted-not-admitted

- none

### found-held

- none

### operator-minted

- BF-MVHJ9V8FTU6P — tests/ops-ui.test.mjs zshFixture teardown throws EPERM on macOS while a killed process group is being reaped

### claimed-blocking-but-rejected

- none
