# Program 2026-10-21-3 report

Status snapshot at 2026-10-22T00:35:46.211Z. Accounting and coverage are as reported by `program status --json`; outstanding settlement remains explicit.

## Status and metrics

```json
{
  "program": "2026-10-21-3",
  "title": "Throughput, routing evidence, the affected loop's next gaps, program legibility and runtime fixes: five stages, 24 units, one lane, engines matched to the work",
  "outcome": "Twenty-four units land one after another across five stages, overnight and into 2026-10-22: program metrics report goodput and boundary cost per accepted unit, the planning brief plans every stage and knows the two-lane cut, found-only discoveries wait for the stage end in the next runtime, and the lane ceiling's code is in place (the grant number moves only on the operator's quoted words); actuals carry the harness, the harness registry replaces the codex literals, the open-weight door and the ledger gate runner land for the operator's trial; four more affected-test selection gaps and the one-shell worktree claim close; program status and the PROGRAMS view say what a program is doing and why; and five runtime defects close. Each stage report reads its units against its appetite share and names what waits for the next orbit update.",
  "decision": {
    "action": "end",
    "reason": "program-complete",
    "next_wake": null
  },
  "admissions": [],
  "lanes": [
    {
      "stage": "throughput",
      "lane": 0,
      "plan": "batches/p11-throughput/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p11-throughput",
        "title": "Program throughput: the goodput metrics, multi-stage planning and the two-lane cut in the brief, stage-end discovery review, then the lane ceiling",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p11-throughput/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p11-throughput-unit-{unit}",
          "branch": "feat/p11-throughput-unit-{unit}"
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
          "model": "claude-fable-5-1[1m]"
        },
        "units": [
          {
            "id": "goodput-metrics",
            "title": "Program metrics carry accepted units per hour and boundary cost per accepted unit, with coverage",
            "scope": {
              "tasks": [
                "EN-MVI04P87CVFC"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVI04P87CVFC holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVI04P87CVFC is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "AC4's comparison table is computed by the unit's own code, run from its worktree, over the operator-local logs under the main checkout's `.orbit/programs/`; program 2026-10-21-2, terminal before this program's init, is a sixth row printed apart from the five-program comparison set the task names. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program-brief.test.mjs tests/program-state.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "multi-stage-brief",
            "title": "The planning brief plans every stage the appetite covers in one program and re-plans only on trigger",
            "scope": {
              "tasks": [
                "DO-MVI04PGQ559M"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of DO-MVI04PGQ559M holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "DO-MVI04PGQ559M is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "chain/briefs/PROGRAM.md is read from the main checkout by every later boundary session of this program, so the change stays inside the planning text the task names and changes no instruction a boundary, stage-end or settlement step follows; a content-size pin in tests/program-brief.test.mjs is kept by compacting wording, never by dropping an instruction."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program-brief.test.mjs tests/program-state.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "two-lane-cut-brief",
            "title": "The planning brief cuts a two-lane stage from the dependency graph, with a pair-merge rehearsal and named review owners",
            "scope": {
              "tasks": [
                "DO-MVI04PKUHINR"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of DO-MVI04PKUHINR holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "DO-MVI04PKUHINR is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "chain/briefs/PROGRAM.md is read from the main checkout by every later boundary session of this program, so the change stays inside the planning text the task names and changes no instruction a boundary, stage-end or settlement step follows; a content-size pin in tests/program-brief.test.mjs is kept by compacting wording, never by dropping an instruction."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program-brief.test.mjs tests/program-state.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "stage-end-discoveries",
            "title": "Found-only discoveries wait for the stage-end boundary, and a blocks claim freezes its target lane atomically",
            "scope": {
              "tasks": [
                "EN-MVI04PCHPZOI"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVI04PCHPZOI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVI04PCHPZOI is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "docs/plans/program-throughput/DISPOSITIONS.md's accepted findings (the atomic freeze, the separate event, unknown cost as null, the windows to stage-end) are the task's design; the unit implements them and does not reopen them. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it. The chain/briefs/PROGRAM.md lines of AC5 describe the new runtime's behaviour as conditional on it (\"a runtime that writes `discovery-deferred`\"), so this program's own boundary sessions, on the older runtime, still review found work per unit end as the brief said before."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program-brief.test.mjs tests/program-state.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "lane-ceiling",
            "title": "Lane ceiling 2 in Orbit's program grant, earned by the controller, with the conflict signal and the session-count hold",
            "scope": {
              "tasks": [
                "EN-MVI04POXB495"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVI04POXB495 other than AC3 holds and its check commands pass; AC3 and its check hold only when its condition below is met, and otherwise are reported unmet in the pull request, not failed. Its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVI04POXB495 is closed in the unit's pull request when AC3 is met; otherwise it is routed as its \"Operator approval\" section says, in the same pull request, and the unit is accepted with the task routed.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "docs/plans/program-throughput/DISPOSITIONS.md's accepted findings (the atomic freeze, the separate event, unknown cost as null, the windows to stage-end) are the task's design; the unit implements them and does not reopen them. AC3 applies only if the task's \"Operator approval\" section on `main` quotes the operator's dated words granting `limits.lanes` at most 2 when the unit starts. The operator's 2026-10-21 message naming this task for the program is a request to schedule it, not that widening, and the planner wrote nothing into the section. Without the quote the unit lands AC1, AC2 and AC4's ceiling-independent text, leaves .orbit/config.json and batches/PROGRAM-GRANT.md at 1, and routes the task (`access: the grant widening is the operator's`). The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program-brief.test.mjs tests/program-state.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "goodput-metrics",
          "tasks": [
            "EN-MVI04P87CVFC"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVI04P87CVFC"
            ],
            "routed": [],
            "found": [
              "tests/ops-load.test.mjs:472 'load run final caller retains ownership when release cannot read the process table' timed out at its 10 s until for 'surviving descendant starts' on the macOS runner (run 39607617411 attempt 1, job 119251391400) with a diff touching nothing near it: a bugfix task should own this third flake beside BF-MVFC51PRDC2J and BF-MVHBIAXJUL0X (not minted: authorisation.mint none)",
              "chain/briefs/AGENT.md one-shell start: the worktree-claim hook locks a new worktree only when the Bash command text names its path or 'worktree'; say so, since a script-file run leaves the worktree unclaimed and every later edit refused (not minted: authorisation.mint none)"
            ],
            "minted": [],
            "lesson": "none",
            "unit": 1,
            "pr": 543,
            "merge_sha": "1ea239f1545edd1ff8e65bf833192e74a6fc5277",
            "ci_attempts": 2,
            "usage": {
              "input": 2114,
              "cache_creation": 233223,
              "cache_read": 10407116,
              "output": 88741,
              "cache_creation_5m": 0,
              "cache_creation_1h": 233223,
              "first_request": {
                "input": 2,
                "cache_creation": 26436,
                "cache_read": 11112,
                "output": 198,
                "cache_creation_5m": 0,
                "cache_creation_1h": 26436
              }
            },
            "cost_usd": 11.724429,
            "throttled": 0,
            "ts": "2026-10-21T13:41:02Z",
            "event": "unit-end",
            "session_id": "f8271281-b759-4293-a226-adc7c44c52fb",
            "run_id": "2026-10-21-3-throughput-0-1"
          },
          "task_titles": {
            "EN-MVI04P87CVFC": "Program metrics carry accepted units per hour and boundary cost per accepted unit, with a coverage object and the benefit gate's comparison set"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "multi-stage-brief",
          "tasks": [
            "DO-MVI04PGQ559M"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "DO-MVI04PGQ559M"
            ],
            "routed": [],
            "found": [
              "the brief's 16000-character content pin leaves 9 characters on the planning entry after unit 2; unit 3 (DO-MVI04PKUHINR) adds two-lane planning text and cannot keep the pin by wording compaction alone, so the pin or the plan's compact-never-drop rule needs a decision before or in unit 3 (not minted: the plan's authorisation.mint is none)"
            ],
            "minted": [],
            "lesson": "none",
            "unit": 2,
            "pr": 545,
            "merge_sha": "5a478ccbdbfe3fb72fb5788c79ba8bf229f1d596",
            "ci_attempts": 1,
            "usage": {
              "input": 1058,
              "cache_creation": 204459,
              "cache_read": 4388534,
              "output": 91743,
              "cache_creation_5m": 0,
              "cache_creation_1h": 204459,
              "first_request": {
                "input": 2,
                "cache_creation": 23236,
                "cache_read": 14758,
                "output": 294,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23236
              }
            },
            "cost_usd": 9.784044,
            "throttled": 0,
            "ts": "2026-10-21T14:15:40Z",
            "event": "unit-end",
            "session_id": "9d75b628-2ae8-4801-8f0d-739cff54df38",
            "run_id": "2026-10-21-3-throughput-0-1"
          },
          "task_titles": {
            "DO-MVI04PGQ559M": "The planning brief plans every stage the appetite covers in one program and re-plans only on trigger"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "two-lane-cut-brief",
          "tasks": [
            "DO-MVI04PKUHINR"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "DO-MVI04PKUHINR"
            ],
            "routed": [],
            "found": [
              "after unit 3 the brief's planning entry has 27 characters of slack under the 16000 pin; unit 4 (EN-MVI04PCHPZOI AC5) adds PROGRAM.md lines and needs a fit decision again, with wording compaction exhausted in practice (decision 28's route-as-product fallback applies)",
              "the worktree-claim hook (plugin/hooks/worktree-claim.mjs) claims a `git worktree add` worktree only when the Bash call succeeds, so a one-shell start that fails after the add leaves the unit worktree unclaimed and the rule-bypass guard refuses git in it; covered by T-MVHZZWBQU840 if its claim change also runs on a failed call, else a bugfix"
            ],
            "minted": [],
            "lesson": "none",
            "unit": 3,
            "pr": 546,
            "merge_sha": "de5f1eb91a9257c036e2d65fde3c860573a67530",
            "ci_attempts": 2,
            "usage": {
              "input": 3266,
              "cache_creation": 217087,
              "cache_read": 16849051,
              "output": 99512,
              "cache_creation_5m": 0,
              "cache_creation_1h": 217087,
              "first_request": {
                "input": 2,
                "cache_creation": 25196,
                "cache_read": 11111,
                "output": 215,
                "cache_creation_5m": 0,
                "cache_creation_1h": 25196
              }
            },
            "cost_usd": 13.562263,
            "throttled": 0,
            "ts": "2026-10-21T14:55:24Z",
            "event": "unit-end",
            "session_id": "aff81a87-ac56-4db9-b00b-985c8fd1b4b5",
            "run_id": "2026-10-21-3-throughput-0-1"
          },
          "task_titles": {
            "DO-MVI04PKUHINR": "The planning brief cuts a two-lane stage from the dependency graph, with a pair-merge rehearsal and named review owners"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "stage-end-discoveries",
          "tasks": [
            "EN-MVI04PCHPZOI"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVI04PCHPZOI"
            ],
            "routed": [],
            "found": [
              "after unit 4 the brief's planning entry is 16398 of the 16400 pin, 2 characters of slack; the next brief change needs a boundary ruling on the pin (decision 42 allows at most 16500)",
              "a found+minted unit-end's boundary-pending reason reads found (handoverReason's key order found, routed, minted in chain/run.mjs) while the deferral is decided on the unit-end's content, so the reason no longer names the trigger that launched the session; a one-line reorder to routed, minted, found with its docs row",
              "docs/PROVIDERS.md pins chain/program-runtime.mjs's boundary launch flags by line number (tests/operator-docs.test.mjs, within 20 lines), so any edit above that line moves the pin; unit 4 moved it from 437 to 473"
            ],
            "minted": [],
            "lesson": "none",
            "unit": 4,
            "pr": 548,
            "merge_sha": "885a7d7093c75e1cf5fd443be16f376f20adf5a6",
            "ci_attempts": 1,
            "usage": {
              "input": 1858,
              "cache_creation": 364301,
              "cache_read": 13740821,
              "output": 124792,
              "cache_creation_5m": 0,
              "cache_creation_1h": 364301,
              "first_request": {
                "input": 2,
                "cache_creation": 24083,
                "cache_read": 14757,
                "output": 257,
                "cache_creation_5m": 0,
                "cache_creation_1h": 24083
              }
            },
            "cost_usd": 16.979405,
            "throttled": 0,
            "ts": "2026-10-21T15:44:15Z",
            "event": "unit-end",
            "session_id": "f1ba4d8b-d4b6-41a8-b41a-2913fb4f8498",
            "run_id": "2026-10-21-3-throughput-0-1"
          },
          "task_titles": {
            "EN-MVI04PCHPZOI": "Found-only discoveries wait for the stage-end boundary instead of launching a session per unit end, and a blocks claim freezes its target's lane atomically"
          },
          "task_depends": {
            "EN-MVI04PCHPZOI": [
              "EN-MVI04P87CVFC"
            ]
          }
        },
        {
          "unit": 5,
          "id": "lane-ceiling",
          "tasks": [
            "EN-MVI04POXB495"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [],
            "routed": [
              "EN-MVI04POXB495"
            ],
            "found": [
              "stageClean (chain/program-model.mjs) ignores conflict health events, so a stage whose lanes' pull requests conflicted can still end clean: true and earn back at stage-end the lane the conflict halved; docs/PROGRAM.md section 3 says such a stage ends unclean",
              "orbit chain base-verdict --base main --json printed status green with a nonzero exit on unit 5's first start shell (run 39626922545, via tree) and exit 0 seconds later, as unit 4 saw; the agent brief's recipe reads that as a failed base check and pauses the start"
            ],
            "minted": [],
            "lesson": "none",
            "unit": 5,
            "pr": 550,
            "merge_sha": "b744caf89495d0dd5e6949054e45e52f03e518e7",
            "ci_attempts": 1,
            "usage": {
              "input": 1570,
              "cache_creation": 279026,
              "cache_read": 10022883,
              "output": 79384,
              "cache_creation_5m": 0,
              "cache_creation_1h": 279026,
              "first_request": {
                "input": 2,
                "cache_creation": 24367,
                "cache_read": 14757,
                "output": 290,
                "cache_creation_5m": 0,
                "cache_creation_1h": 24367
              }
            },
            "cost_usd": 12.071141,
            "throttled": 0,
            "ts": "2026-10-21T16:23:01Z",
            "event": "unit-end",
            "session_id": "ad6088bf-8d99-4cfc-82d8-3d4dfe8a0d48",
            "run_id": "2026-10-21-3-throughput-0-1"
          },
          "task_titles": {
            "EN-MVI04POXB495": "Lane ceiling 2 in Orbit's program grant, earned by the controller: a conflict signal halves it and admission holds a second lane at five live Claude sessions"
          },
          "task_depends": {
            "EN-MVI04POXB495": [
              "EN-MVI04P87CVFC",
              "EN-MVI04PCHPZOI",
              "DO-MVI04PKUHINR"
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
    },
    {
      "stage": "routing",
      "lane": 0,
      "plan": "batches/p11-routing/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p11-routing",
        "title": "Routing evidence: actuals carry the harness, the harness registry, the open-weight door, then the ledger export and gate runner",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p11-routing/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p11-routing-unit-{unit}",
          "branch": "feat/p11-routing-unit-{unit}"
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
          "model": "claude-fable-5-1[1m]"
        },
        "units": [
          {
            "id": "actuals-harness",
            "title": "Actuals carry the harness and the routing reason beside the model, and the outcome signals the record already logs",
            "scope": {
              "tasks": [
                "EN-MVHPYYXR8AG7"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVHPYYXR8AG7 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVHPYYXR8AG7 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Actuals already committed in backlog/archive/ are read as they are and never rewritten; a field the old record lacks reads as absent, not zero. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/backlog-cli.test.mjs tests/plan-check.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "harness-registry",
            "title": "Harness registry: capability fields replace the run-log provider enum and the codex forks in metering, headroom and plan limits",
            "scope": {
              "tasks": [
                "EN-MVHPYZ2OF657"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVHPYZ2OF657 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVHPYZ2OF657 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The registry chooses nothing: every launch, metering, headroom and plan-limit decision is the same before and after for the two harnesses that exist, proved by the existing suites named in the task passing unchanged beside the new tests/harnesses.test.mjs. The pull request lists each `'codex'` literal it replaced, file and line. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/backlog-cli.test.mjs tests/plan-check.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "open-weight-door",
            "title": "Open-weight door: a per-plan Codex model provider reaches the launch, and plan-check's codex model pattern becomes an allow-list",
            "scope": {
              "tasks": [
                "EN-MVHRENGU7JFE"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVHRENGU7JFE holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVHRENGU7JFE is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The allow-list's model rows are this unit's to add if chain/harnesses.mjs has none when it starts (the registry unit's task specifies harness rows only): one row per model id each harness accepts today, naming its harness and provider id, `DEFAULT_CODEX_MODEL` and every engine model in a plan on `main` included, tested in tests/harnesses.test.mjs; the harness rows are unchanged. No unit of this stage runs a model through OpenRouter or any provider beyond the account's Claude and Codex, sets or reads a provider key, or changes CH-MVHREO6SD9QN beyond a note that its door has landed; the door is proved with the task's fixtures only. The trial is the operator's. Every plan already on `main` (`batches/*/PLAN.md`) still passes `orbit chain plan-check` under the allow-list; the pull request names the command and its result. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/backlog-cli.test.mjs tests/plan-check.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "ledger-gate",
            "title": "Routing ledger export and the model evaluation gate runner over committed actuals and run logs",
            "scope": {
              "tasks": [
                "NF-MVHPYZ7FAHYF"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MVHPYZ7FAHYF holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MVHPYZ7FAHYF is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The ledger and the gate read committed actuals and run logs only, write nothing outside the command's stated output, and print unknown as unknown, never zero. The pull request shows the gate's output over the current backlog's committed actuals."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/backlog-cli.test.mjs tests/plan-check.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "actuals-harness",
          "tasks": [
            "EN-MVHPYYXR8AG7"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVHPYYXR8AG7"
            ],
            "routed": [],
            "found": [
              "actualsOf's first_pass test-failure match uses first_unit === unit, but a program health line's first_unit is the lane's restart unit (2026-10-20-1-fixtures-0-1 names 3 for a failure at unit 2), so such a failure never clears first_pass unless ci_attempts is above 1"
            ],
            "minted": [],
            "lesson": "none",
            "unit": 1,
            "pr": 552,
            "merge_sha": "8e7ec86f1f8b7f3f4c0b3de59903d17f6df524c4",
            "ci_attempts": 1,
            "usage": {
              "input": 1762,
              "cache_creation": 174862,
              "cache_read": 6517671,
              "output": 49265,
              "cache_creation_5m": 0,
              "cache_creation_1h": 174862,
              "first_request": {
                "input": 2,
                "cache_creation": 26491,
                "cache_read": 11112,
                "output": 167,
                "cache_creation_5m": 0,
                "cache_creation_1h": 26491
              }
            },
            "cost_usd": 7.607528,
            "throttled": 0,
            "ts": "2026-10-21T17:00:00Z",
            "event": "unit-end",
            "session_id": "a43ccb86-c73f-4924-9aeb-fad6265e6864",
            "run_id": "2026-10-21-3-routing-0-1"
          },
          "task_titles": {
            "EN-MVHPYYXR8AG7": "Actuals carry the harness and the routing reason beside the model, and the outcome signals the record already logs"
          },
          "task_depends": {
            "EN-MVHPYYXR8AG7": [
              "NF-MVHOH10JWQDR"
            ]
          }
        },
        {
          "unit": 2,
          "id": "harness-registry",
          "tasks": [
            "EN-MVHPYZ2OF657"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVHPYZ2OF657"
            ],
            "routed": [],
            "found": [
              "The agent brief's step 2 (git worktree add from the main checkout) leaves the worktree unclaimed under the plugin's rule-bypass guard, which blocks every Write and Edit there until the agent returns the shell to the main checkout and calls EnterWorktree with the worktree path; the brief could say so (memory lesson batch-unit-worktree-claim). Mint none (the plan's grant)."
            ],
            "minted": [],
            "lesson": "batch-unit-worktree-claim",
            "unit": 2,
            "pr": 554,
            "merge_sha": "aec03e17872a9608b6bc433ec77af670306fc969",
            "ci_attempts": 2,
            "usage": {
              "input": 1858,
              "cache_creation": 244578,
              "cache_read": 10072007,
              "output": 92781,
              "cache_creation_5m": 0,
              "cache_creation_1h": 244578,
              "first_request": {
                "input": 2,
                "cache_creation": 22944,
                "cache_read": 14757,
                "output": 173,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22944
              }
            },
            "cost_usd": 12.067192,
            "throttled": 0,
            "ts": "2026-10-21T17:46:39Z",
            "event": "unit-end",
            "session_id": "1984c48b-0a29-43b4-b241-6827f8f0484f",
            "run_id": "2026-10-21-3-routing-0-1"
          },
          "task_titles": {
            "EN-MVHPYZ2OF657": "Harness registry: capability fields replace the run-log provider enum and the codex forks in metering, headroom and plan limits"
          },
          "task_depends": {
            "EN-MVHPYZ2OF657": [
              "NF-MVHOH10JWQDR"
            ]
          }
        },
        {
          "unit": 3,
          "id": "open-weight-door",
          "tasks": [
            "EN-MVHRENGU7JFE"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVHRENGU7JFE"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 3,
            "pr": 555,
            "merge_sha": "3e400679f7c344c7798c87243f1d3e1708d8e229",
            "ci_attempts": 1,
            "usage": {
              "input": 2602,
              "cache_creation": 305321,
              "cache_read": 19439900,
              "output": 104526,
              "cache_creation_5m": 0,
              "cache_creation_1h": 305321,
              "first_request": {
                "input": 2,
                "cache_creation": 23521,
                "cache_read": 14757,
                "output": 164,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23521
              }
            },
            "cost_usd": 16.218715,
            "throttled": 0,
            "ts": "2026-10-21T18:24:17Z",
            "event": "unit-end",
            "session_id": "36d1187a-2927-4129-9350-de1635af1e58",
            "run_id": "2026-10-21-3-routing-0-1"
          },
          "task_titles": {
            "EN-MVHRENGU7JFE": "Open-weight door: a per-plan Codex model provider reaches the launch, and plan-check's codex model pattern becomes an allow-list"
          },
          "task_depends": {
            "EN-MVHRENGU7JFE": [
              "EN-MVHPYZ2OF657"
            ]
          }
        },
        {
          "unit": 4,
          "id": "ledger-gate",
          "tasks": [
            "NF-MVHPYZ7FAHYF"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "NF-MVHPYZ7FAHYF"
            ],
            "routed": [],
            "found": [
              "done in a unit's branch writes actuals before the pull request exists, so a task an agent closes carries no pr, ci_attempts, first_pass or outcome (this run's units 1 to 3 read pr ? and outcome ? in the ledger); only a program unit-accepted re-close with --run --unit would fill them, and nothing runs one. Mint none (the plan's grant).",
              "orbit test affected did not list tests/static-safety.test.mjs for a new ops module, so its two regex exec calls without a safety-allow comment passed every local run and failed CI's first attempt (run 39654423656); a test that scans every source should be in the affected list whenever a runtime file is added. Mint none (the plan's grant)."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 4,
            "pr": 556,
            "merge_sha": "a964603afb41bf1c5480af297369fa82299e8d8a",
            "ci_attempts": 2,
            "usage": {
              "input": 3888,
              "cache_creation": 418364,
              "cache_read": 36482122,
              "output": 168803,
              "cache_creation_5m": 0,
              "cache_creation_1h": 418364,
              "first_request": {
                "input": 2,
                "cache_creation": 23521,
                "cache_read": 14757,
                "output": 164,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23521
              }
            },
            "cost_usd": 25.966841,
            "throttled": 0,
            "ts": "2026-10-21T18:56:22Z",
            "event": "unit-end",
            "session_id": "36d1187a-2927-4129-9350-de1635af1e58",
            "run_id": "2026-10-21-3-routing-0-1"
          },
          "task_titles": {
            "NF-MVHPYZ7FAHYF": "Routing ledger export and the model evaluation gate runner over committed actuals and run logs"
          },
          "task_depends": {
            "NF-MVHPYZ7FAHYF": [
              "NF-MVHOH10JWQDR",
              "EN-MVHPYYXR8AG7"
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
    },
    {
      "stage": "affected-loop-2",
      "lane": 0,
      "plan": "batches/p11-affected-loop/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p11-affected-loop",
        "title": "The affected-test loop's next gaps: launch-lock's executors, the docs test's text and walk readers, the jev guard, then the worktree claim for the one-shell start",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p11-affected-loop/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p11-affected-loop-unit-{unit}",
          "branch": "feat/p11-affected-loop-unit-{unit}"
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
            "id": "launch-lock-rows",
            "title": "orbit test affected selects the tests that execute plugin/lib/launch-lock.mjs through chain/launch.mjs",
            "scope": {
              "tasks": [
                "T-MVHYZZDWNKQQ"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVHYZZDWNKQQ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVHYZZDWNKQQ is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The rows go in tests/fixtures/review-coverage-extra.json in the form `main` holds at the unit's base (program 2026-10-21-2's unit 7, CH-MVHVEQ9A9D2D, may have changed it), the form the installed copy's `orbit test affected` reads after the operator's update before this program; the unit proves its rows with `orbit test affected` from its worktree and names the selection in the pull request. A rule in ops/test_affected.mjs is used only where a row cannot express the selection, and the pull request then says that part waits for the next `orbit update`."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "docs-test-walk-rows",
            "title": "orbit test affected selects tests/operator-docs.test.mjs for a chain module its readdirSync walk reads",
            "scope": {
              "tasks": [
                "T-MVHZZW3LYFCV"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVHZZW3LYFCV holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVHZZW3LYFCV is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The rows go in tests/fixtures/review-coverage-extra.json in the form `main` holds at the unit's base (program 2026-10-21-2's unit 7, CH-MVHVEQ9A9D2D, may have changed it), the form the installed copy's `orbit test affected` reads after the operator's update before this program; the unit proves its rows with `orbit test affected` from its worktree and names the selection in the pull request. A rule in ops/test_affected.mjs is used only where a row cannot express the selection, and the pull request then says that part waits for the next `orbit update`."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "docs-test-text-rows",
            "title": "orbit test affected selects tests/operator-docs.test.mjs for a change to a test file whose text it asserts",
            "scope": {
              "tasks": [
                "T-MVHZZVVCI9F5"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVHZZVVCI9F5 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVHZZVVCI9F5 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The rows go in tests/fixtures/review-coverage-extra.json in the form `main` holds at the unit's base (program 2026-10-21-2's unit 7, CH-MVHVEQ9A9D2D, may have changed it), the form the installed copy's `orbit test affected` reads after the operator's update before this program; the unit proves its rows with `orbit test affected` from its worktree and names the selection in the pull request. A rule in ops/test_affected.mjs is used only where a row cannot express the selection, and the pull request then says that part waits for the next `orbit update`."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "jev-guard-rows",
            "title": "orbit test affected selects tests/jev-retrieval.test.mjs for a change that names the jev experiment",
            "scope": {
              "tasks": [
                "T-MVHZZWJZPAE1"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVHZZWJZPAE1 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVHZZWJZPAE1 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The task's trigger is the changed text, not the changed path, so a path row cannot express it: the selection is a content rule in ops/test_affected.mjs with the pattern shared with or pinned against tests/jev-retrieval.test.mjs, as the task says. It acts for unit agents only after the next `orbit update`; the pull request's first paragraph says so, and its tests prove the rule from the worktree's own reader."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/review-inventory.test.mjs tests/ops-test-affected.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "one-shell-claim",
            "title": "worktree-claim locks the worktree AGENT.md's one-shell start creates",
            "scope": {
              "tasks": [
                "T-MVHZZWBQU840"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVHZZWBQU840 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVHZZWBQU840 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The hook reaches sessions only through the plugin the operator's `orbit update` refreshes, so this program's units still enter their worktree with EnterWorktree (path) as the cursor says; the pull request says so. If the fix changes chain/briefs/AGENT.md, which every later unit reads live, the change only adds what the new hook needs and removes no step a unit on the older plugin still relies on."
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
          "id": "launch-lock-rows",
          "tasks": [
            "T-MVHYZZDWNKQQ"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVHYZZDWNKQQ"
            ],
            "routed": [],
            "found": [
              "chain/launch.mjs coverage omits tests/launch-agent.test.mjs, tests/program-check.test.mjs and tests/program-state.test.mjs despite measured wrapper execution; minted T-MVIHGGWJV3OV under program slot 8, independent follow-up."
            ],
            "minted": [
              "T-MVIHGGWJV3OV"
            ],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 558,
            "merge_sha": "a118dd7005d86e984ca27625181b92d2d10739f4",
            "ci_attempts": 1,
            "usage": {
              "input": 69478,
              "cache_creation": 0,
              "cache_read": 625920,
              "output": 5713
            },
            "ts": "2026-10-21T19:38:14Z",
            "event": "unit-end",
            "session_id": "01a15ff3-7686-7132-99bd-17fa97e0bcc4",
            "run_id": "2026-10-21-3-affected-loop-2-0-1"
          },
          "task_titles": {
            "T-MVHYZZDWNKQQ": "orbit test affected misses the tests that execute plugin/lib/launch-lock.mjs through chain/launch.mjs"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "docs-test-walk-rows",
          "tasks": [
            "T-MVHZZW3LYFCV"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVHZZW3LYFCV"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 559,
            "merge_sha": "0faed041c589090f66c8ab3ac540610bb215643f",
            "ci_attempts": 1,
            "usage": {
              "input": 149851,
              "cache_creation": 0,
              "cache_read": 5614464,
              "output": 19810
            },
            "ts": "2026-10-21T19:51:53Z",
            "event": "unit-end",
            "session_id": "01a15ff9-243d-7992-a03c-3be1c5af616a",
            "run_id": "2026-10-21-3-affected-loop-2-0-1"
          },
          "task_titles": {
            "T-MVHZZW3LYFCV": "orbit test affected misses tests/operator-docs.test.mjs for a chain module its readdirSync walk reads"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "docs-test-text-rows",
          "tasks": [
            "T-MVHZZVVCI9F5"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVHZZVVCI9F5"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 560,
            "merge_sha": "1a30cc84fdda76fe51c903917c6f7147bfea8793",
            "ci_attempts": 1,
            "usage": {
              "input": 146847,
              "cache_creation": 0,
              "cache_read": 8273920,
              "output": 25899
            },
            "ts": "2026-10-21T20:09:15Z",
            "event": "unit-end",
            "session_id": "01a16005-9cb9-76d1-af83-6fa98bee505e",
            "run_id": "2026-10-21-3-affected-loop-2-0-1"
          },
          "task_titles": {
            "T-MVHZZVVCI9F5": "orbit test affected misses tests/operator-docs.test.mjs for a change to a test file whose text it asserts"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "jev-guard-rows",
          "tasks": [
            "T-MVHZZWJZPAE1"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVHZZWJZPAE1"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 561,
            "merge_sha": "05f5bac45886ed5bece8fa45207a862a491f8d05",
            "ci_attempts": 1,
            "usage": {
              "input": 134363,
              "cache_creation": 0,
              "cache_read": 5421696,
              "output": 24074
            },
            "ts": "2026-10-21T20:23:57Z",
            "event": "unit-end",
            "session_id": "01a16015-9a22-7082-8cd9-e439af8a68d2",
            "run_id": "2026-10-21-3-affected-loop-2-0-1"
          },
          "task_titles": {
            "T-MVHZZWJZPAE1": "orbit test affected misses tests/jev-retrieval.test.mjs for a change that names the jev experiment"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "one-shell-claim",
          "tasks": [
            "T-MVHZZWBQU840"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVHZZWBQU840"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 5,
            "pr": 562,
            "merge_sha": "0cfc7b578dd027be323f158031bd254c317ba81e",
            "ci_attempts": 1,
            "usage": {
              "input": 157884,
              "cache_creation": 0,
              "cache_read": 10818816,
              "output": 36178
            },
            "ts": "2026-10-21T20:52:48Z",
            "event": "unit-end",
            "session_id": "01a16022-fbb3-77f1-85e6-3c8d1b395cd3",
            "run_id": "2026-10-21-3-affected-loop-2-0-1"
          },
          "task_titles": {
            "T-MVHZZWBQU840": "worktree-claim does not lock the worktree AGENT.md's one-shell start creates"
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
    },
    {
      "stage": "legibility",
      "lane": 0,
      "plan": "batches/p11-legibility/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p11-legibility",
        "title": "Program legibility: the PROGRAMS header counts holds, status leaves expired holds alone and carries the legibility facts, the PROGRAMS rows say working, parked, held or stalled, the four seats in the docs, and the supervisor's listed permission mode",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p11-legibility/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p11-legibility-unit-{unit}",
          "branch": "feat/p11-legibility-unit-{unit}"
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
            "id": "header-holds",
            "title": "PROGRAMS header and menu row count a program's logged holds among waiting reasons",
            "scope": {
              "tasks": [
                "T-MV96CYLRJKBE"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MV96CYLRJKBE holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MV96CYLRJKBE is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "status-read-only-holds",
            "title": "Chain status commands observe expired holds without deleting them",
            "scope": {
              "tasks": [
                "BF-MVHR4ZHST9PG"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVHR4ZHST9PG holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVHR4ZHST9PG is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "It lands before unit 3 (EN-MVHR832WI81B), whose \"status writes nothing\" criterion depends on it. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "status-legibility",
            "title": "Program status carries the legibility facts: per-lane state and wait, the last decision and its reason, what surfaced, and what is gone",
            "scope": {
              "tasks": [
                "EN-MVHR832WI81B"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVHR832WI81B holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVHR832WI81B is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The \"status writes nothing\" test's fixture includes an expired HOLD (unit 2, BF-MVHR4ZHST9PG, made status observe it without deleting it), so a clean fixture cannot hide that write. The new status fields are additive: every existing `program status --json` key keeps its name and meaning, so the installed watcher and the brief's survey read it as before. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "programs-states",
            "title": "PROGRAMS rows and Program status say working, parked, held or stalled, each with its why",
            "scope": {
              "tasks": [
                "EN-MVHR837F612R"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVHR837F612R holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVHR837F612R is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "It reads the fields unit 3 (EN-MVHR832WI81B) added, from the merged `main`; the Ops view reaches the operator's shell after `orbit update`, which the pull request says."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "four-seats",
            "title": "docs/PROGRAM.md names the four point-in-time seats, what each reads and decides, and the proposed ledger reading at the planner seat",
            "scope": {
              "tasks": [
                "DO-MVHR83BVCWY8"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of DO-MVHR83BVCWY8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "DO-MVHR83BVCWY8 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The seats section describes the boundary session as it is on `main` at the unit's base, including EN-MVI04PCHPZOI's stage-end discovery review if stage 1 landed it, and says which behaviour waits for the runtime the next `orbit update` installs."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "supervisor-permission-mode",
            "title": "The BATCH supervisor passes a listed --permission-mode, or none",
            "scope": {
              "tasks": [
                "BF-MVHRAIPG6W8N"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVHRAIPG6W8N holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVHRAIPG6W8N is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The unit checks the installed `claude --help` and the permission-modes documentation for the listed equivalent and quotes both in the pull request; the yolo supervisor start is unchanged. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program.test.mjs tests/ops-program-watch.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "header-holds",
          "tasks": [
            "T-MV96CYLRJKBE"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MV96CYLRJKBE"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 1,
            "pr": 564,
            "merge_sha": "1737e12bafe65d408aff7f4d9bd4e52c50836d4e",
            "ci_attempts": 1,
            "usage": {
              "input": 106,
              "cache_creation": 98484,
              "cache_read": 4524603,
              "output": 21197,
              "cache_creation_5m": 0,
              "cache_creation_1h": 98484,
              "first_request": {
                "input": 2,
                "cache_creation": 22809,
                "cache_read": 12506,
                "output": 186,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22809
              }
            },
            "cost_usd": 2.117157,
            "throttled": 0,
            "ts": "2026-10-21T21:22:29Z",
            "event": "unit-end",
            "session_id": "94019194-36f8-4c6f-9fce-9aa8ba36d749",
            "run_id": "2026-10-21-3-legibility-0-1"
          },
          "task_titles": {
            "T-MV96CYLRJKBE": "PROGRAMS header and menu row count a program's logged holds among waiting reasons"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "status-read-only-holds",
          "tasks": [
            "BF-MVHR4ZHST9PG"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVHR4ZHST9PG"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 2,
            "pr": 565,
            "merge_sha": "13f0731efed219887f7f511d95805bc111fcfeac",
            "ci_attempts": 1,
            "usage": {
              "input": 208,
              "cache_creation": 178494,
              "cache_read": 12432164,
              "output": 43816,
              "cache_creation_5m": 0,
              "cache_creation_1h": 178494,
              "first_request": {
                "input": 2,
                "cache_creation": 22809,
                "cache_read": 12506,
                "output": 186,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22809
              }
            },
            "cost_usd": 4.791537,
            "throttled": 0,
            "ts": "2026-10-21T21:46:19Z",
            "event": "unit-end",
            "session_id": "94019194-36f8-4c6f-9fce-9aa8ba36d749",
            "run_id": "2026-10-21-3-legibility-0-1"
          },
          "task_titles": {
            "BF-MVHR4ZHST9PG": "Keep chain status commands from deleting expired holds"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "status-legibility",
          "tasks": [
            "EN-MVHR832WI81B"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVHR832WI81B"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 3,
            "pr": 566,
            "merge_sha": "dbc095c73dacf726832dc698f47606a08ea08039",
            "ci_attempts": 1,
            "usage": {
              "input": 296,
              "cache_creation": 258906,
              "cache_read": 22837577,
              "output": 87071,
              "cache_creation_5m": 0,
              "cache_creation_1h": 258906,
              "first_request": {
                "input": 2,
                "cache_creation": 22809,
                "cache_read": 12506,
                "output": 186,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22809
              }
            },
            "cost_usd": 8.381367,
            "throttled": 0,
            "ts": "2026-10-21T22:09:27Z",
            "event": "unit-end",
            "session_id": "94019194-36f8-4c6f-9fce-9aa8ba36d749",
            "run_id": "2026-10-21-3-legibility-0-1"
          },
          "task_titles": {
            "EN-MVHR832WI81B": "Program status carries the legibility facts: per-lane state and what it waits on, the last decision and its reason, what surfaced for help, and what is gone when nothing will move the program"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "programs-states",
          "tasks": [
            "EN-MVHR837F612R"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVHR837F612R"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 4,
            "pr": 567,
            "merge_sha": "8b69a155c4f24d45d12e01bba9862c547d4427b6",
            "ci_attempts": 1,
            "usage": {
              "input": 400,
              "cache_creation": 361771,
              "cache_read": 39944865,
              "output": 143544,
              "cache_creation_5m": 0,
              "cache_creation_1h": 361771,
              "first_request": {
                "input": 2,
                "cache_creation": 22809,
                "cache_read": 12506,
                "output": 186,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22809
              }
            },
            "cost_usd": 13.755621,
            "throttled": 0,
            "ts": "2026-10-21T22:31:38Z",
            "event": "unit-end",
            "session_id": "94019194-36f8-4c6f-9fce-9aa8ba36d749",
            "run_id": "2026-10-21-3-legibility-0-1"
          },
          "task_titles": {
            "EN-MVHR837F612R": "PROGRAMS rows and Program status replace live/dead with working, parked, held and stalled, each with its why, and a stalled program names what is gone, its last event and the logged cause"
          },
          "task_depends": {
            "EN-MVHR837F612R": [
              "EN-MVHR832WI81B",
              "T-MV96CYLRJKBE"
            ]
          }
        },
        {
          "unit": 5,
          "id": "four-seats",
          "tasks": [
            "DO-MVHR83BVCWY8"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "DO-MVHR83BVCWY8"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 5,
            "pr": 568,
            "merge_sha": "a73f4f1b250dfb5d876f9d4d5795be6a1fea3e57",
            "ci_attempts": 1,
            "usage": {
              "input": 462,
              "cache_creation": 408435,
              "cache_read": 52338752,
              "output": 164556,
              "cache_creation_5m": 0,
              "cache_creation_1h": 408435,
              "first_request": {
                "input": 2,
                "cache_creation": 22809,
                "cache_read": 12506,
                "output": 186,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22809
              }
            },
            "cost_usd": 17.028198,
            "throttled": 0,
            "ts": "2026-10-21T22:46:25Z",
            "event": "unit-end",
            "session_id": "94019194-36f8-4c6f-9fce-9aa8ba36d749",
            "run_id": "2026-10-21-3-legibility-0-1"
          },
          "task_titles": {
            "DO-MVHR83BVCWY8": "docs/PROGRAM.md names the four point-in-time seats (planner, boundary session, supervisor, unit), what each reads and decides, and the proposed ledger reading at the planner seat"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "supervisor-permission-mode",
          "tasks": [
            "BF-MVHRAIPG6W8N"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVHRAIPG6W8N"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 6,
            "pr": 569,
            "merge_sha": "30b1a58ef12aa6596d51efb8af6824acd83f183a",
            "ci_attempts": 1,
            "usage": {
              "input": 536,
              "cache_creation": 444800,
              "cache_read": 68570981,
              "output": 180655,
              "cache_creation_5m": 0,
              "cache_creation_1h": 444800,
              "first_request": {
                "input": 2,
                "cache_creation": 22809,
                "cache_read": 12506,
                "output": 186,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22809
              }
            },
            "cost_usd": 20.88784,
            "throttled": 0,
            "ts": "2026-10-21T23:01:28Z",
            "event": "unit-end",
            "session_id": "94019194-36f8-4c6f-9fce-9aa8ba36d749",
            "run_id": "2026-10-21-3-legibility-0-1"
          },
          "task_titles": {
            "BF-MVHRAIPG6W8N": "BATCH supervisor passes an unlisted --permission-mode default"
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
    },
    {
      "stage": "runtime-fixes",
      "lane": 0,
      "plan": "batches/p11-runtime-fixes/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p11-runtime-fixes",
        "title": "Program runtime fixes: a spent program id, relative report paths, a fired waiter that throws, then one yolo grant rule",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p11-runtime-fixes/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p11-runtime-fixes-unit-{unit}",
          "branch": "feat/p11-runtime-fixes-unit-{unit}"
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
            "id": "spent-program-id",
            "title": "The program planning launch skips a spent program id: a state dir or a landed program folder",
            "scope": {
              "tasks": [
                "BF-MVHW7IBMSAM0"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVHW7IBMSAM0 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVHW7IBMSAM0 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program.test.mjs tests/program-brief.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "report-relative-paths",
            "title": "Keep absolute local paths out of the committed program REPORT.md",
            "scope": {
              "tasks": [
                "BF-MV6XK85RAA29"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV6XK85RAA29 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV6XK85RAA29 is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Every REPORT.md already committed under batches/ still passes tests/scan.test.mjs unchanged; no committed report is rewritten."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program.test.mjs tests/program-brief.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "waiter-wake-throws",
            "title": "A fired waiter whose wake throws leaves a waiter or a logged reason",
            "scope": {
              "tasks": [
                "BF-MVGHVB6CKJTP"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVGHVB6CKJTP holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVGHVB6CKJTP is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program.test.mjs tests/program-brief.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "one-yolo-grant-rule",
            "title": "One yolo grant rule shared by chain start, program start and program ready",
            "scope": {
              "tasks": [
                "T-MV8MN3WS0FPS"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MV8MN3WS0FPS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MV8MN3WS0FPS is closed in the unit's pull request.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-21-3 (batches/2026-10-21-3/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-ui.test.mjs's zshFixture teardown `ENOTEMPTY` on macOS as BF-MVHBIAXJUL0X records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path the assertion printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "A behaviour-preserving refactor: the existing yolo and grant cases in tests/start.test.mjs and tests/program.test.mjs pass unchanged, and the pull request lists the three call sites it replaced. The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-21-3. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/scan.test.mjs tests/program.test.mjs tests/program-brief.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          }
        ]
      },
      "units": [
        {
          "unit": 1,
          "id": "spent-program-id",
          "tasks": [
            "BF-MVHW7IBMSAM0"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVHW7IBMSAM0"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 571,
            "merge_sha": "456a05c7e1b7e6de876c04e1234fcf8a8c2c26aa",
            "ci_attempts": 1,
            "usage": {
              "input": 115533,
              "cache_creation": 0,
              "cache_read": 4290816,
              "output": 18292
            },
            "ts": "2026-10-21T23:18:08Z",
            "event": "unit-end",
            "session_id": "01a160b5-ee60-7e53-91cc-2cbf7dd6ee48",
            "run_id": "2026-10-21-3-runtime-fixes-0-1"
          },
          "task_titles": {
            "BF-MVHW7IBMSAM0": "The program planning launch reuses a spent program id: workspace() skips only an existing worktree or branch, not a program state dir or a landed program folder"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "report-relative-paths",
          "tasks": [
            "BF-MV6XK85RAA29"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV6XK85RAA29"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 573,
            "merge_sha": "f4f2a8b352225cb374102412389b998edf9c3b5a",
            "ci_attempts": 1,
            "usage": {
              "input": 131403,
              "cache_creation": 0,
              "cache_read": 7722496,
              "output": 36327
            },
            "ts": "2026-10-21T23:38:48Z",
            "event": "unit-end",
            "session_id": "01a160c2-8652-7cc3-86f2-bfb49c914ba1",
            "run_id": "2026-10-21-3-runtime-fixes-0-1"
          },
          "task_titles": {
            "BF-MV6XK85RAA29": "Keep absolute local paths out of the committed program REPORT.md"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "waiter-wake-throws",
          "tasks": [
            "BF-MVGHVB6CKJTP"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVGHVB6CKJTP"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 574,
            "merge_sha": "da4495d21f649ab35895f5ea84a16da11c0eb873",
            "ci_attempts": 1,
            "usage": {
              "input": 208567,
              "cache_creation": 0,
              "cache_read": 12798848,
              "output": 42247
            },
            "ts": "2026-10-22T00:05:07Z",
            "event": "unit-end",
            "session_id": "01a160d5-7f54-7e30-991a-b1907754c6f9",
            "run_id": "2026-10-21-3-runtime-fixes-0-1"
          },
          "task_titles": {
            "BF-MVGHVB6CKJTP": "A fired waiter whose wake throws leaves the program with no waiter and no logged reason"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "one-yolo-grant-rule",
          "tasks": [
            "T-MV8MN3WS0FPS"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MV8MN3WS0FPS"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 575,
            "merge_sha": "c6dc06a916b2dbf6a42676977037cde920b6ad66",
            "ci_attempts": 2,
            "usage": {
              "input": 154709,
              "cache_creation": 0,
              "cache_read": 11809408,
              "output": 40743
            },
            "ts": "2026-10-22T00:33:47Z",
            "event": "unit-end",
            "session_id": "01a160ed-bbc9-71c0-8998-40ad05a81251",
            "run_id": "2026-10-21-3-runtime-fixes-0-1"
          },
          "task_titles": {
            "T-MV8MN3WS0FPS": "One yolo grant rule shared by chain start, program start and program ready"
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
    "settled": 161.78453200000007,
    "outstanding": 0,
    "remaining": 238.21546799999993,
    "cost_unknown": true,
    "uncovered_launches": 0,
    "invocations": [
      {
        "kind": "agent",
        "id": "2026-10-21-3-throughput-0-1:f8271281-b759-4293-a226-adc7c44c52fb",
        "stage": "throughput",
        "settled": true,
        "cost_usd": 11.724429,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-throughput-0-1:9d75b628-2ae8-4801-8f0d-739cff54df38",
        "stage": "throughput",
        "settled": true,
        "cost_usd": 9.955138,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-throughput-0-1:aff81a87-ac56-4db9-b00b-985c8fd1b4b5",
        "stage": "throughput",
        "settled": true,
        "cost_usd": 13.562263,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-throughput-0-1:f1ba4d8b-d4b6-41a8-b41a-2913fb4f8498",
        "stage": "throughput",
        "settled": true,
        "cost_usd": 17.291246,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-throughput-0-1:ad6088bf-8d99-4cfc-82d8-3d4dfe8a0d48",
        "stage": "throughput",
        "settled": true,
        "cost_usd": 12.334896,
        "cost_unknown": false
      },
      {
        "kind": "supervisor",
        "id": "2026-10-21-3-throughput-0-1",
        "stage": "throughput",
        "settled": true,
        "cost_usd": 1.142898,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-routing-0-1:a43ccb86-c73f-4924-9aeb-fad6265e6864",
        "stage": "routing",
        "settled": true,
        "cost_usd": 7.756631,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-routing-0-1:1984c48b-0a29-43b4-b241-6827f8f0484f",
        "stage": "routing",
        "settled": true,
        "cost_usd": 12.067192,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-routing-0-1:36d1187a-2927-4129-9350-de1635af1e58",
        "stage": "routing",
        "settled": true,
        "cost_usd": 25.966841,
        "cost_unknown": false
      },
      {
        "kind": "supervisor",
        "id": "2026-10-21-3-routing-0-1",
        "stage": "routing",
        "settled": true,
        "cost_usd": 0.723372,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-affected-loop-2-0-1:01a15fd6-0f60-72f3-bb44-8beaefc5213e",
        "stage": "affected-loop-2",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-affected-loop-2-0-1:01a15ff3-7686-7132-99bd-17fa97e0bcc4",
        "stage": "affected-loop-2",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-affected-loop-2-0-1:01a15ff9-243d-7992-a03c-3be1c5af616a",
        "stage": "affected-loop-2",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-affected-loop-2-0-1:01a16005-9cb9-76d1-af83-6fa98bee505e",
        "stage": "affected-loop-2",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-affected-loop-2-0-1:01a16015-9a22-7082-8cd9-e439af8a68d2",
        "stage": "affected-loop-2",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-affected-loop-2-0-1:01a16022-fbb3-77f1-85e6-3c8d1b395cd3",
        "stage": "affected-loop-2",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-21-3-affected-loop-2-0-1",
        "stage": "affected-loop-2",
        "settled": true,
        "cost_usd": 1.215727,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-legibility-0-1:94019194-36f8-4c6f-9fce-9aa8ba36d749",
        "stage": "legibility",
        "settled": true,
        "cost_usd": 21.106801,
        "cost_unknown": false
      },
      {
        "kind": "supervisor",
        "id": "2026-10-21-3-legibility-0-1",
        "stage": "legibility",
        "settled": true,
        "cost_usd": 0.700711,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-runtime-fixes-0-1:01a160b5-ee60-7e53-91cc-2cbf7dd6ee48",
        "stage": "runtime-fixes",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-runtime-fixes-0-1:01a160c2-8652-7cc3-86f2-bfb49c914ba1",
        "stage": "runtime-fixes",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-runtime-fixes-0-1:01a160d5-7f54-7e30-991a-b1907754c6f9",
        "stage": "runtime-fixes",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-21-3-runtime-fixes-0-1:01a160ed-bbc9-71c0-8998-40ad05a81251",
        "stage": "runtime-fixes",
        "settled": true,
        "provider": "codex",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-21-3-runtime-fixes-0-1",
        "stage": "runtime-fixes",
        "settled": true,
        "cost_usd": 0.775706,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 1,
        "stage": null,
        "settled": true,
        "cost_usd": 1.257026,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 2,
        "stage": null,
        "settled": true,
        "cost_usd": 0.39209800000000006,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 3,
        "stage": null,
        "settled": true,
        "cost_usd": 0.7479180000000001,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 4,
        "stage": null,
        "settled": true,
        "cost_usd": 0.7159550000000001,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 5,
        "stage": null,
        "settled": true,
        "cost_usd": 2.660949,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 6,
        "stage": null,
        "settled": true,
        "cost_usd": 0.6200279999999996,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 7,
        "stage": null,
        "settled": true,
        "cost_usd": 0.15164000000000044,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 8,
        "stage": null,
        "settled": true,
        "cost_usd": 3.2247790000000007,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 9,
        "stage": null,
        "settled": true,
        "cost_usd": 0.2967519999999997,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 10,
        "stage": null,
        "settled": true,
        "cost_usd": 3.283467,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 11,
        "stage": null,
        "settled": true,
        "cost_usd": 4.110068999999999,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 12,
        "stage": null,
        "settled": true,
        "cost_usd": 8,
        "cost_unknown": true
      }
    ]
  },
  "forecast": {
    "cost_per_accepted_unit": 10.665588291666666,
    "overhead_usd": 0.9174622916666667,
    "interval": {
      "low": 2.6743799999999998,
      "high": 16.218715
    },
    "forecast_usd": 0,
    "open_units": 0,
    "samples": 15,
    "unknown": 0,
    "breach": false
  },
  "limit": 1,
  "holds": [],
  "next_wake": null,
  "metrics": {
    "program": {
      "accepted_units": 24,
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
      "cost_per_accepted_unit": 6.74102216666667,
      "cycle_time": [
        {
          "stage": "throughput",
          "lane": 0,
          "unit": 1,
          "seconds": 2246
        },
        {
          "stage": "throughput",
          "lane": 0,
          "unit": 2,
          "seconds": 1891
        },
        {
          "stage": "throughput",
          "lane": 0,
          "unit": 3,
          "seconds": 2156
        },
        {
          "stage": "throughput",
          "lane": 0,
          "unit": 4,
          "seconds": 2731
        },
        {
          "stage": "throughput",
          "lane": 0,
          "unit": 5,
          "seconds": 2163
        },
        {
          "stage": "routing",
          "lane": 0,
          "unit": 1,
          "seconds": 1415
        },
        {
          "stage": "routing",
          "lane": 0,
          "unit": 2,
          "seconds": 2690
        },
        {
          "stage": "routing",
          "lane": 0,
          "unit": 3,
          "seconds": 2089
        },
        {
          "stage": "routing",
          "lane": 0,
          "unit": 4,
          "seconds": 1870
        },
        {
          "stage": "affected-loop-2",
          "lane": 0,
          "unit": 1,
          "seconds": 2205
        },
        {
          "stage": "affected-loop-2",
          "lane": 0,
          "unit": 2,
          "seconds": 719
        },
        {
          "stage": "affected-loop-2",
          "lane": 0,
          "unit": 3,
          "seconds": 957
        },
        {
          "stage": "affected-loop-2",
          "lane": 0,
          "unit": 4,
          "seconds": 780
        },
        {
          "stage": "affected-loop-2",
          "lane": 0,
          "unit": 5,
          "seconds": 1614
        },
        {
          "stage": "legibility",
          "lane": 0,
          "unit": 1,
          "seconds": 1508
        },
        {
          "stage": "legibility",
          "lane": 0,
          "unit": 2,
          "seconds": 931
        },
        {
          "stage": "legibility",
          "lane": 0,
          "unit": 3,
          "seconds": 1272
        },
        {
          "stage": "legibility",
          "lane": 0,
          "unit": 4,
          "seconds": 1290
        },
        {
          "stage": "legibility",
          "lane": 0,
          "unit": 5,
          "seconds": 841
        },
        {
          "stage": "legibility",
          "lane": 0,
          "unit": 6,
          "seconds": 836
        },
        {
          "stage": "runtime-fixes",
          "lane": 0,
          "unit": 1,
          "seconds": 737
        },
        {
          "stage": "runtime-fixes",
          "lane": 0,
          "unit": 2,
          "seconds": 1147
        },
        {
          "stage": "runtime-fixes",
          "lane": 0,
          "unit": 3,
          "seconds": 1483
        },
        {
          "stage": "runtime-fixes",
          "lane": 0,
          "unit": 4,
          "seconds": 1612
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
      "cache_rate": 0.984062383510191,
      "usage_coverage": {
        "covered_runs": 5,
        "runs": 5,
        "covered_launches": 18,
        "launches": 19
      }
    },
    "stages": {
      "throughput": {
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
        "cost_per_accepted_unit": 13.202174000000003,
        "cycle_time": [
          {
            "stage": "throughput",
            "lane": 0,
            "unit": 1,
            "seconds": 2246
          },
          {
            "stage": "throughput",
            "lane": 0,
            "unit": 2,
            "seconds": 1891
          },
          {
            "stage": "throughput",
            "lane": 0,
            "unit": 3,
            "seconds": 2156
          },
          {
            "stage": "throughput",
            "lane": 0,
            "unit": 4,
            "seconds": 2731
          },
          {
            "stage": "throughput",
            "lane": 0,
            "unit": 5,
            "seconds": 2163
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
        "cache_rate": 0.9773871365942967,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 5,
          "launches": 5
        }
      },
      "routing": {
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
        "cost_per_accepted_unit": 11.628509,
        "cycle_time": [
          {
            "stage": "routing",
            "lane": 0,
            "unit": 1,
            "seconds": 1415
          },
          {
            "stage": "routing",
            "lane": 0,
            "unit": 2,
            "seconds": 2690
          },
          {
            "stage": "routing",
            "lane": 0,
            "unit": 3,
            "seconds": 2089
          },
          {
            "stage": "routing",
            "lane": 0,
            "unit": 4,
            "seconds": 1870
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
        "cache_rate": 0.9843156077654399,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 3,
          "launches": 3
        }
      },
      "affected-loop-2": {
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
        "cost_per_accepted_unit": 0.2431454,
        "cycle_time": [
          {
            "stage": "affected-loop-2",
            "lane": 0,
            "unit": 1,
            "seconds": 2205
          },
          {
            "stage": "affected-loop-2",
            "lane": 0,
            "unit": 2,
            "seconds": 719
          },
          {
            "stage": "affected-loop-2",
            "lane": 0,
            "unit": 3,
            "seconds": 957
          },
          {
            "stage": "affected-loop-2",
            "lane": 0,
            "unit": 4,
            "seconds": 780
          },
          {
            "stage": "affected-loop-2",
            "lane": 0,
            "unit": 5,
            "seconds": 1614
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
        "cache_rate": 0.9774494075496082,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 5,
          "launches": 6
        }
      },
      "legibility": {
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
        "cost_per_accepted_unit": 3.6345853333333333,
        "cycle_time": [
          {
            "stage": "legibility",
            "lane": 0,
            "unit": 1,
            "seconds": 1508
          },
          {
            "stage": "legibility",
            "lane": 0,
            "unit": 2,
            "seconds": 931
          },
          {
            "stage": "legibility",
            "lane": 0,
            "unit": 3,
            "seconds": 1272
          },
          {
            "stage": "legibility",
            "lane": 0,
            "unit": 4,
            "seconds": 1290
          },
          {
            "stage": "legibility",
            "lane": 0,
            "unit": 5,
            "seconds": 841
          },
          {
            "stage": "legibility",
            "lane": 0,
            "unit": 6,
            "seconds": 836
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
        "cache_rate": 0.9936117398716799,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 1,
          "launches": 1
        }
      },
      "runtime-fixes": {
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
        "cost_per_accepted_unit": 0.1939265,
        "cycle_time": [
          {
            "stage": "runtime-fixes",
            "lane": 0,
            "unit": 1,
            "seconds": 737
          },
          {
            "stage": "runtime-fixes",
            "lane": 0,
            "unit": 2,
            "seconds": 1147
          },
          {
            "stage": "runtime-fixes",
            "lane": 0,
            "unit": 3,
            "seconds": 1483
          },
          {
            "stage": "runtime-fixes",
            "lane": 0,
            "unit": 4,
            "seconds": 1612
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
        "cache_rate": 0.9840835818149446,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 4,
          "launches": 4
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
      "id": "throughput",
      "title": "Program throughput: goodput metrics, multi-stage planning and the two-lane cut in the brief, stage-end discovery review, then the lane ceiling's code",
      "outcome": "Five units of docs/plans/program-throughput/PLAN.md land in its order on Fable; the stage report tabulates the two new metrics over the comparison set as unit 1 computed them, and says whether unit 5 met AC3 or routed the grant line."
    },
    {
      "id": "routing",
      "title": "Routing evidence: actuals carry the harness, the harness registry, the open-weight door, then the ledger export and gate runner",
      "outcome": "Four units land on Fable; the operator's open-weight trial (CH-MVHREO6SD9QN) has its door, its registry and its gate, and nothing ran through another provider."
    },
    {
      "id": "affected-loop-2",
      "title": "The affected-test loop's next gaps: launch-lock's executors, the docs test's walk and text readers, the jev guard, then the one-shell worktree claim",
      "outcome": "Five units land on Codex; each selection gap program 2026-10-21-2 found is either a row the installed reader selects from the unit's merge on or, for the jev guard's content trigger, a reader rule that acts after the next orbit update; the stage report says which, and restates the rolling attempts-per-PR window with them."
    },
    {
      "id": "legibility",
      "title": "Program legibility: holds in the PROGRAMS header, read-only status holds, legibility facts in status, working/parked/held/stalled rows, the four seats, and the supervisor's permission mode",
      "outcome": "Six units land on Opus 5.5; status observes an expired hold without deleting it, program status and the PROGRAMS view say what a program is doing and why, and docs/PROGRAM.md names the seats."
    },
    {
      "id": "runtime-fixes",
      "title": "Program runtime fixes: a spent program id, relative report paths, a fired waiter that throws, one yolo grant rule",
      "outcome": "Four units land on Codex; the final report names them among the changes that act after the next orbit update, and this program's own REPORT.md lands scan-clean by the final boundary's check (The stage reports)."
    }
  ],
  "admission_holds": [],
  "boundary": {
    "lease": 12,
    "session_id": "288e2dad-3793-4152-8908-6c08b0311464",
    "pid": 12322,
    "since": "2026-10-22T00:34:16.659Z",
    "cost_before": 18.120002,
    "worktree": "<worktrees>/program-2026-10-21-3-boundary"
  },
  "boundary_alive": false,
  "worktree_wait": null,
  "waiter": null,
  "waiter_alive": false,
  "stopping": null,
  "terminal": null,
  "last_event": {
    "stage": "runtime-fixes",
    "units_done": 4,
    "cost_usd": 0.78,
    "clean": true,
    "report": "report-runtime-fixes.md",
    "ts": "2026-10-22T00:35:40.883Z",
    "event": "stage-end",
    "session_id": "288e2dad-3793-4152-8908-6c08b0311464"
  }
}
```

## Stage reports

- [throughput](report-throughput.md)
- [routing](report-routing.md)
- [affected-loop-2](report-affected-loop-2.md)
- [legibility](report-legibility.md)
- [runtime-fixes](report-runtime-fixes.md)

## Intake

### critical

- none

### minted-not-admitted

- T-MVI5X8OOE3AN — ops-load 'final caller retains ownership when release cannot read the process table' times out waiting for the surviving descendant on macOS
- T-MVI8KFKHNEDC — worktree-claim claims a worktree its Bash call created even when the call fails
- T-MVIAADD8LA9H — boundary-pending names the trigger that launched the session: handoverReason prefers routed and minted over found
- T-MVIBO5MM77QI — stageClean counts a conflict health event, so a stage whose lanes conflicted ends unclean
- T-MVIBO5UDCNG2 — base-verdict green with a nonzero exit pauses a unit's start: the verdict's status and its exit code agree
- T-MVICZO3ZWZCK — actualsOf clears first\_pass for the unit a test-failure health line was about, not only its restart unit
- T-MVIH59CAZTX8 — orbit test affected selects tests/static-safety.test.mjs for an added runtime file
- T-MVIHGGWJV3OV — orbit test affected misses launcher execution tests for chain/launch.mjs

### found-held

- none

### operator-minted

- none

### claimed-blocking-but-rejected

- none
