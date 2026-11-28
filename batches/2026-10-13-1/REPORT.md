# Program 2026-10-13-1 report

Status snapshot at 2026-10-14T00:05:33.684Z. Accounting and coverage are as reported by `program status --json`; outstanding settlement remains explicit.

## Status and metrics

```json
{
  "program": "2026-10-13-1",
  "title": "The work found while 2026-10-11-3 ran, on Codex: test fixtures, the program runtime gaps and features, program chaining, seedling fixes and research, then the Ops and docs leftovers",
  "decision": {
    "action": "end",
    "reason": "operator",
    "next_wake": null
  },
  "admissions": [],
  "lanes": [
    {
      "stage": "fixtures",
      "lane": 0,
      "plan": "batches/p4-fixtures/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p4-fixtures",
        "title": "Test fixtures and CI determinism first, because every later unit gates on npm test: the Codex watcher, context-pct and live-tab fixtures, the loaded-suite watcher rows, the phase-progress cancellation handshake, fixtures kept off the live run directory, the map render speed test and the NO_COLOR colour pins",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p4-fixtures/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p4-fixtures-unit-{unit}",
          "branch": "feat/p4-fixtures-unit-{unit}"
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
            "id": "make-the-context-pct",
            "title": "Make the context-pct CLI tests pass when CHAIN_PROVIDER=codex is set",
            "scope": {
              "tasks": [
                "BF-MV3UXFSPDEY4"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV3UXFSPDEY4 holds and its check commands pass.",
              "BF-MV3UXFSPDEY4 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The regression test runs with CHAIN_PROVIDER=codex exported in its own environment, and `env -u CHAIN_PROVIDER npm test` is no longer needed by any later unit."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "synchronise-the-codex-watcher",
            "title": "Synchronise the Codex watcher startup in tests/ops-codex.test.mjs before its rollout is written",
            "scope": {
              "tasks": [
                "BF-MV3UXFVZRZ6B"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV3UXFVZRZ6B holds and its check commands pass.",
              "BF-MV3UXFVZRZ6B is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "reproduce-and-fix-intermittent",
            "title": "Reproduce and fix intermittent Codex watcher fixture readiness timeout",
            "scope": {
              "tasks": [
                "BF-MV3YEARP2C7F"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV3YEARP2C7F holds and its check commands pass.",
              "BF-MV3YEARP2C7F is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "reproduce-and-fix-codex",
            "title": "Reproduce and fix Codex live-tab first-title timeout after watcher readiness",
            "scope": {
              "tasks": [
                "BF-MV6LQO9HM6GW"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV6LQO9HM6GW holds and its check commands pass.",
              "BF-MV6LQO9HM6GW is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "make-ops-watcher-fixtures",
            "title": "Make Ops watcher fixtures reliably publish changed rows under suite load",
            "scope": {
              "tasks": [
                "BF-MV4Z6C15JNX9"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV4Z6C15JNX9 holds and its check commands pass.",
              "BF-MV4Z6C15JNX9 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "make-phase-progress-cancellation",
            "title": "Make phase-progress cancellation fixtures deterministic under CI load",
            "scope": {
              "tasks": [
                "BF-MV5HTLZP288V"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5HTLZP288V holds and its check commands pass.",
              "BF-MV5HTLZP288V is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "keep-ops-menu-test",
            "title": "Keep Ops menu test fixtures off the live run directory when CHAIN_RUNS_DIR is inherited",
            "scope": {
              "tasks": [
                "BF-MV66IOVUMQMJ"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV66IOVUMQMJ holds and its check commands pass.",
              "BF-MV66IOVUMQMJ is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "stop-the-backlog-map",
            "title": "Stop the backlog map render speed test failing CI on a shared runner",
            "scope": {
              "tasks": [
                "BF-MV6JEY8ZSEHG"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV6JEY8ZSEHG holds and its check commands pass.",
              "BF-MV6JEY8ZSEHG is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "pin-token-color-fixtures",
            "title": "Pin token color fixtures independently of inherited NO_COLOR",
            "scope": {
              "tasks": [
                "BF-MV4W0O4DCB86"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV4W0O4DCB86 holds and its check commands pass.",
              "BF-MV4W0O4DCB86 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "pin-ops-menu-and",
            "title": "Pin Ops menu and UI color fixtures independently of inherited NO_COLOR",
            "scope": {
              "tasks": [
                "BF-MV5ALKJGR946"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5ALKJGR946 holds and its check commands pass.",
              "BF-MV5ALKJGR946 is closed in the unit's pull request.",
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
          "id": "make-the-context-pct",
          "tasks": [
            "BF-MV3UXFSPDEY4"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 1,
            "pr": 277,
            "merge_sha": "6ae86283f1d42b041f3a89cf4922d0a8e7188073",
            "closed": [
              "BF-MV3UXFSPDEY4"
            ],
            "routed": [],
            "found": [
              "Claude live-tab fixture intermittently publishes no first title under full-suite load (tests/ops-ui.test.mjs:378,397); Codex-exported suite 1754/1755, isolated case passed; no matching open task found."
            ],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 1,
            "usage": {
              "input": 272536,
              "cache_creation": 0,
              "cache_read": 14699392,
              "output": 40483
            },
            "cost_usd": null,
            "ts": "2026-10-13T18:46:39Z",
            "event": "unit-end",
            "session_id": "01a1365c-53a6-70d1-8900-4b014ef3b77b",
            "run_id": "2026-10-13-1-fixtures-0-1"
          },
          "task_titles": {
            "BF-MV3UXFSPDEY4": "Make the context-pct CLI tests pass when CHAIN_PROVIDER=codex is set"
          }
        },
        {
          "unit": 2,
          "id": "synchronise-the-codex-watcher",
          "tasks": [
            "BF-MV3UXFVZRZ6B"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 2,
            "pr": 279,
            "merge_sha": null,
            "closed": [],
            "routed": [
              "BF-MV3UXFVZRZ6B"
            ],
            "found": [
              "Codex live-tab first-title failure repeatedly reobserved after readiness; isolated check passed; already BF-MV6LQO9HM6GW, unit 4; final npm test blocker at tests/ops-ui.test.mjs:378,422.",
              "Claude live-tab first-title failure reobserved under suite load; program boundary already minted BF-MV71BQ2ZS5FG outside this run.",
              "TOKENS row refresh stalled at 86% after writing 97%; isolated check passed; already BF-MV4Z6C15JNX9, unit 5.",
              "Install cancellation fixture can mutate before the loaded parent sends SIGINT (hypothesis, tests/install.test.mjs:371,389); isolated check passed; minted T-MV72Z1BV9W7Q under program slot 2.",
              "BACKLOG real-fzf viewer PTY timed out after 10 seconds with header rendered but no Opened or STILL_OPEN (tests/ops-ui.test.mjs:1837,1861); isolated check passed; minted T-MV73DGN4B35J under program slot 3."
            ],
            "minted": [
              "T-MV72Z1BV9W7Q",
              "T-MV73DGN4B35J"
            ],
            "lesson": "none",
            "cost_usd": null,
            "usage": {
              "input": 205066,
              "cache_creation": 0,
              "cache_read": 17856256,
              "output": 56342
            },
            "ts": "2026-10-13T20:07:40Z",
            "event": "unit-end",
            "session_id": "01a13697-d20c-79f0-8648-7b329639d655",
            "run_id": "2026-10-13-1-fixtures-0-1"
          },
          "task_titles": {
            "BF-MV3UXFVZRZ6B": "Synchronise the Codex watcher startup in tests/ops-codex.test.mjs before its rollout is written"
          }
        },
        {
          "unit": 3,
          "id": "reproduce-and-fix-intermittent",
          "tasks": [
            "BF-MV3YEARP2C7F"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 3,
            "pr": 284,
            "merge_sha": "e37e20d1cbe780532933414d3003bbf6a8fc4d93",
            "closed": [
              "BF-MV3YEARP2C7F"
            ],
            "routed": [],
            "found": [
              "Codex first-title timeouts reobserved after readiness in original/delayed cases; BF-MV6LQO9HM6GW owns them (unit 4); isolated checks passed.",
              "Phase-progress zsh SIGINT mutation reobserved under suite load; BF-MV5HTLZP288V AC1 owns Bash/zsh cancellation (unit 6); all four isolated cases passed.",
              "TOKENS row refresh reobserved at 86% after writing 97%; BF-MV4Z6C15JNX9 owns it (unit 5); isolated case passed.",
              "Inherited NO_COLOR=1 caused the 11 known ops-ui color failures; BF-MV5ALKJGR946 owns them (unit 10); this unit verified in ordinary CI color mode."
            ],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 240081,
              "cache_creation": 0,
              "cache_read": 15226368,
              "output": 57088
            },
            "cost_usd": null,
            "ci_attempts": 2,
            "ts": "2026-10-13T22:22:30Z",
            "event": "unit-end",
            "session_id": "01a13721-54a0-7de0-a830-d76795c02359",
            "run_id": "2026-10-13-1-fixtures-0-3"
          },
          "task_titles": {
            "BF-MV3YEARP2C7F": "Reproduce and fix intermittent Codex watcher fixture readiness timeout"
          }
        },
        {
          "unit": 4,
          "id": "reproduce-and-fix-codex",
          "tasks": [
            "BF-MV6LQO9HM6GW"
          ],
          "disposition": "executed",
          "end": {
            "unit": 4,
            "pr": 288,
            "merge_sha": null,
            "closed": [
              "BF-MV6LQO9HM6GW"
            ],
            "routed": [],
            "found": [
              "ops-codex 0.159.3 Node title helper reproduces post-readiness first-title timeout (tests/ops-codex.test.mjs:108,142); loaded local suite 1 also failed, isolated/suite 2/CI passed; program refused mint slot while stopping.",
              "Loaded suite reobserved Claude first-title (BF-MV71BQ2ZS5FG), install cancellation (T-MV72Z1BV9W7Q) and TOKENS refresh (BF-MV4Z6C15JNX9); each passed isolated checks."
            ],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 232802,
              "cache_creation": 0,
              "cache_read": 18654208,
              "output": 86966
            },
            "cost_usd": null,
            "ts": "2026-10-13T23:54:02Z",
            "event": "unit-end",
            "session_id": "01a1375d-d704-7b51-95b7-0d948d5c4425",
            "run_id": "2026-10-13-1-fixtures-0-3"
          },
          "task_titles": {
            "BF-MV6LQO9HM6GW": "Reproduce and fix Codex live-tab first-title timeout after watcher readiness"
          }
        },
        {
          "unit": 5,
          "id": "make-ops-watcher-fixtures",
          "tasks": [
            "BF-MV4Z6C15JNX9"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV4Z6C15JNX9": "Make Ops watcher fixtures reliably publish changed rows under suite load"
          }
        },
        {
          "unit": 6,
          "id": "make-phase-progress-cancellation",
          "tasks": [
            "BF-MV5HTLZP288V"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV5HTLZP288V": "Make phase-progress cancellation fixtures deterministic under CI load"
          }
        },
        {
          "unit": 7,
          "id": "keep-ops-menu-test",
          "tasks": [
            "BF-MV66IOVUMQMJ"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV66IOVUMQMJ": "Keep Ops menu test fixtures off the live run directory when CHAIN_RUNS_DIR is inherited"
          }
        },
        {
          "unit": 8,
          "id": "stop-the-backlog-map",
          "tasks": [
            "BF-MV6JEY8ZSEHG"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV6JEY8ZSEHG": "Stop the backlog map render speed test failing CI on a shared runner"
          }
        },
        {
          "unit": 9,
          "id": "pin-token-color-fixtures",
          "tasks": [
            "BF-MV4W0O4DCB86"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV4W0O4DCB86": "Pin token color fixtures independently of inherited NO_COLOR"
          }
        },
        {
          "unit": 10,
          "id": "pin-ops-menu-and",
          "tasks": [
            "BF-MV5ALKJGR946"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV5ALKJGR946": "Pin Ops menu and UI color fixtures independently of inherited NO_COLOR"
          }
        }
      ],
      "first_unit": 5,
      "pending": [
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 4,
          "pr": 288,
          "run_id": "2026-10-13-1-fixtures-0-3"
        }
      ],
      "live": [],
      "starting": [],
      "freezes": [],
      "holds": [
        {
          "id": "536bfa33-ab22-4705-addc-7228d2d4c26d",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-13T22:34:40.297Z",
          "event": "held",
          "session_id": "d7a2de61-0401-4277-b7c3-c5123ecc7c60"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": true,
      "startable": false
    },
    {
      "stage": "fixtures-2",
      "lane": 0,
      "plan": "batches/p4-fixtures-2/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p4-fixtures-2",
        "title": "The remaining fixture and guard fixes: style output piped to a file, the two long-path brief tests, the launcher guard pgrep error and the member boundary directive race",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p4-fixtures-2/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p4-fixtures-2-unit-{unit}",
          "branch": "feat/p4-fixtures-2-unit-{unit}"
        },
        "authorisation": {
          "merge": "coordinator",
          "migrations": "none",
          "mint": "none",
          "production": "never"
        },
        "limits": {
          "unit_cap": 5,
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
            "id": "ops-style-mjs-colours",
            "title": "ops/style.mjs colours output piped to a file or a process unless NO_COLOR is set",
            "scope": {
              "tasks": [
                "BF-MV60OAWALZ9T"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV60OAWALZ9T holds and its check commands pass.",
              "BF-MV60OAWALZ9T is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "program-brief-length-test",
            "title": "Program brief length test fails in a checkout with a long path",
            "scope": {
              "tasks": [
                "BF-MV4TRZX0YARL"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV4TRZX0YARL holds and its check commands pass.",
              "BF-MV4TRZX0YARL is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "program-brief-length-cap",
            "title": "program-brief length cap counts the checkout path, so the test fails in a worktree with a long branch name",
            "scope": {
              "tasks": [
                "BF-MV61L4CHCQKC"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV61L4CHCQKC holds and its check commands pass.",
              "BF-MV61L4CHCQKC is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "investigate-the-intermittent-pgrep",
            "title": "Investigate the intermittent pgrep internal error in the launcher guard fixture",
            "scope": {
              "tasks": [
                "T-MV46V1SL0M3S"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MV46V1SL0M3S holds and its check commands pass.",
              "T-MV46V1SL0M3S is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The guard's pgrep call is pinned by a test that runs it under LC_ALL=C and under a UTF-8 locale with a non-ASCII argument list."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "keep-member-boundary-directives",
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
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "ops-style-mjs-colours",
          "tasks": [
            "BF-MV60OAWALZ9T"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV60OAWALZ9T": "ops/style.mjs colours output piped to a file or a process unless NO_COLOR is set"
          }
        },
        {
          "unit": 2,
          "id": "program-brief-length-test",
          "tasks": [
            "BF-MV4TRZX0YARL"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV4TRZX0YARL": "Program brief length test fails in a checkout with a long path"
          }
        },
        {
          "unit": 3,
          "id": "program-brief-length-cap",
          "tasks": [
            "BF-MV61L4CHCQKC"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV61L4CHCQKC": "program-brief length cap counts the checkout path, so the test fails in a worktree with a long branch name"
          }
        },
        {
          "unit": 4,
          "id": "investigate-the-intermittent-pgrep",
          "tasks": [
            "T-MV46V1SL0M3S"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "T-MV46V1SL0M3S": "Investigate the intermittent pgrep internal error in the launcher guard fixture"
          }
        },
        {
          "unit": 5,
          "id": "keep-member-boundary-directives",
          "tasks": [
            "BF-MV6A8E55ZZS4"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV6A8E55ZZS4": "Keep member boundary directives consistent with boundary consideration"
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
          "id": "536bfa33-ab22-4705-addc-7228d2d4c26d",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-13T22:34:40.297Z",
          "event": "held",
          "session_id": "d7a2de61-0401-4277-b7c3-c5123ecc7c60"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false
    },
    {
      "stage": "program-runtime",
      "lane": 0,
      "plan": "batches/p4-program-runtime/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p4-program-runtime",
        "title": "The program gaps the 2026-10-11-3 boundaries hit: the retry blocked by the unit's own open PR, a unit at its time cap with a finished PR, the headless supervisor losing its waiter, a headless boundary that must wait in the foreground, program stop with a dead lease, program ready ignoring the yolo grant, the worktree-owner guard on a continued session, Codex capacity as a transient block, duplicated surfaces errors, and the launch-failed naming",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p4-program-runtime/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p4-program-runtime-unit-{unit}",
          "branch": "feat/p4-program-runtime-unit-{unit}"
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
            "id": "let-a-test-failure",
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
            "id": "recover-a-codex-unit",
            "title": "Recover a Codex unit that reaches its time cap while its pull request waits for CI",
            "scope": {
              "tasks": [
                "BF-MV552KQA5NE6"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV552KQA5NE6 holds and its check commands pass.",
              "BF-MV552KQA5NE6 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "a-headless-program-supervisor",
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
            "id": "tell-a-headless-boundary",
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
            "id": "program-stop-leaves-a",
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
            "id": "program-ready-ignores-the",
            "title": "program ready ignores the yolo grant and blocks every plan outside the standing grant with authorisation-missing",
            "scope": {
              "tasks": [
                "BF-MV5XYH2A7U8P"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5XYH2A7U8P holds and its check commands pass.",
              "BF-MV5XYH2A7U8P is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "the-worktree-owner-guard",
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
          },
          {
            "id": "treat-a-codex-model",
            "title": "Treat a Codex model-at-capacity failure as a transient vendor block, not a crash",
            "scope": {
              "tasks": [
                "BF-MV6EFCUNNS40"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV6EFCUNNS40 holds and its check commands pass.",
              "BF-MV6EFCUNNS40 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "program-check-reports-a",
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
            "id": "docs-and-tests-name",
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
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "let-a-test-failure",
          "tasks": [
            "BF-MV5ILF35PXD3"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV5ILF35PXD3": "Let a test-failure retry start while the unit's own pull request is open"
          }
        },
        {
          "unit": 2,
          "id": "recover-a-codex-unit",
          "tasks": [
            "BF-MV552KQA5NE6"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV552KQA5NE6": "Recover a Codex unit that reaches its time cap while its pull request waits for CI"
          }
        },
        {
          "unit": 3,
          "id": "a-headless-program-supervisor",
          "tasks": [
            "BF-MV5XYLMUIW82"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV5XYLMUIW82": "A headless program supervisor exits when its turn ends, losing the waiter it backgrounded"
          }
        },
        {
          "unit": 4,
          "id": "tell-a-headless-boundary",
          "tasks": [
            "BF-MV6M3S1L7B6R"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV6M3S1L7B6R": "Tell a headless boundary session to wait in the foreground and never end its turn before settle"
          }
        },
        {
          "unit": 5,
          "id": "program-stop-leaves-a",
          "tasks": [
            "BF-MV5XYMOPTC68"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV5XYMOPTC68": "program stop leaves a program non-terminal when its last lease is dead and no waiter is installed"
          }
        },
        {
          "unit": 6,
          "id": "program-ready-ignores-the",
          "tasks": [
            "BF-MV5XYH2A7U8P"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV5XYH2A7U8P": "program ready ignores the yolo grant and blocks every plan outside the standing grant with authorisation-missing"
          }
        },
        {
          "unit": 7,
          "id": "the-worktree-owner-guard",
          "tasks": [
            "BF-MV5XYPV4LOSM"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV5XYPV4LOSM": "The worktree-owner guard locks a session continued in a new process out of its own worktree"
          }
        },
        {
          "unit": 8,
          "id": "treat-a-codex-model",
          "tasks": [
            "BF-MV6EFCUNNS40"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV6EFCUNNS40": "Treat a Codex model-at-capacity failure as a transient vendor block, not a crash"
          }
        },
        {
          "unit": 9,
          "id": "program-check-reports-a",
          "tasks": [
            "BF-MV5XYJI7UHQK"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV5XYJI7UHQK": "program check reports a stage plan's surfaces grammar errors only once the plan is on the base branch"
          }
        },
        {
          "unit": 10,
          "id": "docs-and-tests-name",
          "tasks": [
            "DO-MV5Y9CQNO7TY"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "DO-MV5Y9CQNO7TY": "docs and tests name the run-ended reason launch-failed: supervisor gone, the code writes supervisor-exited"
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
          "id": "536bfa33-ab22-4705-addc-7228d2d4c26d",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-13T22:34:40.297Z",
          "event": "held",
          "session_id": "d7a2de61-0401-4277-b7c3-c5123ecc7c60"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false
    },
    {
      "stage": "program-runtime-2",
      "lane": 0,
      "plan": "batches/p4-program-runtime-2/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p4-program-runtime-2",
        "title": "Program runtime features: the surfaces grammar's dynamic route segment and shared-surface class, the CLI version on agent-launched, the operator intervention event, supervisor and boundary overhead in the forecast, Codex token usage in the session log, the report path redaction, and handing over once the pull request is queued",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p4-program-runtime-2/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p4-program-runtime-2-unit-{unit}",
          "branch": "feat/p4-program-runtime-2-unit-{unit}"
        },
        "authorisation": {
          "merge": "coordinator",
          "migrations": "none",
          "mint": "none",
          "production": "never"
        },
        "limits": {
          "unit_cap": 8,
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
            "id": "let-the-surfaces-grammar",
            "title": "Let the surfaces grammar name a route module with a dynamic segment",
            "scope": {
              "tasks": [
                "EN-MV5XYKLJ9AE8"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV5XYKLJ9AE8 holds and its check commands pass.",
              "EN-MV5XYKLJ9AE8 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "a-shared-surface-class",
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
            "id": "record-the-cli-version",
            "title": "Record the CLI version on agent-launched",
            "scope": {
              "tasks": [
                "EN-MV6CIQ5VHRPR"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV6CIQ5VHRPR holds and its check commands pass.",
              "EN-MV6CIQ5VHRPR is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "an-intervention-event-the",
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
            "id": "add-the-observed-supervisor",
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
            "id": "record-codex-token-usage",
            "title": "Record Codex token usage in the session log from the rollout, as tokens never dollars, so the roll-up stops reading every Codex session as no-usage",
            "scope": {
              "tasks": [
                "EN-MV6CIQJHURDS"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV6CIQJHURDS holds and its check commands pass.",
              "EN-MV6CIQJHURDS is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "keep-absolute-local-paths",
            "title": "Keep absolute local paths out of the committed program REPORT.md",
            "scope": {
              "tasks": [
                "BF-MV6XK85RAA29"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV6XK85RAA29 holds and its check commands pass.",
              "BF-MV6XK85RAA29 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "hand-over-once-the",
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
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "let-the-surfaces-grammar",
          "tasks": [
            "EN-MV5XYKLJ9AE8"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MV5XYKLJ9AE8": "Let the surfaces grammar name a route module with a dynamic segment"
          }
        },
        {
          "unit": 2,
          "id": "a-shared-surface-class",
          "tasks": [
            "EN-MV5XYOVRE0ZZ"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MV5XYOVRE0ZZ": "A shared-surface class exempt from lane disjointness, so a clean stage can widen past one lane"
          }
        },
        {
          "unit": 3,
          "id": "record-the-cli-version",
          "tasks": [
            "EN-MV6CIQ5VHRPR"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MV6CIQ5VHRPR": "Record the CLI version on agent-launched"
          }
        },
        {
          "unit": 4,
          "id": "an-intervention-event-the",
          "tasks": [
            "EN-MV6CIQAEFI1F"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MV6CIQAEFI1F": "An intervention event the operator logs in one command, counted in program status"
          }
        },
        {
          "unit": 5,
          "id": "add-the-observed-supervisor",
          "tasks": [
            "EN-MV6CIQEYYNCM"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MV6CIQEYYNCM": "Add the observed supervisor and boundary overhead to the forecast, show its interval and sample count, and label first-pass share as of accepted units"
          }
        },
        {
          "unit": 6,
          "id": "record-codex-token-usage",
          "tasks": [
            "EN-MV6CIQJHURDS"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MV6CIQJHURDS": "Record Codex token usage in the session log from the rollout, as tokens never dollars, so the roll-up stops reading every Codex session as no-usage"
          }
        },
        {
          "unit": 7,
          "id": "keep-absolute-local-paths",
          "tasks": [
            "BF-MV6XK85RAA29"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV6XK85RAA29": "Keep absolute local paths out of the committed program REPORT.md"
          }
        },
        {
          "unit": 8,
          "id": "hand-over-once-the",
          "tasks": [
            "NF-MV6MG0V3W85G"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "NF-MV6MG0V3W85G": "Hand over once the unit's pull request is queued, so the lane runs the next unit through the landing wait"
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
          "id": "536bfa33-ab22-4705-addc-7228d2d4c26d",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-13T22:34:40.297Z",
          "event": "held",
          "session_id": "d7a2de61-0401-4277-b7c3-c5123ecc7c60"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false
    },
    {
      "stage": "program-chain",
      "lane": 0,
      "plan": "batches/p4-program-chain/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p4-program-chain",
        "title": "The waiter research note, then chaining programs durably so the next program starts when this one ends",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p4-program-chain/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p4-program-chain-unit-{unit}",
          "branch": "feat/p4-program-chain-unit-{unit}"
        },
        "authorisation": {
          "merge": "coordinator",
          "migrations": "none",
          "mint": "none",
          "production": "never"
        },
        "limits": {
          "unit_cap": 2,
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
            "id": "should-program-wake-reinstall",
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
          },
          {
            "id": "chain-programs-durably-start",
            "title": "Chain programs durably: start the next program when this one ends, under the same grant and caps",
            "scope": {
              "tasks": [
                "NF-MV5XYNR84HIN"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV5XYNR84HIN holds and its check commands pass.",
              "NF-MV5XYNR84HIN is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "Chaining is proved only on fixture programs in a temporary HOME: no test starts, stops or wakes a real program under .orbit/programs."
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
          "id": "should-program-wake-reinstall",
          "tasks": [
            "RS-MV5XYQXD91FS"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "RS-MV5XYQXD91FS": "Should program wake reinstall the waiter instead of launching a boundary session while the run is live"
          }
        },
        {
          "unit": 2,
          "id": "chain-programs-durably-start",
          "tasks": [
            "NF-MV5XYNR84HIN"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "NF-MV5XYNR84HIN": "Chain programs durably: start the next program when this one ends, under the same grant and caps"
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
          "id": "536bfa33-ab22-4705-addc-7228d2d4c26d",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-13T22:34:40.297Z",
          "event": "held",
          "session_id": "d7a2de61-0401-4277-b7c3-c5123ecc7c60"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false
    },
    {
      "stage": "seedling-research",
      "lane": 0,
      "plan": "batches/p4-seedling-research/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p4-seedling-research",
        "title": "Seedling fixes and the research notes: the seedling worktree and absolute-path mints, an authenticated second opinion, the delivery baseline and test reliability notes, then the design map pilot on Orbit's own record",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p4-seedling-research/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p4-seedling-research-unit-{unit}",
          "branch": "feat/p4-seedling-research-unit-{unit}"
        },
        "authorisation": {
          "merge": "coordinator",
          "migrations": "none",
          "mint": "none",
          "production": "never"
        },
        "limits": {
          "unit_cap": 6,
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
            "id": "a-live-seedling-loses",
            "title": "A live seedling loses its untouched backlog worktree to another process's wt clean before it mints anything",
            "scope": {
              "tasks": [
                "BF-MV66MYOAB4XK"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV66MYOAB4XK holds and its check commands pass.",
              "BF-MV66MYOAB4XK is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "a-seedling-mint-on",
            "title": "A seedling mint on Orbit's own backlog writes the idea note's absolute home path into origin, which the scan refuses",
            "scope": {
              "tasks": [
                "BF-MV66QPSC224T"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV66QPSC224T holds and its check commands pass.",
              "BF-MV66QPSC224T is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "let-a-seedling-obtain",
            "title": "Let a seedling obtain an authenticated second opinion without exposing credentials",
            "scope": {
              "tasks": [
                "NF-MV64MQQ8N2H1"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV64MQQ8N2H1 holds and its check commands pass.",
              "NF-MV64MQQ8N2H1 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "No test or check sends a request to a real provider: the second opinion is exercised against a stub, in a temporary HOME."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "delivery-baseline-from-the",
            "title": "Delivery baseline from the programs that have run: cost per accepted unit, CI attempts per pull request, first-pass share, time between units and the flake share",
            "scope": {
              "tasks": [
                "RS-MV6CIPWHJBYB"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of RS-MV6CIPWHJBYB holds and its check commands pass.",
              "RS-MV6CIPWHJBYB is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "test-reliability-and-hermeticity",
            "title": "Test reliability and hermeticity: the cost of a flake in CI minutes and agent tokens, why the suite slows under a live session, and the isolation rules that would end the class",
            "scope": {
              "tasks": [
                "RS-MV6CIQ15LUIL"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of RS-MV6CIQ15LUIL holds and its check commands pass.",
              "RS-MV6CIQ15LUIL is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "pilot-the-design-map",
            "title": "Pilot the design map on Orbit's own record: twelve hand-authored entries from the bug and decision record, a retrospective eval with sound controls, and a direct Q&A probe measured against the delivery baseline",
            "scope": {
              "tasks": [
                "NF-MV66KDY2QYDS"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV66KDY2QYDS holds and its check commands pass.",
              "NF-MV66KDY2QYDS is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pilot's entries are written under docs/ or the ideas folder the task names, never under a home folder path, and tests/scan.test.mjs stays green."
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
          "id": "a-live-seedling-loses",
          "tasks": [
            "BF-MV66MYOAB4XK"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV66MYOAB4XK": "A live seedling loses its untouched backlog worktree to another process's wt clean before it mints anything"
          }
        },
        {
          "unit": 2,
          "id": "a-seedling-mint-on",
          "tasks": [
            "BF-MV66QPSC224T"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV66QPSC224T": "A seedling mint on Orbit's own backlog writes the idea note's absolute home path into origin, which the scan refuses"
          }
        },
        {
          "unit": 3,
          "id": "let-a-seedling-obtain",
          "tasks": [
            "NF-MV64MQQ8N2H1"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "NF-MV64MQQ8N2H1": "Let a seedling obtain an authenticated second opinion without exposing credentials"
          }
        },
        {
          "unit": 4,
          "id": "delivery-baseline-from-the",
          "tasks": [
            "RS-MV6CIPWHJBYB"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "RS-MV6CIPWHJBYB": "Delivery baseline from the programs that have run: cost per accepted unit, CI attempts per pull request, first-pass share, time between units and the flake share"
          }
        },
        {
          "unit": 5,
          "id": "test-reliability-and-hermeticity",
          "tasks": [
            "RS-MV6CIQ15LUIL"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "RS-MV6CIQ15LUIL": "Test reliability and hermeticity: the cost of a flake in CI minutes and agent tokens, why the suite slows under a live session, and the isolation rules that would end the class"
          }
        },
        {
          "unit": 6,
          "id": "pilot-the-design-map",
          "tasks": [
            "NF-MV66KDY2QYDS"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "NF-MV66KDY2QYDS": "Pilot the design map on Orbit's own record: twelve hand-authored entries from the bug and decision record, a retrospective eval with sound controls, and a direct Q&A probe measured against the delivery baseline"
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
          "id": "536bfa33-ab22-4705-addc-7228d2d4c26d",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-13T22:34:40.297Z",
          "event": "held",
          "session_id": "d7a2de61-0401-4277-b7c3-c5123ecc7c60"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false
    },
    {
      "stage": "ops-docs",
      "lane": 0,
      "plan": "batches/p4-ops-docs/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p4-ops-docs",
        "title": "The Ops surfaces left over from ops-surfaces, on the landed style module: the wordmark, the deck icon, the Markdown view, the PROGRAMS pane scroll position, Ops helper facts, the unblock queue marks, Git overhead in the actuals report, and the mint-task docs",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p4-ops-docs/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p4-ops-docs-unit-{unit}",
          "branch": "feat/p4-ops-docs-unit-{unit}"
        },
        "authorisation": {
          "merge": "coordinator",
          "migrations": "none",
          "mint": "none",
          "production": "never"
        },
        "limits": {
          "unit_cap": 8,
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
            "id": "add-a-text-wordmark",
            "title": "Add a text wordmark and a mark for Orbit, and show them on the Ops header, orbit help and install",
            "scope": {
              "tasks": [
                "NF-MV3IAFK5FX90"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV3IAFK5FX90 holds and its check commands pass.",
              "NF-MV3IAFK5FX90 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "give-agent-deck-app",
            "title": "Give Agent Deck.app Orbit's icon and tell the operator how to open it at the end of install",
            "scope": {
              "tasks": [
                "EN-MV3IAFOHJG2B"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV3IAFOHJG2B holds and its check commands pass.",
              "EN-MV3IAFOHJG2B is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "No test or check builds or installs an app bundle outside a temporary directory, and nothing touches ~/Applications."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "render-markdown-low-fi",
            "title": "Render Markdown low-fi in every Ops text view through one module",
            "scope": {
              "tasks": [
                "EN-MV3IAG6AWQ82"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV3IAG6AWQ82 holds and its check commands pass.",
              "EN-MV3IAG6AWQ82 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "keep-the-programs-panes",
            "title": "Keep the PROGRAMS pane's scroll position across its refresh",
            "scope": {
              "tasks": [
                "BF-MV5WC82KXAMK"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5WC82KXAMK holds and its check commands pass.",
              "BF-MV5WC82KXAMK is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The fix covers both the PROGRAMS pane rebuilt by _ops_chain_watch and the program browser ops/program_watch.mjs renders."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "reload-ops-helper-facts",
            "title": "Reload Ops helper facts when an explicit repository differs from inherited ORBIT_MAIN",
            "scope": {
              "tasks": [
                "BF-MV5A62U4NP7V"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5A62U4NP7V holds and its check commands pass.",
              "BF-MV5A62U4NP7V is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "unblock-queue-mark-holds",
            "title": "Unblock queue: mark holds already answered and unchanged, so /unblock stops re-asking them",
            "scope": {
              "tasks": [
                "EN-MV53FFUF5L20"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV53FFUF5L20 holds and its check commands pass.",
              "EN-MV53FFUF5L20 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "reduce-git-subprocess-overhead",
            "title": "Reduce Git subprocess overhead across tasks in the actuals report",
            "scope": {
              "tasks": [
                "EN-MV3XVRCS9H9H"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV3XVRCS9H9H holds and its check commands pass.",
              "EN-MV3XVRCS9H9H is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "stop-the-docs-offering",
            "title": "Stop the docs offering /mint-task and a Codex mint-task skill, which do not exist",
            "scope": {
              "tasks": [
                "DO-MV4DWZQNE2IM"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of DO-MV4DWZQNE2IM holds and its check commands pass.",
              "DO-MV4DWZQNE2IM is closed in the unit's pull request.",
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
          "id": "add-a-text-wordmark",
          "tasks": [
            "NF-MV3IAFK5FX90"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "NF-MV3IAFK5FX90": "Add a text wordmark and a mark for Orbit, and show them on the Ops header, orbit help and install"
          }
        },
        {
          "unit": 2,
          "id": "give-agent-deck-app",
          "tasks": [
            "EN-MV3IAFOHJG2B"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MV3IAFOHJG2B": "Give Agent Deck.app Orbit's icon and tell the operator how to open it at the end of install"
          }
        },
        {
          "unit": 3,
          "id": "render-markdown-low-fi",
          "tasks": [
            "EN-MV3IAG6AWQ82"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MV3IAG6AWQ82": "Render Markdown low-fi in every Ops text view through one module"
          }
        },
        {
          "unit": 4,
          "id": "keep-the-programs-panes",
          "tasks": [
            "BF-MV5WC82KXAMK"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV5WC82KXAMK": "Keep the PROGRAMS pane's scroll position across its refresh"
          }
        },
        {
          "unit": 5,
          "id": "reload-ops-helper-facts",
          "tasks": [
            "BF-MV5A62U4NP7V"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "BF-MV5A62U4NP7V": "Reload Ops helper facts when an explicit repository differs from inherited ORBIT_MAIN"
          }
        },
        {
          "unit": 6,
          "id": "unblock-queue-mark-holds",
          "tasks": [
            "EN-MV53FFUF5L20"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MV53FFUF5L20": "Unblock queue: mark holds already answered and unchanged, so /unblock stops re-asking them"
          }
        },
        {
          "unit": 7,
          "id": "reduce-git-subprocess-overhead",
          "tasks": [
            "EN-MV3XVRCS9H9H"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "EN-MV3XVRCS9H9H": "Reduce Git subprocess overhead across tasks in the actuals report"
          }
        },
        {
          "unit": 8,
          "id": "stop-the-docs-offering",
          "tasks": [
            "DO-MV4DWZQNE2IM"
          ],
          "disposition": "open",
          "end": null,
          "task_titles": {
            "DO-MV4DWZQNE2IM": "Stop the docs offering /mint-task and a Codex mint-task skill, which do not exist"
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
          "id": "536bfa33-ab22-4705-addc-7228d2d4c26d",
          "scope": "program",
          "reason": "stopping",
          "effective": "now",
          "detail": "operator requested program stop",
          "ts": "2026-10-13T22:34:40.297Z",
          "event": "held",
          "session_id": "d7a2de61-0401-4277-b7c3-c5123ecc7c60"
        }
      ],
      "retry": null,
      "response": null,
      "occupied": false,
      "startable": false
    }
  ],
  "budget": {
    "settled": 7.881659000000001,
    "outstanding": 0,
    "remaining": 242.118341,
    "cost_unknown": false,
    "uncovered_launches": 0,
    "invocations": [
      {
        "kind": "agent",
        "id": "2026-10-13-1-fixtures-0-1:01a1365c-53a6-70d1-8900-4b014ef3b77b",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-13-1-fixtures-0-1:01a13697-d20c-79f0-8648-7b329639d655",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-13-1-fixtures-0-1",
        "stage": "fixtures",
        "settled": true,
        "cost_usd": 0.695276,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-13-1-fixtures-0-2:01a136f0-271b-7a31-9b7a-c7602f2c4874",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-13-1-fixtures-0-2",
        "stage": "fixtures",
        "settled": true,
        "cost_usd": 0.467848,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-13-1-fixtures-0-3:01a13721-54a0-7de0-a830-d76795c02359",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-13-1-fixtures-0-3:01a1375d-d704-7b51-95b7-0d948d5c4425",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-13-1-fixtures-0-3",
        "stage": "fixtures",
        "settled": true,
        "cost_usd": 1.159142,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 1,
        "stage": null,
        "settled": true,
        "cost_usd": 1.09443,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 2,
        "stage": null,
        "settled": true,
        "cost_usd": 1.751882,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 3,
        "stage": null,
        "settled": true,
        "cost_usd": 1.3012750000000004,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 4,
        "stage": null,
        "settled": true,
        "cost_usd": 1.4118060000000003,
        "cost_unknown": false
      }
    ]
  },
  "forecast": {
    "cost_per_accepted_unit": null,
    "forecast_usd": null,
    "open_units": 0,
    "samples": 0,
    "unknown": 0,
    "breach": false
  },
  "limit": 1,
  "holds": [
    {
      "id": "536bfa33-ab22-4705-addc-7228d2d4c26d",
      "scope": "program",
      "reason": "stopping",
      "effective": "now",
      "detail": "operator requested program stop",
      "ts": "2026-10-13T22:34:40.297Z",
      "event": "held",
      "session_id": "d7a2de61-0401-4277-b7c3-c5123ecc7c60"
    }
  ],
  "next_wake": null,
  "metrics": {
    "program": {
      "accepted_units": 3,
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
      "cost_per_accepted_unit": 2.627219666666667,
      "cycle_time": [
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 1,
          "seconds": 3340
        },
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 2,
          "seconds": 4042
        },
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 3,
          "seconds": 3789
        },
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 4,
          "seconds": 4690
        }
      ],
      "first_pass_share": 0.6666666666666666,
      "retries": 2,
      "skipped_units": 0,
      "surface_mismatches": 0,
      "conflicts": 0,
      "escalations": {
        "product": {
          "total": 1,
          "done": 1,
          "wont_fix": 0,
          "open": 0
        }
      },
      "plan_churn": {
        "attempted": 0,
        "landed": 0,
        "failed": 0
      },
      "cache_rate": 0.9855411681730489,
      "usage_coverage": {
        "covered_runs": 3,
        "runs": 3,
        "covered_launches": 4,
        "launches": 5
      }
    },
    "stages": {
      "fixtures": {
        "accepted_units": 3,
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
        "cost_per_accepted_unit": 0.7740886666666666,
        "cycle_time": [
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 1,
            "seconds": 3340
          },
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 2,
            "seconds": 4042
          },
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 3,
            "seconds": 3789
          },
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 4,
            "seconds": 4690
          }
        ],
        "first_pass_share": 0.6666666666666666,
        "retries": 2,
        "skipped_units": 0,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {
          "product": {
            "total": 1,
            "done": 1,
            "wont_fix": 0,
            "open": 0
          }
        },
        "plan_churn": {
          "attempted": 0,
          "landed": 0,
          "failed": 0
        },
        "cache_rate": 0.9855411681730489,
        "usage_coverage": {
          "covered_runs": 3,
          "runs": 3,
          "covered_launches": 4,
          "launches": 5
        }
      },
      "fixtures-2": {
        "accepted_units": 0,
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
        "cycle_time": [],
        "first_pass_share": null,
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
        "cache_rate": null,
        "usage_coverage": {
          "covered_runs": 0,
          "runs": 0,
          "covered_launches": 0,
          "launches": 0
        }
      },
      "program-runtime": {
        "accepted_units": 0,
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
        "cycle_time": [],
        "first_pass_share": null,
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
        "cache_rate": null,
        "usage_coverage": {
          "covered_runs": 0,
          "runs": 0,
          "covered_launches": 0,
          "launches": 0
        }
      },
      "program-runtime-2": {
        "accepted_units": 0,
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
        "cycle_time": [],
        "first_pass_share": null,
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
        "cache_rate": null,
        "usage_coverage": {
          "covered_runs": 0,
          "runs": 0,
          "covered_launches": 0,
          "launches": 0
        }
      },
      "program-chain": {
        "accepted_units": 0,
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
        "cycle_time": [],
        "first_pass_share": null,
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
        "cache_rate": null,
        "usage_coverage": {
          "covered_runs": 0,
          "runs": 0,
          "covered_launches": 0,
          "launches": 0
        }
      },
      "seedling-research": {
        "accepted_units": 0,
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
        "cycle_time": [],
        "first_pass_share": null,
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
        "cache_rate": null,
        "usage_coverage": {
          "covered_runs": 0,
          "runs": 0,
          "covered_launches": 0,
          "launches": 0
        }
      },
      "ops-docs": {
        "accepted_units": 0,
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
        "cycle_time": [],
        "first_pass_share": null,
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
  "stages": [
    {
      "id": "fixtures",
      "title": "Test fixtures and CI determinism first, because every later unit gates on npm test: the Codex watcher, context-pct and live-tab fixtures, the loaded-suite watcher rows, the phase-progress cancellation handshake, fixtures kept off the live run directory, the map render speed test and the NO_COLOR colour pins"
    },
    {
      "id": "fixtures-2",
      "title": "The remaining fixture and guard fixes: style output piped to a file, the two long-path brief tests, the launcher guard pgrep error and the member boundary directive race"
    },
    {
      "id": "program-runtime",
      "title": "The program gaps the 2026-10-11-3 boundaries hit: the retry blocked by the unit's own open PR, a unit at its time cap with a finished PR, the headless supervisor losing its waiter, a headless boundary that must wait in the foreground, program stop with a dead lease, program ready ignoring the yolo grant, the worktree-owner guard on a continued session, Codex capacity as a transient block, duplicated surfaces errors, and the launch-failed naming"
    },
    {
      "id": "program-runtime-2",
      "title": "Program runtime features: the surfaces grammar's dynamic route segment and shared-surface class, the CLI version on agent-launched, the operator intervention event, supervisor and boundary overhead in the forecast, Codex token usage in the session log, the report path redaction, and handing over once the pull request is queued"
    },
    {
      "id": "program-chain",
      "title": "The waiter research note, then chaining programs durably so the next program starts when this one ends"
    },
    {
      "id": "seedling-research",
      "title": "Seedling fixes and the research notes: the seedling worktree and absolute-path mints, an authenticated second opinion, the delivery baseline and test reliability notes, then the design map pilot on Orbit's own record"
    },
    {
      "id": "ops-docs",
      "title": "The Ops surfaces left over from ops-surfaces, on the landed style module: the wordmark, the deck icon, the Markdown view, the PROGRAMS pane scroll position, Ops helper facts, the unblock queue marks, Git overhead in the actuals report, and the mint-task docs"
    }
  ],
  "admission_holds": [],
  "boundary": null,
  "worktree_wait": null,
  "waiter": null,
  "waiter_alive": false,
  "stopping": {
    "reason": "operator",
    "since": "2026-10-13T22:34:40.296Z"
  },
  "terminal": {
    "reason": "operator",
    "at": "2026-10-13T23:54:30.814Z"
  },
  "last_event": {
    "reason": "operator",
    "ts": "2026-10-13T23:54:30.814Z",
    "event": "program-stop",
    "session_id": "d7a2de61-0401-4277-b7c3-c5123ecc7c60"
  }
}
```

