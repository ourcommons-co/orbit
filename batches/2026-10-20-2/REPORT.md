# Program 2026-10-20-2 report

Status snapshot at 2026-10-20T13:33:40.995Z. Accounting and coverage are as reported by `program status --json`; outstanding settlement remains explicit.

## Status and metrics

```json
{
  "program": "2026-10-20-2",
  "title": "CI levers, the first program on the affected-test loop: the coverage map for the CI files, three workflow levers, the program.test split and its timing refresh, one unit at a time",
  "outcome": "The coverage-map change, the three workflow levers, the program.test split and its timing refresh land one unit at a time, and the stage report reads each unit's own pull request run against the 410 to 453 s ordinary ci-ok baseline as one observation, with the collector's table, publications by cause, the attempts-per-PR reading since EN-MV9GSKJYWB8L and whether the stage ran unattended through stage-end.",
  "decision": {
    "action": "end",
    "reason": "program-complete",
    "next_wake": null
  },
  "admissions": [],
  "lanes": [
    {
      "stage": "ci-levers",
      "lane": 0,
      "plan": "batches/p8-ci-levers/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p8-ci-levers",
        "title": "CI levers: the coverage map for the CI files, scan/adopt/propagation once per job, shard 1's overhead, the macOS parallelism line, the program.test split and its timing refresh",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p8-ci-levers/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p8-ci-levers-unit-{unit}",
          "branch": "feat/p8-ci-levers-unit-{unit}"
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
            "id": "coverage-map-ci-paths",
            "title": "Map the CI workflow and the CI test helpers in the review-coverage map",
            "scope": {
              "tasks": [
                "CH-MVGJES6CDW07"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MVGJES6CDW07 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "CH-MVGJES6CDW07 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The new paths are keys of tests/fixtures/review-coverage.json, the map the installed copy's `orbit test affected` already reads from the worktree (ops/test_affected.mjs), so the stage's later units select their tests without an `orbit update`; nothing under ops/ changes. Of the task's two forms, a second map would need a change to ops/test_affected.mjs that the installed copy does not have until the operator updates it, which the program never asks mid-stage."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "scan-adopt-once",
            "title": "Run scan, adopt and propagation once per CI job, not again inside the functional suite",
            "scope": {
              "tasks": [
                "CH-MVFUHYDFAKQ8"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MVFUHYDFAKQ8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "CH-MVFUHYDFAKQ8 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The workflow's job ids (`scope`, `backlog`, `reuse-verified`, `test`, `test-macos`, `ci-ok`), the test job's `name` pattern and `ci-ok`'s `needs` are unchanged, so the `main` ruleset's required `ci-ok`, verified reuse and the CI evidence collector read the stage's runs as before.",
              "The task's choice (named steps kept and the three files left out of the functional selection, or the named steps dropped) is recorded per platform in the task file and in docs/BATCH.md with its reason, and docs/BATCH.md's lines on the shard selection and on macOS running the complete suite say what now runs where. The gate study's two whole-glob claim checks (docs/research/gate-reachability.md, Repository claim checks) are updated to the new selection in the same pull request.",
              "The exactly-once count is over the suite steps: the three named acceptance steps (scan, adopt, propagation) and the functional selection. The two isolated performance-budget steps, which re-run one named test each of tests/ops-tokens.test.mjs and tests/backlog-cli.test.mjs under `ORBIT_PERF_CHECK`, stay as they are and outside the count, and the tests/ci-workflow.test.mjs case names them as budget steps rather than ignoring them."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "shard1-overhead",
            "title": "Weight Ubuntu shard 1's fixed step overhead in the shard partition",
            "scope": {
              "tasks": [
                "CH-MVFUHYHNNFCR"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MVFUHYHNNFCR holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "CH-MVFUHYHNNFCR is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The recorded overhead is taken from ordinary runs whose tested tree holds CH-MVFUHYDFAKQ8's change (at least that unit's own pull request run), each named by run and job id; with one such run the record says it is one observation. Runs from before that change measure the old step layout and are not its source.",
              "tests/fixtures/ci-timings.json's `source`, `duration_ms` and `ceilings` are unchanged: the snapshot refresh is unit 6 (CH-MVGKI0G4ST0U). If the overhead is recorded in that file, it is a separate top-level key, which the refresh keeps as it is."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "macos-parallelism",
            "title": "Print the macOS runner's availableParallelism and Node's default test concurrency",
            "scope": {
              "tasks": [
                "CH-MVFUHYUBL1CI"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MVFUHYUBL1CI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "CH-MVFUHYUBL1CI is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The pull request body quotes the line as its own first macOS job printed it, with the job id: that reading is what the task is for."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "split-program-test",
            "title": "Split tests/program.test.mjs so no one file sets the shard balance",
            "scope": {
              "tasks": [
                "CH-MVFUHYQ30XDT"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MVFUHYQ30XDT holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "CH-MVFUHYQ30XDT is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The workflow's job ids (`scope`, `backlog`, `reuse-verified`, `test`, `test-macos`, `ci-ok`), the test job's `name` pattern and `ci-ok`'s `needs` are unchanged, so the `main` ruleset's required `ci-ok`, verified reuse and the CI evidence collector read the stage's runs as before.",
              "The workflow's job ids (`scope`, `backlog`, `reuse-verified`, `test`, `test-macos`, `ci-ok`), the test job's `name` pattern and `ci-ok`'s `needs` are unchanged, so the `main` ruleset's required `ci-ok`, verified reuse and the CI evidence collector read the stage's runs as before.",
              "tests/fixtures/ci-timings.json is unchanged: unit 6 (CH-MVGKI0G4ST0U) refreshes it from this pull request's own run, and the pull request body names that run id (the first successful ordinary run on the final head) for it.",
              "If tests/program.test.mjs is renamed or removed, every entry that names it as a runtime file's covering test (tests/fixtures/review-coverage.json, docs/REVIEW.md) names the split file that now holds those tests, so `orbit test affected` and tests/review-inventory.test.mjs still find it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "timing-refresh",
            "title": "Refresh the CI timing snapshot from the split's own run",
            "scope": {
              "tasks": [
                "CH-MVGKI0G4ST0U"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MVGKI0G4ST0U holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "CH-MVGKI0G4ST0U is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-20-2 (batches/2026-10-20-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to BF-MVFC51PRDC2J. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The source run is the one unit 5's pull request body names; if that run is not a successful ordinary run of the split's final head, the pull request says why and uses the one that is."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ci-workflow.test.mjs tests/ci-timings-budget.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "coverage-map-ci-paths",
          "tasks": [
            "CH-MVGJES6CDW07"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 1,
            "pr": 477,
            "merge_sha": "fcdb508a978c724b0a89bedadb170ebe881f5d95",
            "closed": [
              "CH-MVGJES6CDW07"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 132898,
              "cache_creation": 0,
              "cache_read": 5023232,
              "output": 18165
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-20T11:43:24Z",
            "event": "unit-end",
            "session_id": "01a15911-cde6-7f80-9d84-4fb396cada0e",
            "run_id": "2026-10-20-2-ci-levers-0-1"
          },
          "task_titles": {
            "CH-MVGJES6CDW07": "Map the CI workflow and the test helpers in the review-coverage map, so orbit test affected selects their tests"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "scan-adopt-once",
          "tasks": [
            "CH-MVFUHYDFAKQ8"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 2,
            "pr": 478,
            "merge_sha": "5a4491ce166d0b6a35ea58d6bff9cadd807a4d11",
            "closed": [
              "CH-MVFUHYDFAKQ8"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "ci_attempts": 1,
            "usage": {
              "input": 144520,
              "cache_creation": 0,
              "cache_read": 7001088,
              "output": 23988
            },
            "ts": "2026-10-20T12:02:21Z",
            "event": "unit-end",
            "session_id": "01a15920-3d46-7223-9886-2945df871bfe",
            "run_id": "2026-10-20-2-ci-levers-0-1"
          },
          "task_titles": {
            "CH-MVFUHYDFAKQ8": "Run scan, adopt and propagation once per CI job, not again inside the functional suite"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "shard1-overhead",
          "tasks": [
            "CH-MVFUHYHNNFCR"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 3,
            "pr": 479,
            "merge_sha": "e6314bd97453d91febbd993c4b1e54266db08db4",
            "closed": [
              "CH-MVFUHYHNNFCR"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 144241,
              "cache_creation": 0,
              "cache_read": 7423232,
              "output": 26305
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-20T12:22:09Z",
            "event": "unit-end",
            "session_id": "01a15931-dca8-7141-8e86-7c4e04f97ccd",
            "run_id": "2026-10-20-2-ci-levers-0-1"
          },
          "task_titles": {
            "CH-MVFUHYHNNFCR": "Weight Ubuntu shard 1's fixed step overhead in the shard partition"
          },
          "task_depends": {
            "CH-MVFUHYHNNFCR": [
              "CH-MVFUHYDFAKQ8"
            ]
          }
        },
        {
          "unit": 4,
          "id": "macos-parallelism",
          "tasks": [
            "CH-MVFUHYUBL1CI"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 4,
            "pr": 480,
            "merge_sha": "636803c3b2f0d5249e1c89a3fc7813933b6d09b6",
            "closed": [
              "CH-MVFUHYUBL1CI"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 1,
            "cost_usd": null,
            "usage": {
              "input": 121893,
              "cache_creation": 0,
              "cache_read": 4651776,
              "output": 19269
            },
            "ts": "2026-10-20T12:37:26Z",
            "event": "unit-end",
            "session_id": "01a15943-cb6b-7b93-99df-48a26bca8613",
            "run_id": "2026-10-20-2-ci-levers-0-1"
          },
          "task_titles": {
            "CH-MVFUHYUBL1CI": "Print the macOS runner's availableParallelism and Node's default test concurrency"
          },
          "task_depends": {
            "CH-MVFUHYUBL1CI": [
              "CH-MVFUHYDFAKQ8"
            ]
          }
        },
        {
          "unit": 5,
          "id": "split-program-test",
          "tasks": [
            "CH-MVFUHYQ30XDT"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 5,
            "pr": 481,
            "merge_sha": "ed71f6532f9a21a3f13ce5e89f428ccf5505043a",
            "closed": [
              "CH-MVFUHYQ30XDT"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "ci_attempts": 1,
            "usage": {
              "input": 259519,
              "cache_creation": 0,
              "cache_read": 9133568,
              "output": 26832
            },
            "ts": "2026-10-20T13:01:03Z",
            "event": "unit-end",
            "session_id": "01a15951-ce62-7153-8be0-6e095235b785",
            "run_id": "2026-10-20-2-ci-levers-0-1"
          },
          "task_titles": {
            "CH-MVFUHYQ30XDT": "Split tests/program.test.mjs so no one file sets the shard balance"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "timing-refresh",
          "tasks": [
            "CH-MVGKI0G4ST0U"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 6,
            "pr": 482,
            "merge_sha": "57c209d262cacedc01c06bd74df2da880a2cacfe",
            "closed": [
              "CH-MVGKI0G4ST0U"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 177477,
              "cache_creation": 0,
              "cache_read": 10436864,
              "output": 33096
            },
            "cost_usd": null,
            "ci_attempts": 2,
            "ts": "2026-10-20T13:27:45Z",
            "event": "unit-end",
            "session_id": "01a15967-ddc8-7200-a970-fdf46c9a9725",
            "run_id": "2026-10-20-2-ci-levers-0-1"
          },
          "task_titles": {
            "CH-MVGKI0G4ST0U": "Refresh the CI timing snapshot from the program.test split's own run, so the split files stop taking the median fallback weight"
          },
          "task_depends": {
            "CH-MVGKI0G4ST0U": [
              "CH-MVFUHYQ30XDT"
            ]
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
    "settled": 9.655097,
    "outstanding": 0,
    "remaining": 50.344903,
    "cost_unknown": true,
    "uncovered_launches": 0,
    "invocations": [
      {
        "kind": "agent",
        "id": "2026-10-20-2-ci-levers-0-1:01a15911-cde6-7f80-9d84-4fb396cada0e",
        "stage": "ci-levers",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-2-ci-levers-0-1:01a15920-3d46-7223-9886-2945df871bfe",
        "stage": "ci-levers",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-2-ci-levers-0-1:01a15931-dca8-7141-8e86-7c4e04f97ccd",
        "stage": "ci-levers",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-2-ci-levers-0-1:01a15943-cb6b-7b93-99df-48a26bca8613",
        "stage": "ci-levers",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-2-ci-levers-0-1:01a15951-ce62-7153-8be0-6e095235b785",
        "stage": "ci-levers",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-2-ci-levers-0-1:01a15967-ddc8-7200-a970-fdf46c9a9725",
        "stage": "ci-levers",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-20-2-ci-levers-0-1",
        "stage": "ci-levers",
        "settled": true,
        "cost_usd": 1.060199,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 1,
        "stage": null,
        "settled": true,
        "cost_usd": 0.594898,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 2,
        "stage": null,
        "settled": true,
        "cost_usd": 8,
        "cost_unknown": true
      }
    ]
  },
  "forecast": {
    "cost_per_accepted_unit": null,
    "overhead_usd": 0.2758495,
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
      "cost_per_accepted_unit": 1.6091828333333333,
      "cycle_time": [
        {
          "stage": "ci-levers",
          "lane": 0,
          "unit": 1,
          "seconds": 839
        },
        {
          "stage": "ci-levers",
          "lane": 0,
          "unit": 2,
          "seconds": 1010
        },
        {
          "stage": "ci-levers",
          "lane": 0,
          "unit": 3,
          "seconds": 1021
        },
        {
          "stage": "ci-levers",
          "lane": 0,
          "unit": 4,
          "seconds": 795
        },
        {
          "stage": "ci-levers",
          "lane": 0,
          "unit": 5,
          "seconds": 1297
        },
        {
          "stage": "ci-levers",
          "lane": 0,
          "unit": 6,
          "seconds": 1442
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
      "cache_rate": 0.9789629708038797,
      "usage_coverage": {
        "covered_runs": 1,
        "runs": 1,
        "covered_launches": 6,
        "launches": 6
      }
    },
    "stages": {
      "ci-levers": {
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
        "cost_per_accepted_unit": 0.1766998333333333,
        "cycle_time": [
          {
            "stage": "ci-levers",
            "lane": 0,
            "unit": 1,
            "seconds": 839
          },
          {
            "stage": "ci-levers",
            "lane": 0,
            "unit": 2,
            "seconds": 1010
          },
          {
            "stage": "ci-levers",
            "lane": 0,
            "unit": 3,
            "seconds": 1021
          },
          {
            "stage": "ci-levers",
            "lane": 0,
            "unit": 4,
            "seconds": 795
          },
          {
            "stage": "ci-levers",
            "lane": 0,
            "unit": 5,
            "seconds": 1297
          },
          {
            "stage": "ci-levers",
            "lane": 0,
            "unit": 6,
            "seconds": 1442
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
        "cache_rate": 0.9789629708038797,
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
      "id": "ci-levers",
      "title": "CI levers: the coverage map, scan/adopt/propagation once per job, shard 1's overhead, the macOS parallelism line, the program.test split, then the timing refresh",
      "outcome": "Six units land one after another, each pull request's first run being the first observation of its lever, and the stage-end report reads those runs against the ordinary baseline beside the collector's table."
    }
  ],
  "admission_holds": [],
  "boundary": {
    "lease": 2,
    "session_id": "c80f3b31-6fa1-452d-9f59-85f7a13e6877",
    "pid": 38538,
    "since": "2026-10-20T13:28:42.762Z",
    "cost_before": 0.622318,
    "worktree": "<worktrees>/program-2026-10-20-2-boundary"
  },
  "boundary_alive": false,
  "worktree_wait": null,
  "waiter": null,
  "waiter_alive": false,
  "stopping": null,
  "terminal": null,
  "last_event": {
    "stage": "ci-levers",
    "units_done": 6,
    "cost_usd": 3.2,
    "clean": true,
    "report": "report-ci-levers.md",
    "ts": "2026-10-20T13:33:36.155Z",
    "event": "stage-end",
    "session_id": "c80f3b31-6fa1-452d-9f59-85f7a13e6877"
  }
}
```

## Stage reports

- [ci-levers](report-ci-levers.md)

## Intake

### critical

- none

### minted-not-admitted

- none

### found-held

- none

### operator-minted

- none

### claimed-blocking-but-rejected

- none
