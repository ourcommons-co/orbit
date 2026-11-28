# Program 2026-10-27-1 report

Status snapshot at 2026-10-28T06:38:25.528Z. Accounting and coverage are as reported by `program status --json`; outstanding settlement remains explicit.

## Status and metrics

```json
{
  "program": "2026-10-27-1",
  "title": "Clear the ready backlog, bug fixes first: the chain engine, the affected-test loop, the Ops fixes and the test guards, then the features and the research; six stages, 37 units on Opus 5.5",
  "outcome": "Every one of the 37 ready agent-owned tasks (all but RS-MVNHYCNU96A6, which waits on BLOCKED RS-MV7VMKP250RA, and NF-MVPWU8SQ5NVB, which the operator keeps) is closed or routed with evidence: the 21 bug fixes of the first three stages land before any feature or research unit starts; from the re-plan of 2026-10-28 the five test-reliability guards run beside two research units, the two design-map fixes run first in a lane beside the features, and the last two research reports land side by side. Each stage report reads its units against its appetite share, and the final report names what waits for the next orbit update.",
  "decision": {
    "action": "end",
    "reason": "operator",
    "next_wake": null
  },
  "admissions": [],
  "lanes": [
    {
      "stage": "chain-fixes",
      "lane": 0,
      "plan": "batches/p13-chain-fixes/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p13-chain-fixes",
        "title": "Chain engine bug fixes: plan-complete at the unit cap, usage limits in queue repairs, dropped units, boundary latency, waiter back-off, unknown config keys, claim read failures, the CLI-version probe",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p13-chain-fixes/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p13-chain-fixes-unit-{unit}",
          "branch": "fix/p13-chain-fixes-unit-{unit}"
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
          "provider": "claude",
          "model": "claude-opus-5-5[1m]",
          "reason": "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27"
        },
        "units": [
          {
            "id": "t-mvkkonfktt2k",
            "title": "A run whose plan has exactly unit_cap units ends unit-cap instead of plan-complete",
            "scope": {
              "tasks": [
                "T-MVKKONFKTT2K"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVKKONFKTT2K holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVKKONFKTT2K is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "grep -q 'a plan exactly as long as its unit cap ends plan-complete' tests/run.test.mjs && node --test tests/run.test.mjs",
              "node --test tests/program.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvkwcne3kloq",
            "title": "A queue-ejected unit's repair that ends on a usage limit is read as second-crash",
            "scope": {
              "tasks": [
                "T-MVKWCNE3KLOQ"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVKWCNE3KLOQ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVKWCNE3KLOQ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "After T-MVKKONFKTT2K in this lane (both change chain/run.mjs)."
            ],
            "checks": [
              "grep -q 'queue-ejection repair usage limits precede second-crash' tests/run.test.mjs && node --test tests/run.test.mjs",
              "node --test tests/run.test.mjs tests/usage-limit.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvmhttqi4rg8",
            "title": "A unit whose every task drops at refresh ends with no PR and blocks its lane until a boundary skips it",
            "scope": {
              "tasks": [
                "T-MVMHTTQI4RG8"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVMHTTQI4RG8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVMHTTQI4RG8 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "grep -rq 'a unit whose every task drops is resolved without a boundary' tests/run.test.mjs tests/program.test.mjs && node --test tests/run.test.mjs tests/program.test.mjs",
              "node --test tests/batch-briefs.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvmhtthm2jnq",
            "title": "Program status reports a live boundary session dead when its process starts over 2 s after the lease",
            "scope": {
              "tasks": [
                "T-MVMHTTHM2JNQ"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVMHTTHM2JNQ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVMHTTHM2JNQ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "grep -q 'boundary_alive tolerates the launch latency between lease and process start' tests/program.test.mjs && node --test tests/program.test.mjs",
              "node --test tests/run.test.mjs tests/program.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvndefowdirf",
            "title": "A failed waiter wake retries every 15 seconds forever, flooding the program log",
            "scope": {
              "tasks": [
                "T-MVNDEFOWDIRF"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVNDEFOWDIRF holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVNDEFOWDIRF is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "grep -q 'a repeatedly failing waiter wake backs off and holds' tests/program-boundary.test.mjs && node --test tests/program-boundary.test.mjs",
              "node --test tests/program-boundary.test.mjs tests/program-state.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvndhdigbev5",
            "title": "Keep the installed runtime running when a merged change adds a config key it does not know yet",
            "scope": {
              "tasks": [
                "BF-MVNDHDIGBEV5"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVNDHDIGBEV5 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVNDHDIGBEV5 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --test tests/config.test.mjs",
              "node --test tests/program.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvqbs29nwsaf",
            "title": "Report batch runs-root read failures instead of returning empty claims",
            "scope": {
              "tasks": [
                "T-MVQBS29NWSAF"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVQBS29NWSAF holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVQBS29NWSAF is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "grep -q 'batch claims report runs-root read failures' tests/ops-backlog.test.mjs && node --test tests/ops-backlog.test.mjs",
              "grep -q 'REFRESH refuses unreadable batch roots' tests/backlog-refresh.test.mjs && node --test tests/backlog-refresh.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvlhwqvf83i6",
            "title": "CLI-version fixture assumes its fake CLI records a call before the two-second probe deadline",
            "scope": {
              "tasks": [
                "BF-MVLHWQVF83I6"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVLHWQVF83I6 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVLHWQVF83I6 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --test --test-name-pattern='CLI version probe' tests/run.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "t-mvkkonfktt2k",
          "tasks": [
            "T-MVKKONFKTT2K"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVKKONFKTT2K"
            ],
            "routed": [],
            "found": [
              "tests/program-pm-practice.test.mjs pins chain/run.mjs and chain/start.mjs code by regex, but the coverage maps name it only for docs/research/program-pm-practice.md, so `orbit test affected` skips it when either file changes (PR #809's first CI run failed on it)."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 1,
            "pr": 809,
            "merge_sha": "4089302a414bd36ace23ea9136f6995f0626bbdf",
            "ci_attempts": 4,
            "usage": {
              "input": 242,
              "cache_creation": 208016,
              "cache_read": 19146128,
              "output": 65830,
              "cache_creation_5m": 0,
              "cache_creation_1h": 208016,
              "first_request": {
                "input": 2,
                "cache_creation": 22236,
                "cache_read": 12875,
                "output": 470,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22236
              }
            },
            "cost_usd": 6.810922,
            "throttled": 0,
            "ts": "2026-10-27T13:01:11Z",
            "event": "unit-end",
            "session_id": "ac977a7e-727b-44fc-b596-54b2d646dce8",
            "run_id": "2026-10-27-1-chain-fixes-0-1"
          },
          "task_titles": {
            "T-MVKKONFKTT2K": "A run whose plan has exactly unit_cap units ends unit-cap instead of plan-complete"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 2,
          "id": "t-mvkwcne3kloq",
          "tasks": [
            "T-MVKWCNE3KLOQ"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVKWCNE3KLOQ"
            ],
            "routed": [],
            "found": [
              "A backlog check command can name a test file that does not exist and still pass: node --test (Node 26) skips a missing path when another argument matches and exits 0, so T-MVKWCNE3KLOQ AC2's tests/usage-limit.test.mjs (never in git history) ran nothing, and backlog lint does not flag it."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 2,
            "pr": 810,
            "merge_sha": "7239eb3728df0fae211e0d156f0005cdaf26c284",
            "ci_attempts": 1,
            "usage": {
              "input": 200,
              "cache_creation": 175285,
              "cache_read": 13211730,
              "output": 55205,
              "cache_creation_5m": 0,
              "cache_creation_1h": 175285,
              "first_request": {
                "input": 2,
                "cache_creation": 22477,
                "cache_read": 12875,
                "output": 240,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22477
              }
            },
            "cost_usd": 5.149526,
            "throttled": 0,
            "ts": "2026-10-27T13:41:49Z",
            "event": "unit-end",
            "session_id": "dfe6a124-0b34-40fe-9763-9e09bff19d99",
            "run_id": "2026-10-27-1-chain-fixes-0-1"
          },
          "task_titles": {
            "T-MVKWCNE3KLOQ": "A queue-ejected unit's repair that ends on a usage limit is read as second-crash"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 3,
          "id": "t-mvmhttqi4rg8",
          "tasks": [
            "T-MVMHTTQI4RG8"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVMHTTQI4RG8"
            ],
            "routed": [],
            "found": [
              "chain/briefs/AGENT.md section 2 step 3 keeps a fallback for an installed engine that predates `unit-dropped` (an accepted empty `unit-start` ends the unit the old way); once every machine's installed copy has T-MVMHTTQI4RG8's engine, that sentence and its pin in tests/batch-briefs.test.mjs can go.",
              "A re-run of the test workflow (`gh run rerun`) keeps the run's original pull_request event payload, so after correcting a PR body's design-map record the scope job still lints the old body; the brief and docs/DESIGN-MAP.md do not say so (PR #811 needed a close and reopen to republish the same head)."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 3,
            "pr": 811,
            "merge_sha": "ab56197f267b656224e99b924627449e9726f342",
            "ci_attempts": 6,
            "usage": {
              "input": 382,
              "cache_creation": 323776,
              "cache_read": 43282799,
              "output": 128184,
              "cache_creation_5m": 0,
              "cache_creation_1h": 323776,
              "first_request": {
                "input": 2,
                "cache_creation": 22581,
                "cache_read": 12875,
                "output": 133,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22581
              }
            },
            "cost_usd": 13.811976,
            "throttled": 0,
            "ts": "2026-10-27T14:42:25Z",
            "event": "unit-end",
            "session_id": "8e2a9bff-d712-4c50-a650-2a5d2d7979d5",
            "run_id": "2026-10-27-1-chain-fixes-0-1"
          },
          "task_titles": {
            "T-MVMHTTQI4RG8": "A unit whose every task drops at refresh ends with no PR and blocks its lane until a boundary skips it"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 4,
          "id": "t-mvmhtthm2jnq",
          "tasks": [
            "T-MVMHTTHM2JNQ"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVMHTTHM2JNQ"
            ],
            "routed": [],
            "minted": [],
            "lesson": "none",
            "found": [
              "In a worktree-isolated Claude session the plugin's isolation guard refuses chain/briefs/BACKLOG-UNIT.md step 2's literal `node \"$ORBIT_HOME/ops/task_brief.mjs\" <id> --design-map \"$PWD\"` and `node --test $(orbit test affected)` (a computed operand to node), so the agent must type the paths out; neither brief says so (unit 4 lost two turns to it)."
            ],
            "unit": 4,
            "pr": 812,
            "merge_sha": "14293ef1ba6eac6b0b6ea19d61bcf8d5d08ea29d",
            "ci_attempts": 2,
            "usage": {
              "input": 266,
              "cache_creation": 233125,
              "cache_read": 21508822,
              "output": 90597,
              "cache_creation_5m": 0,
              "cache_creation_1h": 233125,
              "first_request": {
                "input": 2,
                "cache_creation": 22921,
                "cache_read": 12875,
                "output": 173,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22921
              }
            },
            "cost_usd": 7.979768,
            "throttled": 0,
            "ts": "2026-10-27T15:47:35Z",
            "event": "unit-end",
            "session_id": "ac55ac8d-3db4-4a0a-b007-6056cd46f5d9",
            "run_id": "2026-10-27-1-chain-fixes-0-1"
          },
          "task_titles": {
            "T-MVMHTTHM2JNQ": "Program status reports a live boundary session dead when its process starts over 2 s after the lease"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 5,
          "id": "t-mvndefowdirf",
          "tasks": [
            "T-MVNDEFOWDIRF"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVNDEFOWDIRF"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 5,
            "pr": 813,
            "merge_sha": "06a1969159cfdf4730610798e94c20b4ca4d671b",
            "ci_attempts": 4,
            "usage": {
              "input": 234,
              "cache_creation": 214007,
              "cache_read": 19620068,
              "output": 67667,
              "cache_creation_5m": 0,
              "cache_creation_1h": 214007,
              "first_request": {
                "input": 2,
                "cache_creation": 22757,
                "cache_read": 12875,
                "output": 300,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22757
              }
            },
            "cost_usd": 6.990346,
            "throttled": 0,
            "ts": "2026-10-27T16:33:50Z",
            "event": "unit-end",
            "session_id": "44765f9b-8b6a-4a3b-a29c-3c561b935ccd",
            "run_id": "2026-10-27-1-chain-fixes-0-1"
          },
          "task_titles": {
            "T-MVNDEFOWDIRF": "A failed waiter wake retries every 15 seconds forever, flooding the program log"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 6,
          "id": "bf-mvndhdigbev5",
          "tasks": [
            "BF-MVNDHDIGBEV5"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVNDHDIGBEV5"
            ],
            "routed": [],
            "found": [
              "T-MVQXB6W2QU0J: plugin/lib/autonomy.mjs autonomy() reads yolo as off on any validate() problem, including a top-level config key the installed Orbit does not know yet, so a merged unit adding a config key switches yolo rules off for the installed hooks mid-program (minted, program mint slot 1)",
              "BF-MVNDHDIGBEV5 asked for a plan-time rule that a unit adding a config key says so in its pull request's first paragraph; not minted, since the runtime now reads past an unknown top-level key with an update warning, so whether the rule is still worth having is the operator's call"
            ],
            "minted": [
              "T-MVQXB6W2QU0J"
            ],
            "lesson": "none",
            "unit": 6,
            "pr": 814,
            "merge_sha": "3a813a5083f73357ca28c2ad1e0d8f6cfa5fb3dc",
            "ci_attempts": 2,
            "usage": {
              "input": 394,
              "cache_creation": 303296,
              "cache_read": 41811074,
              "output": 114126,
              "cache_creation_5m": 0,
              "cache_creation_1h": 303296,
              "first_request": {
                "input": 2,
                "cache_creation": 22757,
                "cache_read": 12875,
                "output": 300,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22757
              }
            },
            "cost_usd": 13.072679,
            "throttled": 0,
            "ts": "2026-10-27T17:10:53Z",
            "event": "unit-end",
            "session_id": "44765f9b-8b6a-4a3b-a29c-3c561b935ccd",
            "run_id": "2026-10-27-1-chain-fixes-0-1"
          },
          "task_titles": {
            "BF-MVNDHDIGBEV5": "Keep the installed runtime running when a merged change adds a config key it does not know yet"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 7,
          "id": "t-mvqbs29nwsaf",
          "tasks": [
            "T-MVQBS29NWSAF"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 7,
            "pr": 815,
            "merge_sha": "fe6ad00327747dd59e7ec13bdc1bddccafb74290",
            "closed": [
              "T-MVQBS29NWSAF"
            ],
            "routed": [],
            "found": [
              "ops/agent_holds.mjs `liveChains` lists `<main>/.orbit/chain` through `listDir` (line 222), which catches every readdirSync failure as no runs, and skips an unreadable run log: the pattern T-MVQBS29NWSAF removed from batch_claims.mjs, though there it only loses the nesting of unit agents under their supervisor in the agents view (holds are unaffected).",
              "tests/backlog-refresh.test.mjs `project(t)` keeps the caller’s CHAIN_RUN_ID, CHAIN_UNIT and CHAIN_SESSION_ID (withoutOrbitEnv strips only ORBIT_*), so inside a batch agent a fixture `backlog done` looks the agent’s run up under the fixture’s CHAIN_RUNS_DIR (unit 7’s parent-commit `--pick` case failed on `lstat <fixture runs>/2026-10-27-1-chain-fixes-0-1`); tests/helpers/backlog-fixture.mjs:19 already strips CHAIN_* for this reason."
            ],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 2,
            "usage": {
              "input": 220,
              "cache_creation": 191972,
              "cache_read": 15760624,
              "output": 54420,
              "cache_creation_5m": 0,
              "cache_creation_1h": 191972,
              "first_request": {
                "input": 2,
                "cache_creation": 22809,
                "cache_read": 12875,
                "output": 311,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22809
              }
            },
            "cost_usd": 5.777181,
            "throttled": 0,
            "ts": "2026-10-27T17:55:14Z",
            "event": "unit-end",
            "session_id": "ec0b85f8-d774-4037-b991-babb4d8b597b",
            "run_id": "2026-10-27-1-chain-fixes-0-1"
          },
          "task_titles": {
            "T-MVQBS29NWSAF": "Report batch runs-root read failures instead of returning empty claims"
          },
          "task_depends": {
            "T-MVQBS29NWSAF": [
              "T-MVQAHVHW8QZ9"
            ]
          },
          "task_depend_states": {
            "T-MVQAHVHW8QZ9": "DONE"
          }
        },
        {
          "unit": 8,
          "id": "bf-mvlhwqvf83i6",
          "tasks": [
            "BF-MVLHWQVF83I6"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVLHWQVF83I6"
            ],
            "routed": [],
            "found": [
              "tests/aristotle-speech.test.mjs:43 fakes the backlog CLI as a Node script that must start and print within the 2 s deadline at ops/aristotle_listening.mjs:14, or taskTitles returns {} and the Make tea assertion fails: the assumption BF-MVLHWQVF83I6 removed from the CLI-version fixture (a POSIX-shell fake would hold).",
              "In a worktree-isolated Claude session the plugin isolation guard refuses shellcheck when its -s flag names the POSIX shell, reading that operand as a shell whose commands it cannot verify; plain shellcheck -S warning on the file reads the dialect from the shebang and passes, so drop the -s flag."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 8,
            "pr": 816,
            "merge_sha": "e1408bedda0de3a4d08d9ba4833304363a17f5c6",
            "ci_attempts": 1,
            "usage": {
              "input": 202,
              "cache_creation": 188315,
              "cache_read": 14276469,
              "output": 74076,
              "cache_creation_5m": 0,
              "cache_creation_1h": 188315,
              "first_request": {
                "input": 2,
                "cache_creation": 22734,
                "cache_read": 12875,
                "output": 370,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22734
              }
            },
            "cost_usd": 5.844142,
            "throttled": 0,
            "ts": "2026-10-27T18:33:39Z",
            "event": "unit-end",
            "session_id": "5d85381f-828f-4efb-8ff5-cbe79386c333",
            "run_id": "2026-10-27-1-chain-fixes-0-1"
          },
          "task_titles": {
            "BF-MVLHWQVF83I6": "CLI-version fixture assumes its fake CLI records a call before the two-second probe deadline"
          },
          "task_depends": {},
          "task_depend_states": {}
        }
      ],
      "pending": [],
      "live": [],
      "starting": [],
      "freezes": [],
      "holds": [
        {
          "id": "bb90a070-63af-459f-8136-81b07240fb98",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-28T06:12:46.864Z",
          "event": "held",
          "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false,
      "state": "done",
      "waits_on": [
        {
          "kind": "hold",
          "reason": "stopping",
          "held_id": "bb90a070-63af-459f-8136-81b07240fb98"
        }
      ],
      "engine": {
        "provider": "claude",
        "model": "claude-opus-5-5[1m]",
        "reason": "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27"
      }
    },
    {
      "stage": "affected-loop",
      "lane": 0,
      "plan": "batches/p13-affected-loop/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p13-affected-loop",
        "title": "The affected-test loop: four selection gaps (standing grant, operator-docs walk, design-map dev set, task-kind templates)",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p13-affected-loop/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p13-affected-loop-unit-{unit}",
          "branch": "fix/p13-affected-loop-unit-{unit}"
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
          "provider": "claude",
          "model": "claude-opus-5-5[1m]",
          "reason": "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27"
        },
        "units": [
          {
            "id": "t-mvkxjzq2138y",
            "title": "orbit test affected misses tests/batch-briefs.test.mjs for a standing grant change",
            "scope": {
              "tasks": [
                "T-MVKXJZQ2138Y"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVKXJZQ2138Y holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVKXJZQ2138Y is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --test tests/test-affected.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvkys8cosvc5",
            "title": "orbit test affected misses chain/.mjs read by the operator-docs walk",
            "scope": {
              "tasks": [
                "T-MVKYS8COSVC5"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVKYS8COSVC5 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVKYS8COSVC5 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvnf9lezuqle",
            "title": "orbit test affected misses tests/design-map-dev.test.mjs for a change to ops/design_map.mjs",
            "scope": {
              "tasks": [
                "T-MVNF9LEZUQLE"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVNF9LEZUQLE holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVNF9LEZUQLE is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "tests/fixtures/review-coverage-extra/design-map-routing.json already selects tests/design-map-dev.test.mjs for ops/design_map.mjs on the planning base (Socrates, 2026-10-27): the unit proves that with the named regression test, records in the task that the row predates it, and changes the selector only if the test shows a gap."
            ],
            "checks": [
              "grep -q 'design_map.mjs selects the dev-set test' tests/test-affected.test.mjs && node --test tests/test-affected.test.mjs",
              "node --test tests/test-affected.test.mjs tests/review-inventory.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvnsuqs6jgv7",
            "title": "Select dispatch regressions for task-kind template and task-brief changes",
            "scope": {
              "tasks": [
                "T-MVNSUQS6JGV7"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVNSUQS6JGV7 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVNSUQS6JGV7 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --input-type=module -e \"import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs'; import {selectAffected,extraMaps} from './ops/test_affected.mjs'; const map=JSON.parse(readFileSync('tests/fixtures/review-coverage.json')); for(const kind of ['bugfix','feature','refactor','docs','hook','ops-view']) { const selected=selectAffected(['templates/kinds/'+kind+'.md'],map,null,extraMaps(process.cwd())).tests; for(const test of ['tests/templates.test.mjs','tests/yolo-briefs.test.mjs']) assert.ok(selected.includes(test),kind+': '+test); } assert.ok(selectAffected(['ops/task_brief.mjs'],map,null,extraMaps(process.cwd())).tests.includes('tests/dispatch-headless.test.mjs'));\"",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "t-mvkxjzq2138y",
          "tasks": [
            "T-MVKXJZQ2138Y"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVKXJZQ2138Y"
            ],
            "routed": [],
            "minted": [],
            "lesson": "none",
            "found": [
              "a .orbit/config.json-only change selects only tests/batch-briefs.test.mjs, though tests/program-pm-practice.test.mjs:42-44 also reads the repository's config (chain.standingGrant.file) and the grant it names; the other tests that read the repository's own config were not surveyed.",
              "R16's doc-read guard (tests/review-inventory.test.mjs, unroutedDocReads) sees only quoted paths under docs/, chain/briefs/ or a top-level *.md, so a test that reads a file through a config key (chain.standingGrant.file, chain.programGrant.file under batches/) needs its row by hand; a guard resolving those keys would have caught T-MVKXJZQ2138Y and BF-MVK4JI81658D."
            ],
            "unit": 1,
            "pr": 818,
            "merge_sha": "de7d0052fea7c395ff3de1a452112ee4ec2fd101",
            "ci_attempts": 1,
            "usage": {
              "input": 180,
              "cache_creation": 153883,
              "cache_read": 10672502,
              "output": 42485,
              "cache_creation_5m": 0,
              "cache_creation_1h": 153883,
              "first_request": {
                "input": 2,
                "cache_creation": 19971,
                "cache_read": 12875,
                "output": 128,
                "cache_creation_5m": 0,
                "cache_creation_1h": 19971
              }
            },
            "cost_usd": 4.215984,
            "throttled": 0,
            "ts": "2026-10-27T19:38:38Z",
            "event": "unit-end",
            "session_id": "b8d28cd1-e705-4ac8-8f11-f508eb5213d9",
            "run_id": "2026-10-27-1-affected-loop-0-1"
          },
          "task_titles": {
            "T-MVKXJZQ2138Y": "orbit test affected misses tests/batch-briefs.test.mjs for a standing grant change"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 2,
          "id": "t-mvkys8cosvc5",
          "tasks": [
            "T-MVKYS8COSVC5"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVKYS8COSVC5"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 2,
            "pr": 819,
            "merge_sha": "443a28c6fa547a5e9d951bef3a3ddbda2629285f",
            "ci_attempts": 5,
            "usage": {
              "input": 192,
              "cache_creation": 162900,
              "cache_read": 12094146,
              "output": 50207,
              "cache_creation_5m": 0,
              "cache_creation_1h": 162900,
              "first_request": {
                "input": 2,
                "cache_creation": 22493,
                "cache_read": 12875,
                "output": 495,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22493
              }
            },
            "cost_usd": 4.726937,
            "throttled": 0,
            "ts": "2026-10-27T20:17:39Z",
            "event": "unit-end",
            "session_id": "03d93a1e-d0de-4a8f-9970-997e1580a943",
            "run_id": "2026-10-27-1-affected-loop-0-1"
          },
          "task_titles": {
            "T-MVKYS8COSVC5": "orbit test affected misses chain/.mjs read by the operator-docs walk"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 3,
          "id": "t-mvnf9lezuqle",
          "tasks": [
            "T-MVNF9LEZUQLE"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVNF9LEZUQLE"
            ],
            "routed": [],
            "found": [
              "tests/design-map-dev.test.mjs imports docs/research/design-map-dev/evaluate.mjs, which imports ops/design_map_embeddings.mjs, ops/design_map_vectors.mjs, ops/design_map_resident.mjs and ops/design_map_rerank.mjs (evaluate.mjs:9-12); a change to any of the four does not select the dev-set test (only ops/design_map.mjs and lib/design-map-search-row.mjs have rows for it)."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 3,
            "pr": 820,
            "merge_sha": "8536240cb16f0ca3b4d90da342c891bf3424f0d6",
            "ci_attempts": 3,
            "usage": {
              "input": 278,
              "cache_creation": 207275,
              "cache_read": 20609684,
              "output": 72913,
              "cache_creation_5m": 0,
              "cache_creation_1h": 207275,
              "first_request": {
                "input": 2,
                "cache_creation": 22493,
                "cache_read": 12875,
                "output": 495,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22493
              }
            },
            "cost_usd": 7.239509,
            "throttled": 0,
            "ts": "2026-10-27T20:40:53Z",
            "event": "unit-end",
            "session_id": "03d93a1e-d0de-4a8f-9970-997e1580a943",
            "run_id": "2026-10-27-1-affected-loop-0-1"
          },
          "task_titles": {
            "T-MVNF9LEZUQLE": "orbit test affected misses tests/design-map-dev.test.mjs for a change to ops/design_map.mjs"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 4,
          "id": "t-mvnsuqs6jgv7",
          "tasks": [
            "T-MVNSUQS6JGV7"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVNSUQS6JGV7"
            ],
            "routed": [],
            "minted": [],
            "lesson": "none",
            "found": [
              "a templates/kinds/<kind>.md-only change does not select tests/orbit-skills.test.mjs, which mints a task of every kind with that kind's required tags (TEMPLATES[kind].required, tests/orbit-skills.test.mjs:104) and runs `orbit backlog lint` on it",
              "an ops/task_brief.mjs-only change selects none of the seven other tests that spawn it: tests/yolo-briefs.test.mjs:21, tests/batch-briefs.test.mjs:111, tests/design-map-brief.test.mjs:97, tests/design-map-study.test.mjs:669, tests/design-map.test.mjs:2516, tests/backlog-cli.test.mjs:1430 and tests/templates.test.mjs:162"
            ],
            "unit": 4,
            "pr": 821,
            "merge_sha": "5082f88926c266e0fdba11184de63edd32408ed8",
            "ci_attempts": 3,
            "usage": {
              "input": 120,
              "cache_creation": 150895,
              "cache_read": 6871601,
              "output": 42071,
              "cache_creation_5m": 0,
              "cache_creation_1h": 150895,
              "first_request": {
                "input": 2,
                "cache_creation": 22669,
                "cache_read": 12875,
                "output": 693,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22669
              }
            },
            "cost_usd": 3.42338,
            "throttled": 0,
            "ts": "2026-10-27T21:07:47Z",
            "event": "unit-end",
            "session_id": "21f13ccc-6575-451a-ab33-5fc21dd723eb",
            "run_id": "2026-10-27-1-affected-loop-0-1"
          },
          "task_titles": {
            "T-MVNSUQS6JGV7": "Select dispatch regressions for task-kind template and task-brief changes"
          },
          "task_depends": {},
          "task_depend_states": {}
        }
      ],
      "pending": [],
      "live": [],
      "starting": [],
      "freezes": [],
      "holds": [
        {
          "id": "bb90a070-63af-459f-8136-81b07240fb98",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-28T06:12:46.864Z",
          "event": "held",
          "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false,
      "state": "done",
      "waits_on": [
        {
          "kind": "hold",
          "reason": "stopping",
          "held_id": "bb90a070-63af-459f-8136-81b07240fb98"
        }
      ],
      "engine": {
        "provider": "claude",
        "model": "claude-opus-5-5[1m]",
        "reason": "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27"
      }
    },
    {
      "stage": "ops-fixes",
      "lane": 0,
      "plan": "batches/p13-ops-fixes/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p13-ops-fixes",
        "title": "Ops bug fixes and PTY fixture flakes: piped colour, ACTIVITY fzf modes, UNBLOCK ORBIT_WT, speech readiness, stdin imports, PTY registry and teardown, BACKLOG deadlines",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p13-ops-fixes/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p13-ops-fixes-unit-{unit}",
          "branch": "fix/p13-ops-fixes-unit-{unit}"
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
          "provider": "claude",
          "model": "claude-opus-5-5[1m]",
          "reason": "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27"
        },
        "units": [
          {
            "id": "t-mvkbj48kmohe",
            "title": "ops/style.sh emits SGR escapes to piped stdout unless NO_COLOR is set",
            "scope": {
              "tasks": [
                "T-MVKBJ48KMOHE"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVKBJ48KMOHE holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVKBJ48KMOHE is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "test -z \"$(env -u NO_COLOR -u FORCE_COLOR sh -c '. ./ops/style.sh; printf %s \"$OPS_OK$OPS_RESET\"')\" && test -n \"$(env -u NO_COLOR FORCE_COLOR=1 sh -c '. ./ops/style.sh; printf %s \"$OPS_OK$OPS_RESET\"')\" && grep -q 'ops/style.sh piped stdout is plain unless colour is forced' tests/ops-ui.test.mjs && node --test tests/ops-ui.test.mjs",
              "node --test tests/ops-ui.test.mjs tests/ops-tooling.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvkemzvu3kwt",
            "title": "Isolate ACTIVITY's streaming rows from fzf terminal modes",
            "scope": {
              "tasks": [
                "T-MVKEMZVU3KWT"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVKEMZVU3KWT holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVKEMZVU3KWT is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --test tests/ops-ui.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvkfjwnqj2h4",
            "title": "UNBLOCK dry run retains a foreign ORBIT_WT for an explicit repository",
            "scope": {
              "tasks": [
                "T-MVKFJWNQJ2H4"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVKFJWNQJ2H4 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVKFJWNQJ2H4 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --test tests/unblock.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvoyjj4wsh0u",
            "title": "Wait for tab speech watcher readiness before emitting cues",
            "scope": {
              "tasks": [
                "BF-MVOYJJ4WSH0U"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVOYJJ4WSH0U holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVOYJJ4WSH0U is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --test tests/tab-speech.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvoup2i44mi1",
            "title": "Make the operations-routing research module safe for stdin imports",
            "scope": {
              "tasks": [
                "T-MVOUP2I44MI1"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVOUP2I44MI1 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVOUP2I44MI1 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "test -f tests/operations-routing-stdin.test.mjs && node --test tests/operations-routing-stdin.test.mjs tests/operations-list.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvqdhn20f4nj",
            "title": "Wait for complete PTY registry publication in the ownership race test",
            "scope": {
              "tasks": [
                "T-MVQDHN20F4NJ"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVQDHN20F4NJ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVQDHN20F4NJ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "grep -q 'PTY ownership waits for a complete registry record' tests/ops-ui.test.mjs && node --test --test-name-pattern='PTY ownership' tests/ops-ui.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvq64tr85vyv",
            "title": "Keep unrelated process exits from stalling owned PTY teardown",
            "scope": {
              "tasks": [
                "T-MVQ64TR85VYV"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVQ64TR85VYV holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVQ64TR85VYV is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "After T-MVQDHN20F4NJ in this lane (both change tests/helpers/open_view_processes.py)."
            ],
            "checks": [
              "test -f tests/open-view-processes.test.mjs && node --test tests/open-view-processes.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvoob8pgiolp",
            "title": "Contain all owned groups in the Ops menu onTty fixture teardown",
            "scope": {
              "tasks": [
                "BF-MVOOB8PGIOLP"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVOOB8PGIOLP holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVOOB8PGIOLP is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "After T-MVQ64TR85VYV in this lane (both change tests/helpers/open_view_processes.py)."
            ],
            "checks": [
              "test -f tests/ops-menu-pty-teardown.test.mjs && node --test tests/ops-menu-pty-teardown.test.mjs tests/ops-ui.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvob8moj54ip",
            "title": "Reproduce and fix cumulative BACKLOG PTY deadline exhaustion",
            "scope": {
              "tasks": [
                "T-MVOB8MOJ54IP"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVOB8MOJ54IP holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVOB8MOJ54IP is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --test --test-name-pattern='BACKLOG.*(cumulative|slow progressing)' tests/ops-ui.test.mjs",
              "node --test --test-name-pattern='BACKLOG PTY|BACKLOG.*(cumulative|slow progressing)' tests/ops-ui.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "t-mvkbj48kmohe",
          "tasks": [
            "T-MVKBJ48KMOHE"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVKBJ48KMOHE"
            ],
            "routed": [],
            "found": [
              "OPS_GIT_COLOR (ops/style.sh:15-16) is still always unless NO_COLOR, so _wt_preview and _ops_preview __pull__ write git colour to an unforced pipe while their style roles are now plain; deciding it from OPS_COLOR is out of T-MVKBJ48KMOHE's scope.",
              "The worktree-isolation hook refuses this unit's AC1 check inline (env -u ... sh -c '. ./ops/style.sh; ...' inside $(...)), so a unit agent can run such a criterion check only from a script file in its worktree.",
              "tests/ops-ui.test.mjs 'pull row flashes ... a re-check while open finds new commits' reads menu.gen without the menu lock right after menu.flash appears, while _ops_menu_state rewrites menu.gen non-atomically just after menu.flash (ops/ops_menu.zsh:347-349); Ubuntu shard 2 read it empty in run 40595200833 (tests/ops-ui.test.mjs:1469)."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 1,
            "pr": 823,
            "merge_sha": "6f7c81801b5c2b88f31eab6dc6370db1139ee7bb",
            "ci_attempts": 6,
            "usage": {
              "input": 262,
              "cache_creation": 270367,
              "cache_read": 25706365,
              "output": 107230,
              "cache_creation_5m": 0,
              "cache_creation_1h": 270367,
              "first_request": {
                "input": 2,
                "cache_creation": 22251,
                "cache_read": 12875,
                "output": 684,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22251
              }
            },
            "cost_usd": 9.449857,
            "throttled": 0,
            "ts": "2026-10-27T22:59:28Z",
            "event": "unit-end",
            "session_id": "a0058b81-3a56-4a04-990a-2d804de2a5dc",
            "run_id": "2026-10-27-1-ops-fixes-0-1"
          },
          "task_titles": {
            "T-MVKBJ48KMOHE": "ops/style.sh emits SGR escapes to piped stdout unless NO_COLOR is set"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 2,
          "id": "t-mvkemzvu3kwt",
          "tasks": [
            "T-MVKEMZVU3KWT"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVKEMZVU3KWT"
            ],
            "routed": [],
            "found": [
              "MEMORY's proposal viewer pipes _ops_memory_proposal (its node markdown_view.mjs, ops/ops_menu.zsh:1102) into ops_fzf (ops/ops_menu.zsh:1109) with terminal stdin, the same producer/raw-mode race T-MVKEMZVU3KWT fixed for ACTIVITY; stderr is already /dev/null."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 2,
            "pr": 825,
            "merge_sha": "8cbc9b7079b2bf7a10dc660ebc14e79aef4ebb72",
            "ci_attempts": 2,
            "usage": {
              "input": 176,
              "cache_creation": 201359,
              "cache_read": 13639953,
              "output": 73699,
              "cache_creation_5m": 0,
              "cache_creation_1h": 201359,
              "first_request": {
                "input": 2,
                "cache_creation": 20495,
                "cache_read": 12875,
                "output": 208,
                "cache_creation_5m": 0,
                "cache_creation_1h": 20495
              }
            },
            "cost_usd": 5.813547,
            "throttled": 0,
            "ts": "2026-10-27T23:37:43Z",
            "event": "unit-end",
            "session_id": "19cb58c5-d3a1-4f7d-ad57-7e5eecaab57e",
            "run_id": "2026-10-27-1-ops-fixes-0-1"
          },
          "task_titles": {
            "T-MVKEMZVU3KWT": "Isolate ACTIVITY's streaming rows from fzf terminal modes"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 3,
          "id": "t-mvkfjwnqj2h4",
          "tasks": [
            "T-MVKFJWNQJ2H4"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVKFJWNQJ2H4"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 3,
            "pr": 826,
            "merge_sha": "171eb831df5ef1d283bbc569c76da3efa34187c9",
            "ci_attempts": 2,
            "usage": {
              "input": 178,
              "cache_creation": 183922,
              "cache_read": 12527059,
              "output": 63570,
              "cache_creation_5m": 0,
              "cache_creation_1h": 183922,
              "first_request": {
                "input": 2,
                "cache_creation": 23078,
                "cache_read": 12875,
                "output": 434,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23078
              }
            },
            "cost_usd": 5.2489,
            "throttled": 0,
            "ts": "2026-10-28T00:34:50Z",
            "event": "unit-end",
            "session_id": "d80adb85-e746-4090-93f3-63da9360670e",
            "run_id": "2026-10-27-1-ops-fixes-0-1"
          },
          "task_titles": {
            "T-MVKFJWNQJ2H4": "UNBLOCK dry run retains a foreign ORBIT_WT for an explicit repository"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 4,
          "id": "bf-mvoyjj4wsh0u",
          "tasks": [
            "BF-MVOYJJ4WSH0U"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVOYJJ4WSH0U"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 4,
            "pr": 827,
            "merge_sha": "b18a229dffcb268e2bb251b9eb4faa4b9053542a",
            "ci_attempts": 2,
            "usage": {
              "input": 280,
              "cache_creation": 262658,
              "cache_read": 24917401,
              "output": 104774,
              "cache_creation_5m": 0,
              "cache_creation_1h": 262658,
              "first_request": {
                "input": 2,
                "cache_creation": 23078,
                "cache_read": 12875,
                "output": 434,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23078
              }
            },
            "cost_usd": 9.181344,
            "throttled": 0,
            "ts": "2026-10-28T01:08:59Z",
            "event": "unit-end",
            "session_id": "d80adb85-e746-4090-93f3-63da9360670e",
            "run_id": "2026-10-27-1-ops-fixes-0-1"
          },
          "task_titles": {
            "BF-MVOYJJ4WSH0U": "Wait for tab speech watcher readiness before emitting cues"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 5,
          "id": "t-mvoup2i44mi1",
          "tasks": [
            "T-MVOUP2I44MI1"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVOUP2I44MI1"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 5,
            "pr": 829,
            "merge_sha": "18d79e101e36f6556470a578075da02935ab5046",
            "ci_attempts": 2,
            "usage": {
              "input": 368,
              "cache_creation": 316615,
              "cache_read": 38263260,
              "output": 132383,
              "cache_creation_5m": 0,
              "cache_creation_1h": 316615,
              "first_request": {
                "input": 2,
                "cache_creation": 23078,
                "cache_read": 12875,
                "output": 434,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23078
              }
            },
            "cost_usd": 12.834704,
            "throttled": 0,
            "ts": "2026-10-28T01:51:09Z",
            "event": "unit-end",
            "session_id": "d80adb85-e746-4090-93f3-63da9360670e",
            "run_id": "2026-10-27-1-ops-fixes-0-1"
          },
          "task_titles": {
            "T-MVOUP2I44MI1": "Make the operations-routing research module safe for stdin imports"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 6,
          "id": "t-mvqdhn20f4nj",
          "tasks": [
            "T-MVQDHN20F4NJ"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVQDHN20F4NJ"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 6,
            "pr": 830,
            "merge_sha": "52cde3c6d75694c5b41509da26874bd10ff80650",
            "ci_attempts": 2,
            "usage": {
              "input": 438,
              "cache_creation": 365311,
              "cache_read": 50735042,
              "output": 162979,
              "cache_creation_5m": 0,
              "cache_creation_1h": 365311,
              "first_request": {
                "input": 2,
                "cache_creation": 23078,
                "cache_read": 12875,
                "output": 434,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23078
              }
            },
            "cost_usd": 16.330828,
            "throttled": 0,
            "ts": "2026-10-28T02:23:05Z",
            "event": "unit-end",
            "session_id": "d80adb85-e746-4090-93f3-63da9360670e",
            "run_id": "2026-10-27-1-ops-fixes-0-1"
          },
          "task_titles": {
            "T-MVQDHN20F4NJ": "Wait for complete PTY registry publication in the ownership race test"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 7,
          "id": "t-mvq64tr85vyv",
          "tasks": [
            "T-MVQ64TR85VYV"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVQ64TR85VYV"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 7,
            "pr": 831,
            "merge_sha": "e54ad62e7cc745660fcc16ac49021a5755ebfd02",
            "ci_attempts": 3,
            "usage": {
              "input": 556,
              "cache_creation": 461690,
              "cache_read": 76636011,
              "output": 234402,
              "cache_creation_5m": 0,
              "cache_creation_1h": 461690,
              "first_request": {
                "input": 2,
                "cache_creation": 23078,
                "cache_read": 12875,
                "output": 434,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23078
              }
            },
            "cost_usd": 23.710986,
            "throttled": 0,
            "ts": "2026-10-28T03:14:54Z",
            "event": "unit-end",
            "session_id": "d80adb85-e746-4090-93f3-63da9360670e",
            "run_id": "2026-10-27-1-ops-fixes-0-1"
          },
          "task_titles": {
            "T-MVQ64TR85VYV": "Keep unrelated process exits from stalling owned PTY teardown"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 8,
          "id": "bf-mvoob8pgiolp",
          "tasks": [
            "BF-MVOOB8PGIOLP"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVOOB8PGIOLP"
            ],
            "routed": [],
            "found": [
              "tests/helpers/help-pty.py drives a real fzf help picker (tests/ops-help.test.mjs:174) on its own unregistered pty.fork session, so a process fzf starts in another group (preview, execute-silent) has no owner that outlives the driver; same structure as BF-MVOOB8PGIOLP, not observed failing."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 8,
            "pr": 832,
            "merge_sha": "1beab3a317a42085bd51f8550916d536408ef852",
            "ci_attempts": 2,
            "usage": {
              "input": 652,
              "cache_creation": 539077,
              "cache_read": 101393877,
              "output": 282838,
              "cache_creation_5m": 0,
              "cache_creation_1h": 539077,
              "first_request": {
                "input": 2,
                "cache_creation": 23078,
                "cache_read": 12875,
                "output": 434,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23078
              }
            },
            "cost_usd": 30.250759,
            "throttled": 0,
            "ts": "2026-10-28T03:51:33Z",
            "event": "unit-end",
            "session_id": "d80adb85-e746-4090-93f3-63da9360670e",
            "run_id": "2026-10-27-1-ops-fixes-0-1"
          },
          "task_titles": {
            "BF-MVOOB8PGIOLP": "Contain all owned groups in the Ops menu onTty fixture teardown"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 9,
          "id": "t-mvob8moj54ip",
          "tasks": [
            "T-MVOB8MOJ54IP"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVOB8MOJ54IP"
            ],
            "routed": [],
            "found": [
              "tests/helpers/help-pty.py spends one 25 s start-relative deadline across every key step (line 20), the shared-budget shape T-MVOB8MOJ54IP fixed in backlog-view-pty.py; not observed failing; minted as T-MVRLS1M9YVW2"
            ],
            "minted": [
              "T-MVRLS1M9YVW2"
            ],
            "lesson": "fzf-slow-transform-leaves-raw-mode",
            "unit": 9,
            "pr": 834,
            "merge_sha": "0f7e1a71879a5708ac8aed2bfdc8eab6087aa571",
            "ci_attempts": 5,
            "usage": {
              "input": 200,
              "cache_creation": 230727,
              "cache_read": 17493311,
              "output": 86319,
              "cache_creation_5m": 0,
              "cache_creation_1h": 230727,
              "first_request": {
                "input": 2,
                "cache_creation": 20586,
                "cache_read": 12875,
                "output": 447,
                "cache_creation_5m": 0,
                "cache_creation_1h": 20586
              }
            },
            "cost_usd": 7.071658,
            "throttled": 0,
            "ts": "2026-10-28T04:44:01Z",
            "event": "unit-end",
            "session_id": "062a83de-d3a5-49f4-98c8-eb1842dc3e77",
            "run_id": "2026-10-27-1-ops-fixes-0-1"
          },
          "task_titles": {
            "T-MVOB8MOJ54IP": "Reproduce and fix cumulative BACKLOG PTY deadline exhaustion"
          },
          "task_depends": {},
          "task_depend_states": {}
        }
      ],
      "pending": [],
      "live": [],
      "starting": [],
      "freezes": [],
      "holds": [
        {
          "id": "bb90a070-63af-459f-8136-81b07240fb98",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-28T06:12:46.864Z",
          "event": "held",
          "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false,
      "state": "done",
      "waits_on": [
        {
          "kind": "hold",
          "reason": "stopping",
          "held_id": "bb90a070-63af-459f-8136-81b07240fb98"
        }
      ],
      "engine": {
        "provider": "claude",
        "model": "claude-opus-5-5[1m]",
        "reason": "default: models.prefer is null, so Claude (the program brief); Claude 7d window at 12% and 5h at 8% on 2026-10-27"
      }
    },
    {
      "stage": "test-guards",
      "lane": 0,
      "plan": "batches/p14-test-guards/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p14-test-guards",
        "title": "Test-reliability guards R5, R3, R1, R2, R4",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p14-test-guards/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p14-test-guards-unit-{unit}",
          "branch": "fix/p14-test-guards-unit-{unit}"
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
          "provider": "claude",
          "model": "claude-opus-5-5[1m]",
          "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
        },
        "units": [
          {
            "id": "t-mvnf9majrl1d",
            "title": "One tri-state process probe for tests and a rule against raw pgrep (R5)",
            "scope": {
              "tasks": [
                "T-MVNF9MAJRL1D"
              ],
              "pool": null,
              "paths": [
                "tests/**",
                "docs/research/test-reliability.md",
                "backlog/t-mvnf9majrl1d.md"
              ]
            },
            "acceptance": [
              "Every acceptance criterion of T-MVNF9MAJRL1D holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVNF9MAJRL1D is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
            ],
            "checks": [
              "test -f tests/helpers/probe.mjs && grep -rq 'an unreadable process list is unknown, not dead' tests && node --test tests/static-safety.test.mjs",
              "node --test --test-name-pattern='mint not landed:' tests/ops-ui.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvnf9m2sdeni",
            "title": "Own and reap every process a test starts before its folder is removed (R3)",
            "scope": {
              "tasks": [
                "T-MVNF9M2SDENI"
              ],
              "pool": null,
              "paths": [
                "tests/**",
                "docs/research/test-reliability.md",
                "backlog/t-mvnf9m2sdeni.md"
              ]
            },
            "acceptance": [
              "Every acceptance criterion of T-MVNF9M2SDENI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVNF9M2SDENI is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands.",
              "After T-MVNF9MAJRL1D in this lane (the probe helper it may use)."
            ],
            "checks": [
              "grep -rq 'a spawning test reaps its groups before rmSync' tests && node --test tests/static-safety.test.mjs",
              "test -f tests/helpers/owned-processes.mjs && node --test tests/ops-ui.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvnf9ln4dl0q",
            "title": "Guard that every test child environment is built by a helper, not inherited (R1)",
            "scope": {
              "tasks": [
                "T-MVNF9LN4DL0Q"
              ],
              "pool": null,
              "paths": [
                "tests/**",
                "docs/research/test-reliability.md",
                "backlog/t-mvnf9ln4dl0q.md"
              ]
            },
            "acceptance": [
              "Every acceptance criterion of T-MVNF9LN4DL0Q holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVNF9LN4DL0Q is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
            ],
            "checks": [
              "test -f tests/env-isolation.test.mjs && node --test tests/env-isolation.test.mjs",
              "ORBIT_MAIN=\"$PWD\" ORBIT_BASE=main node --test --test-name-pattern='stranded tasks: every task file' tests/ops-ui.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvnf9miccbnd",
            "title": "Guard that fixture git repositories are hermetic: maintenance off, no hardlinked clones (R2)",
            "scope": {
              "tasks": [
                "T-MVNF9MICCBND"
              ],
              "pool": null,
              "paths": [
                "tests/**",
                "docs/research/test-reliability.md",
                "backlog/t-mvnf9miccbnd.md"
              ]
            },
            "acceptance": [
              "Every acceptance criterion of T-MVNF9MICCBND holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVNF9MICCBND is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
            ],
            "checks": [
              "grep -rq 'fixture git is hermetic' tests && node --test tests/static-safety.test.mjs",
              "node --test --test-name-pattern='view writes nothing' tests/ops-backlog.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvnf9luwjebu",
            "title": "Guard that no test coordinates by the wall clock (R4)",
            "scope": {
              "tasks": [
                "T-MVNF9LUWJEBU"
              ],
              "pool": null,
              "paths": [
                "tests/**",
                "docs/research/test-reliability.md",
                "backlog/t-mvnf9luwjebu.md"
              ]
            },
            "acceptance": [
              "Every acceptance criterion of T-MVNF9LUWJEBU holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVNF9LUWJEBU is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
            ],
            "checks": [
              "test -f tests/no-clock-coordination.test.mjs && node --test tests/no-clock-coordination.test.mjs",
              "node --test tests/no-clock-coordination.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "t-mvnf9majrl1d",
          "tasks": [
            "T-MVNF9MAJRL1D"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVNF9MAJRL1D"
            ],
            "routed": [],
            "found": [
              "Raw ps probes in tests read a failed or empty reading as a state without LC_ALL=C (program-dry-launch stub state, acceptance-evidence /bin/ps reaping checks, refresh-check-timeout, acceptance-timeout, ops-tokens, ops-ui psRows, dispatch-headless): give tests/helpers/probe.mjs a ps reading and extend the R5 rule to raw ps.",
              "R5's existsSync-then-parse half has no static rule yet: a test may still parse a file another process writes before it is whole."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 1,
            "pr": 836,
            "merge_sha": "34ef24e21d6c97295939513e76de96a1e35deeed",
            "ci_attempts": 2,
            "usage": {
              "input": 214,
              "cache_creation": 232226,
              "cache_read": 18651134,
              "output": 82873,
              "cache_creation_5m": 0,
              "cache_creation_1h": 232226,
              "first_request": {
                "input": 2,
                "cache_creation": 22149,
                "cache_read": 12875,
                "output": 445,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22149
              }
            },
            "cost_usd": 7.246351,
            "throttled": 0,
            "ts": "2026-10-28T06:08:28Z",
            "event": "unit-end",
            "session_id": "410545b9-a69a-40bf-82c3-10acb34b9974",
            "run_id": "2026-10-27-1-test-guards-0-1"
          },
          "task_titles": {
            "T-MVNF9MAJRL1D": "One tri-state process probe for tests and a rule against raw pgrep (R5)"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 2,
          "id": "t-mvnf9m2sdeni",
          "tasks": [
            "T-MVNF9M2SDENI"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "T-MVNF9M2SDENI": "Own and reap every process a test starts before its folder is removed (R3)"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 3,
          "id": "t-mvnf9ln4dl0q",
          "tasks": [
            "T-MVNF9LN4DL0Q"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "T-MVNF9LN4DL0Q": "Guard that every test child environment is built by a helper, not inherited (R1)"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 4,
          "id": "t-mvnf9miccbnd",
          "tasks": [
            "T-MVNF9MICCBND"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "T-MVNF9MICCBND": "Guard that fixture git repositories are hermetic: maintenance off, no hardlinked clones (R2)"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 5,
          "id": "t-mvnf9luwjebu",
          "tasks": [
            "T-MVNF9LUWJEBU"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "T-MVNF9LUWJEBU": "Guard that no test coordinates by the wall clock (R4)"
          },
          "task_depends": {},
          "task_depend_states": {}
        }
      ],
      "first_unit": 2,
      "pending": [],
      "live": [],
      "starting": [],
      "freezes": [],
      "holds": [
        {
          "id": "bb90a070-63af-459f-8136-81b07240fb98",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-28T06:12:46.864Z",
          "event": "held",
          "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false,
      "state": "held",
      "waits_on": [
        {
          "kind": "hold",
          "reason": "stopping",
          "held_id": "bb90a070-63af-459f-8136-81b07240fb98"
        }
      ],
      "engine": {
        "provider": "claude",
        "model": "claude-opus-5-5[1m]",
        "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
      }
    },
    {
      "stage": "test-guards",
      "lane": 1,
      "plan": "batches/p14-research-audit/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p14-research-audit",
        "title": "The design-map test-validity audit, then the Jev reranker arm",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p14-research-audit/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p14-research-audit-unit-{unit}",
          "branch": "fix/p14-research-audit-unit-{unit}"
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
          "provider": "claude",
          "model": "claude-opus-5-5[1m]",
          "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
        },
        "units": [
          {
            "id": "rs-mvngqrvxfxtj",
            "title": "Audit the validity of the earlier design-map tests, find any further flaws, and register a real-world re-test in a product repository with required consultation and improved retrieval",
            "scope": {
              "tasks": [
                "RS-MVNGQRVXFXTJ"
              ],
              "pool": null,
              "paths": [
                "docs/research/design-map-test-validity.md",
                "docs/research/design-map-test-validity/**",
                "docs/README.md",
                "backlog/rs-mvngqrvxfxtj.md"
              ]
            },
            "acceptance": [
              "Every acceptance criterion of RS-MVNGQRVXFXTJ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "RS-MVNGQRVXFXTJ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
            ],
            "checks": [
              "f=docs/research/design-map-test-validity.md; test -f $f && for s in 'Tests reviewed' 'Known issues' 'Further issues found' 'What the evidence supports' 'Decisions resting on it' 'Re-test design'; do grep -q \"^## $s\" $f || exit 1; done",
              "f=docs/research/design-map-test-validity.md; for w in confirmed refuted 'cannot-verify' design-map-measurement.md design-map-rfc-value.md project-knowledge-value.md design-map-pilot.md; do grep -qi -- \"$w\" $f || exit 1; done",
              "f=docs/research/design-map-test-validity.md; for w in leakage bias judge exposure power drift; do grep -qi \"$w\" $f || exit 1; done",
              "f=docs/research/design-map-test-validity.md; for w in EN-MV8S57WOV4AV RS-MV7VMKP250RA RS-MV8S57I9WI22 'decision rule' hypothesis headroom; do grep -qi -- \"$w\" $f || exit 1; done",
              "test \"$(grep -l 'RS-MVNGQRVXFXTJ' backlog/*.md | grep -v rs-mvngqrvxfxtj.md | wc -l)\" -ge 1",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvqbnlwo24t9",
            "title": "Measure Jev 1.14 through OpenRouter as a reranker arm over the design map's frozen fused top-50 candidates",
            "scope": {
              "tasks": [
                "T-MVQBNLWO24T9"
              ],
              "pool": null,
              "paths": [
                "docs/research/design-map-jev-rerank.md",
                "docs/research/design-map-jev-rerank/**",
                "docs/research/design-map-dev/**",
                "docs/README.md",
                "backlog/t-mvqbnlwo24t9.md"
              ]
            },
            "acceptance": [
              "Implemented end: every acceptance criterion of T-MVQBNLWO24T9 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs.",
              "T-MVQBNLWO24T9 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands.",
              "The OpenRouter key is read from one named environment variable. If it is absent, the unit ends routed ops with `access:` and lands no report as a result. When it runs, the question set and decision rule are committed before the first request, and the committed replay and metric files recompute every figure in the report without network (`node docs/research/design-map-dev/compare-rerank-inputs.mjs` or its sibling, named in the pull request body with its output), as the task's \"Tests that prove it\" says."
            ],
            "checks": [
              "f=docs/research/design-map-jev-rerank.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q '0.02 MRR' $f && grep -q 'recall@50' $f",
              "f=docs/research/design-map-jev-rerank.md; grep -q 'typesafe/jev-1.14' $f && grep -qi 'held-out' $f",
              "grep -q 'design-map-jev-rerank.md' docs/README.md && node --test tests/scan.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "rs-mvngqrvxfxtj",
          "tasks": [
            "RS-MVNGQRVXFXTJ"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 1,
            "pr": 837,
            "merge_sha": "0084f4fb874cca5fb629b63739b1b410595d7ed7",
            "closed": [
              "RS-MVNGQRVXFXTJ"
            ],
            "routed": [],
            "minted": [
              "RS-MVROX0IJ1PPB",
              "RS-MVROX0P4GQBJ",
              "DO-MVROX0LWXJYT"
            ],
            "found": [
              "docs/research/project-knowledge-value.md says lexical retrieval missed the source \"three times in four\"; its own record is 26 of 40, 65 percent.",
              "docs/research/design-map-pilot.md says each rejected pair's reason is in eval-manifest.json; the committed manifest has no reason field.",
              "design-map-build-batch4.md's ten-query spot check has no committed query or result file."
            ],
            "ci_attempts": 1,
            "lesson": "Isolated worktree shell (queued to the memory inbox, Procedural); unit-end recorded by the program session after the operator-approved merge of #837, since the agent obeyed STOP before merge",
            "ts": "2026-10-28T06:17:31Z",
            "event": "unit-end",
            "session_id": "abc5bed4-7724-43fe-a4df-0b0f58912436",
            "run_id": "2026-10-27-1-test-guards-1-1"
          },
          "task_titles": {
            "RS-MVNGQRVXFXTJ": "Audit the validity of the earlier design-map tests, find any further flaws, and register a real-world re-test in a product repository with required consultation and improved retrieval"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 2,
          "id": "t-mvqbnlwo24t9",
          "tasks": [
            "T-MVQBNLWO24T9"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "T-MVQBNLWO24T9": "Measure Jev 1.14 through OpenRouter as a reranker arm over the design map's frozen fused top-50 candidates"
          },
          "task_depends": {},
          "task_depend_states": {}
        }
      ],
      "first_unit": 2,
      "pending": [],
      "live": [],
      "starting": [],
      "freezes": [],
      "holds": [
        {
          "id": "bb90a070-63af-459f-8136-81b07240fb98",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-28T06:12:46.864Z",
          "event": "held",
          "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false,
      "state": "held",
      "waits_on": [
        {
          "kind": "hold",
          "reason": "stopping",
          "held_id": "bb90a070-63af-459f-8136-81b07240fb98"
        }
      ],
      "engine": {
        "provider": "claude",
        "model": "claude-opus-5-5[1m]",
        "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
      }
    },
    {
      "stage": "features",
      "lane": 0,
      "plan": "batches/p14-features/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p14-features",
        "title": "Features: chained programs, then the native Mirror adapter, dispatch and BATCH workers",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p14-features/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p14-features-unit-{unit}",
          "branch": "fix/p14-features-unit-{unit}"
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
          "provider": "claude",
          "model": "claude-opus-5-5[1m]",
          "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
        },
        "units": [
          {
            "id": "nf-mv5xynr84hin",
            "title": "Chain programs durably: start the next program when this one ends, under the same grant and caps",
            "scope": {
              "tasks": [
                "NF-MV5XYNR84HIN"
              ],
              "pool": null,
              "paths": [
                "chain/program.mjs",
                "chain/program-runtime.mjs",
                "chain/program-model.mjs",
                "chain/program-events.mjs",
                "chain/program-check.mjs",
                "chain/program-boundary.mjs",
                "chain/program-state.mjs",
                "chain/briefs/**",
                "ops/program_watch.mjs",
                "lib/operator-help.mjs",
                "tests/program.test.mjs",
                "tests/program-boundary.test.mjs",
                "tests/ops-program-watch.test.mjs",
                "tests/program-spec.test.mjs",
                "tests/operator-docs.test.mjs",
                "docs/PROGRAM.md",
                "docs/OPS-MENU.md",
                "docs/research/program-intake-policy.md",
                "backlog/nf-mv5xynr84hin.md"
              ]
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV5XYNR84HIN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV5XYNR84HIN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands.",
              "batches/PROGRAM-GRANT.md is unchanged; the operator decision of 2026-10-25 in the task is the design. No session or brief resumes a STOP-suspended queue. The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
            ],
            "checks": [
              "grep -q 'program chain: queues, then inits the next program when this one ends' tests/program.test.mjs && grep -q 'program chain --tick is idempotent' tests/program.test.mjs && node --test tests/program.test.mjs",
              "grep -q 'program chain: STOP suspends the queue on terminal and on tick' tests/program.test.mjs && node --test tests/program.test.mjs",
              "grep -q 'program chain: a STOP scoped to program lets the queue continue' tests/program.test.mjs && node --test tests/program.test.mjs",
              "grep -q 'program chain: a suspended queue carries a recommendation and only the operator resumes it' tests/program.test.mjs && grep -q 'program watch: a suspended queue shows its recommendation and the resume command' tests/ops-program-watch.test.mjs && ! grep -rq 'queue resume' chain/briefs/ && node --test tests/program.test.mjs tests/ops-program-watch.test.mjs",
              "grep -q 'program queue resume clears a STOP suspension and starts the head' tests/program.test.mjs && node --test tests/program.test.mjs",
              "grep -q 'program chain' docs/PROGRAM.md && grep -q 'queue resume' docs/PROGRAM.md && grep -q 'queue resume' docs/OPS-MENU.md && grep -q 'per-project kill switch: no new work starts' batches/PROGRAM-GRANT.md && grep -q 'STOP and these caps remain binding under every grant' batches/PROGRAM-GRANT.md && node --test tests/program-spec.test.mjs tests/operator-docs.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mvoj06m8fwhs",
            "title": "Add a native Mirror process and session adapter for hosted Beam",
            "scope": {
              "tasks": [
                "NF-MVOJ06M8FWHS"
              ],
              "pool": null,
              "paths": [
                "chain/harnesses.mjs",
                "chain/transports/**",
                "chain/launch-agent.sh",
                "tests/mirror-adapter.test.mjs",
                "tests/harnesses.test.mjs",
                "tests/dispatch-headless.test.mjs",
                "tests/operator-docs.test.mjs",
                "tests/operator-help.test.mjs",
                "tests/helpers/ops-fixture.mjs",
                "docs/PROVIDERS.md",
                "lib/operator-help.mjs",
                "backlog/nf-mvoj06m8fwhs.md"
              ]
            },
            "acceptance": [
              "Implemented end: every acceptance criterion of NF-MVOJ06M8FWHS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs.",
              "NF-MVOJ06M8FWHS is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands.",
              "The native Mirror CLI is qualified from its official sources before flags are chosen; if a required native interface is unavailable, the unit ends routed with the specific constraint and no Codex-shaped flags are invented. No CLI is installed into the operator's environment. The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
            ],
            "checks": [
              "node --test tests/mirror-adapter.test.mjs",
              "grep -qF 'Mirror native adapter' docs/PROVIDERS.md && node --test tests/mirror-adapter.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mvoj0anqa7fo",
            "title": "Dispatch backlog tasks to Mirror with native session resume and accounting",
            "scope": {
              "tasks": [
                "EN-MVOJ0ANQA7FO"
              ],
              "pool": null,
              "paths": [
                "chain/**",
                "ops/agents.zsh",
                "ops/backlog.zsh",
                "ops/stranded_resume.mjs",
                "ops/task_actuals.mjs",
                "ops/dispatch_headless.mjs",
                "tests/mirror-dispatch.test.mjs",
                "tests/ops-tooling.test.mjs",
                "tests/ops-tooling-agent-holds.test.mjs",
                "tests/ops-backlog.test.mjs",
                "tests/backlog-cli.test.mjs",
                "tests/dispatch-headless.test.mjs",
                "tests/helpers/ops-fixture.mjs",
                "tests/operator-docs.test.mjs",
                "tests/operator-help.test.mjs",
                "docs/OPS-MENU.md",
                "docs/PROVIDERS.md",
                "lib/operator-help.mjs",
                "backlog/en-mvoj0anqa7fo.md"
              ]
            },
            "acceptance": [
              "Implemented end: every acceptance criterion of EN-MVOJ0ANQA7FO holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs.",
              "EN-MVOJ0ANQA7FO is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands.",
              "After NF-MVOJ06M8FWHS in this lane (the adapter it uses). If that unit ended routed, this task has an unfinished dependency and is dropped at refresh (chain/briefs/AGENT.md); the program re-plans it. The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
            ],
            "checks": [
              "node --test tests/mirror-dispatch.test.mjs",
              "node --test tests/mirror-dispatch.test.mjs tests/ops-tooling.test.mjs tests/ops-tooling-agent-holds.test.mjs tests/ops-backlog.test.mjs tests/backlog-cli.test.mjs",
              "grep -qF 'Beam (Mirror)' docs/OPS-MENU.md && node --test tests/mirror-dispatch.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mvoj0athsdvy",
            "title": "Run BATCH workers through the native Mirror adapter",
            "scope": {
              "tasks": [
                "EN-MVOJ0ATHSDVY"
              ],
              "pool": null,
              "paths": [
                "chain/**",
                "ops/dispatch_headless.mjs",
                "tests/mirror-workers.test.mjs",
                "tests/plan-check.test.mjs",
                "tests/harnesses.test.mjs",
                "tests/run.test.mjs",
                "tests/dispatch-headless.test.mjs",
                "tests/helpers/ops-fixture.mjs",
                "tests/operator-docs.test.mjs",
                "tests/operator-help.test.mjs",
                "docs/BATCH.md",
                "docs/PROVIDERS.md",
                "lib/operator-help.mjs",
                "backlog/en-mvoj0athsdvy.md"
              ]
            },
            "acceptance": [
              "Implemented end: every acceptance criterion of EN-MVOJ0ATHSDVY holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs.",
              "EN-MVOJ0ATHSDVY is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands.",
              "After EN-MVOJ0ANQA7FO in this lane. If either predecessor ended routed, this task is dropped at refresh and the program re-plans it. The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
            ],
            "checks": [
              "node --test tests/mirror-workers.test.mjs",
              "node --test tests/mirror-workers.test.mjs tests/plan-check.test.mjs tests/harnesses.test.mjs tests/run.test.mjs tests/dispatch-headless.test.mjs",
              "grep -qF 'Mirror workers' docs/BATCH.md && node --test tests/mirror-workers.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "nf-mv5xynr84hin",
          "tasks": [
            "NF-MV5XYNR84HIN"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "NF-MV5XYNR84HIN": "Chain programs durably: start the next program when this one ends, under the same grant and caps"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 2,
          "id": "nf-mvoj06m8fwhs",
          "tasks": [
            "NF-MVOJ06M8FWHS"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "NF-MVOJ06M8FWHS": "Add a native Mirror process and session adapter for hosted Beam"
          },
          "task_depends": {
            "NF-MVOJ06M8FWHS": [
              "EN-MVHPYZ2OF657"
            ]
          },
          "task_depend_states": {
            "EN-MVHPYZ2OF657": "DONE"
          }
        },
        {
          "unit": 3,
          "id": "en-mvoj0anqa7fo",
          "tasks": [
            "EN-MVOJ0ANQA7FO"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MVOJ0ANQA7FO": "Dispatch backlog tasks to Mirror with native session resume and accounting"
          },
          "task_depends": {
            "EN-MVOJ0ANQA7FO": [
              "NF-MVOJ06M8FWHS",
              "EN-MV3G8PS98Q9W",
              "CH-MVNHYCNRJOTS"
            ]
          },
          "task_depend_states": {
            "NF-MVOJ06M8FWHS": "TODO",
            "EN-MV3G8PS98Q9W": "DONE",
            "CH-MVNHYCNRJOTS": "DONE"
          }
        },
        {
          "unit": 4,
          "id": "en-mvoj0athsdvy",
          "tasks": [
            "EN-MVOJ0ATHSDVY"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MVOJ0ATHSDVY": "Run BATCH workers through the native Mirror adapter"
          },
          "task_depends": {
            "EN-MVOJ0ATHSDVY": [
              "NF-MVOJ06M8FWHS",
              "EN-MVOJ0ANQA7FO",
              "NF-MV8S57RUSFLF"
            ]
          },
          "task_depend_states": {
            "NF-MVOJ06M8FWHS": "TODO",
            "EN-MVOJ0ANQA7FO": "TODO",
            "NF-MV8S57RUSFLF": "DONE"
          }
        }
      ],
      "first_unit": 1,
      "pending": [],
      "live": [],
      "starting": [],
      "freezes": [],
      "holds": [
        {
          "id": "bb90a070-63af-459f-8136-81b07240fb98",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-28T06:12:46.864Z",
          "event": "held",
          "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false,
      "state": "held",
      "waits_on": [
        {
          "kind": "hold",
          "reason": "stopping",
          "held_id": "bb90a070-63af-459f-8136-81b07240fb98"
        }
      ],
      "engine": {
        "provider": "claude",
        "model": "claude-opus-5-5[1m]",
        "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
      }
    },
    {
      "stage": "features",
      "lane": 1,
      "plan": "batches/p14-design-map/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p14-design-map",
        "title": "The design map: the subprocess-ownership and query-log bug fixes, then the entries file",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p14-design-map/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p14-design-map-unit-{unit}",
          "branch": "fix/p14-design-map-unit-{unit}"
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
          "provider": "claude",
          "model": "claude-opus-5-5[1m]",
          "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
        },
        "units": [
          {
            "id": "bf-mvprl0imccqm",
            "title": "Verify design-map subprocess ownership before completion cleanup",
            "scope": {
              "tasks": [
                "BF-MVPRL0IMCCQM"
              ],
              "pool": null,
              "paths": [
                "ops/design_map_distill.mjs",
                "ops/design_map_resident.mjs",
                "tests/design-map-dev.test.mjs",
                "tests/design-map.test.mjs",
                "tests/design-map-mcp.test.mjs",
                "backlog/bf-mvprl0imccqm.md"
              ]
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVPRL0IMCCQM holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVPRL0IMCCQM is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands.",
              "The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
            ],
            "checks": [
              "node --test tests/design-map-dev.test.mjs tests/design-map.test.mjs",
              "node --test tests/design-map-dev.test.mjs tests/design-map.test.mjs tests/design-map-mcp.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvob2khyx0de",
            "title": "Protect remaining generated map outputs from query-log targets",
            "scope": {
              "tasks": [
                "T-MVOB2KHYX0DE"
              ],
              "pool": null,
              "paths": [
                "ops/design_map_merge.mjs",
                "ops/design_map_assemble.mjs",
                "ops/design_map_lint.mjs",
                "ops/design_map_refresh.mjs",
                "tests/design-map-mcp.test.mjs",
                "docs/DESIGN-MAP.md",
                "backlog/t-mvob2khyx0de.md"
              ]
            },
            "acceptance": [
              "Every acceptance criterion of T-MVOB2KHYX0DE holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVOB2KHYX0DE is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands.",
              "The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
            ],
            "checks": [
              "grep -q 'query log protects remaining generated outputs' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvp7hqfgbq6a",
            "title": "Skip the YAML parse on record-validated reads with a build-time entries file",
            "scope": {
              "tasks": [
                "T-MVP7HQFGBQ6A"
              ],
              "pool": null,
              "paths": [
                "ops/design_map.mjs",
                "ops/design_map_mcp.mjs",
                "ops/design_map_maps.mjs",
                "ops/design_map_assemble.mjs",
                "ops/design_map_lint.mjs",
                "ops/design_map_merge.mjs",
                "ops/design_map_refresh.mjs",
                "ops/design_map_repair.mjs",
                "ops/design_map_setup.mjs",
                "lib/design-map-brief.mjs",
                "tests/design-map.test.mjs",
                "tests/design-map-mcp.test.mjs",
                "tests/helpers/count-readmap-hook.mjs",
                "tests/helpers/dispatch-brief-benchmark.mjs",
                "tests/helpers/project-map-benchmark.mjs",
                "docs/DESIGN-MAP.md",
                "docs/research/dispatch-brief-latency.md",
                "backlog/t-mvp7hqfgbq6a.md"
              ]
            },
            "acceptance": [
              "Every acceptance criterion of T-MVP7HQFGBQ6A holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVP7HQFGBQ6A is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands.",
              "After T-MVOB2KHYX0DE in this lane (the design-map modules it reads). tests/helpers/ops-fixture.mjs belongs to lane 0 of this stage: this unit uses it and does not change it. The guard files of stage test-guards (tests/static-safety.test.mjs, tests/env-isolation.test.mjs, tests/no-clock-coordination.test.mjs, tests/helpers/probe.mjs, tests/helpers/owned-processes.mjs) belong to neither lane of this stage: a change there (an allow-list entry with its reason) is expected to be logged as outside the lane's surfaces, and a pull request that finds origin/main changed one of them merges origin/main before it lands."
            ],
            "checks": [
              "grep -q 'entries file:' tests/design-map.test.mjs && node --test --test-name-pattern='entries file:' tests/design-map.test.mjs",
              "grep -q 'entries file:' tests/design-map-mcp.test.mjs && node --test --test-name-pattern='entries file:' tests/design-map-mcp.test.mjs",
              "grep -q 'T-MVP7HQFGBQ6A' docs/DESIGN-MAP.md && grep -q 'T-MVP7HQFGBQ6A' docs/research/dispatch-brief-latency.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "bf-mvprl0imccqm",
          "tasks": [
            "BF-MVPRL0IMCCQM"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MVPRL0IMCCQM": "Verify design-map subprocess ownership before completion cleanup"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 2,
          "id": "t-mvob2khyx0de",
          "tasks": [
            "T-MVOB2KHYX0DE"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "T-MVOB2KHYX0DE": "Protect remaining generated map outputs from query-log targets"
          },
          "task_depends": {},
          "task_depend_states": {}
        },
        {
          "unit": 3,
          "id": "t-mvp7hqfgbq6a",
          "tasks": [
            "T-MVP7HQFGBQ6A"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "T-MVP7HQFGBQ6A": "Skip the YAML parse on record-validated reads with a build-time entries file"
          },
          "task_depends": {
            "T-MVP7HQFGBQ6A": [
              "T-MVP6HLRJ45LB"
            ]
          },
          "task_depend_states": {
            "T-MVP6HLRJ45LB": "DONE"
          }
        }
      ],
      "first_unit": 1,
      "pending": [],
      "live": [],
      "starting": [],
      "freezes": [],
      "holds": [
        {
          "id": "bb90a070-63af-459f-8136-81b07240fb98",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-28T06:12:46.864Z",
          "event": "held",
          "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false,
      "state": "held",
      "waits_on": [
        {
          "kind": "hold",
          "reason": "stopping",
          "held_id": "bb90a070-63af-459f-8136-81b07240fb98"
        }
      ],
      "engine": {
        "provider": "claude",
        "model": "claude-opus-5-5[1m]",
        "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
      }
    },
    {
      "stage": "research",
      "lane": 0,
      "plan": "batches/p14-research-short-queries/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p14-research-short-queries",
        "title": "Short task-derived queries on the frozen brief-retrieval sample",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p14-research-short-queries/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p14-research-short-queries-unit-{unit}",
          "branch": "fix/p14-research-short-queries-unit-{unit}"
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
          "provider": "claude",
          "model": "claude-opus-5-5[1m]",
          "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
        },
        "units": [
          {
            "id": "rs-mvqiicevfrr7",
            "title": "Measure short task-derived queries for dispatch-time retrieval on the frozen brief-retrieval sample",
            "scope": {
              "tasks": [
                "RS-MVQIICEVFRR7"
              ],
              "pool": null,
              "paths": [
                "docs/research/design-map-brief-retrieval.md",
                "docs/research/design-map-brief-retrieval/**",
                "tests/design-map-brief-retrieval.test.mjs",
                "backlog/rs-mvqiicevfrr7.md"
              ]
            },
            "acceptance": [
              "Every acceptance criterion of RS-MVQIICEVFRR7 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "RS-MVQIICEVFRR7 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands."
            ],
            "checks": [
              "grep -q '^## Short queries' docs/research/design-map-brief-retrieval.md && node --test tests/design-map-brief-retrieval.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "rs-mvqiicevfrr7",
          "tasks": [
            "RS-MVQIICEVFRR7"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "RS-MVQIICEVFRR7": "Measure short task-derived queries for dispatch-time retrieval on the frozen brief-retrieval sample"
          },
          "task_depends": {},
          "task_depend_states": {}
        }
      ],
      "first_unit": 1,
      "pending": [],
      "live": [],
      "starting": [],
      "freezes": [],
      "holds": [
        {
          "id": "bb90a070-63af-459f-8136-81b07240fb98",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-28T06:12:46.864Z",
          "event": "held",
          "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false,
      "state": "held",
      "waits_on": [
        {
          "kind": "hold",
          "reason": "stopping",
          "held_id": "bb90a070-63af-459f-8136-81b07240fb98"
        }
      ],
      "engine": {
        "provider": "claude",
        "model": "claude-opus-5-5[1m]",
        "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
      }
    },
    {
      "stage": "research",
      "lane": 1,
      "plan": "batches/p14-research-jev-gate/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p14-research-jev-gate",
        "title": "The Jev injection gate on the brief-time retrieval sample",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p14-research-jev-gate/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p14-research-jev-gate-unit-{unit}",
          "branch": "fix/p14-research-jev-gate-unit-{unit}"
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
          "provider": "claude",
          "model": "claude-opus-5-5[1m]",
          "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
        },
        "units": [
          {
            "id": "t-mvqbnm05yqek",
            "title": "Measure a Jev yes/no injection gate on the brief-time retrieval sample before any injection trial",
            "scope": {
              "tasks": [
                "T-MVQBNM05YQEK"
              ],
              "pool": null,
              "paths": [
                "docs/research/design-map-brief-gate.md",
                "docs/research/design-map-brief-gate/**",
                "docs/research/design-map-jev-rerank/**",
                "docs/research/design-map-dev/**",
                "docs/README.md",
                "backlog/t-mvqbnm05yqek.md"
              ]
            },
            "acceptance": [
              "Implemented end: every acceptance criterion of T-MVQBNM05YQEK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). Routed end, where this unit's acceptance below allows it: the route's detail names the constraint and its evidence, no unmet criterion is marked done, and the checks below are not claimed. No local full suite runs.",
              "T-MVQBNM05YQEK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "If the change is to the chain engine, the backlog CLI, a brief, the Ops shell layer or an Ops view, the pull request's first paragraph says it acts after the next `orbit update`.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The unit's `scope.paths` name the files it is expected to change, for the queued-pull-request handover of chain/briefs/AGENT.md section 3. The run gate compares the predecessor's queued diff with this unit's declared paths only: a file this unit changes outside its paths is allowed, but the gate cannot see it, so if origin/main has changed that file since the unit started, the unit merges origin/main before its pull request lands.",
              "T-MVQBNLWO24T9 landed in stage test-guards (lane 1). If that unit ended routed, this task has an unfinished dependency and is dropped at refresh; the program re-plans it. The OpenRouter key is read from one named environment variable; if it is absent, the unit ends routed ops with `access:` whatever the predecessor's outcome, and lands no report as a result. When it runs, the gate's question text and its sha256, the development/held-out split by seed and the decision rule are committed before the first request; the committed replay and metric files recompute every figure in the report without network, the threshold is chosen on the development half and reported on the other, and the pull request body names the replay command and its output."
            ],
            "checks": [
              "f=docs/research/design-map-brief-gate.md; test -f $f && grep -q '^## Pre-registered' $f && grep -q '^## Results' $f && grep -q 'nine in ten' $f && grep -qi 'p95' $f",
              "f=docs/research/design-map-brief-gate.md; grep -q 'bounded-model-routing.md' $f && grep -q 'program-caching.md' $f && grep -q 'design-map-brief-gate.md' docs/README.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "t-mvqbnm05yqek",
          "tasks": [
            "T-MVQBNM05YQEK"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "T-MVQBNM05YQEK": "Measure a Jev yes/no injection gate on the brief-time retrieval sample before any injection trial"
          },
          "task_depends": {
            "T-MVQBNM05YQEK": [
              "RS-MVNHYCNVVTMR",
              "T-MVQBNLWO24T9"
            ]
          },
          "task_depend_states": {
            "RS-MVNHYCNVVTMR": "DONE",
            "T-MVQBNLWO24T9": "TODO"
          }
        }
      ],
      "first_unit": 1,
      "pending": [],
      "live": [],
      "starting": [],
      "freezes": [],
      "holds": [
        {
          "id": "bb90a070-63af-459f-8136-81b07240fb98",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-28T06:12:46.864Z",
          "event": "held",
          "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false,
      "state": "held",
      "waits_on": [
        {
          "kind": "hold",
          "reason": "stopping",
          "held_id": "bb90a070-63af-459f-8136-81b07240fb98"
        }
      ],
      "engine": {
        "provider": "claude",
        "model": "claude-opus-5-5[1m]",
        "reason": "default: models.prefer is null, so Claude (the program brief); re-plan of 2026-10-28, Claude 7d window at 18% and 5h at 3%, Codex 7d at 54%"
      }
    }
  ],
  "budget": {
    "settled": 260.049479,
    "outstanding": 0,
    "remaining": 939.950521,
    "cost_unknown": true,
    "uncovered_launches": 2,
    "invocations": [
      {
        "kind": "agent",
        "id": "2026-10-27-1-chain-fixes-0-1:ac977a7e-727b-44fc-b596-54b2d646dce8",
        "stage": "chain-fixes",
        "settled": true,
        "cost_usd": 7.083945,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-chain-fixes-0-1:dfe6a124-0b34-40fe-9763-9e09bff19d99",
        "stage": "chain-fixes",
        "settled": true,
        "cost_usd": 5.267267,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-chain-fixes-0-1:8e2a9bff-d712-4c50-a650-2a5d2d7979d5",
        "stage": "chain-fixes",
        "settled": true,
        "cost_usd": 13.995452,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-chain-fixes-0-1:ac55ac8d-3db4-4a0a-b007-6056cd46f5d9",
        "stage": "chain-fixes",
        "settled": true,
        "cost_usd": 8.181754,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-chain-fixes-0-1:44765f9b-8b6a-4a3b-a29c-3c561b935ccd",
        "stage": "chain-fixes",
        "settled": true,
        "cost_usd": 13.23555,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-chain-fixes-0-1:ec0b85f8-d774-4037-b991-babb4d8b597b",
        "stage": "chain-fixes",
        "settled": true,
        "cost_usd": 6.213399,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-chain-fixes-0-1:5d85381f-828f-4efb-8ff5-cbe79386c333",
        "stage": "chain-fixes",
        "settled": true,
        "cost_usd": 6.306595,
        "cost_unknown": false
      },
      {
        "kind": "supervisor",
        "id": "2026-10-27-1-chain-fixes-0-1",
        "stage": "chain-fixes",
        "settled": true,
        "cost_usd": 2.219978,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-affected-loop-0-1:b8d28cd1-e705-4ac8-8f11-f508eb5213d9",
        "stage": "affected-loop",
        "settled": true,
        "cost_usd": 4.337973,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-affected-loop-0-1:03d93a1e-d0de-4a8f-9970-997e1580a943",
        "stage": "affected-loop",
        "settled": true,
        "cost_usd": 7.472941,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-affected-loop-0-1:21f13ccc-6575-451a-ab33-5fc21dd723eb",
        "stage": "affected-loop",
        "settled": true,
        "cost_usd": 3.580519,
        "cost_unknown": false
      },
      {
        "kind": "supervisor",
        "id": "2026-10-27-1-affected-loop-0-1",
        "stage": "affected-loop",
        "settled": true,
        "cost_usd": 0.913892,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-ops-fixes-0-1:a0058b81-3a56-4a04-990a-2d804de2a5dc",
        "stage": "ops-fixes",
        "settled": true,
        "cost_usd": 9.779732,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-ops-fixes-0-1:19cb58c5-d3a1-4f7d-ad57-7e5eecaab57e",
        "stage": "ops-fixes",
        "settled": true,
        "cost_usd": 5.93618,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-ops-fixes-0-1:d80adb85-e746-4090-93f3-63da9360670e",
        "stage": "ops-fixes",
        "settled": true,
        "cost_usd": 30.390866,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-ops-fixes-0-1:062a83de-d3a5-49f4-98c8-eb1842dc3e77",
        "stage": "ops-fixes",
        "settled": true,
        "cost_usd": 7.221039,
        "cost_unknown": false
      },
      {
        "kind": "supervisor",
        "id": "2026-10-27-1-ops-fixes-0-1",
        "stage": "ops-fixes",
        "settled": true,
        "cost_usd": 1.921764,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-test-guards-0-1:410545b9-a69a-40bf-82c3-10acb34b9974",
        "stage": "test-guards",
        "settled": true,
        "cost_usd": 7.627799,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-test-guards-0-1:109b6311-fa9d-4602-b14b-d6c69bcfc50b",
        "stage": "test-guards",
        "settled": true,
        "cost_usd": 50,
        "cost_unknown": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-27-1-test-guards-0-1",
        "stage": "test-guards",
        "settled": true,
        "cost_usd": 0.591822,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-27-1-test-guards-1-1:abc5bed4-7724-43fe-a4df-0b0f58912436",
        "stage": "test-guards",
        "settled": true,
        "cost_usd": 50,
        "cost_unknown": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-27-1-test-guards-1-1",
        "stage": "test-guards",
        "settled": true,
        "cost_usd": 0.455451,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 1,
        "stage": null,
        "settled": true,
        "cost_usd": 1.131285,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 2,
        "stage": null,
        "settled": true,
        "cost_usd": 5.117212,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 3,
        "stage": null,
        "settled": true,
        "cost_usd": 3.5639459999999996,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 4,
        "stage": null,
        "settled": true,
        "cost_usd": 7.503117999999999,
        "cost_unknown": false
      }
    ]
  },
  "forecast": {
    "cost_per_accepted_unit": null,
    "overhead_usd": 1.018194260869565,
    "interval": null,
    "forecast_usd": null,
    "open_units": 14,
    "samples": 22,
    "unknown": 1,
    "breach": false
  },
  "limit": 2,
  "holds": [
    {
      "id": "bb90a070-63af-459f-8136-81b07240fb98",
      "scope": "program",
      "reason": "stopping",
      "effective": "now",
      "detail": "operator requested program stop",
      "ts": "2026-10-28T06:12:46.864Z",
      "event": "held",
      "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
    }
  ],
  "next_wake": null,
  "metrics": {
    "program": {
      "accepted_units": 23,
      "interventions_recorded": 2,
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
      "cost_per_accepted_unit": 11.306499086956523,
      "window": {
        "start": "2026-10-27T12:02:06.840Z",
        "end": "2026-10-28T06:33:43.108Z",
        "hours": 18.52674111111111
      },
      "accepted_units_per_hour": 1.2414487719162937,
      "boundary_usd_per_accepted_unit": 0.7528504782608695,
      "boundary_coverage": {
        "launched": 4,
        "ended": 4,
        "cost_unknown": 0
      },
      "cycle_time": [
        {
          "stage": "chain-fixes",
          "lane": 0,
          "unit": 1,
          "seconds": 3441
        },
        {
          "stage": "chain-fixes",
          "lane": 0,
          "unit": 2,
          "seconds": 2339
        },
        {
          "stage": "chain-fixes",
          "lane": 0,
          "unit": 3,
          "seconds": 3552
        },
        {
          "stage": "chain-fixes",
          "lane": 0,
          "unit": 4,
          "seconds": 2935
        },
        {
          "stage": "chain-fixes",
          "lane": 0,
          "unit": 5,
          "seconds": 2681
        },
        {
          "stage": "chain-fixes",
          "lane": 0,
          "unit": 6,
          "seconds": 2159
        },
        {
          "stage": "chain-fixes",
          "lane": 0,
          "unit": 7,
          "seconds": 2452
        },
        {
          "stage": "chain-fixes",
          "lane": 0,
          "unit": 8,
          "seconds": 2170
        },
        {
          "stage": "affected-loop",
          "lane": 0,
          "unit": 1,
          "seconds": 1646
        },
        {
          "stage": "affected-loop",
          "lane": 0,
          "unit": 2,
          "seconds": 2250
        },
        {
          "stage": "affected-loop",
          "lane": 0,
          "unit": 3,
          "seconds": 1349
        },
        {
          "stage": "affected-loop",
          "lane": 0,
          "unit": 4,
          "seconds": 1523
        },
        {
          "stage": "ops-fixes",
          "lane": 0,
          "unit": 1,
          "seconds": 5161
        },
        {
          "stage": "ops-fixes",
          "lane": 0,
          "unit": 2,
          "seconds": 2175
        },
        {
          "stage": "ops-fixes",
          "lane": 0,
          "unit": 3,
          "seconds": 2551
        },
        {
          "stage": "ops-fixes",
          "lane": 0,
          "unit": 4,
          "seconds": 2019
        },
        {
          "stage": "ops-fixes",
          "lane": 0,
          "unit": 5,
          "seconds": 1309
        },
        {
          "stage": "ops-fixes",
          "lane": 0,
          "unit": 6,
          "seconds": 1893
        },
        {
          "stage": "ops-fixes",
          "lane": 0,
          "unit": 7,
          "seconds": 3061
        },
        {
          "stage": "ops-fixes",
          "lane": 0,
          "unit": 8,
          "seconds": 2174
        },
        {
          "stage": "ops-fixes",
          "lane": 0,
          "unit": 9,
          "seconds": 2272
        },
        {
          "stage": "test-guards",
          "lane": 0,
          "unit": 1,
          "seconds": 2267
        },
        {
          "stage": "test-guards",
          "lane": 1,
          "unit": 1,
          "seconds": 2784
        }
      ],
      "first_pass_share": 0.9130434782608695,
      "retries": 0,
      "skipped_units": 0,
      "surface_mismatches": 0,
      "conflicts": 0,
      "escalations": {},
      "plan_churn": {
        "attempted": 1,
        "landed": 1,
        "failed": 0
      },
      "cache_rate": 0.9908179435079145,
      "usage_coverage": {
        "covered_runs": 4,
        "runs": 5,
        "covered_launches": 15,
        "launches": 17
      }
    },
    "stages": {
      "chain-fixes": {
        "accepted_units": 8,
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
        "cost_per_accepted_unit": 7.812992500000001,
        "window": {
          "start": "2026-10-27T12:02:15.643Z",
          "end": "2026-10-27T18:47:22.634Z",
          "hours": 6.751941944444445
        },
        "accepted_units_per_hour": 1.1848443108404492,
        "boundary_usd_per_accepted_unit": 0.781062125,
        "boundary_coverage": {
          "launched": 2,
          "ended": 2,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "chain-fixes",
            "lane": 0,
            "unit": 1,
            "seconds": 3441
          },
          {
            "stage": "chain-fixes",
            "lane": 0,
            "unit": 2,
            "seconds": 2339
          },
          {
            "stage": "chain-fixes",
            "lane": 0,
            "unit": 3,
            "seconds": 3552
          },
          {
            "stage": "chain-fixes",
            "lane": 0,
            "unit": 4,
            "seconds": 2935
          },
          {
            "stage": "chain-fixes",
            "lane": 0,
            "unit": 5,
            "seconds": 2681
          },
          {
            "stage": "chain-fixes",
            "lane": 0,
            "unit": 6,
            "seconds": 2159
          },
          {
            "stage": "chain-fixes",
            "lane": 0,
            "unit": 7,
            "seconds": 2452
          },
          {
            "stage": "chain-fixes",
            "lane": 0,
            "unit": 8,
            "seconds": 2170
          }
        ],
        "first_pass_share": 0.875,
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
        "cache_rate": 0.9906772878992203,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 7,
          "launches": 7
        }
      },
      "affected-loop": {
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
        "cost_per_accepted_unit": 4.07633125,
        "window": {
          "start": "2026-10-27T19:09:08.376Z",
          "end": "2026-10-27T21:13:14.804Z",
          "hours": 2.068452222222222
        },
        "accepted_units_per_hour": 1.9338130980384152,
        "boundary_usd_per_accepted_unit": 0.8909864999999999,
        "boundary_coverage": {
          "launched": 1,
          "ended": 1,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "affected-loop",
            "lane": 0,
            "unit": 1,
            "seconds": 1646
          },
          {
            "stage": "affected-loop",
            "lane": 0,
            "unit": 2,
            "seconds": 2250
          },
          {
            "stage": "affected-loop",
            "lane": 0,
            "unit": 3,
            "seconds": 1349
          },
          {
            "stage": "affected-loop",
            "lane": 0,
            "unit": 4,
            "seconds": 1523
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
        "cache_rate": 0.986862562353516,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 3,
          "launches": 3
        }
      },
      "ops-fixes": {
        "accepted_units": 9,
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
        "cost_per_accepted_unit": 6.138842333333333,
        "window": {
          "start": "2026-10-27T21:31:23.534Z",
          "end": "2026-10-28T04:52:16.487Z",
          "hours": 7.3480425
        },
        "accepted_units_per_hour": 1.2248159969134638,
        "boundary_usd_per_accepted_unit": 0.8336797777777777,
        "boundary_coverage": {
          "launched": 1,
          "ended": 1,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "ops-fixes",
            "lane": 0,
            "unit": 1,
            "seconds": 5161
          },
          {
            "stage": "ops-fixes",
            "lane": 0,
            "unit": 2,
            "seconds": 2175
          },
          {
            "stage": "ops-fixes",
            "lane": 0,
            "unit": 3,
            "seconds": 2551
          },
          {
            "stage": "ops-fixes",
            "lane": 0,
            "unit": 4,
            "seconds": 2019
          },
          {
            "stage": "ops-fixes",
            "lane": 0,
            "unit": 5,
            "seconds": 1309
          },
          {
            "stage": "ops-fixes",
            "lane": 0,
            "unit": 6,
            "seconds": 1893
          },
          {
            "stage": "ops-fixes",
            "lane": 0,
            "unit": 7,
            "seconds": 3061
          },
          {
            "stage": "ops-fixes",
            "lane": 0,
            "unit": 8,
            "seconds": 2174
          },
          {
            "stage": "ops-fixes",
            "lane": 0,
            "unit": 9,
            "seconds": 2272
          }
        ],
        "first_pass_share": 0.8888888888888888,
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
        "cache_rate": 0.9922623937134757,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 4,
          "launches": 4
        }
      },
      "test-guards": {
        "accepted_units": 2,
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
        "cost_per_accepted_unit": 54.337536,
        "window": {
          "start": "2026-10-28T05:29:01.097Z",
          "end": "2026-10-28T06:38:25.528Z",
          "hours": 1.156786388888889
        },
        "accepted_units_per_hour": 1.7289276734324568,
        "boundary_usd_per_accepted_unit": 0,
        "boundary_coverage": {
          "launched": 0,
          "ended": 0,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "test-guards",
            "lane": 0,
            "unit": 1,
            "seconds": 2267
          },
          {
            "stage": "test-guards",
            "lane": 1,
            "unit": 1,
            "seconds": 2784
          }
        ],
        "first_pass_share": 1,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {},
        "plan_churn": {
          "attempted": 1,
          "landed": 1,
          "failed": 0
        },
        "cache_rate": 0.9883491756213021,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 2,
          "covered_launches": 1,
          "launches": 3
        }
      },
      "features": {
        "accepted_units": 0,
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
        "cost_per_accepted_unit": null,
        "window": {
          "start": null,
          "end": null,
          "hours": null
        },
        "accepted_units_per_hour": null,
        "boundary_usd_per_accepted_unit": null,
        "boundary_coverage": {
          "launched": 0,
          "ended": 0,
          "cost_unknown": 0
        },
        "cycle_time": [],
        "first_pass_share": null,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {},
        "plan_churn": {
          "attempted": 1,
          "landed": 1,
          "failed": 0
        },
        "cache_rate": null,
        "usage_coverage": {
          "covered_runs": 0,
          "runs": 0,
          "covered_launches": 0,
          "launches": 0
        }
      },
      "research": {
        "accepted_units": 0,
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
        "cost_per_accepted_unit": null,
        "window": {
          "start": null,
          "end": null,
          "hours": null
        },
        "accepted_units_per_hour": null,
        "boundary_usd_per_accepted_unit": null,
        "boundary_coverage": {
          "launched": 0,
          "ended": 0,
          "cost_unknown": 0
        },
        "cycle_time": [],
        "first_pass_share": null,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {},
        "plan_churn": {
          "attempted": 1,
          "landed": 1,
          "failed": 0
        },
        "cache_rate": null,
        "usage_coverage": {
          "covered_runs": 0,
          "runs": 0,
          "covered_launches": 0,
          "launches": 0
        }
      }
    }
  },
  "outside_dispatches": [],
  "interventions": [
    {
      "by": "operator",
      "detail": "operator (2026-10-28), after 12 of 37 units in 11 hours: \"Replan it as recommended.\" The recommendation: scope.paths per unit for the queued-PR handover, and a second lane in the unstarted stages where the surfaces allow it; re-plan attempt 5f85c126-f81b-43ed-9b28-9032e0092512.",
      "ts": "2026-10-27T23:11:10.394Z",
      "event": "intervention",
      "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
    },
    {
      "by": "operator",
      "detail": "operator decision (2026-10-28): stop program 2026-10-27-1 now with a clean drain and settle it, re-prioritising; the Jev tasks T-MVQBNLWO24T9 and T-MVQBNM05YQEK move to an outside dispatch on the other machine. program stop at 06:12:46Z; drain complete at 06:33:43Z with 23 of 37 units accepted.",
      "ts": "2026-10-28T06:37:12.643Z",
      "event": "intervention",
      "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
    }
  ],
  "shared": [
    "backlog/**"
  ],
  "stages": [
    {
      "id": "chain-fixes",
      "title": "Chain engine bug fixes: plan-complete at the unit cap, usage limits in queue repairs, dropped units, boundary latency, waiter back-off, unknown config keys, claim read failures, the CLI-version probe",
      "outcome": "Eight bug fixes in the run and program engine land one at a time on Opus 5.5; each closes its task or ends routed with evidence, and each pull request says it acts after the next orbit update."
    },
    {
      "id": "affected-loop",
      "title": "The affected-test loop: four selection gaps (standing grant, operator-docs walk, design-map dev set, task-kind templates)",
      "outcome": "Four selection gaps in ops/test_affected.mjs close, each with a row or rule that selects the missed test; the agents of later stages read the fixed loop from the merged base."
    },
    {
      "id": "ops-fixes",
      "title": "Ops bug fixes and PTY fixture flakes: piped colour, ACTIVITY fzf modes, UNBLOCK ORBIT_WT, speech readiness, stdin imports, PTY registry and teardown, BACKLOG deadlines",
      "outcome": "Nine Ops-layer bugs and fixture flakes close or end routed with their causes named; the pull requests that change the shell layer say they act after the next orbit update."
    },
    {
      "id": "test-guards",
      "title": "Two lanes: the test-reliability guards R1-R5; beside them the design-map test-validity audit and the Jev reranker arm",
      "outcome": "Lane 0 lands the five test-reliability rules as static guards with their helpers (probe, owned processes, child environments, hermetic git, no wall-clock coordination); lane 1 lands the test-validity audit and the Jev reranker report, or the Jev unit ends routed access without a key. The stage report records each lane's surface check and whether the pair merged clean."
    },
    {
      "id": "features",
      "title": "Two lanes: chained programs then the native Mirror adapter, dispatch and BATCH workers; beside them the two design-map bug fixes then the entries file",
      "outcome": "Lane 0 lands programs that chain through a queue STOP suspends, then Mirror as an adapter, a dispatch target and a BATCH worker, a Mirror unit whose native interface is unavailable ending routed with the specific constraint and its dependants dropped at refresh; lane 1 lands the design-map subprocess and query-log fixes, then record-validated reads that skip the YAML parse."
    },
    {
      "id": "research",
      "title": "Two lanes of one unit: the short-query brief-retrieval measurement, and the Jev injection gate",
      "outcome": "Two research reports land, each with its pre-registered rule and results, or a recorded refusal and route; the gate unit is dropped at refresh if the Jev reranker unit ended routed."
    }
  ],
  "admission_holds": [],
  "deferred_discoveries": [
    {
      "run_id": "2026-10-27-1-test-guards-0-1",
      "unit": 1,
      "ts": "2026-10-28T06:09:16.517Z"
    }
  ],
  "boundary": null,
  "boundary_alive": false,
  "worktree_wait": null,
  "waiter": null,
  "waiter_alive": false,
  "stopping": {
    "reason": "operator",
    "since": "2026-10-28T06:12:46.862Z"
  },
  "terminal": {
    "reason": "operator",
    "at": "2026-10-28T06:33:43.108Z"
  },
  "last_event": {
    "by": "operator",
    "detail": "operator decision (2026-10-28): stop program 2026-10-27-1 now with a clean drain and settle it, re-prioritising; the Jev tasks T-MVQBNLWO24T9 and T-MVQBNM05YQEK move to an outside dispatch on the other machine. program stop at 06:12:46Z; drain complete at 06:33:43Z with 23 of 37 units accepted.",
    "ts": "2026-10-28T06:37:12.643Z",
    "event": "intervention",
    "session_id": "0f42e12d-95f4-4f49-9477-f4b92edd67c4"
  },
  "last_decision": {
    "event": "program-stop",
    "ts": "2026-10-28T06:33:43.108Z",
    "reason": "operator"
  },
  "surfaced": [
    {
      "kind": "found-held",
      "since": "2026-10-27T17:13:47.029Z",
      "why": "BF-MVNDHDIGBEV5 asked for a plan-time rule that a unit adding a config key says so in its pull request's first paragraph; not minted, since the runtime now reads past an unknown top-level key with an update warning, so whether the rule is still worth having is the operator's call",
      "clears": "mint or decline it (/unblock)"
    },
    {
      "kind": "found-held",
      "since": "2026-10-27T18:37:45.702Z",
      "why": "chain/briefs/AGENT.md section 2 step 3 keeps a fallback for an installed engine that predates `unit-dropped` (an accepted empty `unit-start` ends the unit the old way); once every machine's installed copy has T-MVMHTTQI4RG8's engine, that sentence and its pin in tests/batch-briefs.test.mjs can go.",
      "clears": "mint or decline it (/unblock)"
    },
    {
      "kind": "found-held",
      "since": "2026-10-27T18:37:45.842Z",
      "why": "In a worktree-isolated Claude session the plugin isolation guard refuses shellcheck when its -s flag names the POSIX shell, reading that operand as a shell whose commands it cannot verify; plain shellcheck -S warning on the file reads the dialect from the shebang and passes, so drop the -s flag.",
      "clears": "mint or decline it (/unblock)"
    },
    {
      "kind": "held",
      "since": "2026-10-28T06:12:46.864Z",
      "why": "stopping: operator requested program stop",
      "clears": "orbit chain program wake 2026-10-27-1 --release bb90a070-63af-459f-8136-81b07240fb98",
      "held_id": "bb90a070-63af-459f-8136-81b07240fb98"
    },
    {
      "kind": "found-held",
      "since": "2026-10-28T06:27:58.163Z",
      "why": "R5's existsSync-then-parse half has no static rule yet: a test may still parse a file another process writes before it is whole.",
      "clears": "mint or decline it (/unblock)"
    },
    {
      "kind": "found-held",
      "since": "2026-10-28T06:27:58.163Z",
      "why": "Raw ps probes in tests read a failed or empty reading as a state without LC_ALL=C (program-dry-launch stub state, acceptance-evidence /bin/ps reaping checks, refresh-check-timeout, acceptance-timeout, ops-tokens, ops-ui psRows, dispatch-headless): give tests/helpers/probe.mjs a ps reading and extend the R5 rule to raw ps.",
      "clears": "mint or decline it (/unblock)"
    },
    {
      "kind": "found-held",
      "since": "2026-10-28T06:27:58.336Z",
      "why": "design-map-build-batch4.md's ten-query spot check has no committed query or result file.",
      "clears": "mint or decline it (/unblock)"
    },
    {
      "kind": "found-held",
      "since": "2026-10-28T06:27:58.336Z",
      "why": "docs/research/design-map-pilot.md says each rejected pair's reason is in eval-manifest.json; the committed manifest has no reason field.",
      "clears": "mint or decline it (/unblock)"
    },
    {
      "kind": "found-held",
      "since": "2026-10-28T06:27:58.336Z",
      "why": "docs/research/project-knowledge-value.md says lexical retrieval missed the source \"three times in four\"; its own record is 26 of 40, 65 percent.",
      "clears": "mint or decline it (/unblock)"
    }
  ],
  "gone": null
}
```

## Stage reports

- [chain-fixes](report-chain-fixes.md)
- [affected-loop](report-affected-loop.md)
- [ops-fixes](report-ops-fixes.md)
- test-guards: no end-stage report (unfinished or superseded). The stage was drained by the operator's stop and the terminal log takes no `stage-end`; its drain report is [report-test-guards.md](report-test-guards.md), added by hand after this file was generated.
- features: no end-stage report (unfinished or superseded).
- research: no end-stage report (unfinished or superseded).

## Intake

### critical

- none

### minted-not-admitted

- BF-MVR13ELFL3MI — Select tests/program-pm-practice.test.mjs when chain/run.mjs or chain/start.mjs changes
- BF-MVR13EOVH409 — Fail an acceptance check whose node --test file does not exist
- BF-MVR13EYWQXTI — Report a runs-dir read failure in the agents view's chain scan instead of listing no runs
- BF-MVR13F2C3DO7 — Strip CHAIN\_\* from tests/backlog-refresh.test.mjs fixture environments
- BF-MVR13F69G18V — Stop the aristotle task-title test depending on a Node fake CLI starting within two seconds
- BF-MVR6JA8UFKQ1 — Route tests that read the repository config, or a file a config key names, through R16
- BF-MVR6JAC6G7VE — Select tests/design-map-dev.test.mjs for the ops modules its evaluator imports
- BF-MVR6JAFCZHOW — Select the tests that spawn ops/task\_brief.mjs or mint from a kind template
- BF-MVRETG4R1I98 — Count only active Claude Code sessions in headroom: skip the daemon's spare and long-idle records
- BF-MVRMU9S32943 — Decide OPS\_GIT\_COLOR from the piped-output colour rule, not NO\_COLOR alone
- BF-MVRMU9YGISC2 — Write menu.gen atomically so the pull-row flash test never reads it empty
- BF-MVRMUA1PVTPB — Keep MEMORY's proposal viewer producer out of fzf's terminal modes, as ACTIVITY's is
- BF-MVRMUA5IV34F — Contain the help PTY driver's fzf process groups past the driver's end
- BF-MVRNPP1RHPUT — Find and fix what kills \_wt\_clean --preview in the live-seedling brainstorm clean-up test on macOS
- DO-MVR13ES5NCCV — Say that a re-run of the test workflow keeps the pull request's original event payload
- DO-MVR13EVHXGX7 — Give the unit brief's design-map render step a form a worktree-isolated session runs
- DO-MVRMU9V7O1RD — Name the command forms a worktree-isolated session refuses in the unit brief's traps
- DO-MVROX0LWXJYT — Correct the docs that read the 2026-10-15 critic eval as measuring injected directives in every prompt
- RS-MVROX0IJ1PPB — Run the registered design-map re-test's headroom pilot and paired questions on the fourth intake and an adopting product repository's history
- RS-MVROX0P4GQBJ — Re-decide the combined retrieval candidate on a fresh frozen set built from logged agent queries, with pooled judgments and a paired test
- T-MVQXB6W2QU0J — Keep yolo on when the config holds a top-level key the installed Orbit does not know
- T-MVRLS1M9YVW2 — Reproduce or refute cumulative deadline exhaustion in the help PTY driver

### found-held

- unminted — BF-MVNDHDIGBEV5 asked for a plan-time rule that a unit adding a config key says so in its pull request's first paragraph; not minted, since the runtime now reads past an unknown top-level key with an update warning, so whether the rule is still worth having is the operator's call
- unminted — chain/briefs/AGENT.md section 2 step 3 keeps a fallback for an installed engine that predates \`unit-dropped\` (an accepted empty \`unit-start\` ends the unit the old way); once every machine's installed copy has T-MVMHTTQI4RG8's engine, that sentence and its pin in tests/batch-briefs.test.mjs can go.
- unminted — design-map-build-batch4.md's ten-query spot check has no committed query or result file.
- unminted — docs/research/design-map-pilot.md says each rejected pair's reason is in eval-manifest.json; the committed manifest has no reason field.
- unminted — docs/research/project-knowledge-value.md says lexical retrieval missed the source "three times in four"; its own record is 26 of 40, 65 percent.
- unminted — In a worktree-isolated Claude session the plugin isolation guard refuses shellcheck when its -s flag names the POSIX shell, reading that operand as a shell whose commands it cannot verify; plain shellcheck -S warning on the file reads the dialect from the shebang and passes, so drop the -s flag.
- unminted — R5's existsSync-then-parse half has no static rule yet: a test may still parse a file another process writes before it is whole.
- unminted — Raw ps probes in tests read a failed or empty reading as a state without LC\_ALL=C (program-dry-launch stub state, acceptance-evidence /bin/ps reaping checks, refresh-check-timeout, acceptance-timeout, ops-tokens, ops-ui psRows, dispatch-headless): give tests/helpers/probe.mjs a ps reading and extend the R5 rule to raw ps.

### operator-minted

- BF-MVRETG4R1I98 — Count only active Claude Code sessions in headroom: skip the daemon's spare and long-idle records
- T-MVQLW4I7WRSL — User-scope design-map server serves Orbit's own project history in every repository
- T-MVRHF8ZAA0AI — Audit a sample of a Haiku-distilled project-history map against its cited sources
- T-MVRLPWJVHSDS — Embed sends a whole map in one subprocess call and times out on large maps

### claimed-blocking-but-rejected

- none
