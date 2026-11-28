# Program 2026-10-15-1 report

Status snapshot at 2026-10-16T02:38:16.599Z. Accounting and coverage are as reported by `program status --json`; outstanding settlement remains explicit.

## Summary

Written by the merge-coordinating session from the snapshot below, the program log and the three stage reports.
A re-export of this file replaces it.

**Outcome.** All three stages ran to the end and the program stopped `program-complete` at 2026-10-16T02:22:12Z.
15 of 15 units were accepted, each pull request passed CI on its first attempt, and the snapshot records no
retries, skipped units, conflicts, surface mismatches, interventions or questions.

| Stage | Units | Pull requests | Run | Mean unit cycle | Supervisor cost |
|---|---|---|---|---|---|
| survive | 5 | #354, #357, #359, #360, #362 | 04:10 → 08:10 (3 h 59 min) | 42 min | $1.57 |
| pipeline | 4 | #366, #367, #368, #370 | 08:52 → 12:50 (3 h 58 min) | 53 min | $1.43 |
| accept-widen | 6 | #376, #377, #378, #379, #381, #382 | 22:03 → 02:02 (3 h 59 min) | 38 min | $1.43 |

**Where the time went.** 22 h 12 min elapsed from stage-start to program-stop. The three runs took 11 h 56 min.
The rest, 10 h 6 min, was the program held at a stage boundary waiting for the operator: 36 min after
survive, 9 h 11 min after pipeline (overnight) and 19 min after accept-widen. All three holds have the same cause,
BF-MV99IN272TUE: the yolo rule-bypass guard refuses the boundary session's write of the stage report into the
program state dir, so the operator copied the report, logged `stage-end` and released the hold by hand.

Inside the runs, two waits recur:

- **Main's CI before a unit starts.** When the merged tree equals the pull request head, the next unit's agent
  launched within about a minute (every hand-over in accept-widen took 35 to 72 s). When another merge landed on
  `main` while a unit's pull request was open, the next unit waited about 11 min for main's full run: before
  survive units 2 and 3, and once in pipeline. Two of those three differed from the head only under `backlog/`;
  EN-MV9AVSEKQUN6 removes that case.
