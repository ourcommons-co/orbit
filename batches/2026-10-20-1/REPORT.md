# Program 2026-10-20-1 report

Status snapshot at 2026-10-20T07:52:34.473Z. Accounting and coverage are as reported by `program status --json`; outstanding settlement remains explicit.

## Status and metrics

```json
{
  "program": "2026-10-20-1",
  "title": "Fixture reliability, the qualifying stage: the CI evidence collector, then the local-suite fixture fixes one unit at a time, on the frozen CI configuration",
  "outcome": "The CI evidence collector and the remaining local-suite fixture fixes are landed one unit at a time on one frozen CI configuration, and the stage report carries the collector's ten-run table, each unit's local full suites with the failing test's owner, publications per pull request by cause and the boundary holds, so the operator can read the restated gate for EN-MV9GSKJYWB8L.",
  "decision": {
    "action": "end",
    "reason": "program-complete",
    "next_wake": null
  },
  "admissions": [],
  "lanes": [
    {
      "stage": "fixtures",
      "lane": 0,
      "plan": "batches/p7-fixtures/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p7-fixtures",
        "title": "Fixture reliability: the CI evidence collector, then the local-suite fixture fixes, the fired ones first and the tests/ops-ui.test.mjs units last",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p7-fixtures/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p7-fixtures-unit-{unit}",
          "branch": "feat/p7-fixtures-unit-{unit}"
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
            "id": "ci-evidence-collector",
            "title": "CI evidence collector: the ten most recent ordinary pull request runs as a table and JSON",
            "scope": {
              "tasks": [
                "CH-MVFXPHQSKJDS"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MVFXPHQSKJDS holds and its check commands pass, its suite-green criterion as standing decision 1 allows.",
              "CH-MVFXPHQSKJDS is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection).",
              "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief.",
              "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product.",
              "The table also reports a job-close delay: a job whose completed_at is more than 60 s after its last step completed, named with the job and seconds. A fixture built from run 39280507122 (scope's last step ended 15:46:42, the job closed 15:50:29, docs/research/gate-reachability.md) proves it, since the dependency-edge rule alone misses that stall.",
              "For each pull request in the window the collector also reports every run and attempt that pull request published, not only the runs inside the window, so the 1.35 attempts-per-PR rule can be read from it; or docs/BATCH.md says the collector does not read that rule and names what does."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "launcher-guard-pgrep",
            "title": "Investigate the intermittent pgrep internal error in the launcher guard fixture",
            "scope": {
              "tasks": [
                "T-MV46V1SL0M3S"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MV46V1SL0M3S holds and its check commands pass, its suite-green criterion as standing decision 1 allows.",
              "T-MV46V1SL0M3S is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection).",
              "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief.",
              "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "file-opener-suite-load",
            "title": "Reproduce and remove the intermittent file-opener CLI test failure under suite load",
            "scope": {
              "tasks": [
                "BF-MV8253FXXRAX"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV8253FXXRAX holds and its check commands pass, its suite-green criterion as standing decision 1 allows.",
              "BF-MV8253FXXRAX is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection).",
              "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief.",
              "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "worktrees-hold-age-clock",
            "title": "Control the WORKTREES by-path hold age fixture across minute boundaries",
            "scope": {
              "tasks": [
                "BF-MVBQBCTS9FW7"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVBQBCTS9FW7 holds and its check commands pass, its suite-green criterion as standing decision 1 allows.",
              "BF-MVBQBCTS9FW7 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection).",
              "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief.",
              "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "load-wait-notice-clock",
            "title": "Control heavy-slot wait-notice holder ages across the 130-second boundary",
            "scope": {
              "tasks": [
                "BF-MVC2RIVBAL7X"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVC2RIVBAL7X holds and its check commands pass, its suite-green criterion as standing decision 1 allows.",
              "BF-MVC2RIVBAL7X is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection).",
              "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief.",
              "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "resident-startup-ack-drain",
            "title": "Drain pending resident fixture searches when startup acknowledgement fails",
            "scope": {
              "tasks": [
                "BF-MVCBI89SXSQ7"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVCBI89SXSQ7 holds and its check commands pass, its suite-green criterion as standing decision 1 allows.",
              "BF-MVCBI89SXSQ7 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection).",
              "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief.",
              "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "pty-teardown-drain",
            "title": "Drain the PTY master while reaping in the pty-run and ops-ui PTY harness teardowns",
            "scope": {
              "tasks": [
                "BF-MVEPBTQN4A6M"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVEPBTQN4A6M holds and its check commands pass, its suite-green criterion as standing decision 1 allows.",
              "BF-MVEPBTQN4A6M is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection).",
              "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief.",
              "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "phase-progress-clock",
            "title": "Control the phase-progress fixture clock across elapsed-second boundaries",
            "scope": {
              "tasks": [
                "BF-MVC2RIQE4V7R"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVC2RIQE4V7R holds and its check commands pass, its suite-green criterion as standing decision 1 allows.",
              "BF-MVC2RIQE4V7R is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection).",
              "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief.",
              "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "fzf-sibling-producers",
            "title": "Prevent sibling Ops Node producers from restoring fzf terminal modes",
            "scope": {
              "tasks": [
                "T-MVCBNBORMWYQ"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVCBNBORMWYQ holds and its check commands pass, its suite-green criterion as standing decision 1 allows.",
              "T-MVCBNBORMWYQ is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"Local suites\" list: for each local full suite the unit ran, the command, the revision, start and end in UTC, the exit status, the `orbit load check --json` readings taken just before and just after it (each also appends a load-history sample) and, for a red, each failing test with the open task that owns it or \"unowned\"; and a \"CI attempts\" list giving each publication after the first its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection).",
              "Standing decision 1 of program 2026-10-20-1 (batches/2026-10-20-1/PROGRAM.md): when every failing test of a local full suite is owned by another open task, fails as that task records it (same test and assertion), and sits in a file the unit's diff does not change, the unit records it as above and proceeds, and its suite-green evidence is the green ci-ok run on its final head; any other local red follows the agent brief.",
              "The unit changes nothing under .github/, tests/helpers/ci-shard.mjs, tests/helpers/ci-timings.mjs, tests/helpers/ci-timings-budget.mjs or tests/fixtures/ci-timings.json (standing decision 3); a task that needs one stops and routes it as product."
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
          "id": "ci-evidence-collector",
          "tasks": [
            "CH-MVFXPHQSKJDS"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 1,
            "pr": 453,
            "merge_sha": "5e1f4ed5e2f50eee78785e8246fe5686a048b20b",
            "closed": [
              "CH-MVFXPHQSKJDS"
            ],
            "routed": [],
            "found": [
              "Under BATCH, tests/base-verdict.test.mjs `the reader uses the configured integration branch when --base is omitted` inherits CHAIN_REPO_ROOT; chain/base-verdict.mjs:263 overrides its scratch trunk config with main (assertion main !== trunk). Removing only CHAIN_REPO_ROOT makes the named test pass; source fix is outside this unit."
            ],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 1,
            "usage": {
              "input": 215567,
              "cache_creation": 0,
              "cache_read": 13482624,
              "output": 57873
            },
            "cost_usd": null,
            "ts": "2026-10-20T02:48:54Z",
            "event": "unit-end",
            "session_id": "01a15714-1583-7522-b874-45e675ef7183",
            "run_id": "2026-10-20-1-fixtures-0-1"
          },
          "task_titles": {
            "CH-MVFXPHQSKJDS": "CI evidence collector: the ten most recent ordinary pull request runs as a table and JSON, with first-attempt ci-ok, last test job, attempts and dependency-edge delays"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "launcher-guard-pgrep",
          "tasks": [
            "T-MV46V1SL0M3S"
          ],
          "disposition": "skipped",
          "end": {
            "unit": 2,
            "pr": 455,
            "merge_sha": null,
            "closed": [],
            "routed": [
              "T-MV46V1SL0M3S"
            ],
            "found": [
              "Minted T-MVG3L1RLO06J (slot 2): sibling ASCII pgrep probes inherit multibyte locales; the existing launcher generic probe-error path still maps inspection failures to guard=none.",
              "Minted T-MVG3L1VVIZOK (slot 3): an existing empty load-history lock prevents samples while load check JSON still reports fit and exits 0; both suite readings have this explicit history gap.",
              "Minted T-MVG44YQFNNVZ (slot 4): the unowned handoff clipboard-copy case failed with ENOENT copied.txt after 3084.629 ms; a delayed helper reproduces missing copy while save succeeds; blocks AC2.",
              "Minted T-MVG44YUNBBCO (slot 5): the unowned Codex watcher case failed with no first title; a controlled 5500 ms title-helper delay reproduces [] / 0 !== 1 after readiness; blocks AC2."
            ],
            "minted": [
              "T-MVG3L1RLO06J",
              "T-MVG3L1VVIZOK",
              "T-MVG44YQFNNVZ",
              "T-MVG44YUNBBCO"
            ],
            "lesson": "none",
            "cost_usd": null,
            "usage": {
              "input": 247043,
              "cache_creation": 0,
              "cache_read": 12744960,
              "output": 63354
            },
            "ts": "2026-10-20T03:25:48Z",
            "event": "unit-end",
            "session_id": "01a15737-6e23-7c03-bff5-9e284d6313c1",
            "run_id": "2026-10-20-1-fixtures-0-1"
          },
          "task_titles": {
            "T-MV46V1SL0M3S": "Investigate the intermittent pgrep internal error in the launcher guard fixture"
          },
          "task_depends": {
            "T-MV46V1SL0M3S": [
              "T-MVG44YQFNNVZ",
              "T-MVG44YUNBBCO"
            ]
          }
        },
        {
          "unit": 3,
          "id": "file-opener-suite-load",
          "tasks": [
            "BF-MV8253FXXRAX"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 3,
            "pr": 457,
            "merge_sha": "46a3ab609adcac71beba2606d722b51f30e5bfbb",
            "closed": [
              "BF-MV8253FXXRAX"
            ],
            "routed": [],
            "found": [
              "Minted T-MVG580GJALGW (slot 7): the persistent-viewer fixture assumes its two-second child lifetime outlasts the parent assertion; a controlled 2500 ms parent pause after CLI return reproduces true !== false."
            ],
            "minted": [
              "T-MVG580GJALGW"
            ],
            "lesson": "none",
            "cost_usd": null,
            "ci_attempts": 1,
            "usage": {
              "input": 154330,
              "cache_creation": 0,
              "cache_read": 8361984,
              "output": 29402
            },
            "ts": "2026-10-20T04:05:17Z",
            "event": "unit-end",
            "session_id": "01a15767-6d3f-7793-9f67-9d2fe5e34f4d",
            "run_id": "2026-10-20-1-fixtures-0-2"
          },
          "task_titles": {
            "BF-MV8253FXXRAX": "Reproduce intermittent file-opener CLI test failure under suite load"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "worktrees-hold-age-clock",
          "tasks": [
            "BF-MVBQBCTS9FW7"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 4,
            "pr": 458,
            "merge_sha": "2c6dcf76f53afe77d6beb6919120b6f76b936436",
            "closed": [
              "BF-MVBQBCTS9FW7"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 194553,
              "cache_creation": 0,
              "cache_read": 12890496,
              "output": 37882
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-20T04:33:21Z",
            "event": "unit-end",
            "session_id": "01a1577c-ffe3-74a3-8b13-ac6e5c94191f",
            "run_id": "2026-10-20-1-fixtures-0-2"
          },
          "task_titles": {
            "BF-MVBQBCTS9FW7": "Control WORKTREES by-path hold age fixture across minute boundaries"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "load-wait-notice-clock",
          "tasks": [
            "BF-MVC2RIVBAL7X"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 5,
            "pr": 459,
            "merge_sha": "b9416db29e7ebc3fb032d291d346226c7b180f77",
            "closed": [
              "BF-MVC2RIVBAL7X"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 162471,
              "cache_creation": 0,
              "cache_read": 6670464,
              "output": 25021
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-20T04:56:55Z",
            "event": "unit-end",
            "session_id": "01a15796-d548-7ce2-8717-6fee5d320ada",
            "run_id": "2026-10-20-1-fixtures-0-2"
          },
          "task_titles": {
            "BF-MVC2RIVBAL7X": "Control heavy-slot wait-notice holder ages across the 130-second boundary"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "resident-startup-ack-drain",
          "tasks": [
            "BF-MVCBI89SXSQ7"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 6,
            "pr": 460,
            "merge_sha": "ddea1dfc0c394892b5366fcc57da0a1767710bd3",
            "closed": [
              "BF-MVCBI89SXSQ7"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 160542,
              "cache_creation": 0,
              "cache_read": 9293440,
              "output": 32540
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-20T05:23:26Z",
            "event": "unit-end",
            "session_id": "01a157ac-3034-7dd0-8b77-2d3c390aae3f",
            "run_id": "2026-10-20-1-fixtures-0-2"
          },
          "task_titles": {
            "BF-MVCBI89SXSQ7": "Drain pending resident fixture searches when startup acknowledgement fails"
          },
          "task_depends": {}
        },
        {
          "unit": 7,
          "id": "pty-teardown-drain",
          "tasks": [
            "BF-MVEPBTQN4A6M"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 7,
            "pr": 461,
            "merge_sha": "0feab98338ceee93ef3e170193484a35fa19fe7c",
            "closed": [
              "BF-MVEPBTQN4A6M"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 161783,
              "cache_creation": 0,
              "cache_read": 8375424,
              "output": 45983
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-20T05:53:36Z",
            "event": "unit-end",
            "session_id": "01a157c4-9c13-7343-8fd6-6840f6f83c5d",
            "run_id": "2026-10-20-1-fixtures-0-2"
          },
          "task_titles": {
            "BF-MVEPBTQN4A6M": "Drain the PTY master while reaping in the pty-run and ops-ui PTY harness teardowns"
          },
          "task_depends": {}
        },
        {
          "unit": 8,
          "id": "phase-progress-clock",
          "tasks": [
            "BF-MVC2RIQE4V7R"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 8,
            "pr": 462,
            "merge_sha": "263d70ceff534ba67e4984c09bbf8b4820f9a2dd",
            "closed": [
              "BF-MVC2RIQE4V7R"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 182859,
              "cache_creation": 0,
              "cache_read": 6292480,
              "output": 20420
            },
            "cost_usd": null,
            "ci_attempts": 2,
            "ts": "2026-10-20T06:41:36Z",
            "event": "unit-end",
            "session_id": "01a157f5-4b6f-7243-84dd-d0f40a1a4efd",
            "run_id": "2026-10-20-1-fixtures-0-3"
          },
          "task_titles": {
            "BF-MVC2RIQE4V7R": "Control the phase-progress fixture clock across elapsed-second boundaries"
          },
          "task_depends": {}
        },
        {
          "unit": 9,
          "id": "fzf-sibling-producers",
          "tasks": [
            "T-MVCBNBORMWYQ"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 9,
            "pr": 465,
            "merge_sha": "c6c712dd11e18bbd6bdba2131aa20ffc6f546c4b",
            "closed": [
              "T-MVCBNBORMWYQ"
            ],
            "routed": [],
            "found": [
              "Minted BF-MVGBTJ7MX432 (slot 8): a controlled UNBLOCK producer error restores canonical/echo beneath real fzf at ops/ops_menu.zsh:785; remaining TOKENS/LOAD/PROGRAMS/configured Node MERGE QUEUE streams need separate caller reproductions. No remaining unit depends on this work."
            ],
            "minted": [
              "BF-MVGBTJ7MX432"
            ],
            "lesson": "none",
            "usage": {
              "input": 236798,
              "cache_creation": 0,
              "cache_read": 16714752,
              "output": 46520
            },
            "cost_usd": null,
            "ci_attempts": 1,
            "ts": "2026-10-20T07:18:31Z",
            "event": "unit-end",
            "session_id": "01a1580c-4845-7923-b018-fa98576e0d7e",
            "run_id": "2026-10-20-1-fixtures-0-3"
          },
          "task_titles": {
            "T-MVCBNBORMWYQ": "Prevent sibling Ops Node producers from restoring fzf terminal modes"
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
    "settled": 17.229113,
    "outstanding": 0,
    "remaining": 57.770887,
    "cost_unknown": true,
    "uncovered_launches": 0,
    "invocations": [
      {
        "kind": "agent",
        "id": "2026-10-20-1-fixtures-0-1:01a15714-1583-7522-b874-45e675ef7183",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-1-fixtures-0-1:01a15737-6e23-7c03-bff5-9e284d6313c1",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-20-1-fixtures-0-1",
        "stage": "fixtures",
        "settled": true,
        "cost_usd": 0.646567,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-20-1-fixtures-0-2:01a15767-6d3f-7793-9f67-9d2fe5e34f4d",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-1-fixtures-0-2:01a1577c-ffe3-74a3-8b13-ac6e5c94191f",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-1-fixtures-0-2:01a15796-d548-7ce2-8717-6fee5d320ada",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-1-fixtures-0-2:01a157ac-3034-7dd0-8b77-2d3c390aae3f",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-1-fixtures-0-2:01a157c4-9c13-7343-8fd6-6840f6f83c5d",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-1-fixtures-0-2:01a157e0-57d5-72c0-8a65-5df000f8891b",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-20-1-fixtures-0-2",
        "stage": "fixtures",
        "settled": true,
        "cost_usd": 1.242585,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-20-1-fixtures-0-3:01a157f5-4b6f-7243-84dd-d0f40a1a4efd",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-20-1-fixtures-0-3:01a1580c-4845-7923-b018-fa98576e0d7e",
        "stage": "fixtures",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-20-1-fixtures-0-3",
        "stage": "fixtures",
        "settled": true,
        "cost_usd": 0.593699,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 1,
        "stage": null,
        "settled": true,
        "cost_usd": 0.626923,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 2,
        "stage": null,
        "settled": true,
        "cost_usd": 0.895348,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 3,
        "stage": null,
        "settled": true,
        "cost_usd": 2.7374050000000003,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 4,
        "stage": null,
        "settled": true,
        "cost_usd": 0.20011700000000054,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 5,
        "stage": null,
        "settled": true,
        "cost_usd": 2.2864689999999994,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 6,
        "stage": null,
        "settled": true,
        "cost_usd": 8,
        "cost_unknown": true
      }
    ]
  },
  "forecast": {
    "cost_per_accepted_unit": null,
    "overhead_usd": 1.1536391250000002,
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
      "cost_per_accepted_unit": 2.153639125,
      "cycle_time": [
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 1,
          "seconds": 2153
        },
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 2,
          "seconds": 1903
        },
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 3,
          "seconds": 1287
        },
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 4,
          "seconds": 1548
        },
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 5,
          "seconds": 1286
        },
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 6,
          "seconds": 1467
        },
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 7,
          "seconds": 1662
        },
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 8,
          "seconds": 1294
        },
        {
          "stage": "fixtures",
          "lane": 0,
          "unit": 9,
          "seconds": 2045
        }
      ],
      "first_pass_share": 0.875,
      "retries": 1,
      "skipped_units": 1,
      "surface_mismatches": 1,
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
      "cache_rate": 0.9823134263679841,
      "usage_coverage": {
        "covered_runs": 3,
        "runs": 3,
        "covered_launches": 9,
        "launches": 10
      }
    },
    "stages": {
      "fixtures": {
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
        "cost_per_accepted_unit": 0.310356375,
        "cycle_time": [
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 1,
            "seconds": 2153
          },
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 2,
            "seconds": 1903
          },
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 3,
            "seconds": 1287
          },
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 4,
            "seconds": 1548
          },
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 5,
            "seconds": 1286
          },
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 6,
            "seconds": 1467
          },
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 7,
            "seconds": 1662
          },
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 8,
            "seconds": 1294
          },
          {
            "stage": "fixtures",
            "lane": 0,
            "unit": 9,
            "seconds": 2045
          }
        ],
        "first_pass_share": 0.875,
        "retries": 1,
        "skipped_units": 1,
        "surface_mismatches": 1,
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
        "cache_rate": 0.9823134263679841,
        "usage_coverage": {
          "covered_runs": 3,
          "runs": 3,
          "covered_launches": 9,
          "launches": 10
        }
      }
    }
  },
  "interventions": [],
  "shared": [],
  "stages": [
    {
      "id": "fixtures",
      "title": "Fixtures: the CI evidence collector, the two fixtures that fired locally, the source-review and negative-path fixes, then the three tests/ops-ui.test.mjs units",
      "outcome": "Nine units land one after another on the frozen configuration, each pull request recording its local full suites and CI attempts by cause, and the stage-end report prints the collector's ten-run table beside that record."
    }
  ],
  "admission_holds": [],
  "boundary": {
    "lease": 6,
    "session_id": "fd312879-91e4-4932-9d94-d3a787e1ccfc",
    "pid": 64086,
    "since": "2026-10-20T07:47:57.930Z",
    "cost_before": 6.992535,
    "worktree": "<worktrees>/program-2026-10-20-1-boundary"
  },
  "boundary_alive": false,
  "worktree_wait": null,
  "waiter": null,
  "waiter_alive": false,
  "stopping": null,
  "terminal": null,
  "last_event": {
    "stage": "fixtures",
    "units_done": 8,
    "cost_usd": 11.67,
    "clean": false,
    "report": "report-fixtures.md",
    "ts": "2026-10-20T07:52:26.603Z",
    "event": "stage-end",
    "session_id": "fd312879-91e4-4932-9d94-d3a787e1ccfc"
  }
}
```