## Stage reports

- fixtures: no end-stage report (unfinished or superseded).
- fixtures-2: no end-stage report (unfinished or superseded).
- program-runtime: no end-stage report (unfinished or superseded).
- program-runtime-2: no end-stage report (unfinished or superseded).
- program-chain: no end-stage report (unfinished or superseded).
- seedling-research: no end-stage report (unfinished or superseded).
- ops-docs: no end-stage report (unfinished or superseded).

## Intake

### critical

- none

### minted-not-admitted

- BF-MV71BQ2ZS5FG — Reproduce and fix Claude live-tab first-title timeout under full-suite load
- BF-MV75K811GSP1 — Let the green-base gate outlast main's CI after a merge instead of stopping base-red at 20 minutes
- T-MV72Z1BV9W7Q — Make the install cancellation fixture wait for cancellation before its mutation window
- T-MV73DGN4B35J — Reproduce and fix the BACKLOG viewer PTY fixture timeout under suite load

### found-held

- none

### operator-minted

- BF-MV75JDOQFSN9 — Let the unit's green-base gate wait out an in-progress base CI run instead of ending the run base-red at 20 minutes
- EN-MV79K9ERUSC4 — Let a Socrates eval set carry sound notes: an empty flaws sidecar marks a note with no planted flaw, and every finding on it is a false accusation

### claimed-blocking-but-rejected

- none
