# Program 2026-10-21-2 report

Status snapshot at 2026-10-21T12:48:50.019Z. Accounting and coverage are as reported by `program status --json`; outstanding settlement remains explicit.

## Status and metrics

```json
{
  "program": "2026-10-21-2",
  "title": "The affected-test loop's gaps and the ops-ui fixture's isolation: three selection fixes, three fixture fixes and the merge-friendly extra map, one unit at a time",
  "outcome": "Seven units land one after another on the affected-test loop: a change to chain/launch.mjs, to a runtime file the docs test reads, or to an asserted doc selects the tests that would catch it before CI; tests/ops-ui.test.mjs's fixture ends every zsh it spawns, runs no real claude and tolerates a reused PID; and the extra map takes a form concurrent pull requests add to without conflict, which the installed reader still reads. The stage report reads each unit's pull request run with the collector's table, publications by cause, the rolling attempts-per-PR window since EN-MV9GSKJYWB8L, the turnaround reading on the loop program 2026-10-21-1 built, and whether the stage ran unattended through program-stop.",
  "decision": {
    "action": "end",
    "reason": "program-complete",
    "next_wake": null
  },
  "admissions": [],
  "lanes": [
    {
      "stage": "affected-loop",
      "lane": 0,
      "plan": "batches/p10-affected-loop/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p10-affected-loop",
        "title": "The affected-test loop's gaps and the ops-ui fixture's isolation: the launch wrapper's rows, the docs test's rows and guard, docs selection, three ops-ui fixture fixes, then the merge-friendly extra map",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p10-affected-loop/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p10-affected-loop-unit-{unit}",
          "branch": "feat/p10-affected-loop-unit-{unit}"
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
          "model": "claude-opus-5-5[1m]"
        },
        "units": [
          {
            "id": "launch-wrapper-rows",
            "title": "orbit test affected selects the run and readiness tests that execute chain/launch.mjs",
            "scope": {
              "tasks": [
                "BF-MVHQWA9652XJ"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVHQWA9652XJ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVHQWA9652XJ is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The rows are added to tests/fixtures/review-coverage-extra.json in its current form (one JSON object whose value is a test path or a list of them), the file the installed copy's `orbit test affected` (ops/test_affected.mjs at cc922c5) reads from the worktree, so the selection is live for the stage's later units; nothing under ops/ changes. The new form is unit 7's."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "docs-test-rows-and-guard",
            "title": "The runtime files tests/operator-docs.test.mjs reads or imports select it, and a guard refuses an unrecorded one",
            "scope": {
              "tasks": [
                "T-MVHB6MHIH3OW"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVHB6MHIH3OW holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVHB6MHIH3OW is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The rows are added to tests/fixtures/review-coverage-extra.json in its current form, as unit 1's line says, so the installed copy's reader selects tests/operator-docs.test.mjs for those files from this unit's merge on; the guard lives in tests/operator-docs.test.mjs beside its claim-check attribution test. Runtime files only: docs/** paths the docs test reads are unit 3's (BF-MVHPZWXCYKXP), and the unit says so in the pull request if it finds them cheap and leaves them anyway."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "docs-selection",
            "title": "A docs/** or brief-text change selects the suite tests that assert that text",
            "scope": {
              "tasks": [
                "BF-MVHPZWXCYKXP"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVHPZWXCYKXP holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVHPZWXCYKXP is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Of the task's two forms (a map row per asserted doc in tests/fixtures/review-coverage-extra.json, or a rule in ops/test_affected.mjs), rows the installed copy's reader already reads are preferred, because they select in-stage. If the unit also changes ops/test_affected.mjs, the pull request body's first paragraph says which part of the docs selection is live in-stage from the rows and which part waits for the operator's `orbit update`, so the stage report can name the update point. The chain/briefs/*.md rows are checked against the tests that assert their text, as the task says."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "pty-teardown-eperm",
            "title": "The PTY teardown probe treats EPERM on a reused PID as absence",
            "scope": {
              "tasks": [
                "BF-MVGE7RU9ONX8"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVGE7RU9ONX8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVGE7RU9ONX8 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is confined to tests/ops-ui.test.mjs (the fixture's probe), so the standing decision's ops-ui rerun rule does not apply to this unit: an ops-ui red on CI is a fix round or follows the agent brief, and the pull request says which."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "zsh-runs-tracked",
            "title": "Every zsh a zshFixture test spawns is ended at teardown, including the two outside fx.run",
            "scope": {
              "tasks": [
                "BF-MVHDYJIS5B1X"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVHDYJIS5B1X holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVHDYJIS5B1X is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is confined to tests/ops-ui.test.mjs (the fixture and its two call sites), so the standing decision's ops-ui rerun rule does not apply to this unit: an ops-ui red on CI is a fix round or follows the agent brief, and the pull request says which. Unit 4's probe change is in the base this unit starts from."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "stubs-survive-resource",
            "title": "zshFixture's stubs hold across ops re-sourcing agents.zsh, so no real claude agents --json runs in tests",
            "scope": {
              "tasks": [
                "BF-MVHDYJN6V8F4"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVHDYJN6V8F4 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVHDYJN6V8F4 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The task's AC1 uses a fake `claude` on the fixture's PATH as the detector (it logs its argv, and no `agents --json` call may be logged), so the fake binary is not the fix: the stubs must stay in force across `ops` re-sourcing ops/agents.zsh. The two shapes the task names for that (a fixture hook ops/agents.zsh sources after it loads, named by an environment variable; or a test variable under which ops/ops_menu.zsh skips the re-source) each edit one zsh file, both inside the lane's surfaces; the unit runs `zsh -n` on the file it edits and says in the pull request which shape it took and why, and the hook or variable is inert outside tests."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "extra-map-merge-friendly",
            "title": "The coverage map's extra rows take a form concurrent pull requests can add to without conflict, which the installed reader still reads",
            "scope": {
              "tasks": [
                "CH-MVHVEQ9A9D2D"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MVHVEQ9A9D2D holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "CH-MVHVEQ9A9D2D is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-2 (batches/2026-10-21-2/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The installed copy's reader keeps selecting the extra rows from the merged tree: the form the unit chooses is one that ops/test_affected.mjs at cc922c5 reads unchanged (a single JSON object at tests/fixtures/review-coverage-extra.json, whatever its layout), or the unit keeps that file as a reader-compatible artefact of the new form (generated or a union, checked by a test), so no window opens between this merge and the operator's `orbit update` in which a dispatched unit selects fewer tests. The unit proves it from its worktree with the installed `orbit test affected` on a scratch change to a path that has an extra row, and the pull request body's first paragraph quotes that selection. A form the installed reader cannot read is outside the unit's choice; if the task's AC1 and AC2 cannot both be met inside that constraint, the unit routes CH-MVHVEQ9A9D2D as product with the two shapes it tried rather than landing either. This unit runs last so units 1 to 3's rows are in the base it carries over."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "launch-wrapper-rows",
          "tasks": [
            "BF-MVHQWA9652XJ"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVHQWA9652XJ"
            ],
            "routed": [],
            "found": [
              "plugin/lib/launch-lock.mjs maps only to tests/start.test.mjs, but chain/launch.mjs runs its lockedCommand in every test that executes the wrapper (run, ready, program, program-dry-launch, chain-usage, design-map-study, chain-isolation), so a launch-lock change can pass the affected selection and fail those in CI."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 1,
            "pr": 527,
            "merge_sha": "c3910aa74ad543c2244395a67018a35bc11ecdff",
            "ci_attempts": 1,
            "usage": {
              "input": 96,
              "cache_creation": 105898,
              "cache_read": 4381831,
              "output": 27799,
              "cache_creation_5m": 0,
              "cache_creation_1h": 105898,
              "first_request": {
                "input": 2,
                "cache_creation": 24470,
                "cache_read": 10719,
                "output": 476,
                "cache_creation_5m": 0,
                "cache_creation_1h": 24470
              }
            },
            "cost_usd": 2.279914,
            "throttled": 0,
            "ts": "2026-10-21T10:27:43Z",
            "event": "unit-end",
            "session_id": "6be66b25-79b4-437b-aa5c-26ccadb395c3",
            "run_id": "2026-10-21-2-affected-loop-0-1"
          },
          "task_titles": {
            "BF-MVHQWA9652XJ": "orbit test affected misses run and readiness execution tests for chain/launch.mjs"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "docs-test-rows-and-guard",
          "tasks": [
            "T-MVHB6MHIH3OW"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVHB6MHIH3OW"
            ],
            "routed": [],
            "minted": [],
            "lesson": "none",
            "found": [
              "plugin/lib/launch-lock.mjs maps only to tests/start.test.mjs, but chain/launch.mjs runs its lockedCommand in every test that executes the wrapper (run, ready, program, program-dry-launch, chain-usage, design-map-study, chain-isolation), so a launch-lock change can pass the affected selection and fail those in CI (carried from unit 1).",
              "tests/operator-docs.test.mjs asserts the text of test files (tests/program.test.mjs, tests/ready.test.mjs, tests/ops-chain-watch.test.mjs, tests/config.test.mjs, tests/scan.test.mjs), but a change to one selects only itself, so renaming a pinned test name fails operator-docs first in CI.",
              "tests/operator-docs.test.mjs's \"nothing under chain/ styles it\" test walks every chain/**/*.mjs with readdirSync, a path the literal guard cannot see, so an escape added to an unrowed chain module fails it first in CI.",
              "chain/briefs/AGENT.md's one-shell start runs `git worktree add \"$WORKTREE\" -b \"$BRANCH\"`, whose command text names neither the literal path nor the branch, so plugin/hooks/worktree-claim.mjs does not lock the new worktree and in yolo the rule-bypass guard refuses every edit in it until the agent enters it with EnterWorktree (path).",
              "tests/jev-retrieval.test.mjs reads the text of every tracked file to keep the jev prototype unreferenced, but no map row selects it for a change outside the experiment, so a row or line spelling its path anywhere passes `orbit test affected` and fails first in CI (PR #530's first run)."
            ],
            "unit": 2,
            "pr": 530,
            "merge_sha": "75407c1aaa93414268461d3b057725048a8a631e",
            "ci_attempts": 2,
            "usage": {
              "input": 192,
              "cache_creation": 168896,
              "cache_read": 12926247,
              "output": 51970,
              "cache_creation_5m": 0,
              "cache_creation_1h": 168896,
              "first_request": {
                "input": 2,
                "cache_creation": 22897,
                "cache_read": 12506,
                "output": 591,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22897
              }
            },
            "cost_usd": 4.976585,
            "throttled": 0,
            "ts": "2026-10-21T10:55:44Z",
            "event": "unit-end",
            "session_id": "c30010bf-6e77-4767-b827-6052843590ec",
            "run_id": "2026-10-21-2-affected-loop-0-1"
          },
          "task_titles": {
            "T-MVHB6MHIH3OW": "tests/operator-docs.test.mjs reads and imports runtime files whose coverage rows name another test, so orbit test affected misses it"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "docs-selection",
          "tasks": [
            "BF-MVHPZWXCYKXP"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVHPZWXCYKXP"
            ],
            "routed": [],
            "found": [
              "tests/operator-docs.test.mjs checks the links and anchors of every docs/**/*.md and README.md through a readdirSync walk, so editing a heading or link in a doc no test reads by path selects nothing locally and a broken anchor fails first in CI; a row per walked doc would make every new doc fail the guard instead, so it wants a reader rule or a config-named docs test.",
              "the R16 doc guard lives in tests/review-inventory.test.mjs, which a changed test file does not select, so a test that starts reading a doc without a row passes orbit test affected and fails first in CI unless the unit runs review-inventory (every p10 unit's plan checks do)."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 3,
            "pr": 533,
            "merge_sha": "3773f2c68f3a25da71d13854a20b2919ead599bf",
            "ci_attempts": 1,
            "usage": {
              "input": 168,
              "cache_creation": 185862,
              "cache_read": 11871928,
              "output": 59609,
              "cache_creation_5m": 0,
              "cache_creation_1h": 185862,
              "first_request": {
                "input": 2,
                "cache_creation": 22975,
                "cache_read": 12505,
                "output": 141,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22975
              }
            },
            "cost_usd": 5.054134,
            "throttled": 0,
            "ts": "2026-10-21T11:17:03Z",
            "event": "unit-end",
            "session_id": "1ce7a338-5712-497f-afa9-97e8e2bc34a7",
            "run_id": "2026-10-21-2-affected-loop-0-1"
          },
          "task_titles": {
            "BF-MVHPZWXCYKXP": "orbit test affected selects no test for a docs/** or brief-text change, though suite tests assert that text"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "pty-teardown-eperm",
          "tasks": [
            "BF-MVGE7RU9ONX8"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVGE7RU9ONX8"
            ],
            "routed": [],
            "found": [
              "tests/ops-ui.test.mjs's PTY teardown probe (sessionAbsent) still counts a PID or group id reused by another process of the same user as the surviving session (kill answers success, and ps shows this uid), so on a busy machine that reuse fails the test after waitSessionAbsent's 2 s; matching the session's command (its marker) would close it."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 4,
            "pr": 535,
            "merge_sha": "e94d3f007d54d7ecb379a798fe157d0dbfeaaf65",
            "ci_attempts": 1,
            "usage": {
              "input": 86,
              "cache_creation": 97697,
              "cache_read": 3695269,
              "output": 22977,
              "cache_creation_5m": 0,
              "cache_creation_1h": 97697,
              "first_request": {
                "input": 2,
                "cache_creation": 22950,
                "cache_read": 12505,
                "output": 124,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22950
              }
            },
            "cost_usd": 1.980514,
            "throttled": 0,
            "ts": "2026-10-21T11:38:00Z",
            "event": "unit-end",
            "session_id": "101093ab-e516-4a7a-8e2f-4b1aa66fa2ad",
            "run_id": "2026-10-21-2-affected-loop-0-1"
          },
          "task_titles": {
            "BF-MVGE7RU9ONX8": "PTY teardown fixture's absence probe fails on EPERM when the reaped session's PID is reused by another user's process"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "zsh-runs-tracked",
          "tasks": [
            "BF-MVHDYJIS5B1X"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVHDYJIS5B1X"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 5,
            "pr": 538,
            "merge_sha": "53b8d5f996fafff373ed07d6ffbd0bc3c6ca5320",
            "ci_attempts": 1,
            "usage": {
              "input": 96,
              "cache_creation": 103414,
              "cache_read": 4290385,
              "output": 22170,
              "cache_creation_5m": 0,
              "cache_creation_1h": 103414,
              "first_request": {
                "input": 2,
                "cache_creation": 21238,
                "cache_read": 12505,
                "output": 124,
                "cache_creation_5m": 0,
                "cache_creation_1h": 21238
              }
            },
            "cost_usd": 2.129173,
            "throttled": 0,
            "ts": "2026-10-21T11:56:30Z",
            "event": "unit-end",
            "session_id": "82207063-63e7-49e0-b31e-ce56f938cdb0",
            "run_id": "2026-10-21-2-affected-loop-0-1"
          },
          "task_titles": {
            "BF-MVHDYJIS5B1X": "tests/ops-ui.test.mjs: zsh runs a zshFixture test spawns itself, outside fx.run, are not ended at teardown"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "stubs-survive-resource",
          "tasks": [
            "BF-MVHDYJN6V8F4"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVHDYJN6V8F4"
            ],
            "routed": [],
            "found": [
              "zshFixture stubs five live-agent probes but not _agent_holds, so _wt_clean's _wt_probe (the menu's clean-up pane builds it) still runs the real ops/agent_holds.mjs on the fixture's main checkout under every ops test; adding it to the OPS_TEST_STUBS file would close it."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 6,
            "pr": 539,
            "merge_sha": "4be4b71a8cd0e5ca1bf4df672489304afc6cd57f",
            "ci_attempts": 1,
            "usage": {
              "input": 188,
              "cache_creation": 151701,
              "cache_read": 10864813,
              "output": 45675,
              "cache_creation_5m": 0,
              "cache_creation_1h": 151701,
              "first_request": {
                "input": 2,
                "cache_creation": 21238,
                "cache_read": 12505,
                "output": 124,
                "cache_creation_5m": 0,
                "cache_creation_1h": 21238
              }
            },
            "cost_usd": 4.300823,
            "throttled": 0,
            "ts": "2026-10-21T12:14:39Z",
            "event": "unit-end",
            "session_id": "82207063-63e7-49e0-b31e-ce56f938cdb0",
            "run_id": "2026-10-21-2-affected-loop-0-1"
          },
          "task_titles": {
            "BF-MVHDYJN6V8F4": "tests/ops-ui.test.mjs: ops re-sources agents.zsh each loop, undoing zshFixture's stubs, so the real claude agents --json runs in tests"
          },
          "task_depends": {}
        },
        {
          "unit": 7,
          "id": "extra-map-merge-friendly",
          "tasks": [
            "CH-MVHVEQ9A9D2D"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "CH-MVHVEQ9A9D2D"
            ],
            "routed": [],
            "minted": [],
            "lesson": "none",
            "found": [
              "the single tests/fixtures/review-coverage-extra.json is frozen only for orbit test affected copies older than the extra-map directory; once every installed copy is past this unit's merge, delete it with its R16 frozen-copy test, its row and the coverageMaps entry in tests/operator-docs.test.mjs.",
              "a new file in tests/fixtures/review-coverage-extra/ selects tests/review-inventory.test.mjs and tests/operator-docs.test.mjs (which read every extra map) only if its pull request adds a row for that file, so a malformed new file can pass orbit test affected and fail first in CI; a reader rule for the directory would close it."
            ],
            "unit": 7,
            "pr": 541,
            "merge_sha": "13215cd8e7e7509294f4880b0de3bc3727a6577a",
            "ci_attempts": 1,
            "usage": {
              "input": 150,
              "cache_creation": 163056,
              "cache_read": 9662987,
              "output": 56940,
              "cache_creation_5m": 0,
              "cache_creation_1h": 163056,
              "first_request": {
                "input": 2,
                "cache_creation": 23151,
                "cache_read": 10719,
                "output": 122,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23151
              }
            },
            "cost_usd": 4.376445,
            "throttled": 0,
            "ts": "2026-10-21T12:35:22Z",
            "event": "unit-end",
            "session_id": "95764c5f-3c95-4c75-944b-c8a3df148af9",
            "run_id": "2026-10-21-2-affected-loop-0-1"
          },
          "task_titles": {
            "CH-MVHVEQ9A9D2D": "Make the coverage map's extra rows merge-friendly: concurrent pull requests that add rows should not conflict"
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
    "settled": 35.920818000000004,
    "outstanding": 0,
    "remaining": 64.079182,
    "cost_unknown": true,
    "uncovered_launches": 0,
    "invocations": [
      {
        "kind": "agent",
        "id": "2026-10-21-2-affected-loop-0-1:6be66b25-79b4-437b-aa5c-26ccadb395c3",
        "stage": "affected-loop",
        "settled": true,
        "cost_usd": 2.348574,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-2-affected-loop-0-1:c30010bf-6e77-4767-b827-6052843590ec",
        "stage": "affected-loop",
        "settled": true,
        "cost_usd": 5.091318,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-2-affected-loop-0-1:1ce7a338-5712-497f-afa9-97e8e2bc34a7",
        "stage": "affected-loop",
        "settled": true,
        "cost_usd": 5.165081,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-2-affected-loop-0-1:101093ab-e516-4a7a-8e2f-4b1aa66fa2ad",
        "stage": "affected-loop",
        "settled": true,
        "cost_usd": 2.024402,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-2-affected-loop-0-1:82207063-63e7-49e0-b31e-ce56f938cdb0",
        "stage": "affected-loop",
        "settled": true,
        "cost_usd": 4.36564,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-2-affected-loop-0-1:95764c5f-3c95-4c75-944b-c8a3df148af9",
        "stage": "affected-loop",
        "settled": true,
        "cost_usd": 4.376445,
        "cost_unknown": false
      },
      {
        "kind": "supervisor",
        "id": "2026-10-21-2-affected-loop-0-1",
        "stage": "affected-loop",
        "settled": true,
        "cost_usd": 1.076253,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 1,
        "stage": null,
        "settled": true,
        "cost_usd": 1.126343,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 2,
        "stage": null,
        "settled": true,
        "cost_usd": 0.9606949999999999,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 3,
        "stage": null,
        "settled": true,
        "cost_usd": 0.4668990000000002,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 4,
        "stage": null,
        "settled": true,
        "cost_usd": 0.4678230000000001,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 5,
        "stage": null,
        "settled": true,
        "cost_usd": 0.45134500000000033,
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
    "cost_per_accepted_unit": 2.9298222857142857,
    "overhead_usd": 0.6499082857142857,
    "interval": {
      "low": 2.129173,
      "high": 4.976585
    },
    "forecast_usd": 0,
    "open_units": 0,
    "samples": 7,
    "unknown": 0,
    "breach": false
  },
  "limit": 1,
  "holds": [],
  "next_wake": null,
  "metrics": {
    "program": {
      "accepted_units": 7,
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
      "cost_per_accepted_unit": 5.131545428571429,
      "cycle_time": [
        {
          "stage": "affected-loop",
          "lane": 0,
          "unit": 1,
          "seconds": 1227
        },
        {
          "stage": "affected-loop",
          "lane": 0,
          "unit": 2,
          "seconds": 1563
        },
        {
          "stage": "affected-loop",
          "lane": 0,
          "unit": 3,
          "seconds": 1167
        },
        {
          "stage": "affected-loop",
          "lane": 0,
          "unit": 4,
          "seconds": 839
        },
        {
          "stage": "affected-loop",
          "lane": 0,
          "unit": 5,
          "seconds": 1029
        },
        {
          "stage": "affected-loop",
          "lane": 0,
          "unit": 6,
          "seconds": 1064
        },
        {
          "stage": "affected-loop",
          "lane": 0,
          "unit": 7,
          "seconds": 1148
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
      "cache_rate": 0.9840846198260079,
      "usage_coverage": {
        "covered_runs": 1,
        "runs": 1,
        "covered_launches": 6,
        "launches": 6
      }
    },
    "stages": {
      "affected-loop": {
        "accepted_units": 7,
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
        "cost_per_accepted_unit": 3.492530428571429,
        "cycle_time": [
          {
            "stage": "affected-loop",
            "lane": 0,
            "unit": 1,
            "seconds": 1227
          },
          {
            "stage": "affected-loop",
            "lane": 0,
            "unit": 2,
            "seconds": 1563
          },
          {
            "stage": "affected-loop",
            "lane": 0,
            "unit": 3,
            "seconds": 1167
          },
          {
            "stage": "affected-loop",
            "lane": 0,
            "unit": 4,
            "seconds": 839
          },
          {
            "stage": "affected-loop",
            "lane": 0,
            "unit": 5,
            "seconds": 1029
          },
          {
            "stage": "affected-loop",
            "lane": 0,
            "unit": 6,
            "seconds": 1064
          },
          {
            "stage": "affected-loop",
            "lane": 0,
            "unit": 7,
            "seconds": 1148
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
        "cache_rate": 0.9840846198260079,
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
  "shared": [
    "backlog/**"
  ],
  "stages": [
    {
      "id": "affected-loop",
      "title": "The affected-test loop: the launch wrapper's rows, the docs test's rows and guard, docs selection, three ops-ui fixture fixes, then the merge-friendly extra map",
      "outcome": "Seven units land one after another; the stage-end report reads each unit's run against the collector's baseline cohort, restates the rolling attempts-per-PR window with this stage's units, prints the turnaround reading against program 2026-10-20-2's baseline, and says which units' selection changes were live in-stage and what, if anything, waits for orbit update."
    }
  ],
  "admission_holds": [],
  "boundary": {
    "lease": 6,
    "session_id": "3ba516f7-d97a-4782-b9d2-eb5cd0cbfa4b",
    "pid": 32365,
    "since": "2026-10-21T12:35:43.769Z",
    "cost_before": 3.682828,
    "worktree": "<worktrees>/program-2026-10-21-2-boundary"
  },
  "boundary_alive": false,
  "worktree_wait": null,
  "waiter": null,
  "waiter_alive": false,
  "stopping": null,
  "terminal": null,
  "last_event": {
    "slot": 13,
    "task": "T-MVI3YB5ZDS78",
    "pr": 542,
    "ts": "2026-10-21T12:48:48.973Z",
    "event": "minted",
    "session_id": "3ba516f7-d97a-4782-b9d2-eb5cd0cbfa4b"
  }
}
```

## Stage reports

- [affected-loop](report-affected-loop.md)

## Intake

### critical

- none

### minted-not-admitted

- T-MVHYZZDWNKQQ — orbit test affected misses the tests that execute plugin/lib/launch-lock.mjs through chain/launch.mjs
- T-MVHZZVVCI9F5 — orbit test affected misses tests/operator-docs.test.mjs for a change to a test file whose text it asserts
- T-MVHZZW3LYFCV — orbit test affected misses tests/operator-docs.test.mjs for a chain module its readdirSync walk reads
- T-MVHZZWBQU840 — worktree-claim does not lock the worktree AGENT.md's one-shell start creates
- T-MVHZZWJZPAE1 — orbit test affected misses tests/jev-retrieval.test.mjs for a change that names the jev experiment
- T-MVI0VH8PMW1S — orbit test affected misses tests/operator-docs.test.mjs for a doc its docs/ link walk reads
- T-MVI0VHGSIXUN — orbit test affected misses tests/review-inventory.test.mjs for a test-file change its R16 doc guard checks
- T-MVI1H7UM0BMM — PTY teardown probe counts a PID or group id reused by the same user's process as the surviving session
- T-MVI2SJI3UX20 — zshFixture does not stub \_agent\_holds, so ops tests run the real agent\_holds.mjs
- T-MVI3JWIGDX6E — Remove the frozen tests/fixtures/review-coverage-extra.json once every installed copy reads the extra-map directory
- T-MVI3JWQZ7FET — orbit test affected misses the extra-map readers for a new file in tests/fixtures/review-coverage-extra/
- T-MVI3YB5ZDS78 — orbit chain program report writes the boundary's absolute worktree path into REPORT.md

### found-held

- none

### operator-minted

- DO-MVI04PGQ559M — The planning brief plans every stage the appetite covers in one program and re-plans only on trigger
- DO-MVI04PKUHINR — The planning brief cuts a two-lane stage from the dependency graph, with a pair-merge rehearsal and named review owners
- EN-MVI04P87CVFC — Program metrics carry accepted units per hour and boundary cost per accepted unit, with a coverage object and the benefit gate's comparison set
- EN-MVI04PCHPZOI — Found-only discoveries wait for the stage-end boundary instead of launching a session per unit end, and a blocks claim freezes its target's lane atomically
- EN-MVI04POXB495 — Lane ceiling 2 in Orbit's program grant, earned by the controller: a conflict signal halves it and admission holds a second lane at five live Claude sessions

### claimed-blocking-but-rejected

- none