- **The unit's own CI.** In accept-widen, pull request opened to unit-end took 11 to 14 min for each unit, about
  72 min of the stage's 4 h. Each next agent launched after the previous unit-end, so this program does not show
  the hand-over-on-queue gain of NF-MV6MG0V3W85G (#368); the next program should measure it.

**Cost.** $16.29 settled of the $120 budget ($103.71 left). Boundary sessions took $11.86 (73 %), the three run
supervisors $4.43. The unit agents ran on Codex and record tokens only, so the $1.09 per accepted unit is
supervision and boundary overhead, not implementation. Cache read rate was 98.6 %.

**Left open.**

- BF-MV99IN272TUE (operator): the boundary's stage-end write; the first fix for the next program.
- RS-MV5XYQXD91FS and BF-MV5XYPV4LOSM, routed ops: both units landed their investigation and tests, and both
  need incident evidence from 12 to 13 October that only the operator can supply.
- T-MV9BHCOQA6VR and T-MV46V1SL0M3S: tests that fail under full-suite load on this machine (the change-probe
  timing margin, the launcher-guard pgrep count). They recurred in units' local runs; CI stayed green.
- `program settle` was not run: the release went straight to `program-stop` with no boundary session. The
  snapshot shows nothing outstanding, no live boundary and no waiter.

**Landed beside the program.** #356, #361, #364, #365, #372, #373, #374, #375 and #380 merged during the program.
Most landed while no unit's pull request was open or while the program was held; #356 and #365 landed while one
was open and account for two of the 11 min waits above. T-MV910BJ6GA3F (the
operator's `orbit update` point after survive) is closed with this report: the hold it names was released at
2026-10-15T08:51:14Z after `orbit update`.

## Status and metrics

```json
{
  "program": "2026-10-15-1",
  "title": "The speed uplift: headless sessions that survive, a lane that pipelines its landing wait, acceptance in code and the shared-surface class that lets a stage widen",
  "outcome": "The runtime changes that remove the measured waits are landed and tested, so the next large program can run under them and measure the gain: the headless supervisor and boundary briefs say to wait in the foreground, a stopped program settles in code, a unit may hand over once its pull request is queued, a clean merged unit is accepted from GitHub with no boundary session, and a program file may declare shared surfaces so a clean stage can widen past one lane.",
  "decision": {
    "action": "end",
    "reason": "program-complete",
    "next_wake": null
  },
  "admissions": [],
  "lanes": [
    {
      "stage": "survive",
      "lane": 0,
      "plan": "batches/p5-survive/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p5-survive",
        "title": "Survive: the headless supervisor and boundary sessions wait in the foreground, program stop drains a dead lease, the reason string the docs name, and the wake-on-live-run research",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p5-survive/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p5-survive-unit-{unit}",
          "branch": "feat/p5-survive-unit-{unit}"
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
          "agent_minutes": 90,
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
            "id": "supervisor-exited-naming",
            "title": "docs and tests name the run-ended reason launch-failed: supervisor gone, the code writes supervisor-exited",
            "scope": {
              "tasks": [
                "DO-MV5Y9CQNO7TY"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of DO-MV5Y9CQNO7TY holds and its check commands pass.",
              "DO-MV5Y9CQNO7TY is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "headless-supervisor-foreground",
            "title": "A headless program supervisor exits when its turn ends, losing the waiter it backgrounded",
            "scope": {
              "tasks": [
                "BF-MV5XYLMUIW82"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5XYLMUIW82 holds and its check commands pass.",
              "BF-MV5XYLMUIW82 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "headless-boundary-foreground",
            "title": "Tell a headless boundary session to wait in the foreground and never end its turn before settle",
            "scope": {
              "tasks": [
                "BF-MV6M3S1L7B6R"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV6M3S1L7B6R holds and its check commands pass.",
              "BF-MV6M3S1L7B6R is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "stop-drains-dead-lease",
            "title": "program stop leaves a program non-terminal when its last lease is dead and no waiter is installed",
            "scope": {
              "tasks": [
                "BF-MV5XYMOPTC68"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5XYMOPTC68 holds and its check commands pass.",
              "BF-MV5XYMOPTC68 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "wake-on-live-run-research",
            "title": "Should program wake reinstall the waiter instead of launching a boundary session while the run is live",
            "scope": {
              "tasks": [
                "RS-MV5XYQXD91FS"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of RS-MV5XYQXD91FS holds and its check commands pass.",
              "RS-MV5XYQXD91FS is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "supervisor-exited-naming",
          "tasks": [
            "DO-MV5Y9CQNO7TY"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 1,
            "pr": 354,
            "merge_sha": "98828024d4c8f5fb2521b1676d33b07fe73624b6",
            "closed": [
              "DO-MV5Y9CQNO7TY"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 127493,
              "cache_creation": 0,
              "cache_read": 7201792,
              "output": 16231
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-15T04:39:40Z",
            "event": "unit-end",
            "session_id": "01a13dc1-c590-72e1-9e4d-1caf05dc04db",
            "run_id": "2026-10-15-1-survive-0-1"
          },
          "task_titles": {
            "DO-MV5Y9CQNO7TY": "docs and tests name the run-ended reason launch-failed: supervisor gone, the code writes supervisor-exited"
          }
        },
        {
          "unit": 2,
          "id": "headless-supervisor-foreground",
          "tasks": [
            "BF-MV5XYLMUIW82"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 2,
            "pr": 357,
            "merge_sha": "dbafd00ff611cb8acfe55a7bbce20d3676ddc457",
            "closed": [
              "BF-MV5XYLMUIW82"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 1,
            "usage": {
              "input": 160886,
              "cache_creation": 0,
              "cache_read": 13358976,
              "output": 26187
            },
            "cost_usd": null,
            "ts": "2026-10-15T05:24:49Z",
            "event": "unit-end",
            "session_id": "01a13ddc-8d71-76b0-a871-5a199b9674b9",
            "run_id": "2026-10-15-1-survive-0-1"
          },
          "task_titles": {
            "BF-MV5XYLMUIW82": "A headless program supervisor exits when its turn ends, losing the waiter it backgrounded"
          }
        },
        {
          "unit": 3,
          "id": "headless-boundary-foreground",
          "tasks": [
            "BF-MV6M3S1L7B6R"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 3,
            "pr": 359,
            "merge_sha": "e8a38889cd59719fa82f289741364ed33c7ba7a7",
            "closed": [
              "BF-MV6M3S1L7B6R"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 1,
            "usage": {
              "input": 195590,
              "cache_creation": 0,
              "cache_read": 20279552,
              "output": 43740
            },
            "cost_usd": null,
            "ts": "2026-10-15T06:26:12Z",
            "event": "unit-end",
            "session_id": "01a13e06-14d6-7fc0-8e66-b6eb469752ec",
            "run_id": "2026-10-15-1-survive-0-1"
          },
          "task_titles": {
            "BF-MV6M3S1L7B6R": "Tell a headless boundary session to wait in the foreground and never end its turn before settle"
          }
        },
        {
          "unit": 4,
          "id": "stop-drains-dead-lease",
          "tasks": [
            "BF-MV5XYMOPTC68"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 4,
            "pr": 360,
            "merge_sha": "2aefd8f908eec031f9ebaec4f28bb84dbeaba642",
            "closed": [
              "BF-MV5XYMOPTC68"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 254011,
              "cache_creation": 0,
              "cache_read": 26478976,
              "output": 74724
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-15T07:37:40Z",
            "event": "unit-end",
            "session_id": "01a13e3e-2f82-72b2-ae5b-c05f995a66bd",
            "run_id": "2026-10-15-1-survive-0-1"
          },
          "task_titles": {
            "BF-MV5XYMOPTC68": "program stop leaves a program non-terminal when its last lease is dead and no waiter is installed"
          }
        },
        {
          "unit": 5,
          "id": "wake-on-live-run-research",
          "tasks": [
            "RS-MV5XYQXD91FS"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 5,
            "pr": 362,
            "merge_sha": "f6e75f8892acb4ae4b9724edf01685302f875859",
            "closed": [],
            "routed": [
              "RS-MV5XYQXD91FS"
            ],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 165112,
              "cache_creation": 0,
              "cache_read": 10429696,
              "output": 27408
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-15T08:09:08Z",
            "event": "unit-end",
            "session_id": "01a13e80-3cce-76b0-a9b1-f830a0b732f2",
            "run_id": "2026-10-15-1-survive-0-1"
          },
          "task_titles": {
            "RS-MV5XYQXD91FS": "Should program wake reinstall the waiter instead of launching a boundary session while the run is live"
          }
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
    },
    {
      "stage": "pipeline",
      "lane": 0,
      "plan": "batches/p5-pipeline/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p5-pipeline",
        "title": "Pipeline: the member boundary gate race, the open-PR claim on a unit's own pull request, handing over once the pull request is queued, then the time-cap recovery that the queued handover may supersede",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p5-pipeline/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p5-pipeline-unit-{unit}",
          "branch": "feat/p5-pipeline-unit-{unit}"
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
          "agent_minutes": 90,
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
            "id": "member-boundary-gate-race",
            "title": "Keep member boundary directives consistent with boundary consideration",
            "scope": {
              "tasks": [
                "BF-MV6A8E55ZZS4"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV6A8E55ZZS4 holds and its check commands pass.",
              "BF-MV6A8E55ZZS4 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "own-open-pr-claim",
            "title": "Let a test-failure retry start while the unit's own pull request is open",
            "scope": {
              "tasks": [
                "BF-MV5ILF35PXD3"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5ILF35PXD3 holds and its check commands pass.",
              "BF-MV5ILF35PXD3 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "handover-at-queue",
            "title": "Hand over once the unit's pull request is queued, so the lane runs the next unit through the landing wait",
            "scope": {
              "tasks": [
                "NF-MV6MG0V3W85G"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV6MG0V3W85G holds and its check commands pass.",
              "NF-MV6MG0V3W85G is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "time-cap-recovery",
            "title": "Recover a Codex unit that reaches its time cap while its pull request waits for CI",
            "scope": {
              "tasks": [
                "BF-MV552KQA5NE6"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV552KQA5NE6 holds and its check commands pass; or the task is closed as superseded, only with evidence recorded in its body as an agent decision that the time-cap-during-CI case is unreachable on every path the landed handover-at-queue (NF-MV6MG0V3W85G, the unit before) keeps: a base without required checks, where the MERGED wait stays, and an overlapping or dependent successor.",
              "BF-MV552KQA5NE6 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "member-boundary-gate-race",
          "tasks": [
            "BF-MV6A8E55ZZS4"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 1,
            "pr": 366,
            "merge_sha": "62fe3fe5f7483a801482715af6de154e045d00b8",
            "closed": [
              "BF-MV6A8E55ZZS4"
            ],
            "routed": [],
            "found": [
              "T-MV9BHCOQA6VR — Investigate Program status change-probe CLI timing failure under concurrent suite load; program mint slot 5."
            ],
            "minted": [
              "T-MV9BHCOQA6VR"
            ],
            "lesson": "none",
            "usage": {
              "input": 161356,
              "cache_creation": 0,
              "cache_read": 12969984,
              "output": 30313
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-15T09:34:57Z",
            "event": "unit-end",
            "session_id": "01a13ec3-7c44-7912-ad69-e400e81dc9d7",
            "run_id": "2026-10-15-1-pipeline-0-1"
          },
          "task_titles": {
            "BF-MV6A8E55ZZS4": "Keep member boundary directives consistent with boundary consideration"
          }
        },
        {
          "unit": 2,
          "id": "own-open-pr-claim",
          "tasks": [
            "BF-MV5ILF35PXD3"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 2,
            "pr": 367,
            "merge_sha": "a1fa2bb6eb55d97d6816110a5830bc24b3b9d287",
            "closed": [
              "BF-MV5ILF35PXD3"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 1,
            "usage": {
              "input": 255357,
              "cache_creation": 0,
              "cache_read": 13159552,
              "output": 24078
            },
            "cost_usd": null,
            "ts": "2026-10-15T10:24:08Z",
            "event": "unit-end",
            "session_id": "01a13eea-ed27-7860-894e-4fa58ebd192a",
            "run_id": "2026-10-15-1-pipeline-0-1"
          },
          "task_titles": {
            "BF-MV5ILF35PXD3": "Let a test-failure retry start while the unit's own pull request is open"
          }
        },
        {
          "unit": 3,
          "id": "handover-at-queue",
          "tasks": [
            "NF-MV6MG0V3W85G"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 3,
            "pr": 368,
            "merge_sha": "a8ac0dc316ab9acc115a1d6fa9301739cdd83bf0",
            "closed": [
              "NF-MV6MG0V3W85G"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "ci_attempts": 1,
            "usage": {
              "input": 402937,
              "cache_creation": 0,
              "cache_read": 30354816,
              "output": 109863
            },
            "ts": "2026-10-15T11:53:56Z",
            "event": "unit-end",
            "session_id": "01a13f18-01fa-7df1-a438-e5dedfc7f5b7",
            "run_id": "2026-10-15-1-pipeline-0-1"
          },
          "task_titles": {
            "NF-MV6MG0V3W85G": "Hand over once the unit's pull request is queued, so the lane runs the next unit through the landing wait"
          }
        },
        {
          "unit": 4,
          "id": "time-cap-recovery",
          "tasks": [
            "BF-MV552KQA5NE6"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 4,
            "pr": 370,
            "merge_sha": "4b06e1afbdef8f5a91a1e65b1985f581fe75f6bc",
            "closed": [
              "BF-MV552KQA5NE6"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 302451,
              "cache_creation": 0,
              "cache_read": 13191552,
              "output": 31116
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-15T12:49:25Z",
            "event": "unit-end",
            "session_id": "01a13f69-f73d-7a81-b11c-a033801cdca7",
            "run_id": "2026-10-15-1-pipeline-0-1"
          },
          "task_titles": {
            "BF-MV552KQA5NE6": "Recover a Codex unit that reaches its time cap while its pull request waits for CI"
          }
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
    },
    {
      "stage": "accept-widen",
      "lane": 0,
      "plan": "batches/p5-accept-widen/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p5-accept-widen",
        "title": "Accept and widen: code-side acceptance from GitHub, program check on unlanded plans, the shared-surface class; then the optional intervention event, forecast overhead and worktree-guard successor fix",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p5-accept-widen/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p5-accept-widen-unit-{unit}",
          "branch": "feat/p5-accept-widen-unit-{unit}"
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
          "agent_minutes": 90,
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
            "id": "code-side-acceptance",
            "title": "Code-side acceptance: program next logs unit-accepted and the surface check from GitHub without a boundary session, and an unreadable reading stays unknown",
            "scope": {
              "tasks": [
                "NF-MV7I001HTHP9"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV7I001HTHP9 holds and its check commands pass.",
              "NF-MV7I001HTHP9 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "check-unlanded-plans",
            "title": "program check reports a stage plan's surfaces grammar errors only once the plan is on the base branch",
            "scope": {
              "tasks": [
                "BF-MV5XYJI7UHQK"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5XYJI7UHQK holds and its check commands pass.",
              "BF-MV5XYJI7UHQK is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "shared-surface-class",
            "title": "A shared-surface class exempt from lane disjointness, so a clean stage can widen past one lane",
            "scope": {
              "tasks": [
                "EN-MV5XYOVRE0ZZ"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV5XYOVRE0ZZ holds and its check commands pass.",
              "EN-MV5XYOVRE0ZZ is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "intervention-event",
            "title": "An intervention event the operator logs in one command, counted in program status",
            "scope": {
              "tasks": [
                "EN-MV6CIQAEFI1F"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV6CIQAEFI1F holds and its check commands pass.",
              "EN-MV6CIQAEFI1F is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "forecast-overhead",
            "title": "Add the observed supervisor and boundary overhead to the forecast, show its interval and sample count, and label first-pass share as of accepted units",
            "scope": {
              "tasks": [
                "EN-MV6CIQEYYNCM"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV6CIQEYYNCM holds and its check commands pass.",
              "EN-MV6CIQEYYNCM is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "worktree-guard-successor",
            "title": "The worktree-owner guard locks a session continued in a new process out of its own worktree",
            "scope": {
              "tasks": [
                "BF-MV5XYPV4LOSM"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5XYPV4LOSM holds and its check commands pass.",
              "BF-MV5XYPV4LOSM is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "code-side-acceptance",
          "tasks": [
            "NF-MV7I001HTHP9"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 1,
            "pr": 376,
            "merge_sha": "41abf125f587e23616b7e7b6c1e76a618a9e6bdd",
            "closed": [
              "NF-MV7I001HTHP9"
            ],
            "routed": [],
            "found": [
              "shared opener fixture rejected action words in checkout paths; corrected its action-boundary assertions and added regressions in this PR as a suite prerequisite."
            ],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "usage": {
              "input": 247864,
              "cache_creation": 0,
              "cache_read": 22156160,
              "output": 60006
            },
            "ci_attempts": 1,
            "ts": "2026-10-15T22:48:49Z",
            "event": "unit-end",
            "session_id": "01a14197-4fd4-70f1-9f6b-43609a2e610f",
            "run_id": "2026-10-15-1-accept-widen-0-1"
          },
          "task_titles": {
            "NF-MV7I001HTHP9": "Code-side acceptance: program next logs unit-accepted and the surface check from GitHub without a boundary session, and an unreadable reading stays unknown"
          }
        },
        {
          "unit": 2,
          "id": "check-unlanded-plans",
          "tasks": [
            "BF-MV5XYJI7UHQK"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 2,
            "pr": 377,
            "merge_sha": "1631957d4c42ff2b3c2c42360f17c1b19dc0efb2",
            "closed": [
              "BF-MV5XYJI7UHQK"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 1,
            "usage": {
              "input": 287499,
              "cache_creation": 0,
              "cache_read": 14248960,
              "output": 45122
            },
            "cost_usd": null,
            "ts": "2026-10-15T23:31:04Z",
            "event": "unit-end",
            "session_id": "01a141c2-1793-7ad3-a196-91f841270cd6",
            "run_id": "2026-10-15-1-accept-widen-0-1"
          },
          "task_titles": {
            "BF-MV5XYJI7UHQK": "program check reports a stage plan's surfaces grammar errors only once the plan is on the base branch"
          }
        },
        {
          "unit": 3,
          "id": "shared-surface-class",
          "tasks": [
            "EN-MV5XYOVRE0ZZ"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 3,
            "pr": 378,
            "merge_sha": "aafa23bc59c80474e6a440fc2ebd5d7428dc3043",
            "closed": [
              "EN-MV5XYOVRE0ZZ"
            ],
            "routed": [],
            "found": [
              "Existing T-MV9BHCOQA6VR recurred in the full suite: probe CLI 137.929459 ms minus bare node 71.913 ms exceeded 50 ms; the unchanged isolated case passed.",
              "Existing T-MV46V1SL0M3S recurred in the full suite: launcher guard fixture pgrep returned 3 instead of 1; investigation remains with that task."
            ],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 376129,
              "cache_creation": 0,
              "cache_read": 27200768,
              "output": 45406
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-16T00:18:48Z",
            "event": "unit-end",
            "session_id": "01a141e8-5340-7a71-9076-39ce2491e1e7",
            "run_id": "2026-10-15-1-accept-widen-0-1"
          },
          "task_titles": {
            "EN-MV5XYOVRE0ZZ": "A shared-surface class exempt from lane disjointness, so a clean stage can widen past one lane"
          }
        },
        {
          "unit": 4,
          "id": "intervention-event",
          "tasks": [
            "EN-MV6CIQAEFI1F"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 4,
            "pr": 379,
            "merge_sha": "f2d9d95ba7d10a1033b37f4fdbf3fbce45fea8c1",
            "closed": [
              "EN-MV6CIQAEFI1F"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 1,
            "cost_usd": null,
            "usage": {
              "input": 178882,
              "cache_creation": 0,
              "cache_read": 16844160,
              "output": 31212
            },
            "ts": "2026-10-16T00:53:14Z",
            "event": "unit-end",
            "session_id": "01a14214-519c-7981-91bc-3e6ef0bb7a6b",
            "run_id": "2026-10-15-1-accept-widen-0-1"
          },
          "task_titles": {
            "EN-MV6CIQAEFI1F": "An intervention event the operator logs in one command, counted in program status"
          }
        },
        {
          "unit": 5,
          "id": "forecast-overhead",
          "tasks": [
            "EN-MV6CIQEYYNCM"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 5,
            "pr": 381,
            "merge_sha": "adbd07171c0349179becb95c670ecfa9f4739b2a",
            "closed": [
              "EN-MV6CIQEYYNCM"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 349730,
              "cache_creation": 0,
              "cache_read": 14095616,
              "output": 39456
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-16T01:29:44Z",
            "event": "unit-end",
            "session_id": "01a14233-6b7e-7b51-add1-38282a1225a8",
            "run_id": "2026-10-15-1-accept-widen-0-1"
          },
          "task_titles": {
            "EN-MV6CIQEYYNCM": "Add the observed supervisor and boundary overhead to the forecast, show its interval and sample count, and label first-pass share as of accepted units"
          }
        },
        {
          "unit": 6,
          "id": "worktree-guard-successor",
          "tasks": [
            "BF-MV5XYPV4LOSM"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 6,
            "pr": 382,
            "merge_sha": "933948ee016495e62c4a05d3cac93e76d83cfda8",
            "closed": [],
            "routed": [
              "BF-MV5XYPV4LOSM"
            ],
            "found": [
              "Existing T-MV9BHCOQA6VR recurred in unit 6: probe CLI 207.067583 ms minus bare node 65.755875 ms exceeded 50 ms; the unchanged isolated case passed 1/1. Full suite: 2254 passed, 1 known failure, no skips; the boundary directive permitted CI to decide and all three CI matrix jobs plus ci-ok passed first attempt."
            ],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 1,
            "usage": {
              "input": 144322,
              "cache_creation": 0,
              "cache_read": 9144192,
              "output": 25814
            },
            "cost_usd": null,
            "ts": "2026-10-16T02:01:31Z",
            "event": "unit-end",
            "session_id": "01a14255-066f-7901-b963-829f18296c04",
            "run_id": "2026-10-15-1-accept-widen-0-1"
          },
          "task_titles": {
            "BF-MV5XYPV4LOSM": "The worktree-owner guard locks a session continued in a new process out of its own worktree"
          }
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
    "settled": 16.291122,
    "outstanding": 0,
    "remaining": 103.708878,
    "cost_unknown": false,
    "uncovered_launches": 0,
    "invocations": [
      {
        "kind": "agent",
        "id": "2026-10-15-1-survive-0-1:01a13dc1-c590-72e1-9e4d-1caf05dc04db",
        "stage": "survive",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-survive-0-1:01a13ddc-8d71-76b0-a871-5a199b9674b9",
        "stage": "survive",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-survive-0-1:01a13e06-14d6-7fc0-8e66-b6eb469752ec",
        "stage": "survive",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-survive-0-1:01a13e3e-2f82-72b2-ae5b-c05f995a66bd",
        "stage": "survive",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-survive-0-1:01a13e80-3cce-76b0-a9b1-f830a0b732f2",
        "stage": "survive",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-15-1-survive-0-1",
        "stage": "survive",
        "settled": true,
        "cost_usd": 1.567595,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-pipeline-0-1:01a13ec3-7c44-7912-ad69-e400e81dc9d7",
        "stage": "pipeline",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-pipeline-0-1:01a13eea-ed27-7860-894e-4fa58ebd192a",
        "stage": "pipeline",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-pipeline-0-1:01a13f18-01fa-7df1-a438-e5dedfc7f5b7",
        "stage": "pipeline",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-pipeline-0-1:01a13f69-f73d-7a81-b11c-a033801cdca7",
        "stage": "pipeline",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-15-1-pipeline-0-1",
        "stage": "pipeline",
        "settled": true,
        "cost_usd": 1.428832,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-accept-widen-0-1:01a14197-4fd4-70f1-9f6b-43609a2e610f",
        "stage": "accept-widen",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-accept-widen-0-1:01a141c2-1793-7ad3-a196-91f841270cd6",
        "stage": "accept-widen",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-accept-widen-0-1:01a141e8-5340-7a71-9076-39ce2491e1e7",
        "stage": "accept-widen",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-accept-widen-0-1:01a14214-519c-7981-91bc-3e6ef0bb7a6b",
        "stage": "accept-widen",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-accept-widen-0-1:01a14233-6b7e-7b51-add1-38282a1225a8",
        "stage": "accept-widen",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-15-1-accept-widen-0-1:01a14255-066f-7901-b963-829f18296c04",
        "stage": "accept-widen",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-15-1-accept-widen-0-1",
        "stage": "accept-widen",
        "settled": true,
        "cost_usd": 1.431497,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 1,
        "stage": null,
        "settled": true,
        "cost_usd": 2.859961,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 2,
        "stage": null,
        "settled": true,
        "cost_usd": 0.351661,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 3,
        "stage": null,
        "settled": true,
        "cost_usd": 0.4342609999999998,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 4,
        "stage": null,
        "settled": true,
        "cost_usd": 2.2912459999999997,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 5,
        "stage": null,
        "settled": true,
        "cost_usd": 1.6796309999999997,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 6,
        "stage": null,
        "settled": true,
        "cost_usd": 0.19103199999999898,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 7,
        "stage": null,
        "settled": true,
        "cost_usd": 1.690144,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 8,
        "stage": null,
        "settled": true,
        "cost_usd": 2.3652620000000013,
        "cost_unknown": false
      }
    ]
  },
  "forecast": {
    "cost_per_accepted_unit": null,
    "overhead_usd": 1.0860748,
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
      "accepted_units": 15,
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
      "cost_per_accepted_unit": 1.0860748,
      "cycle_time": [
        {
          "stage": "survive",
          "lane": 0,
          "unit": 1,
          "seconds": 1583
        },
        {
          "stage": "survive",
          "lane": 0,
          "unit": 2,
          "seconds": 2010
        },
        {
          "stage": "survive",
          "lane": 0,
          "unit": 3,
          "seconds": 2951
        },
        {
          "stage": "survive",
          "lane": 0,
          "unit": 4,
          "seconds": 4190
        },
        {
          "stage": "survive",
          "lane": 0,
          "unit": 5,
          "seconds": 1744
        },
        {
          "stage": "pipeline",
          "lane": 0,
          "unit": 1,
          "seconds": 2478
        },
        {
          "stage": "pipeline",
          "lane": 0,
          "unit": 2,
          "seconds": 2314
        },
        {
          "stage": "pipeline",
          "lane": 0,
          "unit": 3,
          "seconds": 5294
        },
        {
          "stage": "pipeline",
          "lane": 0,
          "unit": 4,
          "seconds": 2550
        },
        {
          "stage": "accept-widen",
          "lane": 0,
          "unit": 1,
          "seconds": 2685
        },
        {
          "stage": "accept-widen",
          "lane": 0,
          "unit": 2,
          "seconds": 2419
        },
        {
          "stage": "accept-widen",
          "lane": 0,
          "unit": 3,
          "seconds": 2786
        },
        {
          "stage": "accept-widen",
          "lane": 0,
          "unit": 4,
          "seconds": 1956
        },
        {
          "stage": "accept-widen",
          "lane": 0,
          "unit": 5,
          "seconds": 2101
        },
        {
          "stage": "accept-widen",
          "lane": 0,
          "unit": 6,
          "seconds": 1809
        }
      ],
      "first_pass_share": 1,
      "retries": 0,
      "skipped_units": 0,
      "surface_mismatches": 0,
      "conflicts": 0,
      "escalations": {
        "ops": {
          "total": 2,
          "done": 0,
          "wont_fix": 0,
          "open": 2
        }
      },
      "plan_churn": {
        "attempted": 0,
        "landed": 0,
        "failed": 0
      },
      "cache_rate": 0.9861972872795668,
      "usage_coverage": {
        "covered_runs": 3,
        "runs": 3,
        "covered_launches": 15,
        "launches": 15
      }
    },
    "stages": {
      "survive": {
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
        "cost_per_accepted_unit": 0.313519,
        "cycle_time": [
          {
            "stage": "survive",
            "lane": 0,
            "unit": 1,
            "seconds": 1583
          },
          {
            "stage": "survive",
            "lane": 0,
            "unit": 2,
            "seconds": 2010
          },
          {
            "stage": "survive",
            "lane": 0,
            "unit": 3,
            "seconds": 2951
          },
          {
            "stage": "survive",
            "lane": 0,
            "unit": 4,
            "seconds": 4190
          },
          {
            "stage": "survive",
            "lane": 0,
            "unit": 5,
            "seconds": 1744
          }
        ],
        "first_pass_share": 1,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {
          "ops": {
            "total": 1,
            "done": 0,
            "wont_fix": 0,
            "open": 1
          }
        },
        "plan_churn": {
          "attempted": 0,
          "landed": 0,
          "failed": 0
        },
        "cache_rate": 0.9888454431522348,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 5,
          "launches": 5
        }
      },
      "pipeline": {
        "accepted_units": 4,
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
        "cost_per_accepted_unit": 0.357208,
        "cycle_time": [
          {
            "stage": "pipeline",
            "lane": 0,
            "unit": 1,
            "seconds": 2478
          },
          {
            "stage": "pipeline",
            "lane": 0,
            "unit": 2,
            "seconds": 2314
          },
          {
            "stage": "pipeline",
            "lane": 0,
            "unit": 3,
            "seconds": 5294
          },
          {
            "stage": "pipeline",
            "lane": 0,
            "unit": 4,
            "seconds": 2550
          }
        ],
        "first_pass_share": 1,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {},
        "plan_churn": {
          "attempted": 0,
          "landed": 0,
          "failed": 0
        },
        "cache_rate": 0.9844264948770248,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 4,
          "launches": 4
        }
      },
      "accept-widen": {
        "accepted_units": 6,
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
        "cost_per_accepted_unit": 0.23858283333333333,
        "cycle_time": [
          {
            "stage": "accept-widen",
            "lane": 0,
            "unit": 1,
            "seconds": 2685
          },
          {
            "stage": "accept-widen",
            "lane": 0,
            "unit": 2,
            "seconds": 2419
          },
          {
            "stage": "accept-widen",
            "lane": 0,
            "unit": 3,
            "seconds": 2786
          },
          {
            "stage": "accept-widen",
            "lane": 0,
            "unit": 4,
            "seconds": 1956
          },
          {
            "stage": "accept-widen",
            "lane": 0,
            "unit": 5,
            "seconds": 2101
          },
          {
            "stage": "accept-widen",
            "lane": 0,
            "unit": 6,
            "seconds": 1809
          }
        ],
        "first_pass_share": 1,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {
          "ops": {
            "total": 1,
            "done": 0,
            "wont_fix": 0,
            "open": 1
          }
        },
        "plan_churn": {
          "attempted": 0,
          "landed": 0,
          "failed": 0
        },
        "cache_rate": 0.9853755741691435,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 6,
          "launches": 6
        }
      }
    }
  },
  "interventions": [],
  "shared": [],
  "stages": [
    {
      "id": "survive",
      "title": "Survive: the headless supervisor and boundary sessions wait in the foreground, program stop drains a dead lease, the docs name the reason string the code writes, and the wake-on-live-run research",
      "outcome": "The supervisor and program briefs tell a headless session to wait in the foreground and never end its turn mid-run, with tests pinning the lines and the supervisor relaunch decided as a recorded review item; program stop drains a dead lease in code and reaches program-stop without an operator wake; the docs name the reason string the code writes; and the needsSession question that pipelining and code-side acceptance build on is answered."
    },
    {
      "id": "pipeline",
      "title": "Pipeline: the member boundary gate race, the open-PR claim on a unit's own pull request, handing over once the pull request is queued, then the time-cap recovery that the queued handover may supersede",
      "outcome": "A lane runs its next unit through the CI and merge wait of the previous one: a queued pull request lets the agent hand over, the gate holds only an overlapping or dependent successor, and an ejected pull request recovers its unit before any further successor."
    },
    {
      "id": "accept-widen",
      "title": "Accept and widen: code-side acceptance from GitHub, program check on unlanded plans, the shared-surface class; then the optional intervention event, forecast overhead and worktree-guard successor fix",
      "outcome": "A clean merged unit is accepted by program next without a boundary session and an unreadable reading stays unknown; a planner's program check reports grammar errors before the plan lands; a program-level shared list lets two lanes share the backlog folder so a clean stage can widen past one lane."
    }
  ],
  "admission_holds": [],
  "boundary": null,
  "boundary_alive": false,
  "worktree_wait": null,
  "waiter": null,
  "waiter_alive": false,
  "stopping": null,
  "terminal": {
    "reason": "program-complete",
    "at": "2026-10-16T02:22:12.687Z"
  },
  "last_event": {
    "reason": "program-complete",
    "ts": "2026-10-16T02:22:12.687Z",
    "event": "program-stop",
    "session_id": "f0fedb3b-48a5-4d61-ba0d-c153888bce0c"
  }
}
```

## Stage reports

- [survive](report-survive.md)
- [pipeline](report-pipeline.md)
- [accept-widen](report-accept-widen.md)

## Intake

### critical

- none

### minted-not-admitted

- BF-MV99IN272TUE — A yolo program boundary cannot write the stage-end report into the program state dir: the rule-bypass guard refuses writes in the main checkout
- EN-MV91WATQ5OAR — PROGRAMS pane and program status show a program's logged holds: reason, scope, stage, task and the wake --release command
- EN-MV934L4P5YYA — Program status view: word-wrapped layout at the preview width, spacing between stages, lanes and units, and each unit's dependency edges
- EN-MV934L92FOGL — Program status view refreshes only when the program or its runs changed, not every three seconds
- T-MV9BHCOQA6VR — Investigate Program status change-probe CLI timing failure under concurrent suite load

### found-held

- none

### operator-minted

- BF-MV9K2JO7RYGX — memory-index-guard blocks a Bash heredoc that writes Orbit's own test source naming the index under a fake memory path
- BF-MV9K6KI91DJR — MINT's description prompt names only alt-enter for a new line, which a terminal without Option-as-Alt cannot send
- CH-MV9F0FMK9U1X — A main run skips the matrix when the merge commit's tree equals the pull request head's tree, and base-verdict reads that run as tree-equal, not as a matrix run
- CH-MV9F0FMRN54S — macOS runs on main pushes and merge groups only; the Ubuntu shards are the pull request's ci-ok, with zsh installed so the static-safety zsh check still runs there
- CH-MV9F0FMXJBYP — The Ubuntu jobs run on a self-hosted ephemeral Linux runner chosen by the CI\_RUNNER repository variable, with the provisioning doc and a check script for the box
- CH-MV9LQ8JDTX5F — The Ops shell layer's other vared prompts ask through \_ops\_vared
- DO-MV9GSKK9M00L — Document the measured CI workflow for an adopting project, including platform coverage and conditional remote capacity
- EN-MV91Y77KWK0A — PROGRAMS list shows each program's state, so a stopped, complete or dead program is told apart from a live one
- EN-MV9AVSEKQUN6 — Base verdict treats a tip as green when it differs from a green merged pull request head only under backlog/, so a backlog-only merge no longer costs the next unit a full main CI wait
- EN-MV9FDO59O055 — One full test suite at a time per machine: orbit load run holds the heavy slot with program units first, the briefs run the suite through it, and load check warns when git maintenance is left on
- EN-MV9GSKJYWB8L — The unit's local loop runs the affected tests and the pull request's ci-ok run is the suite-green evidence: the briefs stop running the full suite on the agent's machine
- NF-MV9GSKK3617S — CI records each closed task's criterion checks as a revision-bound, non-gating run artefact: the acceptance-evidence audit runs on every pull request
- RS-MVA7HZQGJ4PK — Measure validation after local suite coordination and CI deduplication, then decide whether extra remote capacity is needed
- T-MV910BJ6GA3F — Run orbit update once stage survive of program 2026-10-15-1 lands, then release the program hold that waits for it
- T-MV96CYLRJKBE — PROGRAMS header and menu row count a program's logged holds among waiting reasons

### claimed-blocking-but-rejected

- none