## Stage reports

- [fixtures](report-fixtures.md)

## Intake

### critical

- none

### minted-not-admitted

- BF-MVG370I0IZ3D — base-verdict's configured-base reader prefers an inherited CHAIN\_REPO\_ROOT over the repository it is given
- BF-MVGBTJ7MX432 — Isolate remaining Ops view producers from fzf terminal modes
- NF-MVG4OFU8MLYQ — verify-intake can confirm a blocks claim on a suite-green criterion
- T-MVG3L1RLO06J — Keep sibling ASCII pgrep probes valid beside non-UTF-8 argv
- T-MVG3L1VVIZOK — Expose failed load-history appends and document safe abandoned-lock recovery
- T-MVG44YQFNNVZ — Investigate the clipboard-copy fixture losing copied.txt under full-suite load
- T-MVG44YUNBBCO — Remove the Codex rollout fixture's first-title failure under helper startup delay
- T-MVG580GJALGW — Control the persistent-viewer fixture lifetime across parent scheduling pauses

### found-held

- none

### operator-minted

- none

### claimed-blocking-but-rejected

- T-MVG44YQFNNVZ — Investigate the clipboard-copy fixture losing copied.txt under full-suite load — No claim names an unfinished planned acceptance criterion
- T-MVG44YUNBBCO — Remove the Codex rollout fixture's first-title failure under helper startup delay — No claim names an unfinished planned acceptance criterion
