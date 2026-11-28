# Program 2026-10-23-1 report

Status snapshot at 2026-10-25T11:31:16.427Z. Accounting and coverage are as reported by `program status --json`; outstanding settlement remains explicit.

## Status and metrics

```json
{
  "program": "2026-10-23-1",
  "title": "Clear the backlog: every bug fix first, then the affected loop, the fixtures, the runtime, the Ops docs, the tooling, the design map, the Ops features, the project map and Aristotle; ten stages, 83 units, Codex for the grunt work",
  "outcome": "Every one of the 22 open BF tasks is closed or routed with evidence, the 61 other ready agent-owned tasks land behind them in dependency order, and the backlog's TODO rows are the operator's own, the BLOCKED and DEFERRED rows and whatever this program minted. Codex runs 66 units and counts nothing against the dollar budget; Opus 5.5 runs the seven operator-facing features and Fable the ten design units, after Claude's weekly window resets. Each stage report reads its units against its appetite share, and the final report names what waits for the next orbit update.",
  "decision": {
    "action": "end",
    "reason": "program-complete",
    "next_wake": null
  },
  "admissions": [],
  "lanes": [
    {
      "stage": "bf-ops",
      "lane": 0,
      "plan": "batches/p12-bf-ops/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-bf-ops",
        "title": "Ops-layer bug fixes, in order from the smallest shared surface to the largest",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-bf-ops/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-bf-ops-unit-{unit}",
          "branch": "feat/p12-bf-ops-unit-{unit}"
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
          "model": "gpt-6.1-sol",
          "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
        },
        "units": [
          {
            "id": "bf-mv60oawalz9t",
            "title": "ops/style.mjs colours output piped to a file or a process unless NO_COLOR is set",
            "scope": {
              "tasks": [
                "BF-MV60OAWALZ9T"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV60OAWALZ9T holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV60OAWALZ9T is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "BF-MV4W0O4DCB86 and BF-MV5ALKJGR946, which the task body names as fixtures to land after, are DONE; the unit re-reads tests/ops-ui.test.mjs and tests/ops-tooling.test.mjs for any fixture that still relies on escapes under a piped stdout and makes it select colour explicitly, as AC2 says."
            ],
            "checks": [
              "env -u NO_COLOR -u FORCE_COLOR node --input-type=module -e \"import('./ops/style.mjs').then(m => process.stdout.write(m.roles.ok + m.reset))\" | od -An -c | grep -qv 033 && node --test tests/ops-ui.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mv9k6ki91djr",
            "title": "MINT's description prompt names only alt-enter for a new line, which a terminal without Option-as-Alt cannot send",
            "scope": {
              "tasks": [
                "BF-MV9K6KI91DJR"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV9K6KI91DJR holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV9K6KI91DJR is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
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
            "id": "bf-mv5wc82kxamk",
            "title": "Keep the PROGRAMS pane's scroll position across its refresh",
            "scope": {
              "tasks": [
                "BF-MV5WC82KXAMK"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5WC82KXAMK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV5WC82KXAMK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The refresh task the body names (the view reloads only when the program or its runs changed) is DONE (BF-MVHR4ZHST9PG and its siblings); this unit keeps the offset across the refreshes that remain, as the body says."
            ],
            "checks": [
              "node --test tests/ops-program-watch.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvgbtj7mx432",
            "title": "Isolate remaining Ops view producers from fzf terminal modes",
            "scope": {
              "tasks": [
                "BF-MVGBTJ7MX432"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVGBTJ7MX432 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVGBTJ7MX432 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "Survey the TOKENS, LOAD, PROGRAMS and MERGE QUEUE producers before choosing caller fixes, as the task says; the shared fzf helper and the already isolated producers are not rewritten."
            ],
            "checks": [
              "node --test tests/ops-ui.test.mjs tests/ops-tooling.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mv5a62u4np7v",
            "title": "Reload Ops helper facts when an explicit repository differs from inherited ORBIT_MAIN",
            "scope": {
              "tasks": [
                "BF-MV5A62U4NP7V"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5A62U4NP7V holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV5A62U4NP7V is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/review-chain.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mv8px8d3pz8w",
            "title": "REFRESH closes or unblocks a task that a live agent, worktree or run holds, so its unit's pull request conflicts",
            "scope": {
              "tasks": [
                "BF-MV8PX8D3PZ8W"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV8PX8D3PZ8W holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV8PX8D3PZ8W is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "Reuse the live records the BACKLOG view already computes (`_backlog_live`'s WT, AGENT and HOLD records and batch_claims.mjs), as the operator's 2026-10-15 decision in the body says; no new probe."
            ],
            "checks": [
              "node --test tests/backlog-refresh.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mv8r7pvw9e7u",
            "title": "Isolate malformed Einstein runs so healthy proposals remain readable and qualifiable",
            "scope": {
              "tasks": [
                "BF-MV8R7PVW9E7U"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV8R7PVW9E7U holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV8R7PVW9E7U is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "AC5's check uses `rg`; if `rg` is absent on the unit's machine the agent runs the equivalent `grep -q` checks and says so in the pull request, and leaves the criterion's check text as the task wrote it."
            ],
            "checks": [
              "node --test tests/ops-einstein.test.mjs",
              "node --test tests/ops-einstein.test.mjs tests/einstein-schedule.test.mjs",
              "node --test tests/ops-einstein.test.mjs tests/einstein-schedule.test.mjs tests/einstein-brief.test.mjs",
              "rg -q 'INVALID' docs/OPS-MENU.md && rg -q 'ops-einstein.test.mjs' docs/OPS-MENU.md && rg -q 'one backpressure item' docs/EINSTEIN.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvfy8eg09gcy",
            "title": "The hold scan counts a read-only git -C (status, log, show, diff) as working in that worktree",
            "scope": {
              "tasks": [
                "BF-MVFY8EG09GCY"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVFY8EG09GCY holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVFY8EG09GCY is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Fail closed: an explicit allow-list of read-only git subcommands with no write flags, as the task says; `cd <path> && <anything>` still holds. The dispatch guard and `wt clean` read the same holds."
            ],
            "checks": [
              "node --test tests/ops-tooling-agent-holds.test.mjs tests/ops-backlog.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvfc51prdc2j",
            "title": "ops-backlog 'view writes nothing' failed once on hosted Ubuntu: the fixture tree digest changed",
            "scope": {
              "tasks": [
                "BF-MVFC51PRDC2J"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVFC51PRDC2J holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVFC51PRDC2J is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The diagnostic half of AC1 (changed paths reported, not digests) landed with #438; this unit's job is the cause. Reproduce on Linux where it can (a container, or the hosted runner through a draft pull request's CI run of the one test file, which the agent lists under \"CI attempts\" as a flaky retry only if it is a rerun, otherwise as a fix round). If after a bounded attempt (the unit's `agent_minutes`) the cause cannot be reproduced, the unit lands what it confirmed (ruled-out causes recorded in the task body, any regression it did prove) and routes the task `ops` with the evidence and the next step, instead of widening what the digest ignores. The unit then ends routed, not closed, and the stage report says so."
            ],
            "checks": [
              "node --test tests/ops-backlog.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mv5xypv4losm",
            "title": "The worktree-owner guard locks a session continued in a new process out of its own worktree",
            "scope": {
              "tasks": [
                "BF-MV5XYPV4LOSM"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV5XYPV4LOSM holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV5XYPV4LOSM is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "The change is a Claude plugin hook: it reaches sessions only after the operator's next `orbit update` (and new sessions after it). The pull request's first paragraph says so.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "The operator's 2026-10-23 decision in the task body removes the historical-evidence requirement; AC1 stands on the controlled reproduction already recorded, and AC3's `orbit wt claim <path>` is the fix. `standing()` keeps its liveness clause: the claim refuses a worktree whose lock holder is a live process that is not the operator's own session and prints the holder. bin/orbit's `wt` entry today accepts only `clean`; the unit widens it to `claim` beside the Ops-only `stranded`. The pull request's closure evidence says plainly that the originally reported same-session bug is not reproduced (the same-id promise already holds) and that the delivered change is the recovery command and the guard's text."
            ],
            "checks": [
              "node --test tests/worktree-owner.test.mjs tests/worktree-claim.test.mjs",
              "grep -q 'successor' docs/PROGRAM.md && grep -q 'wt claim' plugin/lib/rule-guard.mjs && grep -q 'wt claim' docs/OPS-MENU.md && grep -q 'claim' bin/orbit",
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
          "id": "bf-mv60oawalz9t",
          "tasks": [
            "BF-MV60OAWALZ9T"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [],
            "routed": [
              "BF-MV60OAWALZ9T"
            ],
            "found": [
              "ops/style.sh still selects styling from NO_COLOR alone and emits SGR for piped stdout; shell parity needs separate scope."
            ],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 598,
            "merge_sha": "0b90f4f3736235a3b55ee7ded477e9bf21b4b4ab",
            "ci_attempts": 1,
            "usage": {
              "input": 190001,
              "cache_creation": 0,
              "cache_read": 14519424,
              "output": 44028
            },
            "ts": "2026-10-23T01:52:55Z",
            "event": "unit-end",
            "session_id": "01a16657-a0e4-77d3-9734-03a95af3b3eb",
            "run_id": "2026-10-23-1-bf-ops-0-1"
          },
          "task_titles": {
            "BF-MV60OAWALZ9T": "ops/style.mjs colours output piped to a file or a process unless NO_COLOR is set"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "bf-mv9k6ki91djr",
          "tasks": [
            "BF-MV9K6KI91DJR"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV9K6KI91DJR"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 602,
            "merge_sha": "81172726a53532b8b3db82a9d515c396d6397c8c",
            "ci_attempts": 1,
            "usage": {
              "input": 181280,
              "cache_creation": 0,
              "cache_read": 11817088,
              "output": 27653
            },
            "ts": "2026-10-23T02:21:18Z",
            "event": "unit-end",
            "session_id": "01a16676-9ff4-72d1-87ec-3cb9c4c9417f",
            "run_id": "2026-10-23-1-bf-ops-0-1"
          },
          "task_titles": {
            "BF-MV9K6KI91DJR": "MINT's description prompt names only alt-enter for a new line, which a terminal without Option-as-Alt cannot send"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "bf-mv5wc82kxamk",
          "tasks": [
            "BF-MV5WC82KXAMK"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV5WC82KXAMK"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 603,
            "merge_sha": "daec0e6015099b3bf2ffee8bdec6a39b3d3acbab",
            "ci_attempts": 1,
            "usage": {
              "input": 299649,
              "cache_creation": 0,
              "cache_read": 20732032,
              "output": 76660
            },
            "ts": "2026-10-23T03:13:19Z",
            "event": "unit-end",
            "session_id": "01a16690-9b0b-7fd3-9c3c-4bb529e911db",
            "run_id": "2026-10-23-1-bf-ops-0-1"
          },
          "task_titles": {
            "BF-MV5WC82KXAMK": "Keep the PROGRAMS pane's scroll position across its refresh"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "bf-mvgbtj7mx432",
          "tasks": [
            "BF-MVGBTJ7MX432"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVGBTJ7MX432"
            ],
            "routed": [],
            "found": [
              "ACTIVITY's activity.mjs row stream restores canonical/echo beneath fzf; controlled reproduction at ops/ops_menu.zsh:691; minted T-MVKEMZVU3KWT (program slot 2)."
            ],
            "minted": [
              "T-MVKEMZVU3KWT"
            ],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 604,
            "merge_sha": "97eb008aa6a27417fb1d930c22f518059345299d",
            "ci_attempts": 1,
            "usage": {
              "input": 184954,
              "cache_creation": 0,
              "cache_read": 9438720,
              "output": 28204
            },
            "ts": "2026-10-23T03:36:55Z",
            "event": "unit-end",
            "session_id": "01a166c0-b0a7-77a0-a1fc-92dc4277c98a",
            "run_id": "2026-10-23-1-bf-ops-0-1"
          },
          "task_titles": {
            "BF-MVGBTJ7MX432": "Isolate remaining Ops view producers from fzf terminal modes"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "bf-mv5a62u4np7v",
          "tasks": [
            "BF-MV5A62U4NP7V"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV5A62U4NP7V"
            ],
            "routed": [],
            "found": [
              "UNBLOCK --dry-run with an explicit local repository retains foreign ORBIT_WT and previews the other project's worktree root (ops/unblock_view.mjs:106); minted T-MVKFJWNQJ2H4 (program slot 3)."
            ],
            "minted": [
              "T-MVKFJWNQJ2H4"
            ],
            "lesson": "none",
            "cost_usd": null,
            "unit": 5,
            "pr": 605,
            "merge_sha": "e25ab3b962137017d5b1092dfaa633e1b4f9c28b",
            "ci_attempts": 2,
            "usage": {
              "input": 176621,
              "cache_creation": 0,
              "cache_read": 9732992,
              "output": 37778
            },
            "ts": "2026-10-23T04:03:53Z",
            "event": "unit-end",
            "session_id": "01a166d5-cc56-7d60-938d-74f6f23f1577",
            "run_id": "2026-10-23-1-bf-ops-0-1"
          },
          "task_titles": {
            "BF-MV5A62U4NP7V": "Reload Ops helper facts when an explicit repository differs from inherited ORBIT_MAIN"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "bf-mv8px8d3pz8w",
          "tasks": [
            "BF-MV8PX8D3PZ8W"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV8PX8D3PZ8W"
            ],
            "routed": [],
            "found": [
              "NOT LANDED fixture inherits foreign ORBIT_MAIN and returns no stranded tasks; isolated named test fails with the launcher identity and passes with ORBIT_MAIN unset; minted BF-MVKGNJKJHR6O (program slot 4)."
            ],
            "minted": [
              "BF-MVKGNJKJHR6O"
            ],
            "lesson": "none",
            "cost_usd": null,
            "unit": 6,
            "pr": 606,
            "merge_sha": "16298fde2e50ea9ee2d489ed29bee0aae8754ce2",
            "ci_attempts": 1,
            "usage": {
              "input": 229734,
              "cache_creation": 0,
              "cache_read": 12858112,
              "output": 44209
            },
            "ts": "2026-10-23T04:33:24Z",
            "event": "unit-end",
            "session_id": "01a166ee-d0e6-7953-9137-0e690a96c721",
            "run_id": "2026-10-23-1-bf-ops-0-1"
          },
          "task_titles": {
            "BF-MV8PX8D3PZ8W": "REFRESH closes or unblocks a task that a live agent, worktree or run holds, so its unit's pull request conflicts"
          },
          "task_depends": {}
        },
        {
          "unit": 7,
          "id": "bf-mv8r7pvw9e7u",
          "tasks": [
            "BF-MV8R7PVW9E7U"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV8R7PVW9E7U"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 7,
            "pr": 607,
            "merge_sha": "2c7dd99642bd5360a45d539694f32414f4015052",
            "ci_attempts": 1,
            "usage": {
              "input": 152846,
              "cache_creation": 0,
              "cache_read": 8067328,
              "output": 30210
            },
            "ts": "2026-10-23T04:55:45Z",
            "event": "unit-end",
            "session_id": "01a16709-829c-7603-a071-b1aab248f2b7",
            "run_id": "2026-10-23-1-bf-ops-0-1"
          },
          "task_titles": {
            "BF-MV8R7PVW9E7U": "Isolate malformed Einstein runs so healthy proposals remain readable and qualifiable"
          },
          "task_depends": {}
        },
        {
          "unit": 8,
          "id": "bf-mvfy8eg09gcy",
          "tasks": [
            "BF-MVFY8EG09GCY"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVFY8EG09GCY"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 8,
            "pr": 608,
            "merge_sha": "f600af392af4ac6c7c0047303efd903d988a4fea",
            "ci_attempts": 1,
            "usage": {
              "input": 192425,
              "cache_creation": 0,
              "cache_read": 10525824,
              "output": 37725
            },
            "ts": "2026-10-23T05:22:05Z",
            "event": "unit-end",
            "session_id": "01a1671d-e9da-7730-ae6a-58c2b00f07da",
            "run_id": "2026-10-23-1-bf-ops-0-1"
          },
          "task_titles": {
            "BF-MVFY8EG09GCY": "The hold scan counts a read-only git -C (status, log, show, diff) as working in that worktree"
          },
          "task_depends": {}
        },
        {
          "unit": 9,
          "id": "bf-mvfc51prdc2j",
          "tasks": [
            "BF-MVFC51PRDC2J"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVFC51PRDC2J"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 9,
            "pr": 609,
            "merge_sha": "76a1ce8f7a135bb13a2ec8ae7d1620f90bec77c5",
            "ci_attempts": 1,
            "usage": {
              "input": 167067,
              "cache_creation": 0,
              "cache_read": 11235584,
              "output": 29539
            },
            "ts": "2026-10-23T05:44:20Z",
            "event": "unit-end",
            "session_id": "01a16736-2714-7b00-a839-8f71c0b18e04",
            "run_id": "2026-10-23-1-bf-ops-0-1"
          },
          "task_titles": {
            "BF-MVFC51PRDC2J": "ops-backlog 'view writes nothing' failed once on hosted Ubuntu: the fixture tree digest changed"
          },
          "task_depends": {}
        },
        {
          "unit": 10,
          "id": "bf-mv5xypv4losm",
          "tasks": [
            "BF-MV5XYPV4LOSM"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV5XYPV4LOSM"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 10,
            "pr": 610,
            "merge_sha": "fcb65c7d20fb942498bef8eeeff7065151e598b0",
            "ci_attempts": 1,
            "usage": {
              "input": 177839,
              "cache_creation": 0,
              "cache_read": 11557888,
              "output": 40793
            },
            "ts": "2026-10-23T06:09:28Z",
            "event": "unit-end",
            "session_id": "01a1674a-6f68-7673-aa3a-1da4c3b5d076",
            "run_id": "2026-10-23-1-bf-ops-0-1"
          },
          "task_titles": {
            "BF-MV5XYPV4LOSM": "The worktree-owner guard locks a session continued in a new process out of its own worktree"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6.1-sol",
        "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
      }
    },
    {
      "stage": "bf-seedling-chain",
      "lane": 0,
      "plan": "batches/p12-bf-seedling/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-bf-seedling",
        "title": "Seedling and backlog-CLI bug fixes: the live seedling's worktree, the home-relative note path, the Markdown-only deny, the brief's landing text, then signal-safe locks",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-bf-seedling/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-bf-seedling-unit-{unit}",
          "branch": "feat/p12-bf-seedling-unit-{unit}"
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
          "model": "gpt-6.1-sol",
          "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
        },
        "units": [
          {
            "id": "bf-mv66myoab4xk",
            "title": "A live seedling loses its untouched backlog worktree to another process's wt clean before it mints anything",
            "scope": {
              "tasks": [
                "BF-MV66MYOAB4XK"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV66MYOAB4XK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV66MYOAB4XK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "Fix on the clean-up side (keep while live), as the task's agent decision says; re-cutting on first mint is not required here."
            ],
            "checks": [
              "node --test tests/ops-brainstorm.test.mjs",
              "zsh -n ops/agents.zsh",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mv66qpsc224t",
            "title": "A seedling mint on Orbit's own backlog writes the idea note's absolute home path into origin, which the scan refuses",
            "scope": {
              "tasks": [
                "BF-MV66QPSC224T"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV66QPSC224T holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV66QPSC224T is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "`~` for the home folder, as the task's agent decision says. The operator's 2026-10-15 freeze on plugin/lib/config.mjs, ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs and .github/workflows/test.yml was for other agents' pull requests then open, all merged since (BF-MV8UWCMR0QBK's 2026-10-15 note records the lift for ops/brainstorm_brief.mjs); this program reads the freeze as lifted for the same reason, and a unit that edits one of those files says so in its pull request's first paragraph."
            ],
            "checks": [
              "node --test tests/brainstorm-brief.test.mjs",
              "grep -q 'home-relative' docs/CONFIG.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mv8rzejad9hu",
            "title": "A Claude seedling cannot mint or change status in its backlog worktree: the Markdown-only deny refuses the backlog CLI's temp folder and status lock",
            "scope": {
              "tasks": [
                "BF-MV8RZEJAD9HU"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV8RZEJAD9HU holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV8RZEJAD9HU is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The fix keeps a seedling unable to leave a non-Markdown file in the backlog folder, as AC1's last sentence says; where the exception lives (deny patterns, scratch names or scratch paths outside the folder) is the implementer's, recorded in the task body."
            ],
            "checks": [
              "node --test tests/ops-brainstorm.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mv8uwcmr0qbk",
            "title": "The brainstorm brief tells the operator to land the backlog worktree by hand, though the host lands it when the seedling exits",
            "scope": {
              "tasks": [
                "BF-MV8UWCMR0QBK"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV8UWCMR0QBK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV8UWCMR0QBK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "NF-MV8UWCMR8ZO6 landed in #594 (merge 82fdc1e, 2026-10-23), so the host lands a seedling's backlog worktree on exit and the brief's \"land it by hand\" text is wrong today. The operator's 2026-10-15 freeze on plugin/lib/config.mjs, ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs and .github/workflows/test.yml was for other agents' pull requests then open, all merged since (BF-MV8UWCMR0QBK's 2026-10-15 note records the lift for ops/brainstorm_brief.mjs); this program reads the freeze as lifted for the same reason, and a unit that edits one of those files says so in its pull request's first paragraph."
            ],
            "checks": [
              "node --test tests/brainstorm-brief.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvgk7cxmim66",
            "title": "Release mkdir state locks on SIGINT/SIGTERM/SIGHUP in the other CLI writers (activity log rotate, backlog status writes)",
            "scope": {
              "tasks": [
                "BF-MVGK7CXMIM66"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVGK7CXMIM66 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVGK7CXMIM66 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Check each CLI entry for an existing signal listener before changing it (chain/run.mjs has one), and keep `withLock`'s refusal to steal a possibly live lock, as the task says."
            ],
            "checks": [
              "node --test tests/activity-safety.test.mjs tests/ops-backlog.test.mjs tests/state-safety.test.mjs",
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
          "id": "bf-mv66myoab4xk",
          "tasks": [
            "BF-MV66MYOAB4XK"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV66MYOAB4XK"
            ],
            "routed": [],
            "found": [
              "Codex seedling AGENT records have no topic name, so a live untouched backlog tree cannot acquire the name-based seedling cleanup hold. Minted BF-MVKLF9YBPIA4 (program slot 6); no blocking claim.",
              "Existing BF-MVKGNJKJHR6O reproduces in the affected ops-ui fixture under inherited foreign ORBIT_MAIN; the isolated check passes with env -u ORBIT_MAIN. No duplicate minted."
            ],
            "minted": [
              "BF-MVKLF9YBPIA4"
            ],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 612,
            "merge_sha": "fd644c582712043f9422e55970e1893effded4f5",
            "ci_attempts": 1,
            "usage": {
              "input": 166515,
              "cache_creation": 0,
              "cache_read": 10674304,
              "output": 38361
            },
            "ts": "2026-10-23T06:56:08Z",
            "event": "unit-end",
            "session_id": "01a1676f-a26b-70b1-9cda-9b0e4f781ff7",
            "run_id": "2026-10-23-1-bf-seedling-chain-0-1"
          },
          "task_titles": {
            "BF-MV66MYOAB4XK": "A live seedling loses its untouched backlog worktree to another process's wt clean before it mints anything"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "bf-mv66qpsc224t",
          "tasks": [
            "BF-MV66QPSC224T"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV66QPSC224T"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 613,
            "merge_sha": "df7d4899be1d3aa5b4aa51c037d0a2d59f60aecc",
            "ci_attempts": 1,
            "usage": {
              "input": 201409,
              "cache_creation": 0,
              "cache_read": 10571648,
              "output": 28760
            },
            "ts": "2026-10-23T07:23:32Z",
            "event": "unit-end",
            "session_id": "01a1678c-520d-7ba0-ac63-424796ce3b25",
            "run_id": "2026-10-23-1-bf-seedling-chain-0-1"
          },
          "task_titles": {
            "BF-MV66QPSC224T": "A seedling mint on Orbit's own backlog writes the idea note's absolute home path into origin, which the scan refuses"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "bf-mv8rzejad9hu",
          "tasks": [
            "BF-MV8RZEJAD9HU"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV8RZEJAD9HU"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 614,
            "merge_sha": "c5ba49d84f7923368b5963f000171063d984ca6b",
            "ci_attempts": 1,
            "usage": {
              "input": 157048,
              "cache_creation": 0,
              "cache_read": 10273792,
              "output": 46111
            },
            "ts": "2026-10-23T08:03:05Z",
            "event": "unit-end",
            "session_id": "01a167a5-410d-7722-855d-3435ad7b0fc0",
            "run_id": "2026-10-23-1-bf-seedling-chain-0-1"
          },
          "task_titles": {
            "BF-MV8RZEJAD9HU": "A Claude seedling cannot mint or change status in its backlog worktree: the Markdown-only deny refuses the backlog CLI's temp folder and status lock"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "bf-mv8uwcmr0qbk",
          "tasks": [
            "BF-MV8UWCMR0QBK"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV8UWCMR0QBK"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 615,
            "merge_sha": "98c8a98564eab59859dbbba6c358f5ef87c8d189",
            "ci_attempts": 2,
            "usage": {
              "input": 128621,
              "cache_creation": 0,
              "cache_read": 9908992,
              "output": 33568
            },
            "ts": "2026-10-23T08:38:30Z",
            "event": "unit-end",
            "session_id": "01a167c9-8cb0-7e41-9ca1-f291e23ce3ad",
            "run_id": "2026-10-23-1-bf-seedling-chain-0-1"
          },
          "task_titles": {
            "BF-MV8UWCMR0QBK": "The brainstorm brief tells the operator to land the backlog worktree by hand, though the host lands it when the seedling exits"
          },
          "task_depends": {
            "BF-MV8UWCMR0QBK": [
              "NF-MV8UWCMR8ZO6"
            ]
          }
        },
        {
          "unit": 5,
          "id": "bf-mvgk7cxmim66",
          "tasks": [
            "BF-MVGK7CXMIM66"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVGK7CXMIM66"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 5,
            "pr": 616,
            "merge_sha": "8ddcad51b93011a5b2c8502c9971706e6bf3204e",
            "ci_attempts": 1,
            "usage": {
              "input": 145370,
              "cache_creation": 0,
              "cache_read": 8546304,
              "output": 38196
            },
            "ts": "2026-10-23T09:06:42Z",
            "event": "unit-end",
            "session_id": "01a167ea-011c-7813-be0a-782b3e761274",
            "run_id": "2026-10-23-1-bf-seedling-chain-0-1"
          },
          "task_titles": {
            "BF-MVGK7CXMIM66": "Release mkdir state locks on SIGINT/SIGTERM/SIGHUP in the other CLI writers (activity log rotate, backlog status writes)"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6.1-sol",
        "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
      }
    },
    {
      "stage": "bf-seedling-chain",
      "lane": 1,
      "plan": "batches/p12-bf-chain/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-bf-chain",
        "title": "Chain and plugin bug fixes: Codex capacity as a transient block, base-verdict's repository, the backlog-only CI path's doc-cited tasks, the CI evidence collector's republication rule, then the memory guard's heredoc",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-bf-chain/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-bf-chain-unit-{unit}",
          "branch": "feat/p12-bf-chain-unit-{unit}"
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
          "model": "gpt-6.1-sol",
          "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
        },
        "units": [
          {
            "id": "bf-mv6efcunns40",
            "title": "Treat a Codex model-at-capacity failure as a transient vendor block, not a crash",
            "scope": {
              "tasks": [
                "BF-MV6EFCUNNS40"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV6EFCUNNS40 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV6EFCUNNS40 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it.",
              "docs/PROGRAM.md section 10's health table gains the new code with a bounded wait-and-retry, never `route` with `hold`, as AC2 says; tests/program-spec.test.mjs and tests/operator-docs.test.mjs run whenever docs/PROGRAM.md is edited."
            ],
            "checks": [
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvg370i0iz3d",
            "title": "base-verdict's configured-base reader prefers an inherited CHAIN_REPO_ROOT over the repository it is given",
            "scope": {
              "tasks": [
                "BF-MVG370I0IZ3D"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVG370I0IZ3D holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVG370I0IZ3D is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "List sibling `process.env.CHAIN_REPO_ROOT ||` reads as found work, as the task says; this unit changes `configuredBase`'s order only after reading the CLI entry and the run gate's base check."
            ],
            "checks": [
              "env CHAIN_REPO_ROOT=/ node --test --test-name-pattern='configured integration branch' tests/base-verdict.test.mjs",
              "node --test tests/base-verdict.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvfc51l7aq49",
            "title": "Two tests check task files whose ids come from docs, which a backlog-only change can break",
            "scope": {
              "tasks": [
                "BF-MVFC51L7AQ49"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVFC51L7AQ49 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVFC51L7AQ49 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "This unit is the one place this program edits `.github/workflows/test.yml` (the backlog job runs the doc-to-task integrity tests from one list defined in chain/base-verdict.mjs), so the program's \"no CI configuration change\" rule exempts it; the pull request's first paragraph names the workflow change and the list. The operator's 2026-10-15 freeze on plugin/lib/config.mjs, ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs and .github/workflows/test.yml was for other agents' pull requests then open, all merged since (BF-MV8UWCMR0QBK's 2026-10-15 note records the lift for ops/brainstorm_brief.mjs); this program reads the freeze as lifted for the same reason, and a unit that edits one of those files says so in its pull request's first paragraph."
            ],
            "checks": [
              "node --test tests/ci-workflow.test.mjs tests/base-verdict.test.mjs tests/program-spec.test.mjs tests/program-pm-practice.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvhe11zmv1d6",
            "title": "The CI evidence collector calls a backlog-content failure fixed by a backlog edit a flaky red by republication",
            "scope": {
              "tasks": [
                "BF-MVHE11ZMV1D6"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVHE11ZMV1D6 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVHE11ZMV1D6 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The premise is settled by this program's planning session (the task's 2026-10-23 agent decision): AC1 is stated against #523's collector, the adds-only rule narrows the unverified class and never upgrades an unverified republication to a counted flaky red. The unit does not reopen the choice, and its pull request's closure evidence says that #523 already stopped counting unstated republications as flakes and that this change is the classification refinement."
            ],
            "checks": [
              "node --test tests/ci-evidence.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mv9k2jo7rygx",
            "title": "memory-index-guard blocks a Bash heredoc that writes Orbit's own test source naming the index under a fake memory path",
            "scope": {
              "tasks": [
                "BF-MV9K2JO7RYGX"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MV9K2JO7RYGX holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MV9K2JO7RYGX is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is a Claude plugin hook: it reaches sessions only after the operator's next `orbit update` (and new sessions after it). The pull request's first paragraph says so.",
              "The fix stays fail-open and conservative, as the task says: only a single redirect of a quoted heredoc onto a non-index path is read as text; anything else keeps the current matching. `npm run test:memory-guard` is AC1's check and runs locally."
            ],
            "checks": [
              "npm run test:memory-guard",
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
          "id": "bf-mv6efcunns40",
          "tasks": [
            "BF-MV6EFCUNNS40"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV6EFCUNNS40"
            ],
            "routed": [],
            "found": [
              "Known BF-MVKGNJKJHR6O reproduced in affected tests: inherited ORBIT_MAIN makes tests/ops-ui.test.mjs stranded-tasks fixture return no tasks; final verification clears ORBIT_MAIN for tests only.",
              "Queue-ejection crash branches still precede quota recognition (chain/run.mjs:814,857): a Codex repair ending with a usage-limit turn.failed returns second-crash in a fixture; capacity handling is fixed here, but quota is outside this unit. Plan mint:none leaves this for intake."
            ],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 617,
            "merge_sha": "0e43194f16fd17be6825b00f882e1ad4c3ac3253",
            "ci_attempts": 1,
            "usage": {
              "input": 242966,
              "cache_creation": 0,
              "cache_read": 15406080,
              "output": 58874
            },
            "ts": "2026-10-23T09:49:44Z",
            "event": "unit-end",
            "session_id": "01a16805-a80d-78b0-a478-d72b7a1836f3",
            "run_id": "2026-10-23-1-bf-seedling-chain-1-1"
          },
          "task_titles": {
            "BF-MV6EFCUNNS40": "Treat a Codex model-at-capacity failure as a transient vendor block, not a crash"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "bf-mvg370i0iz3d",
          "tasks": [
            "BF-MVG370I0IZ3D"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVG370I0IZ3D"
            ],
            "routed": [],
            "found": [
              "Sibling ops/load_state.mjs:20 defaults root from process.env.CHAIN_REPO_ROOT || process.env.ORBIT_MAIN || process.cwd(); an explicit root already wins. No defect reproduced or new task minted; runtime unchanged."
            ],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 618,
            "merge_sha": "9c1372d66b6c713db7c7686aac519c14842714b6",
            "ci_attempts": 1,
            "usage": {
              "input": 128990,
              "cache_creation": 0,
              "cache_read": 5843200,
              "output": 21578
            },
            "ts": "2026-10-23T10:07:47Z",
            "event": "unit-end",
            "session_id": "01a1682b-1bc0-73f0-b7aa-18dbd43bc5ca",
            "run_id": "2026-10-23-1-bf-seedling-chain-1-1"
          },
          "task_titles": {
            "BF-MVG370I0IZ3D": "base-verdict's configured-base reader prefers an inherited CHAIN_REPO_ROOT over the repository it is given"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "bf-mvfc51l7aq49",
          "tasks": [
            "BF-MVFC51L7AQ49"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVFC51L7AQ49"
            ],
            "routed": [],
            "found": [
              "Known BF-MVKGNJKJHR6O reproduced in affected tests: inherited ORBIT_MAIN makes tests/ops-ui.test.mjs stranded-tasks fixture return no tasks; final verification clears ORBIT_MAIN for tests only.",
              "Queue-ejection crash branches still precede quota recognition (chain/run.mjs:814,857): a Codex repair ending with a usage-limit turn.failed returns second-crash in a fixture; capacity handling is fixed here, but quota is outside this unit. Plan mint:none leaves this for intake.",
              "Sibling ops/load_state.mjs:20 defaults root from process.env.CHAIN_REPO_ROOT || process.env.ORBIT_MAIN || process.cwd(); an explicit root already wins. No defect reproduced or new task minted; runtime unchanged.",
              "The read audit exposed operator-docs.test.mjs following an unnamed task link from docs/AGENT-REFERENCE.md; covered here by including that test in the shared integrity list, without a new task.",
              "Full CI exposed static-safety repository discovery and design-map-retrieval fixture-derived task paths; both are covered by the shared integrity list, without new tasks."
            ],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 619,
            "merge_sha": "fdee432b55001e5450d1bbf1d354f882034c9d83",
            "ci_attempts": 2,
            "usage": {
              "input": 328803,
              "cache_creation": 0,
              "cache_read": 31707904,
              "output": 83143
            },
            "ts": "2026-10-23T10:58:43Z",
            "event": "unit-end",
            "session_id": "01a1683b-a81f-7012-8462-8e8500ff15ff",
            "run_id": "2026-10-23-1-bf-seedling-chain-1-1"
          },
          "task_titles": {
            "BF-MVFC51L7AQ49": "Two tests check task files whose ids come from docs, which a backlog-only change can break"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "bf-mvhe11zmv1d6",
          "tasks": [
            "BF-MVHE11ZMV1D6"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVHE11ZMV1D6"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 620,
            "merge_sha": "1146ab9eec8562f754e99cf8124318be027802c2",
            "ci_attempts": 1,
            "usage": {
              "input": 133174,
              "cache_creation": 0,
              "cache_read": 5017216,
              "output": 20292
            },
            "ts": "2026-10-23T11:16:20Z",
            "event": "unit-end",
            "session_id": "01a1686a-b7bc-7dd0-8ef8-8603445543f8",
            "run_id": "2026-10-23-1-bf-seedling-chain-1-1"
          },
          "task_titles": {
            "BF-MVHE11ZMV1D6": "The CI evidence collector calls a backlog-content failure fixed by a backlog edit a flaky red by republication"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "bf-mv9k2jo7rygx",
          "tasks": [
            "BF-MV9K2JO7RYGX"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MV9K2JO7RYGX"
            ],
            "routed": [],
            "found": [
              "AC1 required npm run test:memory-guard but package.json had no script; unit 5 adds that one entry outside the declared chain lane surfaces. No sibling owns package.json in this stage; the stage boundary must evaluate the surface mismatch."
            ],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 5,
            "pr": 621,
            "merge_sha": "433c6daed57ec4c96b547d12743b53c4abcacccb",
            "ci_attempts": 1,
            "usage": {
              "input": 175609,
              "cache_creation": 0,
              "cache_read": 8574080,
              "output": 37911
            },
            "ts": "2026-10-23T11:37:18Z",
            "event": "unit-end",
            "session_id": "01a1687a-6818-7df1-94be-ca08b5108d79",
            "run_id": "2026-10-23-1-bf-seedling-chain-1-1"
          },
          "task_titles": {
            "BF-MV9K2JO7RYGX": "memory-index-guard blocks a Bash heredoc that writes Orbit's own test source naming the index under a fake memory path"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6.1-sol",
        "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
      }
    },
    {
      "stage": "affected-fixtures",
      "lane": 0,
      "plan": "batches/p12-affected-loop/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-affected-loop",
        "title": "The affected-test loop's next gaps: headroom for a registry row, batch-briefs for the grant, the docs walk, the R16 guard, the extra-map readers, static-safety for a new file, and the launcher's tests",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-affected-loop/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-affected-loop-unit-{unit}",
          "branch": "feat/p12-affected-loop-unit-{unit}"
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
          "model": "gpt-6.1-sol",
          "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
        },
        "units": [
          {
            "id": "bf-mviv6walsd7e",
            "title": "orbit test affected misses tests/headroom.test.mjs for a model row added to chain/harnesses.mjs",
            "scope": {
              "tasks": [
                "BF-MVIV6WALSD7E"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVIV6WALSD7E holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVIV6WALSD7E is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "A row or a reader rule in ops/test_affected.mjs or the extra map, whichever the fix needs; the pull request says which, and whether it acts from the unit's merge (a row read from each worktree by the installed reader) or only after the next `orbit update` (a reader rule)."
            ],
            "checks": [
              "node --test tests/ops-test-affected.test.mjs tests/headroom.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "bf-mvk4ji81658d",
            "title": "orbit test affected misses tests/batch-briefs.test.mjs for a change to the program grant or .orbit/config.json",
            "scope": {
              "tasks": [
                "BF-MVK4JI81658D"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of BF-MVK4JI81658D holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "BF-MVK4JI81658D is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Fix the mapping rather than run batch-briefs on every change, as the task's agent decision says; the same row-or-rule statement in the pull request as the unit before."
            ],
            "checks": [
              "node --test tests/test-affected.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvi0vh8pmw1s",
            "title": "orbit test affected misses tests/operator-docs.test.mjs for a doc its docs/ link walk reads",
            "scope": {
              "tasks": [
                "T-MVI0VH8PMW1S"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVI0VH8PMW1S holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVI0VH8PMW1S is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "A reader rule or a config-named docs test, as the task says, not a row per walked doc; the pull request says whether it acts after the next `orbit update`."
            ],
            "checks": [
              "node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvi0vhgsixun",
            "title": "orbit test affected misses tests/review-inventory.test.mjs for a test-file change its R16 doc guard checks",
            "scope": {
              "tasks": [
                "T-MVI0VHGSIXUN"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVI0VHGSIXUN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVI0VHGSIXUN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvi3jwqz7fet",
            "title": "orbit test affected misses the extra-map readers for a new file in tests/fixtures/review-coverage-extra/",
            "scope": {
              "tasks": [
                "T-MVI3JWQZ7FET"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVI3JWQZ7FET holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVI3JWQZ7FET is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "A reader rule for the directory, as the task says."
            ],
            "checks": [
              "node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvih59caztx8",
            "title": "orbit test affected selects tests/static-safety.test.mjs for an added runtime file",
            "scope": {
              "tasks": [
                "T-MVIH59CAZTX8"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVIH59CAZTX8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVIH59CAZTX8 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/ops-test-affected.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvihggwjv3ov",
            "title": "orbit test affected misses launcher execution tests for chain/launch.mjs",
            "scope": {
              "tasks": [
                "T-MVIHGGWJV3OV"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVIHGGWJV3OV holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVIHGGWJV3OV is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs",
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
          "id": "bf-mviv6walsd7e",
          "tasks": [
            "BF-MVIV6WALSD7E"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVIV6WALSD7E"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 623,
            "merge_sha": "cd194daaa1941eda602cbb9060b8fed7d0dedc1c",
            "ci_attempts": 1,
            "usage": {
              "input": 151612,
              "cache_creation": 0,
              "cache_read": 6788992,
              "output": 22766
            },
            "ts": "2026-10-23T12:06:26Z",
            "event": "unit-end",
            "session_id": "01a1689a-bb47-7b31-bce0-d5c0aadb812b",
            "run_id": "2026-10-23-1-affected-fixtures-0-1"
          },
          "task_titles": {
            "BF-MVIV6WALSD7E": "orbit test affected misses tests/headroom.test.mjs for a model row added to chain/harnesses.mjs"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "bf-mvk4ji81658d",
          "tasks": [
            "BF-MVK4JI81658D"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "BF-MVK4JI81658D"
            ],
            "routed": [],
            "found": [
              "T-MVKXJZQ2138Y, standing-grant-only changes also miss batch-briefs; minted separately under program slot 8, outside this unit's fix."
            ],
            "minted": [
              "T-MVKXJZQ2138Y"
            ],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 624,
            "merge_sha": "a1c8fdc9ef93691d8664b8c20bb24ac2089ef204",
            "ci_attempts": 2,
            "usage": {
              "input": 150932,
              "cache_creation": 0,
              "cache_read": 11784320,
              "output": 33537
            },
            "ts": "2026-10-23T12:35:44Z",
            "event": "unit-end",
            "session_id": "01a168a8-388e-7b42-9524-a89caa80eb59",
            "run_id": "2026-10-23-1-affected-fixtures-0-1"
          },
          "task_titles": {
            "BF-MVK4JI81658D": "orbit test affected misses tests/batch-briefs.test.mjs for a change to the program grant or .orbit/config.json"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "t-mvi0vh8pmw1s",
          "tasks": [
            "T-MVI0VH8PMW1S"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVI0VH8PMW1S"
            ],
            "routed": [],
            "found": [
              "T-MVKYS8COSVC5: existing chain-module reader rule misses chain/.mjs although operator-docs walks it; outside unit 3 and blocks no remaining task."
            ],
            "minted": [
              "T-MVKYS8COSVC5"
            ],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 625,
            "merge_sha": "75db7d1c5b73b87ec479963d1673b8142803e7a9",
            "ci_attempts": 1,
            "usage": {
              "input": 132430,
              "cache_creation": 0,
              "cache_read": 6876928,
              "output": 31563
            },
            "ts": "2026-10-23T12:58:58Z",
            "event": "unit-end",
            "session_id": "01a168c3-352c-7f62-b0e3-c10208c1c069",
            "run_id": "2026-10-23-1-affected-fixtures-0-1"
          },
          "task_titles": {
            "T-MVI0VH8PMW1S": "orbit test affected misses tests/operator-docs.test.mjs for a doc its docs/ link walk reads"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "t-mvi0vhgsixun",
          "tasks": [
            "T-MVI0VHGSIXUN"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVI0VHGSIXUN"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 626,
            "merge_sha": "1f518eeddcacd2def5019b73a10d5880550cbddd",
            "ci_attempts": 1,
            "usage": {
              "input": 122213,
              "cache_creation": 0,
              "cache_read": 6009216,
              "output": 21025
            },
            "ts": "2026-10-23T13:20:17Z",
            "event": "unit-end",
            "session_id": "01a168d8-69c5-77e2-997e-d16a5fa152e8",
            "run_id": "2026-10-23-1-affected-fixtures-0-1"
          },
          "task_titles": {
            "T-MVI0VHGSIXUN": "orbit test affected misses tests/review-inventory.test.mjs for a test-file change its R16 doc guard checks"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "t-mvi3jwqz7fet",
          "tasks": [
            "T-MVI3JWQZ7FET"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVI3JWQZ7FET"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 5,
            "pr": 635,
            "merge_sha": "b36f4c964359238212ebf900ec110cec7addc811",
            "ci_attempts": 1,
            "usage": {
              "input": 130786,
              "cache_creation": 0,
              "cache_read": 5373184,
              "output": 17650
            },
            "ts": "2026-10-23T17:07:56Z",
            "event": "unit-end",
            "session_id": "01a169ab-bf24-7b41-8e60-2598bb6d5d16",
            "run_id": "2026-10-23-1-affected-fixtures-0-2"
          },
          "task_titles": {
            "T-MVI3JWQZ7FET": "orbit test affected misses the extra-map readers for a new file in tests/fixtures/review-coverage-extra/"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "t-mvih59caztx8",
          "tasks": [
            "T-MVIH59CAZTX8"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVIH59CAZTX8"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 6,
            "pr": 636,
            "merge_sha": "5001cd0cd6c06aaa1288a69339191251e2f03773",
            "ci_attempts": 1,
            "usage": {
              "input": 129946,
              "cache_creation": 0,
              "cache_read": 6140160,
              "output": 24288
            },
            "ts": "2026-10-23T17:27:30Z",
            "event": "unit-end",
            "session_id": "01a169bc-49c9-7e32-a295-dcfb2d00697d",
            "run_id": "2026-10-23-1-affected-fixtures-0-2"
          },
          "task_titles": {
            "T-MVIH59CAZTX8": "orbit test affected selects tests/static-safety.test.mjs for an added runtime file"
          },
          "task_depends": {}
        },
        {
          "unit": 7,
          "id": "t-mvihggwjv3ov",
          "tasks": [
            "T-MVIHGGWJV3OV"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVIHGGWJV3OV"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 7,
            "pr": 637,
            "merge_sha": "d8f60aaf04c91b2c005e92c527e6ed74f3b5d132",
            "ci_attempts": 1,
            "usage": {
              "input": 169446,
              "cache_creation": 0,
              "cache_read": 5324928,
              "output": 20982
            },
            "cost_usd": null,
            "ts": "2026-10-23T17:41:29Z",
            "event": "unit-end",
            "session_id": "01a169ce-66ff-7f20-9a54-32204ee50b72",
            "run_id": "2026-10-23-1-affected-fixtures-0-2"
          },
          "task_titles": {
            "T-MVIHGGWJV3OV": "orbit test affected misses launcher execution tests for chain/launch.mjs"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6.1-sol",
        "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
      }
    },
    {
      "stage": "affected-fixtures",
      "lane": 1,
      "plan": "batches/p12-fixtures/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-fixtures",
        "title": "Fixture flakes and probes: pgrep beside non-UTF-8 argv, the clipboard copy, the Codex rollout's first title, the persistent viewer, the PTY teardown probe, the agent_holds stub, ops-load's descendant, then the worktree claim on a failed call",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-fixtures/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-fixtures-unit-{unit}",
          "branch": "feat/p12-fixtures-unit-{unit}"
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
          "model": "gpt-6.1-sol",
          "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
        },
        "units": [
          {
            "id": "t-mvg3l1rlo06j",
            "title": "Keep sibling ASCII pgrep probes valid beside non-UTF-8 argv",
            "scope": {
              "tasks": [
                "T-MVG3L1RLO06J"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVG3L1RLO06J holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVG3L1RLO06J is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Each sibling probe keeps its stderr and is run under the task's recorded reproduction (an argv with bytes ff fe beside it) before and after the fix."
            ],
            "checks": [
              "node --test tests/program-dry-launch.test.mjs tests/ops-ui.test.mjs tests/ops-backlog.test.mjs tests/acceptance-evidence.test.mjs tests/program.test.mjs tests/run.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvg44yqfnnvz",
            "title": "Investigate the clipboard-copy fixture losing copied.txt under full-suite load",
            "scope": {
              "tasks": [
                "T-MVG44YQFNNVZ"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVG44YQFNNVZ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVG44YQFNNVZ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "An investigation first: the task's own recorded failure is reproduced under load (a parallel run of the file with the suite's concurrency) before any fix; if it cannot be reproduced within the unit, the unit lands the sharper assertion and the evidence it gathered, records them in the task body and routes the task `ops`, ending routed rather than closed."
            ],
            "checks": [
              "node --test tests/handoff.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvg44yunbbco",
            "title": "Remove the Codex rollout fixture's first-title failure under helper startup delay",
            "scope": {
              "tasks": [
                "T-MVG44YUNBBCO"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVG44YUNBBCO holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVG44YUNBBCO is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/ops-codex.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvg580gjalgw",
            "title": "Control the persistent-viewer fixture lifetime across parent scheduling pauses",
            "scope": {
              "tasks": [
                "T-MVG580GJALGW"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVG580GJALGW holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVG580GJALGW is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/ops-open-file.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvi1h7um0bmm",
            "title": "PTY teardown probe counts a PID or group id reused by the same user's process as the surviving session",
            "scope": {
              "tasks": [
                "T-MVI1H7UM0BMM"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVI1H7UM0BMM holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVI1H7UM0BMM is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Match the session's command marker, as the task says, not the pid or group id alone."
            ],
            "checks": [
              "node --test --test-name-pattern \"PTY teardown\" tests/ops-ui.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvi2sji3ux20",
            "title": "zshFixture does not stub _agent_holds, so ops tests run the real agent_holds.mjs",
            "scope": {
              "tasks": [
                "T-MVI2SJI3UX20"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVI2SJI3UX20 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVI2SJI3UX20 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --test --test-name-pattern \"zshFixture stubs\" tests/ops-ui.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvi5x8ooe3an",
            "title": "ops-load 'final caller retains ownership when release cannot read the process table' times out waiting for the surviving descendant on macOS",
            "scope": {
              "tasks": [
                "T-MVI5X8OOE3AN"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVI5X8OOE3AN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVI5X8OOE3AN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "This task is one of the program's two standing-decision flakes; its own unit changes tests/ops-load.test.mjs, so the standing decision's rerun does not apply to this unit's CI attempts."
            ],
            "checks": [
              "for i in $(seq 1 20); do node --test tests/ops-load.test.mjs || exit 1; done",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvi8kfkhnedc",
            "title": "worktree-claim claims a worktree its Bash call created even when the call fails",
            "scope": {
              "tasks": [
                "T-MVI8KFKHNEDC"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVI8KFKHNEDC holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVI8KFKHNEDC is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is a Claude plugin hook: it reaches sessions only after the operator's next `orbit update` (and new sessions after it). The pull request's first paragraph says so.",
              "Last in its lane: it may touch chain/briefs/AGENT.md, which every later unit reads live from the freshly pulled base."
            ],
            "checks": [
              "node --test tests/worktree-claim.test.mjs tests/hooks.test.mjs",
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
          "id": "t-mvg3l1rlo06j",
          "tasks": [
            "T-MVG3L1RLO06J"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVG3L1RLO06J"
            ],
            "routed": [],
            "found": [
              "Known BF-MVKGNJKJHR6O: inherited ORBIT_MAIN makes the NOT LANDED fixture return no stranded tasks; reproduced on unchanged parent source and passes with only ORBIT_MAIN unset."
            ],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 627,
            "merge_sha": "4fe5b85cd06b3bf028bd2fe0bab753a75c6d41e4",
            "ci_attempts": 1,
            "usage": {
              "input": 215258,
              "cache_creation": 0,
              "cache_read": 15432704,
              "output": 61092
            },
            "ts": "2026-10-23T14:02:36Z",
            "event": "unit-end",
            "session_id": "01a168ee-8ccd-7d91-b6df-29464d32c06e",
            "run_id": "2026-10-23-1-affected-fixtures-1-1"
          },
          "task_titles": {
            "T-MVG3L1RLO06J": "Keep sibling ASCII pgrep probes valid beside non-UTF-8 argv"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "t-mvg44yqfnnvz",
          "tasks": [
            "T-MVG44YQFNNVZ"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [],
            "routed": [
              "T-MVG44YQFNNVZ"
            ],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 628,
            "merge_sha": "22806ec103acc9c6f1ec41600ca53376eeb5164a",
            "ci_attempts": 1,
            "usage": {
              "input": 141213,
              "cache_creation": 0,
              "cache_read": 6139520,
              "output": 27300
            },
            "ts": "2026-10-23T14:28:56Z",
            "event": "unit-end",
            "session_id": "01a16912-f3f8-7c51-a0bf-639a5d1aeafa",
            "run_id": "2026-10-23-1-affected-fixtures-1-1"
          },
          "task_titles": {
            "T-MVG44YQFNNVZ": "Investigate the clipboard-copy fixture losing copied.txt under full-suite load"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "t-mvg44yunbbco",
          "tasks": [
            "T-MVG44YUNBBCO"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVG44YUNBBCO"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 629,
            "merge_sha": "0394018a957d70b7d2eec87a538989ac3c24bc38",
            "ci_attempts": 1,
            "usage": {
              "input": 140704,
              "cache_creation": 0,
              "cache_read": 5359104,
              "output": 20137
            },
            "ts": "2026-10-23T14:50:00Z",
            "event": "unit-end",
            "session_id": "01a1692a-cc84-7af1-b5dd-9c375d0063a5",
            "run_id": "2026-10-23-1-affected-fixtures-1-1"
          },
          "task_titles": {
            "T-MVG44YUNBBCO": "Remove the Codex rollout fixture's first-title failure under helper startup delay"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "t-mvg580gjalgw",
          "tasks": [
            "T-MVG580GJALGW"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVG580GJALGW"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 630,
            "merge_sha": "e689f9e044c897ee066271096e9e902d2207b7c8",
            "ci_attempts": 1,
            "usage": {
              "input": 134230,
              "cache_creation": 0,
              "cache_read": 5548160,
              "output": 25664
            },
            "ts": "2026-10-23T15:09:17Z",
            "event": "unit-end",
            "session_id": "01a1693d-ff6d-7d91-9f13-e6648caba525",
            "run_id": "2026-10-23-1-affected-fixtures-1-1"
          },
          "task_titles": {
            "T-MVG580GJALGW": "Control the persistent-viewer fixture lifetime across parent scheduling pauses"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "t-mvi1h7um0bmm",
          "tasks": [
            "T-MVI1H7UM0BMM"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVI1H7UM0BMM"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 5,
            "pr": 631,
            "merge_sha": "c2095ab38173086ea522131114c4f70da3873264",
            "ci_attempts": 1,
            "usage": {
              "input": 119111,
              "cache_creation": 0,
              "cache_read": 5958656,
              "output": 25066
            },
            "ts": "2026-10-23T15:30:49Z",
            "event": "unit-end",
            "session_id": "01a1694f-beae-70d0-abfd-522e2cf9fb1b",
            "run_id": "2026-10-23-1-affected-fixtures-1-1"
          },
          "task_titles": {
            "T-MVI1H7UM0BMM": "PTY teardown probe counts a PID or group id reused by the same user's process as the surviving session"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "t-mvi2sji3ux20",
          "tasks": [
            "T-MVI2SJI3UX20"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVI2SJI3UX20"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 6,
            "pr": 632,
            "merge_sha": "866b326133e0182e939995ebf70744d4cba71e04",
            "ci_attempts": 1,
            "usage": {
              "input": 146137,
              "cache_creation": 0,
              "cache_read": 7527808,
              "output": 22034
            },
            "ts": "2026-10-23T15:50:50Z",
            "event": "unit-end",
            "session_id": "01a16963-63f2-7032-992b-2c50e074bf9c",
            "run_id": "2026-10-23-1-affected-fixtures-1-1"
          },
          "task_titles": {
            "T-MVI2SJI3UX20": "zshFixture does not stub _agent_holds, so ops tests run the real agent_holds.mjs"
          },
          "task_depends": {}
        },
        {
          "unit": 7,
          "id": "t-mvi5x8ooe3an",
          "tasks": [
            "T-MVI5X8OOE3AN"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVI5X8OOE3AN"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 7,
            "pr": 633,
            "merge_sha": "61186e8d513ba42d4b988ed3dae5cbb2a7adf5d3",
            "ci_attempts": 1,
            "usage": {
              "input": 123381,
              "cache_creation": 0,
              "cache_read": 9828224,
              "output": 34753
            },
            "ts": "2026-10-23T16:25:37Z",
            "event": "unit-end",
            "session_id": "01a16975-a69c-7162-8ba0-508d7060f703",
            "run_id": "2026-10-23-1-affected-fixtures-1-1"
          },
          "task_titles": {
            "T-MVI5X8OOE3AN": "ops-load 'final caller retains ownership when release cannot read the process table' times out waiting for the surviving descendant on macOS"
          },
          "task_depends": {}
        },
        {
          "unit": 8,
          "id": "t-mvi8kfkhnedc",
          "tasks": [
            "T-MVI8KFKHNEDC"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVI8KFKHNEDC"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 8,
            "pr": 634,
            "merge_sha": "8f4a8ceedfb98fe8d36e01837dad49983f2fd4d9",
            "ci_attempts": 1,
            "usage": {
              "input": 143146,
              "cache_creation": 0,
              "cache_read": 9371776,
              "output": 30220
            },
            "ts": "2026-10-23T16:48:52Z",
            "event": "unit-end",
            "session_id": "01a16995-9286-7551-ad53-cf91479787f6",
            "run_id": "2026-10-23-1-affected-fixtures-1-1"
          },
          "task_titles": {
            "T-MVI8KFKHNEDC": "worktree-claim claims a worktree its Bash call created even when the call fails"
          },
          "task_depends": {
            "T-MVI8KFKHNEDC": [
              "T-MVHZZWBQU840"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6.1-sol",
        "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
      }
    },
    {
      "stage": "program-runtime",
      "lane": 0,
      "plan": "batches/p12-program-runtime/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-program-runtime",
        "title": "Program runtime: relative report paths, the boundary-pending reason, stageClean's conflict signal, actuals' first_pass, verify-intake on suite-green, the dynamic-segment surface, the CLI version, then the brief hashes",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-program-runtime/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-program-runtime-unit-{unit}",
          "branch": "feat/p12-program-runtime-unit-{unit}"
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
          "model": "gpt-6.1-sol",
          "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
        },
        "units": [
          {
            "id": "t-mvi3yb5zds78",
            "title": "orbit chain program report writes the boundary's absolute worktree path into REPORT.md",
            "scope": {
              "tasks": [
                "T-MVI3YB5ZDS78"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVI3YB5ZDS78 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVI3YB5ZDS78 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it.",
              "Every REPORT.md already committed under batches/ still passes tests/scan.test.mjs unchanged; no committed report is rewritten."
            ],
            "checks": [
              "node --test tests/program-state.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mviaadd8la9h",
            "title": "boundary-pending names the trigger that launched the session: handoverReason prefers routed and minted over found",
            "scope": {
              "tasks": [
                "T-MVIAADD8LA9H"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVIAADD8LA9H holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVIAADD8LA9H is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/program-boundary.test.mjs tests/program-runtime.test.mjs tests/run.test.mjs",
              "grep -n 'boundary-pending' docs/PROGRAM.md | grep -q 'routed, minted, found' && node --test tests/operator-docs.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvibo5mm77qi",
            "title": "stageClean counts a conflict health event, so a stage whose lanes conflicted ends unclean",
            "scope": {
              "tasks": [
                "T-MVIBO5MM77QI"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVIBO5MM77QI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVIBO5MM77QI is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/program.test.mjs tests/program-state.test.mjs",
              "node --test tests/program-state.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mviczo3zwzck",
            "title": "actualsOf clears first_pass for the unit a test-failure health line was about, not only its restart unit",
            "scope": {
              "tasks": [
                "T-MVICZO3ZWZCK"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVICZO3ZWZCK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVICZO3ZWZCK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "ops/backlog_cli.mjs `actualsOf` is read by `done --run --unit` at stage ends; the unit's change keeps `done`'s output for the existing fixtures identical except for the corrected first_pass."
            ],
            "checks": [
              "node --test tests/program-state.test.mjs tests/backlog-cli.test.mjs",
              "node --test tests/program-state.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mvg4ofu8mlyq",
            "title": "verify-intake can confirm a blocks claim on a suite-green criterion",
            "scope": {
              "tasks": [
                "NF-MVG4OFU8MLYQ"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MVG4OFU8MLYQ holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MVG4OFU8MLYQ is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/program.test.mjs",
              "grep -n -i 'suite-green' docs/PROGRAM.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mv5xyklj9ae8",
            "title": "Let the surfaces grammar name a route module with a dynamic segment",
            "scope": {
              "tasks": [
                "EN-MV5XYKLJ9AE8"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV5XYKLJ9AE8 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MV5XYKLJ9AE8 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it.",
              "The grammar change is additive: every surface this program's own file names still parses, and tests/program-check.test.mjs keeps its existing refusals (a `*` or `?` anywhere is still refused)."
            ],
            "checks": [
              "node --test tests/program-check.test.mjs",
              "grep -q '\\[id\\]' docs/PROGRAM.md && grep -q '\\[id\\]' chain/briefs/PROGRAM.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mv6ciq5vhrpr",
            "title": "Record the CLI version on agent-launched",
            "scope": {
              "tasks": [
                "EN-MV6CIQ5VHRPR"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV6CIQ5VHRPR holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MV6CIQ5VHRPR is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --test tests/run.test.mjs",
              "grep -q 'cli_version' docs/BATCH.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mvixigw4wvg9",
            "title": "Chain launch records the brief blob hashes on agent-launched and a report groups unit outcomes by brief version",
            "scope": {
              "tasks": [
                "EN-MVIXIGW4WVG9"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVIXIGW4WVG9 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVIXIGW4WVG9 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it."
            ],
            "checks": [
              "node --test tests/chain-launch.test.mjs",
              "node --test tests/chain-turnaround.test.mjs",
              "grep -q 'briefs-report' docs/BATCH.md",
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
          "id": "t-mvi3yb5zds78",
          "tasks": [
            "T-MVI3YB5ZDS78"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVI3YB5ZDS78"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 639,
            "merge_sha": "ef342d4d3eb28ccadee2b01585f7feed3d644063",
            "ci_attempts": 2,
            "usage": {
              "input": 183915,
              "cache_creation": 0,
              "cache_read": 13370496,
              "output": 39313
            },
            "ts": "2026-10-23T18:31:07Z",
            "event": "unit-end",
            "session_id": "01a169e7-f17a-7c01-ad74-6b45b2c3ae25",
            "run_id": "2026-10-23-1-program-runtime-0-1"
          },
          "task_titles": {
            "T-MVI3YB5ZDS78": "orbit chain program report writes the boundary's absolute worktree path into REPORT.md"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "t-mviaadd8la9h",
          "tasks": [
            "T-MVIAADD8LA9H"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVIAADD8LA9H"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 640,
            "merge_sha": "188a489f121989a1fd6628d4d2fc2f93e5211620",
            "ci_attempts": 1,
            "usage": {
              "input": 183597,
              "cache_creation": 0,
              "cache_read": 13039232,
              "output": 30898
            },
            "ts": "2026-10-23T18:57:28Z",
            "event": "unit-end",
            "session_id": "01a16a08-cdf4-7ac1-906c-1d5adb6098d4",
            "run_id": "2026-10-23-1-program-runtime-0-1"
          },
          "task_titles": {
            "T-MVIAADD8LA9H": "boundary-pending names the trigger that launched the session: handoverReason prefers routed and minted over found"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "t-mvibo5mm77qi",
          "tasks": [
            "T-MVIBO5MM77QI"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVIBO5MM77QI"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 641,
            "merge_sha": "756efffd318b613cb2084000bd5aa2138ef7ce94",
            "ci_attempts": 1,
            "usage": {
              "input": 246261,
              "cache_creation": 0,
              "cache_read": 10181504,
              "output": 32012
            },
            "ts": "2026-10-23T19:24:19Z",
            "event": "unit-end",
            "session_id": "01a16a20-88c8-7591-b081-40cc38724bb0",
            "run_id": "2026-10-23-1-program-runtime-0-1"
          },
          "task_titles": {
            "T-MVIBO5MM77QI": "stageClean counts a conflict health event, so a stage whose lanes conflicted ends unclean"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "t-mviczo3zwzck",
          "tasks": [
            "T-MVICZO3ZWZCK"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "T-MVICZO3ZWZCK"
            ],
            "routed": [],
            "found": [
              "BF-MVLD6IKXOC7C (program mint slot 10): chain/program-model.mjs metrics still attributes test-failure by restart first_unit; a controlled run ending at unit 2 with health restart 3 reports first_pass_share 1 for two accepted units instead of 0.5. Separate from corrected task actuals; no remaining task is blocked."
            ],
            "minted": [
              "BF-MVLD6IKXOC7C"
            ],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 642,
            "merge_sha": "d8905406dc2bfc94f8e93281437d7aefb0286c5c",
            "ci_attempts": 1,
            "usage": {
              "input": 141800,
              "cache_creation": 0,
              "cache_read": 7564544,
              "output": 26368
            },
            "ts": "2026-10-23T19:47:43Z",
            "event": "unit-end",
            "session_id": "01a16a39-264e-7cd2-84a0-6d1571c25f6c",
            "run_id": "2026-10-23-1-program-runtime-0-1"
          },
          "task_titles": {
            "T-MVICZO3ZWZCK": "actualsOf clears first_pass for the unit a test-failure health line was about, not only its restart unit"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "nf-mvg4ofu8mlyq",
          "tasks": [
            "NF-MVG4OFU8MLYQ"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "NF-MVG4OFU8MLYQ"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 5,
            "pr": 643,
            "merge_sha": "8caac5eba3ecbe5335f958076056cb2a5d779f7e",
            "ci_attempts": 1,
            "usage": {
              "input": 234984,
              "cache_creation": 0,
              "cache_read": 14521344,
              "output": 49463
            },
            "ts": "2026-10-23T20:19:55Z",
            "event": "unit-end",
            "session_id": "01a16a4e-78db-7e82-99f3-ff9194b3beda",
            "run_id": "2026-10-23-1-program-runtime-0-1"
          },
          "task_titles": {
            "NF-MVG4OFU8MLYQ": "verify-intake can confirm a blocks claim on a suite-green criterion"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "en-mv5xyklj9ae8",
          "tasks": [
            "EN-MV5XYKLJ9AE8"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MV5XYKLJ9AE8"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 6,
            "pr": 644,
            "merge_sha": "003727d4347f1b4397c73280ae48a63f73c202ed",
            "ci_attempts": 1,
            "usage": {
              "input": 184746,
              "cache_creation": 0,
              "cache_read": 11040512,
              "output": 31876
            },
            "ts": "2026-10-23T20:42:48Z",
            "event": "unit-end",
            "session_id": "01a16a6c-3f7f-77d1-a3db-33a6a6731a91",
            "run_id": "2026-10-23-1-program-runtime-0-1"
          },
          "task_titles": {
            "EN-MV5XYKLJ9AE8": "Let the surfaces grammar name a route module with a dynamic segment"
          },
          "task_depends": {}
        },
        {
          "unit": 7,
          "id": "en-mv6ciq5vhrpr",
          "tasks": [
            "EN-MV6CIQ5VHRPR"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MV6CIQ5VHRPR"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 7,
            "pr": 645,
            "merge_sha": "5ec601f4e2d0b1296d09a7142a86c10409b364e1",
            "ci_attempts": 1,
            "usage": {
              "input": 207431,
              "cache_creation": 0,
              "cache_read": 15104256,
              "output": 49929
            },
            "ts": "2026-10-23T21:20:40Z",
            "event": "unit-end",
            "session_id": "01a16a81-0334-7c43-81c9-e48ae14552f4",
            "run_id": "2026-10-23-1-program-runtime-0-1"
          },
          "task_titles": {
            "EN-MV6CIQ5VHRPR": "Record the CLI version on agent-launched"
          },
          "task_depends": {}
        },
        {
          "unit": 8,
          "id": "en-mvixigw4wvg9",
          "tasks": [
            "EN-MVIXIGW4WVG9"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVIXIGW4WVG9"
            ],
            "routed": [],
            "found": [
              "BF-MVLHWQVF83I6: nested chain-isolation failed in the blank CLI-version fixture with ENOENT version-calls; isolated case passes; controlled startup regression and fixture hardening remain separate.",
              "BF-MVLIG1Q261YW (program mint slot 12): hosted macOS CI failed the unchanged delayed MERGED-write MINT fixture before its first title (source ready, 0 titles); investigate separately without widening waits. Separate from the version-probe and ORBIT_MAIN findings."
            ],
            "minted": [
              "BF-MVLHWQVF83I6",
              "BF-MVLIG1Q261YW"
            ],
            "lesson": "none",
            "cost_usd": null,
            "unit": 8,
            "pr": 646,
            "merge_sha": "ab678f4b6458bae502ed2e35459703bc08df6f84",
            "ci_attempts": 2,
            "usage": {
              "input": 732925,
              "cache_creation": 0,
              "cache_read": 30915840,
              "output": 81055
            },
            "ts": "2026-10-23T22:09:43Z",
            "event": "unit-end",
            "session_id": "01a16aa3-fc97-7960-84ab-db415f3dd00a",
            "run_id": "2026-10-23-1-program-runtime-0-1"
          },
          "task_titles": {
            "EN-MVIXIGW4WVG9": "Chain launch records the brief blob hashes on agent-launched and a report groups unit outcomes by brief version"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6.1-sol",
        "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
      }
    },
    {
      "stage": "ops-docs",
      "lane": 0,
      "plan": "batches/p12-ops-docs/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-ops-docs",
        "title": "Ops docs and small tooling: the mint-task offer, the outside design map's repository, the vared prompts, the unblock queue's answered holds, the memory swap's live refusal, then inbox-add priority",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-ops-docs/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-ops-docs-unit-{unit}",
          "branch": "feat/p12-ops-docs-unit-{unit}"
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
          "model": "gpt-6.1-sol",
          "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
        },
        "units": [
          {
            "id": "do-mv4dwzqne2im",
            "title": "Stop the docs offering /mint-task and a Codex mint-task skill, which do not exist",
            "scope": {
              "tasks": [
                "DO-MV4DWZQNE2IM"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of DO-MV4DWZQNE2IM holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "DO-MV4DWZQNE2IM is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "! git grep -n -e '/mint-task' -e 'mint-task skill' -- docs chain plugin ops templates README.md",
              "grep -q 'mintBrief' docs/CONFIG.md && git grep -q -e 'wt mint' -- ops && git grep -q 'MINT' -- ops/ops_menu.zsh",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "do-mv8pxakbyik7",
            "title": "Document keeping an outside design map as its own git repository, cloned and pointed at on each machine",
            "scope": {
              "tasks": [
                "DO-MV8PXAKBYIK7"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of DO-MV8PXAKBYIK7 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "DO-MV8PXAKBYIK7 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "grep -q 'its own git repository' docs/DESIGN-MAP.md && grep -q 'design-map lint' docs/DESIGN-MAP.md && grep -q \"lint\" ops/design_map.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "ch-mv9lq8jdtx5f",
            "title": "The Ops shell layer's other vared prompts ask through _ops_vared",
            "scope": {
              "tasks": [
                "CH-MV9LQ8JDTX5F"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of CH-MV9LQ8JDTX5F holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "CH-MV9LQ8JDTX5F is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "test $(grep -cE '^ *vared ' ops/agents.zsh ops/ops_menu.zsh ops/backlog.zsh ops/einstein.zsh | awk -F: '{s+=$2} END {print s}') -eq 1",
              "node --test tests/ops-backlog.test.mjs tests/ops-tooling.test.mjs tests/ops-ui.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mv53ffuf5l20",
            "title": "Unblock queue: mark holds already answered and unchanged, so /unblock stops re-asking them",
            "scope": {
              "tasks": [
                "EN-MV53FFUF5L20"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV53FFUF5L20 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MV53FFUF5L20 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so."
            ],
            "checks": [
              "node --test tests/unblock.test.mjs",
              "grep -q 'answered' plugin/commands/unblock.md && node --test tests/unblock.test.mjs",
              "grep -rq 'answered:' docs && grep -q 'answered:' plugin/commands/unblock.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mv8px6zorv5o",
            "title": "Refuse a memory swap while a program lane or dispatched agent is live, with a typed live override",
            "scope": {
              "tasks": [
                "EN-MV8PX6ZORV5O"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV8PX6ZORV5O holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MV8PX6ZORV5O is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The live-ness facts come from ops/agent_holds.mjs and the program and run state readers as they are; chain/run.mjs is read, not changed, by this unit."
            ],
            "checks": [
              "node --test tests/memory-swap.test.mjs tests/ops-memory-view.test.mjs",
              "grep -q 'quiet point' docs/MEMORY.md && grep -q 'quiet point' docs/OPS-MENU.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mv8px9in6rzi",
            "title": "Let memory inbox-add carry a priority that orders rows under the index cap at consolidation",
            "scope": {
              "tasks": [
                "EN-MV8PX9IN6RZI"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV8PX9IN6RZI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MV8PX9IN6RZI is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/memory-inbox-add.test.mjs tests/memory-index-lint.test.mjs tests/memory-workflow-contract.test.mjs tests/ops-memory-view.test.mjs",
              "grep -q -- '--priority' docs/MEMORY.md && grep -q 'retention' docs/MEMORY.md",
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
          "id": "do-mv4dwzqne2im",
          "tasks": [
            "DO-MV4DWZQNE2IM"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "DO-MV4DWZQNE2IM"
            ],
            "routed": [],
            "found": [
              "Reproduced existing BF-MVKGNJKJHR6O: the stranded-task fixture inherits foreign ORBIT_MAIN; run local affected tests with env -u ORBIT_MAIN. No duplicate mint."
            ],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 648,
            "merge_sha": "532c08dbe23b6c101a21cca397319fdac44511e3",
            "ci_attempts": 1,
            "usage": {
              "input": 159668,
              "cache_creation": 0,
              "cache_read": 7871616,
              "output": 27593
            },
            "ts": "2026-10-23T22:43:58Z",
            "event": "unit-end",
            "session_id": "01a16add-f27e-7912-8a16-3b5b4aab3682",
            "run_id": "2026-10-23-1-ops-docs-0-1"
          },
          "task_titles": {
            "DO-MV4DWZQNE2IM": "Stop the docs offering /mint-task and a Codex mint-task skill, which do not exist"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "do-mv8pxakbyik7",
          "tasks": [
            "DO-MV8PXAKBYIK7"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "DO-MV8PXAKBYIK7"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 649,
            "merge_sha": "713c169c26ab466760df0e27610b2801827434a4",
            "ci_attempts": 1,
            "usage": {
              "input": 129890,
              "cache_creation": 0,
              "cache_read": 5097856,
              "output": 21952
            },
            "ts": "2026-10-23T23:02:22Z",
            "event": "unit-end",
            "session_id": "01a16aef-fb3e-7450-be71-dd05ea52e1d2",
            "run_id": "2026-10-23-1-ops-docs-0-1"
          },
          "task_titles": {
            "DO-MV8PXAKBYIK7": "Document keeping an outside design map as its own git repository, cloned and pointed at on each machine"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "ch-mv9lq8jdtx5f",
          "tasks": [
            "CH-MV9LQ8JDTX5F"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "CH-MV9LQ8JDTX5F"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 650,
            "merge_sha": "aed9c416076afd7d23225bd26ebac23390240bd9",
            "ci_attempts": 1,
            "usage": {
              "input": 168588,
              "cache_creation": 0,
              "cache_read": 9631616,
              "output": 27068
            },
            "ts": "2026-10-23T23:22:23Z",
            "event": "unit-end",
            "session_id": "01a16b00-bc1c-7f92-a339-cfb8452a6ac6",
            "run_id": "2026-10-23-1-ops-docs-0-1"
          },
          "task_titles": {
            "CH-MV9LQ8JDTX5F": "The Ops shell layer's other vared prompts ask through _ops_vared"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "en-mv53ffuf5l20",
          "tasks": [
            "EN-MV53FFUF5L20"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MV53FFUF5L20"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 651,
            "merge_sha": "6d0d4c837c1f3c33a7d811cdbfcee16ae8dbcefe",
            "ci_attempts": 1,
            "usage": {
              "input": 186492,
              "cache_creation": 0,
              "cache_read": 10025984,
              "output": 36188
            },
            "ts": "2026-10-23T23:47:27Z",
            "event": "unit-end",
            "session_id": "01a16b13-1cac-7c42-8314-850f7be9d709",
            "run_id": "2026-10-23-1-ops-docs-0-1"
          },
          "task_titles": {
            "EN-MV53FFUF5L20": "Unblock queue: mark holds already answered and unchanged, so /unblock stops re-asking them"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "en-mv8px6zorv5o",
          "tasks": [
            "EN-MV8PX6ZORV5O"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MV8PX6ZORV5O"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 5,
            "pr": 652,
            "merge_sha": "abc7ed5b5749b7d391158ece9468c6d02eee3fbd",
            "ci_attempts": 1,
            "usage": {
              "input": 170079,
              "cache_creation": 0,
              "cache_read": 12539264,
              "output": 39458
            },
            "ts": "2026-10-24T00:12:32Z",
            "event": "unit-end",
            "session_id": "01a16b2a-276a-79a0-ac53-715b88e7c331",
            "run_id": "2026-10-23-1-ops-docs-0-1"
          },
          "task_titles": {
            "EN-MV8PX6ZORV5O": "Refuse a memory swap while a program lane or dispatched agent is live, with a typed live override"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "en-mv8px9in6rzi",
          "tasks": [
            "EN-MV8PX9IN6RZI"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MV8PX9IN6RZI"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 6,
            "pr": 653,
            "merge_sha": "04dc61dc1e6d101dbb0d24f104870ea12cf0bae3",
            "ci_attempts": 1,
            "usage": {
              "input": 197612,
              "cache_creation": 0,
              "cache_read": 11561472,
              "output": 37722
            },
            "ts": "2026-10-24T00:34:16Z",
            "event": "unit-end",
            "session_id": "01a16b40-f83b-7a10-b7e2-8b86b8bb03d6",
            "run_id": "2026-10-23-1-ops-docs-0-1"
          },
          "task_titles": {
            "EN-MV8PX9IN6RZI": "Let memory inbox-add carry a priority that orders rows under the index cap at consolidation"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6.1-sol",
        "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
      }
    },
    {
      "stage": "briefs-tooling",
      "lane": 0,
      "plan": "batches/p12-briefs-tooling/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-briefs-tooling",
        "title": "The tooling every later unit reads live: the backlog CLI, the session log, the briefs and the templates, one unit at a time",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-briefs-tooling/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-briefs-tooling-unit-{unit}",
          "branch": "feat/p12-briefs-tooling-unit-{unit}"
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
          "model": "gpt-6.1-sol",
          "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
        },
        "units": [
          {
            "id": "en-mvixigrmylht",
            "title": "Backlog lint can run each non-suite criterion check before the work exists and warn when it already passes",
            "scope": {
              "tasks": [
                "EN-MVIXIGRMYLHT"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVIXIGRMYLHT holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVIXIGRMYLHT is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The strength check is opt-in or advisory as the task's criteria say: `lint` with no flag keeps its current output and exit code for every task under backlog/."
            ],
            "checks": [
              "node --test tests/backlog-lint.test.mjs",
              "grep -q 'run-checks' docs/CONFIG.md && grep -q 'run-checks' plugin/skills/orbit-mint/SKILL.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mv3xvrcs9h9h",
            "title": "Reduce Git subprocess overhead across tasks in the actuals report",
            "scope": {
              "tasks": [
                "EN-MV3XVRCS9H9H"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV3XVRCS9H9H holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MV3XVRCS9H9H is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The actuals report's semantics are unchanged: the existing tests/backlog-cli.test.mjs actuals cases pass unchanged and the pull request names the measured before and after times on the archived tasks."
            ],
            "checks": [
              "node --test tests/backlog-cli.test.mjs",
              "grep -q 'backlog_cli.mjs actuals' docs/CONFIG.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mv6ciqjhurds",
            "title": "Record Codex token usage in the session log from the rollout, as tokens never dollars, so the roll-up stops reading every Codex session as no-usage",
            "scope": {
              "tasks": [
                "EN-MV6CIQJHURDS"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV6CIQJHURDS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MV6CIQJHURDS is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "codex/orbit-notify.sh is a sh file: `shellcheck -S warning` on it. Tokens, never dollars, as the task says."
            ],
            "checks": [
              "node --test tests/codex-notify.test.mjs",
              "node --test tests/session-rollup.test.mjs",
              "grep -q 'rollout' docs/OPS-MENU.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "do-mvfy8eb7vjzi",
            "title": "Tell every agent not to cd into or git -C another worktree, and that dispatch is the operator's",
            "scope": {
              "tasks": [
                "DO-MVFY8EB7VJZI"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of DO-MVFY8EB7VJZI holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "DO-MVFY8EB7VJZI is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Every brief this unit edits is read live by the next unit of this lane and every later stage; the text is additive and names no project, person or home folder (tests/scan.test.mjs)."
            ],
            "checks": [
              "node --test tests/autonomy.test.mjs tests/ops-tooling.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvibo5udcng2",
            "title": "base-verdict green with a nonzero exit pauses a unit's start: the verdict's status and its exit code agree",
            "scope": {
              "tasks": [
                "T-MVIBO5UDCNG2"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVIBO5UDCNG2 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVIBO5UDCNG2 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it.",
              "chain/briefs/AGENT.md's one-shell start is the reader of the verdict; the fix makes the status and the exit code agree in chain/base-verdict.mjs and leaves the brief's rule as it is unless the task says otherwise."
            ],
            "checks": [
              "node --test tests/base-verdict.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mvixign5e16s",
            "title": "Agent brief's CI failure path reproduces locally first, tags the fix-round layer, routes a premise diagnosis and stops a repeated diagnosis",
            "scope": {
              "tasks": [
                "EN-MVIXIGN5E16S"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVIXIGN5E16S holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVIXIGN5E16S is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "chain/briefs/AGENT.md is read live by every later unit: the failure path stays within yolo rule 4's two fix rounds, and tests/batch-briefs.test.mjs pins the new text."
            ],
            "checks": [
              "grep -q 'fix round (code|test|env|premise)' chain/briefs/AGENT.md && grep -q 'diagnosis' chain/briefs/AGENT.md && node --test tests/batch-briefs.test.mjs",
              "grep -q 'premise' docs/BATCH.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mvixigittprc",
            "title": "Feature template and unit brief carry the red-commit rule, a failure-mode test, assertions through the named surface and one named test per rule",
            "scope": {
              "tasks": [
                "EN-MVIXIGITTPRC"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVIXIGITTPRC holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVIXIGITTPRC is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "templates/kinds/feature.md and chain/briefs/BACKLOG-UNIT.md are read live by every later unit and by the planning brief's mints: the new rules are additive, and tests/batch-briefs.test.mjs and tests/operator-docs.test.mjs pin them."
            ],
            "checks": [
              "grep -q 'happy path' templates/kinds/feature.md && grep -q 'process boundary' templates/kinds/feature.md && grep -q 'one named test' templates/kinds/feature.md",
              "grep -q 'failing output' chain/briefs/BACKLOG-UNIT.md && grep -q 'files not to change' chain/briefs/BACKLOG-UNIT.md",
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
          "id": "en-mvixigrmylht",
          "tasks": [
            "EN-MVIXIGRMYLHT"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVIXIGRMYLHT"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 655,
            "merge_sha": "45da6b0523f895231e711243983a83c3376c084d",
            "ci_attempts": 2,
            "usage": {
              "input": 223642,
              "cache_creation": 0,
              "cache_read": 13454208,
              "output": 52047
            },
            "ts": "2026-10-24T01:20:52Z",
            "event": "unit-end",
            "session_id": "01a16b60-a59c-7cd3-8024-089fbba87e4f",
            "run_id": "2026-10-23-1-briefs-tooling-0-1"
          },
          "task_titles": {
            "EN-MVIXIGRMYLHT": "Backlog lint can run each non-suite criterion check before the work exists and warn when it already passes"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "en-mv3xvrcs9h9h",
          "tasks": [
            "EN-MV3XVRCS9H9H"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MV3XVRCS9H9H"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 656,
            "merge_sha": "9e2e11f681627e12b0e9dd1a3af0fd281d01d08c",
            "ci_attempts": 1,
            "usage": {
              "input": 154961,
              "cache_creation": 0,
              "cache_read": 11143296,
              "output": 44163
            },
            "ts": "2026-10-24T01:50:10Z",
            "event": "unit-end",
            "session_id": "01a16b7f-b544-7062-9e29-d28bf50d2e16",
            "run_id": "2026-10-23-1-briefs-tooling-0-1"
          },
          "task_titles": {
            "EN-MV3XVRCS9H9H": "Reduce Git subprocess overhead across tasks in the actuals report"
          },
          "task_depends": {
            "EN-MV3XVRCS9H9H": [
              "EN-MV3G8QEMXMRP"
            ]
          }
        },
        {
          "unit": 3,
          "id": "en-mv6ciqjhurds",
          "tasks": [
            "EN-MV6CIQJHURDS"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MV6CIQJHURDS"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 657,
            "merge_sha": "f6cf2b346cbc9a5c7e7813543d3565566850998b",
            "ci_attempts": 1,
            "usage": {
              "input": 144889,
              "cache_creation": 0,
              "cache_read": 9645056,
              "output": 28503
            },
            "ts": "2026-10-24T02:10:46Z",
            "event": "unit-end",
            "session_id": "01a16b9a-7316-7bc3-8c32-b5ea04745c15",
            "run_id": "2026-10-23-1-briefs-tooling-0-1"
          },
          "task_titles": {
            "EN-MV6CIQJHURDS": "Record Codex token usage in the session log from the rollout, as tokens never dollars, so the roll-up stops reading every Codex session as no-usage"
          },
          "task_depends": {}
        },
        {
          "unit": 4,
          "id": "do-mvfy8eb7vjzi",
          "tasks": [
            "DO-MVFY8EB7VJZI"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "DO-MVFY8EB7VJZI"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 658,
            "merge_sha": "f69ef4856618851481c8157c09262927f25847db",
            "ci_attempts": 1,
            "usage": {
              "input": 153557,
              "cache_creation": 0,
              "cache_read": 7714048,
              "output": 25762
            },
            "ts": "2026-10-24T02:30:28Z",
            "event": "unit-end",
            "session_id": "01a16bad-4e88-7393-83bc-67798992bbc5",
            "run_id": "2026-10-23-1-briefs-tooling-0-1"
          },
          "task_titles": {
            "DO-MVFY8EB7VJZI": "Tell every agent not to cd into or git -C another worktree, and that dispatch is the operator's"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "t-mvibo5udcng2",
          "tasks": [
            "T-MVIBO5UDCNG2"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [],
            "routed": [
              "T-MVIBO5UDCNG2"
            ],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 5,
            "pr": 659,
            "merge_sha": "75725d15de37aa1dc5807318569252fc1a42fdee",
            "ci_attempts": 1,
            "usage": {
              "input": 182191,
              "cache_creation": 0,
              "cache_read": 8429184,
              "output": 39808
            },
            "ts": "2026-10-24T02:56:06Z",
            "event": "unit-end",
            "session_id": "01a16bbf-5953-7470-9951-2eb67bfd6fb2",
            "run_id": "2026-10-23-1-briefs-tooling-0-1"
          },
          "task_titles": {
            "T-MVIBO5UDCNG2": "base-verdict green with a nonzero exit pauses a unit's start: the verdict's status and its exit code agree"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "en-mvixign5e16s",
          "tasks": [
            "EN-MVIXIGN5E16S"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVIXIGN5E16S"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 6,
            "pr": 661,
            "merge_sha": "c3f031bfc8e5ddc75dbe9c5ad61bc98ea2f7fb73",
            "ci_attempts": 1,
            "usage": {
              "input": 185162,
              "cache_creation": 0,
              "cache_read": 10767616,
              "output": 35072
            },
            "ts": "2026-10-24T03:20:15Z",
            "event": "unit-end",
            "session_id": "01a16bd6-d50c-7331-a867-ddac3e4221ee",
            "run_id": "2026-10-23-1-briefs-tooling-0-1"
          },
          "task_titles": {
            "EN-MVIXIGN5E16S": "Agent brief's CI failure path reproduces locally first, tags the fix-round layer, routes a premise diagnosis and stops a repeated diagnosis"
          },
          "task_depends": {}
        },
        {
          "unit": 7,
          "id": "en-mvixigittprc",
          "tasks": [
            "EN-MVIXIGITTPRC"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVIXIGITTPRC"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 7,
            "pr": 662,
            "merge_sha": "de8b7f2ad67c9dfb10fde136b7d82233d2ace979",
            "ci_attempts": 1,
            "usage": {
              "input": 147107,
              "cache_creation": 0,
              "cache_read": 6980992,
              "output": 23172
            },
            "ts": "2026-10-24T03:38:13Z",
            "event": "unit-end",
            "session_id": "01a16bec-e60f-7ee1-a5d5-85f65db02f10",
            "run_id": "2026-10-23-1-briefs-tooling-0-1"
          },
          "task_titles": {
            "EN-MVIXIGITTPRC": "Feature template and unit brief carry the red-commit rule, a failure-mode test, assertions through the named surface and one named test per rule"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6.1-sol",
        "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
      }
    },
    {
      "stage": "briefs-tooling-2",
      "lane": 0,
      "plan": "batches/p12-briefs-tooling-2/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-briefs-tooling-2",
        "title": "base-verdict's exit agreement, retried from the original sessions' transcripts",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-briefs-tooling-2/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-briefs-tooling-2-unit-{unit}",
          "branch": "feat/p12-briefs-tooling-2-unit-{unit}"
        },
        "authorisation": {
          "merge": "coordinator",
          "migrations": "none",
          "mint": "none",
          "production": "never"
        },
        "limits": {
          "unit_cap": 1,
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
          "model": "gpt-6.1-sol",
          "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
        },
        "units": [
          {
            "id": "t-mvibo5udcng2",
            "title": "base-verdict green with a nonzero exit pauses a unit's start: the verdict's status and its exit code agree",
            "scope": {
              "tasks": [
                "T-MVIBO5UDCNG2"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "On the reproduced path, every acceptance criterion of T-MVIBO5UDCNG2 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVIBO5UDCNG2 is closed in the unit's pull request, or routed with the evidence on the not-reproduced path below.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it.",
              "chain/briefs/AGENT.md's one-shell start is the reader of the verdict; the fix makes the status and the exit code agree in chain/base-verdict.mjs and leaves the brief's rule as it is unless the task says otherwise.",
              "Read first: the task body, its Investigation (the previous unit's child-process coverage of all four status/exit pairs through `node` and `orbit`, its large-payload case, and the late-finalisation case it ruled on) and its \"Boundary review (2026-10-24)\" section naming program 2026-10-21-3's two session transcripts (throughput units 4 and 5, under the dev checkout's project directory in `~/.claude/projects/`). Extend that evidence; do not repeat its characterisation tests, and do not reintroduce the output-callback change it rejected unless the regression answers its counterexample. Do not route again for the historical evidence: it is on the machine.",
              "The transcripts establish a failed one-shell start after a printed green verdict, not that base-verdict itself exited nonzero. Investigate first, bounded to this unit: run the actual chain/briefs/AGENT.md one-shell start (the same shell, `set -euo pipefail`, on macOS) against a controlled verdict as large as the reported one (about 30 KB of `detail`), capturing separately the shell's identity, raw stdout and stderr, the command substitution's exit (`base_rc`), the `jq -er .status` exit and each later command's exit.",
              "Two completion paths, and only these. Reproduced: the failing boundary is named in the task with its evidence, a regression fails before the fix and passes after it, the fix is made only there (chain/base-verdict.mjs, or the brief's start if the failure is the consumer's), and AC1 to AC3 are met and the task closed. Not reproduced: no runtime change; the task body records the capture above and each ruled-out cause with its evidence, AC1 and AC2 stay unmarked, and the task is routed `product` with the options and a recommendation, ending routed rather than closed; the pull request lands the investigation, its captured-exit test and the task body only."
            ],
            "checks": [
              "node --test tests/base-verdict.test.mjs",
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
          "id": "t-mvibo5udcng2",
          "tasks": [
            "T-MVIBO5UDCNG2"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [],
            "routed": [
              "T-MVIBO5UDCNG2"
            ],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 665,
            "merge_sha": "8325ca91d081dd2271a9679576684720f2e1b8bf",
            "ci_attempts": 1,
            "usage": {
              "input": 167141,
              "cache_creation": 0,
              "cache_read": 8008448,
              "output": 37155
            },
            "ts": "2026-10-24T04:33:57Z",
            "event": "unit-end",
            "session_id": "01a16c1a-5bf0-7910-a8ad-ac4c4a0c9f20",
            "run_id": "2026-10-23-1-briefs-tooling-2-0-1"
          },
          "task_titles": {
            "T-MVIBO5UDCNG2": "base-verdict green with a nonzero exit pauses a unit's start: the verdict's status and its exit code agree"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6.1-sol",
        "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
      }
    },
    {
      "stage": "design-map",
      "lane": 0,
      "plan": "batches/p12-design-map/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-design-map",
        "title": "Design map features first, then the five measurements that read the provisioned runtime",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-design-map/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-design-map-unit-{unit}",
          "branch": "feat/p12-design-map-unit-{unit}"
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
          "model": "gpt-6.1-sol",
          "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
        },
        "units": [
          {
            "id": "en-mv8s57wov4av",
            "title": "Briefs carry the design map's one-line search pointer only, not the directive snippet",
            "scope": {
              "tasks": [
                "EN-MV8S57WOV4AV"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV8S57WOV4AV holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MV8S57WOV4AV is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/design-map-brief.test.mjs",
              "grep -q 'pointer only' docs/DESIGN-MAP.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mvix28bvlxcc",
            "title": "MCP search rows carry applies_when, kind and confidence, default to five rows, and the tool text asks for directive-shaped queries",
            "scope": {
              "tasks": [
                "EN-MVIX28BVLXCC"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MVIX28BVLXCC holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MVIX28BVLXCC is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/design-map-mcp.test.mjs",
              "grep -q 'applies_when' docs/DESIGN-MAP.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mv7vml6j6aqs",
            "title": "Project-map intake for a project's linter and static-analysis configuration: one unit per enabled rule, cited by configuration file and line",
            "scope": {
              "tasks": [
                "NF-MV7VML6J6AQS"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV7VML6J6AQS holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV7VML6J6AQS is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief."
            ],
            "checks": [
              "node --test tests/design-map.test.mjs",
              "grep -q 'class lint' docs/DESIGN-MAP.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mv8s56ykikb1",
            "title": "One command provisions and verifies a machine's design-map retrieval runtime: environment, models, runtime manifest, embeddings and tool-server registration",
            "scope": {
              "tasks": [
                "NF-MV8S56YKIKB1"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV8S56YKIKB1 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV8S56YKIKB1 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The command is proved on fixtures and a scratch HOME; it never writes the operator's live map (`designMap.dir` outside the repository) or registers a server in the operator's Claude or Codex config during the unit. The pull request names what the operator runs to provision a machine."
            ],
            "checks": [
              "node --test tests/design-map-setup.test.mjs",
              "grep -q 'design-map setup' docs/DESIGN-MAP.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mvix28has241",
            "title": "Design-map hygiene: a near-duplicate pass marking deprecated and duplicate_of, and a query log",
            "scope": {
              "tasks": [
                "NF-MVIX28HAS241"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MVIX28HAS241 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MVIX28HAS241 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The duplicate pass is proved on fixtures; the live map is the operator's to run it on."
            ],
            "checks": [
              "node --test tests/design-map-dedup.test.mjs",
              "node --test tests/design-map-mcp.test.mjs",
              "grep -q 'design-map dedup' docs/DESIGN-MAP.md && grep -q 'designMap.log' docs/DESIGN-MAP.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "rs-mvix27upzmt1",
            "title": "Measure lexical coverage: BM25 over every entry field, lexical-only code and book fields, and phrase folding kept or dropped",
            "scope": {
              "tasks": [
                "RS-MVIX27UPZMT1"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of RS-MVIX27UPZMT1 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "RS-MVIX27UPZMT1 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The measurement reads the dev set and the configured embedding runtime (`orbit config get designMap`) read-only and writes its report under docs/research/. If the runtime is unreadable or refused from the unit's sandbox, the unit records the exact refusal in the task body, routes the task `ops` and ends routed, never working around the sandbox."
            ],
            "checks": [
              "grep -q '^## Pre-registered' docs/research/design-map-lexical.md && grep -q '^## Results' docs/research/design-map-lexical.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "rs-mvix27pjwtao",
            "title": "Measure field-level and richer embedding text for design-map entries on the dev set",
            "scope": {
              "tasks": [
                "RS-MVIX27PJWTAO"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of RS-MVIX27PJWTAO holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "RS-MVIX27PJWTAO is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Same runtime rule as the unit before."
            ],
            "checks": [
              "grep -q '^## Pre-registered' docs/research/design-map-embedding-text.md && grep -q '^## Results' docs/research/design-map-embedding-text.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "rs-mvix280kqr8r",
            "title": "Measure domain filtering before fusion, weighted reciprocal rank fusion and a rerank-score cutoff on the dev set",
            "scope": {
              "tasks": [
                "RS-MVIX280KQR8R"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of RS-MVIX280KQR8R holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "RS-MVIX280KQR8R is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Same runtime rule as the unit before."
            ],
            "checks": [
              "grep -q '^## Pre-registered' docs/research/design-map-fusion.md && grep -q '^## Results' docs/research/design-map-fusion.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "rs-mvix286bb6ja",
            "title": "Measure reranker inputs and alternatives: full-entry text, no reranker, MiniLM-L-6 and bge-reranker-v2-m3",
            "scope": {
              "tasks": [
                "RS-MVIX286BB6JA"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of RS-MVIX286BB6JA holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "RS-MVIX286BB6JA is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "Same runtime rule as the unit before. A reranker alternative is measured from a self-contained model folder the task names or a documented download the operator approved in the task; the unit installs nothing outside a scratch folder."
            ],
            "checks": [
              "grep -q '^## Pre-registered' docs/research/design-map-rerank-inputs.md && grep -q '^## Results' docs/research/design-map-rerank-inputs.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "rs-mv8s57i9wi22",
            "title": "Measure whether the RFC entries correct a model's normative answers, on questions with headroom",
            "scope": {
              "tasks": [
                "RS-MV8S57I9WI22"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of RS-MV8S57I9WI22 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "RS-MV8S57I9WI22 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The headroom check comes first, as the task says, and the report records a no-headroom result as a result. Model answers come from the unit's own harness or a documented scripted call within the unit's budget cap; the same runtime rule as the units before applies to the map."
            ],
            "checks": [
              "grep -q '^## Pre-registered' docs/research/design-map-rfc-value.md && grep -q '^## Results' docs/research/design-map-rfc-value.md",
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
          "id": "en-mv8s57wov4av",
          "tasks": [
            "EN-MV8S57WOV4AV"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MV8S57WOV4AV"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 667,
            "merge_sha": "c56d9ccfe0cd642d35423b3d010a2231857f367a",
            "ci_attempts": 3,
            "usage": {
              "input": 217410,
              "cache_creation": 0,
              "cache_read": 28155904,
              "output": 65853
            },
            "ts": "2026-10-24T05:38:11Z",
            "event": "unit-end",
            "session_id": "01a16c3d-89ff-7e71-a52e-04d0a05d2fcc",
            "run_id": "2026-10-23-1-design-map-0-1"
          },
          "task_titles": {
            "EN-MV8S57WOV4AV": "Briefs carry the design map's one-line search pointer only, not the directive snippet"
          },
          "task_depends": {}
        },
        {
          "unit": 2,
          "id": "en-mvix28bvlxcc",
          "tasks": [
            "EN-MVIX28BVLXCC"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MVIX28BVLXCC"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 668,
            "merge_sha": "0bfdd68b44331f2ad5954e367d938c7702545aa6",
            "ci_attempts": 1,
            "usage": {
              "input": 284686,
              "cache_creation": 0,
              "cache_read": 6192256,
              "output": 21481
            },
            "ts": "2026-10-24T05:54:35Z",
            "event": "unit-end",
            "session_id": "01a16c6b-4ac5-7e41-aaed-300733e356a6",
            "run_id": "2026-10-23-1-design-map-0-1"
          },
          "task_titles": {
            "EN-MVIX28BVLXCC": "MCP search rows carry applies_when, kind and confidence, default to five rows, and the tool text asks for directive-shaped queries"
          },
          "task_depends": {}
        },
        {
          "unit": 3,
          "id": "nf-mv7vml6j6aqs",
          "tasks": [
            "NF-MV7VML6J6AQS"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "NF-MV7VML6J6AQS"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 669,
            "merge_sha": "2839264430ba88e15b13179a2c43b9fc977fb90a",
            "ci_attempts": 1,
            "usage": {
              "input": 228303,
              "cache_creation": 0,
              "cache_read": 15160064,
              "output": 52114
            },
            "ts": "2026-10-24T06:25:03Z",
            "event": "unit-end",
            "session_id": "01a16c7a-379a-7cb2-b656-514fa3dcf3c3",
            "run_id": "2026-10-23-1-design-map-0-1"
          },
          "task_titles": {
            "NF-MV7VML6J6AQS": "Project-map intake for a project's linter and static-analysis configuration: one unit per enabled rule, cited by configuration file and line"
          },
          "task_depends": {
            "NF-MV7VML6J6AQS": [
              "NF-MV7HZXFISUYO"
            ]
          }
        },
        {
          "unit": 4,
          "id": "nf-mv8s56ykikb1",
          "tasks": [
            "NF-MV8S56YKIKB1"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "NF-MV8S56YKIKB1"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 670,
            "merge_sha": "0d685337c9872b9f491549a00e79e49e3edc14c3",
            "ci_attempts": 1,
            "usage": {
              "input": 161480,
              "cache_creation": 0,
              "cache_read": 14589056,
              "output": 67152
            },
            "ts": "2026-10-24T07:06:41Z",
            "event": "unit-end",
            "session_id": "01a16c96-47f6-7b22-bd0f-61fdc41fb67a",
            "run_id": "2026-10-23-1-design-map-0-1"
          },
          "task_titles": {
            "NF-MV8S56YKIKB1": "One command provisions and verifies a machine's design-map retrieval runtime: environment, models, runtime manifest, embeddings and tool-server registration"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "nf-mvix28has241",
          "tasks": [
            "NF-MVIX28HAS241"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "NF-MVIX28HAS241"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 5,
            "pr": 671,
            "merge_sha": "99d413abecd9835a3f6950162891a1be21cb65f2",
            "ci_attempts": 1,
            "usage": {
              "input": 351762,
              "cache_creation": 0,
              "cache_read": 11840384,
              "output": 47427
            },
            "ts": "2026-10-24T07:37:25Z",
            "event": "unit-end",
            "session_id": "01a16cbc-39fb-7152-9b90-112d8cb836f5",
            "run_id": "2026-10-23-1-design-map-0-1"
          },
          "task_titles": {
            "NF-MVIX28HAS241": "Design-map hygiene: a near-duplicate pass marking deprecated and duplicate_of, and a query log"
          },
          "task_depends": {
            "NF-MVIX28HAS241": [
              "NF-MVJE171USKR6",
              "NF-MVIX27FWBWQC"
            ]
          }
        },
        {
          "unit": 6,
          "id": "rs-mvix27upzmt1",
          "tasks": [
            "RS-MVIX27UPZMT1"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "RS-MVIX27UPZMT1"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 6,
            "pr": 672,
            "merge_sha": "690bf07a1452fb41a433142b85e1e79bb750e098",
            "ci_attempts": 1,
            "usage": {
              "input": 157369,
              "cache_creation": 0,
              "cache_read": 13523072,
              "output": 42481
            },
            "ts": "2026-10-24T08:09:48Z",
            "event": "unit-end",
            "session_id": "01a16cd8-74fd-70e0-83c4-a65549f3471b",
            "run_id": "2026-10-23-1-design-map-0-1"
          },
          "task_titles": {
            "RS-MVIX27UPZMT1": "Measure lexical coverage: BM25 over every entry field, lexical-only code and book fields, and phrase folding kept or dropped"
          },
          "task_depends": {
            "RS-MVIX27UPZMT1": [
              "EN-MVIX27KK7JXB"
            ]
          }
        },
        {
          "unit": 7,
          "id": "rs-mvix27pjwtao",
          "tasks": [
            "RS-MVIX27PJWTAO"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "RS-MVIX27PJWTAO"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 7,
            "pr": 673,
            "merge_sha": "77730376b5a66b6dfdb4a5f936afb75dcab330c8",
            "ci_attempts": 1,
            "usage": {
              "input": 145452,
              "cache_creation": 0,
              "cache_read": 12712320,
              "output": 47179
            },
            "ts": "2026-10-24T08:51:23Z",
            "event": "unit-end",
            "session_id": "01a16cf5-e54c-77d0-9ca1-10359fd0cdf1",
            "run_id": "2026-10-23-1-design-map-0-1"
          },
          "task_titles": {
            "RS-MVIX27PJWTAO": "Measure field-level and richer embedding text for design-map entries on the dev set"
          },
          "task_depends": {
            "RS-MVIX27PJWTAO": [
              "EN-MVIX27KK7JXB"
            ]
          }
        },
        {
          "unit": 8,
          "id": "rs-mvix280kqr8r",
          "tasks": [
            "RS-MVIX280KQR8R"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "RS-MVIX280KQR8R"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 8,
            "pr": 674,
            "merge_sha": "84d2aa8b904c0a1b8a883ca0fc3a72dd8dfe361e",
            "ci_attempts": 1,
            "usage": {
              "input": 197038,
              "cache_creation": 0,
              "cache_read": 11874944,
              "output": 46404
            },
            "ts": "2026-10-24T09:19:20Z",
            "event": "unit-end",
            "session_id": "01a16d1c-1509-7d92-a14c-98f2dde6a972",
            "run_id": "2026-10-23-1-design-map-0-1"
          },
          "task_titles": {
            "RS-MVIX280KQR8R": "Measure domain filtering before fusion, weighted reciprocal rank fusion and a rerank-score cutoff on the dev set"
          },
          "task_depends": {
            "RS-MVIX280KQR8R": [
              "EN-MVIX27KK7JXB"
            ]
          }
        },
        {
          "unit": 9,
          "id": "rs-mvix286bb6ja",
          "tasks": [
            "RS-MVIX286BB6JA"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [],
            "routed": [
              "RS-MVIX286BB6JA"
            ],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 9,
            "pr": 675,
            "merge_sha": "de194f78c9bab79ee1cc35a3fdde0585b7a14185",
            "ci_attempts": 1,
            "usage": {
              "input": 140667,
              "cache_creation": 0,
              "cache_read": 11739392,
              "output": 44793
            },
            "ts": "2026-10-24T09:52:53Z",
            "event": "unit-end",
            "session_id": "01a16d35-c395-7591-80e9-fe8beba7cf26",
            "run_id": "2026-10-23-1-design-map-0-1"
          },
          "task_titles": {
            "RS-MVIX286BB6JA": "Measure reranker inputs and alternatives: full-entry text, no reranker, MiniLM-L-6 and bge-reranker-v2-m3"
          },
          "task_depends": {
            "RS-MVIX286BB6JA": [
              "EN-MVIX27KK7JXB"
            ]
          }
        },
        {
          "unit": 10,
          "id": "rs-mv8s57i9wi22",
          "tasks": [
            "RS-MV8S57I9WI22"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "RS-MV8S57I9WI22"
            ],
            "routed": [],
            "found": [
              "The configured live map has 32 PROCEDURE directives rejected by the current RFC label validator; an operator corpus repair is needed before a future retrieval comparison."
            ],
            "minted": [
              "T-MVM8EKSDADNQ"
            ],
            "lesson": "none",
            "cost_usd": null,
            "unit": 10,
            "pr": 676,
            "merge_sha": "f70d0ced476974e649f1aeca9ef4fbac8efc6d11",
            "ci_attempts": 2,
            "usage": {
              "input": 176303,
              "cache_creation": 0,
              "cache_read": 20962688,
              "output": 66392
            },
            "ts": "2026-10-24T10:33:08Z",
            "event": "unit-end",
            "session_id": "01a16d54-780c-76e3-a873-ed2dbca2bd5a",
            "run_id": "2026-10-23-1-design-map-0-1"
          },
          "task_titles": {
            "RS-MV8S57I9WI22": "Measure whether the RFC entries correct a model's normative answers, on questions with headroom"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6.1-sol",
        "reason": "operator: Codex runs the grunt work (the operator, 2026-10-23); token-metered, so no dollars against budget_usd"
      }
    },
    {
      "stage": "ops-features",
      "lane": 0,
      "plan": "batches/p12-ops-features/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-ops-features",
        "title": "Ops features with design judgement, the brand before the icon that uses it",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-ops-features/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-ops-features-unit-{unit}",
          "branch": "feat/p12-ops-features-unit-{unit}"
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
          "reason": "capability: operator-facing features with design judgement in the Ops views and the brand, the operator's engine rule (Opus where needed)"
        },
        "units": [
          {
            "id": "en-mv3iag6awq82",
            "title": "Render Markdown low-fi in every Ops text view through one module",
            "scope": {
              "tasks": [
                "EN-MV3IAG6AWQ82"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV3IAG6AWQ82 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MV3IAG6AWQ82 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`."
            ],
            "checks": [
              "node --test tests/ops-markdown.test.mjs",
              "node --test tests/ops-backlog.test.mjs tests/ops-ui.test.mjs tests/ops-markdown.test.mjs",
              "grep -q 'ops-markdown' docs/OPS-MENU.md && grep -qi 'markdown' docs/STYLE.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mv3iafk5fx90",
            "title": "Add a text wordmark and a mark for Orbit, and show them on the Ops header, orbit help and install",
            "scope": {
              "tasks": [
                "NF-MV3IAFK5FX90"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV3IAFK5FX90 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV3IAFK5FX90 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "docs/STYLE.md (EN-MV3IAFFWEXJ0, DONE) holds the brand's rules; the wordmark and mark follow it and are recorded there."
            ],
            "checks": [
              "node --test tests/brand.test.mjs",
              "node --test tests/brand.test.mjs tests/operator-help.test.mjs tests/ops-ui.test.mjs tests/install.test.mjs",
              "grep -q '^## Wordmark' docs/STYLE.md && test -f assets/wordmark.txt && test -f assets/mark.svg",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "en-mv3iafohjg2b",
            "title": "Give Agent Deck.app Orbit's icon and tell the operator how to open it at the end of install",
            "scope": {
              "tasks": [
                "EN-MV3IAFOHJG2B"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of EN-MV3IAFOHJG2B holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "EN-MV3IAFOHJG2B is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "After NF-MV3IAFK5FX90 in this lane (the mark it uses). install.sh is a bash file: `shellcheck -S warning install.sh`; only `install.sh --check` is run, never an install."
            ],
            "checks": [
              "node --test tests/agent-deck.test.mjs tests/adopt.test.mjs",
              "node --test tests/install.test.mjs tests/operator-help.test.mjs",
              "grep -q -- '--open' lib/operator-help.mjs && grep -q 'Agent Deck' README.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mv8s57rusflf",
            "title": "Dispatch a backlog task to a headless Claude or Codex session from the command line, as Ops does in a terminal",
            "scope": {
              "tasks": [
                "NF-MV8S57RUSFLF"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV8S57RUSFLF holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV8S57RUSFLF is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The command is proved with stub `claude` and `codex` binaries on a scratch PATH; no real session is launched by the tests."
            ],
            "checks": [
              "node --test tests/dispatch-headless.test.mjs",
              "grep -rq 'dispatch.*--headless' docs/",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mv64mqq8n2h1",
            "title": "Let a seedling obtain an authenticated second opinion without exposing credentials",
            "scope": {
              "tasks": [
                "NF-MV64MQQ8N2H1"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV64MQQ8N2H1 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV64MQQ8N2H1 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The credential boundary stays: the seedling's shell children still cannot read the reviewer's credential files; the authenticated path runs on the host side."
            ],
            "checks": [
              "node --test tests/ops-brainstorm.test.mjs",
              "node --test tests/ops-brainstorm.test.mjs tests/brainstorm-brief.test.mjs",
              "grep -q 'authenticated review' docs/OPS-MENU.md && node --test tests/operator-docs.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mvfzlfhgdp7f",
            "title": "Speak a tab's state change by its task name, with a Ghostty bell flash: needs your input, finished, merged",
            "scope": {
              "tasks": [
                "NF-MVFZLFHGDP7F"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MVFZLFHGDP7F holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MVFZLFHGDP7F is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "Speech and the bell are optional and off where the platform lacks them; the tests stub `say` (or the configured speaker) and the terminal."
            ],
            "checks": [
              "node --test tests/tab-speech.test.mjs",
              "node --test tests/tab-speech.test.mjs && node --test tests/ops-ui.test.mjs",
              "grep -qx 'bell-features = attention,title,border' ghostty/config.ghostty && ! grep -qE '^bell-features.*(system|audio)' ghostty/config.ghostty",
              "grep -q 'Spoken cues' docs/OPS-MENU.md && grep -q 'OPS_TAB_SPEAK' docs/OPS-MENU.md && grep -q 'tab-speech.test.mjs' docs/OPS-MENU.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "t-mvis4rqr05c7",
            "title": "Show a completion view for an ended program: run stats, tasks closed, routed to the operator, faults and fixes",
            "scope": {
              "tasks": [
                "T-MVIS4RQR05C7"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of T-MVIS4RQR05C7 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "T-MVIS4RQR05C7 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "The view reads `program status --json` of an ended program; it writes nothing to the program's state."
            ],
            "checks": [
              "node --test tests/ops-program-watch.test.mjs",
              "node --test tests/ops-program-watch.test.mjs tests/ops-tooling.test.mjs",
              "grep -q 'completionDetail' docs/OPS-MENU.md",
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
          "id": "en-mv3iag6awq82",
          "tasks": [
            "EN-MV3IAG6AWQ82"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MV3IAG6AWQ82"
            ],
            "routed": [],
            "found": [
              "tests/ops-ui.test.mjs `stranded tasks: every task file on a branch or in a worktree but not on origin/staging` fails locally when the session exports ORBIT_BASE=main (and other ORBIT_* vars); it passes with them unset, so the fixture env does not isolate the caller's Orbit env."
            ],
            "minted": [],
            "lesson": "none",
            "unit": 1,
            "pr": 679,
            "merge_sha": "21586e2c420fc316eac8e6dda152478b38aa4466",
            "ci_attempts": 1,
            "usage": {
              "input": 274,
              "cache_creation": 245934,
              "cache_read": 24547559,
              "output": 92988,
              "cache_creation_5m": 0,
              "cache_creation_1h": 245934,
              "first_request": {
                "input": 2,
                "cache_creation": 22846,
                "cache_read": 13004,
                "output": 493,
                "cache_creation_5m": 0,
                "cache_creation_1h": 22846
              }
            },
            "cost_usd": 8.73784,
            "throttled": 0,
            "ts": "2026-10-24T11:31:38Z",
            "event": "unit-end",
            "session_id": "b9dc7f88-da18-48f8-ba3c-85fad3e6dee6",
            "run_id": "2026-10-23-1-ops-features-0-1"
          },
          "task_titles": {
            "EN-MV3IAG6AWQ82": "Render Markdown low-fi in every Ops text view through one module"
          },
          "task_depends": {
            "EN-MV3IAG6AWQ82": [
              "EN-MV3IAFFWEXJ0"
            ]
          }
        },
        {
          "unit": 2,
          "id": "nf-mv3iafk5fx90",
          "tasks": [
            "NF-MV3IAFK5FX90"
          ],
          "disposition": "skipped",
          "end": {
            "unit": 2,
            "pr": null,
            "merge_sha": null,
            "closed": [],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 34,
              "cache_creation": 67728,
              "cache_read": 1023653,
              "output": 6913,
              "cache_creation_5m": 0,
              "cache_creation_1h": 67728,
              "first_request": {
                "input": 2,
                "cache_creation": 23140,
                "cache_read": 13004,
                "output": 123,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23140
              }
            },
            "cost_usd": 0.884951,
            "throttled": 0,
            "ts": "2026-10-24T11:38:49Z",
            "event": "unit-end",
            "session_id": "ef1ff7df-6201-4231-8473-22658f9494b7",
            "run_id": "2026-10-23-1-ops-features-0-1"
          },
          "task_titles": {
            "NF-MV3IAFK5FX90": "Add a text wordmark and a mark for Orbit, and show them on the Ops header, orbit help and install"
          },
          "task_depends": {
            "NF-MV3IAFK5FX90": [
              "EN-MV3IAFFWEXJ0"
            ]
          }
        },
        {
          "unit": 3,
          "id": "en-mv3iafohjg2b",
          "tasks": [
            "EN-MV3IAFOHJG2B"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "EN-MV3IAFOHJG2B"
            ],
            "routed": [],
            "found": [
              "chain/briefs/AGENT.md has no path for a unit whose every task drops at refresh (no PR to carry its cursor, so unit 2 logged unit-end with pr null and its drop is recorded only in unit 3's cursor)"
            ],
            "minted": [],
            "lesson": "none",
            "unit": 3,
            "pr": 680,
            "merge_sha": "aeb8a17736d69d4c74bfce5183305eb4225c566d",
            "ci_attempts": 1,
            "usage": {
              "input": 234,
              "cache_creation": 185078,
              "cache_read": 16112504,
              "output": 62272,
              "cache_creation_5m": 0,
              "cache_creation_1h": 185078,
              "first_request": {
                "input": 2,
                "cache_creation": 23140,
                "cache_read": 13004,
                "output": 123,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23140
              }
            },
            "cost_usd": 5.949501,
            "throttled": 0,
            "ts": "2026-10-24T12:08:37Z",
            "event": "unit-end",
            "session_id": "ef1ff7df-6201-4231-8473-22658f9494b7",
            "run_id": "2026-10-23-1-ops-features-0-1"
          },
          "task_titles": {
            "EN-MV3IAFOHJG2B": "Give Agent Deck.app Orbit's icon and tell the operator how to open it at the end of install"
          },
          "task_depends": {
            "EN-MV3IAFOHJG2B": [
              "NF-MV3IAFK5FX90"
            ]
          }
        },
        {
          "unit": 4,
          "id": "nf-mv8s57rusflf",
          "tasks": [
            "NF-MV8S57RUSFLF"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "NF-MV8S57RUSFLF"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 4,
            "pr": 681,
            "merge_sha": "c0176b4e3e2112c024c4b3fb3e23f385331085a6",
            "ci_attempts": 1,
            "usage": {
              "input": 200,
              "cache_creation": 225995,
              "cache_read": 16883084,
              "output": 73487,
              "cache_creation_5m": 0,
              "cache_creation_1h": 225995,
              "first_request": {
                "input": 2,
                "cache_creation": 21306,
                "cache_read": 13004,
                "output": 123,
                "cache_creation_5m": 0,
                "cache_creation_1h": 21306
              }
            },
            "cost_usd": 6.655117,
            "throttled": 0,
            "ts": "2026-10-24T12:46:05Z",
            "event": "unit-end",
            "session_id": "3cef6b4d-61f6-4ec6-afdc-f5ac7cae53ee",
            "run_id": "2026-10-23-1-ops-features-0-1"
          },
          "task_titles": {
            "NF-MV8S57RUSFLF": "Dispatch a backlog task to a headless Claude or Codex session from the command line, as Ops does in a terminal"
          },
          "task_depends": {}
        },
        {
          "unit": 5,
          "id": "nf-mv64mqq8n2h1",
          "tasks": [
            "NF-MV64MQQ8N2H1"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 5,
            "pr": 682,
            "merge_sha": "098db55914611b6fb5ebf70080c54f54e5897b6e",
            "closed": [
              "NF-MV64MQQ8N2H1"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 1,
            "usage": {
              "input": 316,
              "cache_creation": 342084,
              "cache_read": 34624784,
              "output": 127884,
              "cache_creation_5m": 0,
              "cache_creation_1h": 342084,
              "first_request": {
                "input": 2,
                "cache_creation": 21306,
                "cache_read": 13004,
                "output": 123,
                "cache_creation_5m": 0,
                "cache_creation_1h": 21306
              }
            },
            "cost_usd": 12.220573,
            "throttled": 0,
            "ts": "2026-10-24T13:21:42Z",
            "event": "unit-end",
            "session_id": "3cef6b4d-61f6-4ec6-afdc-f5ac7cae53ee",
            "run_id": "2026-10-23-1-ops-features-0-1"
          },
          "task_titles": {
            "NF-MV64MQQ8N2H1": "Let a seedling obtain an authenticated second opinion without exposing credentials"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "nf-mvfzlfhgdp7f",
          "tasks": [
            "NF-MVFZLFHGDP7F"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 6,
            "pr": 683,
            "merge_sha": "00e25cecd710bc13ea6bf260c21021073a1a8163",
            "closed": [
              "NF-MVFZLFHGDP7F"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 2,
            "usage": {
              "input": 450,
              "cache_creation": 445635,
              "cache_read": 62701464,
              "output": 186177,
              "cache_creation_5m": 0,
              "cache_creation_1h": 445635,
              "first_request": {
                "input": 2,
                "cache_creation": 21306,
                "cache_read": 13004,
                "output": 123,
                "cache_creation_5m": 0,
                "cache_creation_1h": 21306
              }
            },
            "cost_usd": 19.830713,
            "throttled": 0,
            "ts": "2026-10-24T13:59:35Z",
            "event": "unit-end",
            "session_id": "3cef6b4d-61f6-4ec6-afdc-f5ac7cae53ee",
            "run_id": "2026-10-23-1-ops-features-0-1"
          },
          "task_titles": {
            "NF-MVFZLFHGDP7F": "Speak a tab's state change by its task name, with a Ghostty bell flash: needs your input, finished, merged"
          },
          "task_depends": {}
        },
        {
          "unit": 7,
          "id": "t-mvis4rqr05c7",
          "tasks": [
            "T-MVIS4RQR05C7"
          ],
          "disposition": "accepted",
          "end": {
            "unit": 7,
            "pr": 684,
            "merge_sha": "6c1624ed8d6a84429cb03b7a9d240bd977fefa8c",
            "closed": [
              "T-MVIS4RQR05C7"
            ],
            "routed": [],
            "found": [
              "A live boundary session can show as stalled: boundary gone, because pidAlive (chain/run.mjs) allows 2 s between the lease time and the process start while the real gap is about 60 s (named, unminted, in T-MVIS4RQR05C7)"
            ],
            "minted": [],
            "lesson": "none",
            "ci_attempts": 1,
            "usage": {
              "input": 532,
              "cache_creation": 535544,
              "cache_read": 83656465,
              "output": 230519,
              "cache_creation_5m": 0,
              "cache_creation_1h": 535544,
              "first_request": {
                "input": 2,
                "cache_creation": 21306,
                "cache_read": 13004,
                "output": 123,
                "cache_creation_5m": 0,
                "cache_creation_1h": 21306
              }
            },
            "cost_usd": 25.628153,
            "throttled": 0,
            "ts": "2026-10-24T14:26:06Z",
            "event": "unit-end",
            "session_id": "3cef6b4d-61f6-4ec6-afdc-f5ac7cae53ee",
            "run_id": "2026-10-23-1-ops-features-0-1"
          },
          "task_titles": {
            "T-MVIS4RQR05C7": "Show a completion view for an ended program: run stats, tasks closed, routed to the operator, faults and fixes"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "claude",
        "model": "claude-opus-5-5[1m]",
        "reason": "capability: operator-facing features with design judgement in the Ops views and the brand, the operator's engine rule (Opus where needed)"
      }
    },
    {
      "stage": "project-map",
      "lane": 0,
      "plan": "batches/p12-project-map/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-project-map",
        "title": "The project map in dependency order, then two design studies",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-project-map/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-project-map-unit-{unit}",
          "branch": "feat/p12-project-map-unit-{unit}"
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
          "model": "claude-fable-5-1[1m]",
          "reason": "capability: high-complexity design across several modules, the operator's engine rule (Fable for design)"
        },
        "units": [
          {
            "id": "nf-mv8s9j43mm98",
            "title": "Project-history intake for the project map: decisions, incidents, findings, conventions and gotchas distilled from a project's own tasks, pull requests, research and memory",
            "scope": {
              "tasks": [
                "NF-MV8S9J43MM98"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV8S9J43MM98 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV8S9J43MM98 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The tests run on a fixture corpus with a stub provider (AC1, AC2); the acceptance run is the real one the task asks for: the unit builds Orbit's own project map from this repository's archive, merged pull requests, research reports and memory topics into the configured project-map location (outside the repository, per AC3; a scratch location under the unit's HOME if none is configured on the machine, named in the pull request), within the unit's budget cap, and records its size, cost and refused units in the task body. If the provider or the location is refused from the unit's sandbox, the unit records the exact refusal and routes the task `ops` rather than substituting the fixture run for the acceptance run."
            ],
            "checks": [
              "node --test tests/design-map-project.test.mjs",
              "grep -q 'class project' docs/DESIGN-MAP.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mv8s9jgbz5ok",
            "title": "Serve the project map beside the design map: search and MCP tools by source, and one brief pointer",
            "scope": {
              "tasks": [
                "NF-MV8S9JGBZ5OK"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV8S9JGBZ5OK holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV8S9JGBZ5OK is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "After NF-MV8S9J43MM98 in this lane."
            ],
            "checks": [
              "node --test tests/design-map-mcp.test.mjs",
              "node --test tests/design-map-brief.test.mjs",
              "grep -q 'project map' docs/DESIGN-MAP.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mv8s9jxftihn",
            "title": "Keep the project map current: distill tasks closed and pull requests merged since the last build",
            "scope": {
              "tasks": [
                "NF-MV8S9JXFTIHN"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV8S9JXFTIHN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV8S9JXFTIHN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "After NF-MV8S9J43MM98 in this lane."
            ],
            "checks": [
              "node --test tests/design-map-project.test.mjs",
              "grep -q 'refresh --class project' docs/DESIGN-MAP.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "rs-mv8s9jq05zlw",
            "title": "Measure whether project-map retrieval improves answers about the project, with a pre-registered headroom pilot",
            "scope": {
              "tasks": [
                "RS-MV8S9JQ05ZLW"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of RS-MV8S9JQ05ZLW holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "RS-MV8S9JQ05ZLW is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "After NF-MV8S9JGBZ5OK in this lane. The pilot is pre-registered in the report before any answer is scored; model calls stay within the unit's budget cap."
            ],
            "checks": [
              "grep -q '^## Pre-registered' docs/research/project-knowledge-value.md",
              "grep -q '^## Results' docs/research/project-knowledge-value.md && grep -q '^## Decision' docs/research/project-knowledge-value.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "rs-mv6ciq15luil",
            "title": "Test reliability and hermeticity: the cost of a flake in CI minutes and agent tokens, why the suite slows under a live session, and the isolation rules that would end the class",
            "scope": {
              "tasks": [
                "RS-MV6CIQ15LUIL"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of RS-MV6CIQ15LUIL holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "RS-MV6CIQ15LUIL is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "A research report under docs/research/ with the evidence it names; it changes no test. Where it recommends isolation rules, it lists them as found work, each as its own task."
            ],
            "checks": [
              "f=docs/research/test-reliability.md; test -f $f && for s in 'The record' 'Cost' 'Why the suite slows under a live session' 'Isolation rules' 'Recommendation' 'Repository claim checks'; do grep -q \"^## $s\" $f || exit 1; done",
              "f=docs/research/test-reliability.md; test \"$(grep -oE '(BF|T)-[A-Z0-9]{12}' $f | sort -u | wc -l)\" -ge 10 && grep -q 'chain-env-isolation' $f && grep -qi 'flake' $f",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mv5xynr84hin",
            "title": "Chain programs durably: start the next program when this one ends, under the same grant and caps",
            "scope": {
              "tasks": [
                "NF-MV5XYNR84HIN"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV5XYNR84HIN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV5XYNR84HIN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it.",
              "The chained program runs under the same recorded grant and caps and never widens them: the design keeps the one-program-per-project lock's meaning (the next program starts only when this one is terminal), records the chain in the program log, and routes a product question if the design needs a grant term that does not exist."
            ],
            "checks": [
              "node --test tests/program.test.mjs",
              "grep -q 'program chain' docs/PROGRAM.md && grep -q 'queue' docs/OPS-MENU.md",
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
          "id": "nf-mv8s9j43mm98",
          "tasks": [
            "NF-MV8S9J43MM98"
          ],
          "disposition": "skipped",
          "end": {
            "unit": 1,
            "pr": null,
            "merge_sha": null,
            "closed": [],
            "routed": [],
            "dropped": [
              "NF-MV8S9J43MM98"
            ],
            "found": [],
            "minted": [],
            "lesson": "none",
            "usage": {
              "input": 386,
              "cache_creation": 79003,
              "cache_read": 739359,
              "output": 10892,
              "cache_creation_5m": 0,
              "cache_creation_1h": 79003,
              "first_request": {
                "input": 2,
                "cache_creation": 26597,
                "cache_read": 11217,
                "output": 201,
                "cache_creation_5m": 0,
                "cache_creation_1h": 26597
              }
            },
            "cost_usd": 2.31336,
            "throttled": 0,
            "ts": "2026-10-24T14:47:08Z",
            "event": "unit-end",
            "session_id": "e57dbb5f-1f37-401a-a403-e8946afe7a7c",
            "run_id": "2026-10-23-1-project-map-0-1"
          },
          "task_titles": {
            "NF-MV8S9J43MM98": "Project-history intake for the project map: decisions, incidents, findings, conventions and gotchas distilled from a project's own tasks, pull requests, research and memory"
          },
          "task_depends": {
            "NF-MV8S9J43MM98": [
              "EN-MV8S57DIMHFW"
            ]
          }
        },
        {
          "unit": 2,
          "id": "nf-mv8s9jgbz5ok",
          "tasks": [
            "NF-MV8S9JGBZ5OK"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "NF-MV8S9JGBZ5OK"
            ],
            "routed": [],
            "minted": [],
            "lesson": "none",
            "found": [
              "Four research artifacts (docs/research/design-map-dev/results-{lexical,embedding-text,fusion,rerank-inputs}.json) pin the SHA-256 of ops/design_map.mjs and tests/design-map-dev.test.mjs:518,609,695,818 assert it equals the current file, so any change to that module fails CI until the design-map lane re-measures; unit 2 moved its change beside the module (ops/design_map_maps.mjs). The pin needs a rule: pin the measurement scripts, or record the measured digest without asserting currency.",
              "orbit test affected did not select tests/design-map-dev.test.mjs for a change to ops/design_map.mjs (tests/fixtures/review-coverage.json maps the module to tests/design-map.test.mjs only), so the pinned-digest failure surfaced only in CI; an extra coverage row (review-coverage-extra) would select it."
            ],
            "unit": 2,
            "pr": 686,
            "merge_sha": "fad3ed1dcd21f3f6e3ae49ca646e074a4a872d06",
            "ci_attempts": 2,
            "usage": {
              "input": 1954,
              "cache_creation": 353315,
              "cache_read": 13503334,
              "output": 150850,
              "cache_creation_5m": 0,
              "cache_creation_1h": 353315,
              "first_request": {
                "input": 2,
                "cache_creation": 26597,
                "cache_read": 11217,
                "output": 201,
                "cache_creation_5m": 0,
                "cache_creation_1h": 26597
              }
            },
            "cost_usd": 18.004174,
            "throttled": 0,
            "ts": "2026-10-24T15:48:08Z",
            "event": "unit-end",
            "session_id": "e57dbb5f-1f37-401a-a403-e8946afe7a7c",
            "run_id": "2026-10-23-1-project-map-0-1"
          },
          "task_titles": {
            "NF-MV8S9JGBZ5OK": "Serve the project map beside the design map: search and MCP tools by source, and one brief pointer"
          },
          "task_depends": {
            "NF-MV8S9JGBZ5OK": [
              "NF-MV8S9J43MM98",
              "NF-MV8S578P1Q6G"
            ]
          }
        },
        {
          "unit": 3,
          "id": "nf-mv8s9jxftihn",
          "tasks": [
            "NF-MV8S9JXFTIHN"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "NF-MV8S9JXFTIHN"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 3,
            "pr": 687,
            "merge_sha": "3009d56228de59c4bd87df21f008c6de7cf990c1",
            "ci_attempts": 2,
            "usage": {
              "input": 2706,
              "cache_creation": 381219,
              "cache_read": 27284764,
              "output": 149188,
              "cache_creation_5m": 0,
              "cache_creation_1h": 381219,
              "first_request": {
                "input": 2,
                "cache_creation": 23743,
                "cache_read": 14863,
                "output": 161,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23743
              }
            },
            "cost_usd": 21.932031,
            "throttled": 0,
            "ts": "2026-10-24T17:13:46Z",
            "event": "unit-end",
            "session_id": "e951acbc-10ea-46d1-a79e-c6b150b344a5",
            "run_id": "2026-10-23-1-project-map-0-1"
          },
          "task_titles": {
            "NF-MV8S9JXFTIHN": "Keep the project map current: distill tasks closed and pull requests merged since the last build"
          },
          "task_depends": {
            "NF-MV8S9JXFTIHN": [
              "NF-MV8S9J43MM98",
              "NF-MV8S578P1Q6G"
            ]
          }
        },
        {
          "unit": 4,
          "id": "rs-mv8s9jq05zlw",
          "tasks": [
            "RS-MV8S9JQ05ZLW"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "RS-MV8S9JQ05ZLW"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "unit": 4,
            "pr": 688,
            "merge_sha": "9c723811513d265dcaae26c69099045f8fcffdb5",
            "ci_attempts": 1,
            "usage": {
              "input": 3766,
              "cache_creation": 456786,
              "cache_read": 42553154,
              "output": 201757,
              "cache_creation_5m": 0,
              "cache_creation_1h": 456786,
              "first_request": {
                "input": 2,
                "cache_creation": 23743,
                "cache_read": 14863,
                "output": 161,
                "cache_creation_5m": 0,
                "cache_creation_1h": 23743
              }
            },
            "cost_usd": 29.899519,
            "throttled": 0,
            "ts": "2026-10-24T17:52:44Z",
            "event": "unit-end",
            "session_id": "e951acbc-10ea-46d1-a79e-c6b150b344a5",
            "run_id": "2026-10-23-1-project-map-0-1"
          },
          "task_titles": {
            "RS-MV8S9JQ05ZLW": "Measure whether project-map retrieval improves answers about the project, with a pre-registered headroom pilot"
          },
          "task_depends": {
            "RS-MV8S9JQ05ZLW": [
              "NF-MV8S9JGBZ5OK",
              "EN-MV8S57MZKW1V"
            ]
          }
        },
        {
          "unit": 5,
          "id": "rs-mv6ciq15luil",
          "tasks": [
            "RS-MV6CIQ15LUIL"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "RS-MV6CIQ15LUIL"
            ],
            "routed": [],
            "found": [
              "F1 tests/env-isolation.test.mjs: every child env spawned from tests/ is built by a helper stripping CHAIN_*, ORBIT_*, NO_COLOR, CHAIN_PROVIDER and CI; convert or allow-list the 25 files spreading process.env; closes BF-MVKGNJKJHR6O (R1)",
              "F2 tests/no-clock-coordination.test.mjs: no literal sleep as coordination and no real elapsed-time assertion outside ORBIT_PERF_CHECK; convert the seven files with literal waits of 500 ms or more (R4)",
              "F3 tests/helpers/owned-processes.mjs and a static rule: every spawning test tracks and reaps its process groups before rmSync, lifting ops-ui's fx.track into a helper (R3)",
              "F4 tests/helpers/probe.mjs: one tri-state process probe under LC_ALL=C plus an atomic publish helper, and a static rule against raw pgrep in tests (R5)",
              "F5 a static rule that fixture git init and git clone in tests set maintenance off and clone without hardlinks (R2)",
              "F6 ops/backlog_cli.mjs run-checks treats kill EPERM on a timed-out check's process as already gone; it failed tests/backlog-lint.test.mjs:84 once in the nine measured suites",
              "Operator setting, not a task: the main checkout's automatic git maintenance is on (orbit load check warns)"
            ],
            "minted": [],
            "lesson": "none",
            "unit": 5,
            "pr": 689,
            "merge_sha": "7ce365f25cfcd7d9b3a1174666f8736c376e53a7",
            "ci_attempts": 1,
            "usage": {
              "input": 2090,
              "cache_creation": 375175,
              "cache_read": 17671524,
              "output": 126190,
              "cache_creation_5m": 0,
              "cache_creation_1h": 375175,
              "first_request": {
                "input": 2,
                "cache_creation": 21909,
                "cache_read": 14863,
                "output": 177,
                "cache_creation_5m": 0,
                "cache_creation_1h": 21909
              }
            },
            "cost_usd": 18.251781,
            "throttled": 0,
            "ts": "2026-10-24T20:02:36Z",
            "event": "unit-end",
            "session_id": "6986f14a-dbeb-4764-b0e2-3f3edc946bea",
            "run_id": "2026-10-23-1-project-map-0-1"
          },
          "task_titles": {
            "RS-MV6CIQ15LUIL": "Test reliability and hermeticity: the cost of a flake in CI minutes and agent tokens, why the suite slows under a live session, and the isolation rules that would end the class"
          },
          "task_depends": {}
        },
        {
          "unit": 6,
          "id": "nf-mv5xynr84hin",
          "tasks": [
            "NF-MV5XYNR84HIN"
          ],
          "disposition": "superseded",
          "end": null,
          "task_titles": {
            "NF-MV5XYNR84HIN": "Chain programs durably: start the next program when this one ends, under the same grant and caps"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "claude",
        "model": "claude-fable-5-1[1m]",
        "reason": "capability: high-complexity design across several modules, the operator's engine rule (Fable for design)"
      }
    },
    {
      "stage": "project-map-2",
      "lane": 0,
      "plan": "batches/p12-project-map-2/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-project-map-2",
        "title": "Chaining programs durably, the project-map stage's remaining unit, on Codex",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-project-map-2/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-project-map-2-unit-{unit}",
          "branch": "feat/p12-project-map-2-unit-{unit}"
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
          "model": "gpt-6-astra",
          "reasoning_effort": "high",
          "reason": "operator: move the remaining Fable load onto Codex's frontier model at high effort (the operator, 2026-10-25), since Claude's 7d window is at 87% and Codex's at 10%"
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
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV5XYNR84HIN holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV5XYNR84HIN is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is chain runtime: this program's supervisors and boundaries run the installed copy, which the operator's `orbit update` moves only between programs, so it acts on no boundary of program 2026-10-23-1. The pull request's first paragraph says so and names the first program initialised after the next `orbit update` as the first to run it.",
              "The chained program runs under the same recorded grant and caps and never widens them: the design keeps the one-program-per-project lock's meaning (the next program starts only when this one is terminal), records the chain in the program log, and routes a product question if the design needs a grant term that does not exist."
            ],
            "checks": [
              "node --test tests/program.test.mjs",
              "grep -q 'program chain' docs/PROGRAM.md && grep -q 'queue' docs/OPS-MENU.md",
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
          "disposition": "accepted",
          "end": {
            "closed": [],
            "routed": [
              "NF-MV5XYNR84HIN"
            ],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 697,
            "merge_sha": "78661462d79cd186506202fb16ab22be649e1c69",
            "ci_attempts": 1,
            "usage": {
              "input": 142744,
              "cache_creation": 0,
              "cache_read": 8180096,
              "output": 18544
            },
            "ts": "2026-10-25T06:39:56Z",
            "event": "unit-end",
            "session_id": "01a171b7-2eb2-7542-b08a-a1abc255620b",
            "run_id": "2026-10-23-1-project-map-2-0-1"
          },
          "task_titles": {
            "NF-MV5XYNR84HIN": "Chain programs durably: start the next program when this one ends, under the same grant and caps"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6-astra",
        "reason": "operator: move the remaining Fable load onto Codex's frontier model at high effort (the operator, 2026-10-25), since Claude's 7d window is at 87% and Codex's at 10%"
      }
    },
    {
      "stage": "aristotle",
      "lane": 0,
      "plan": "batches/p12-aristotle/PLAN.md",
      "plan_snapshot": {
        "plan_version": 1,
        "batch": "p12-aristotle",
        "title": "Aristotle in its dependency order: voice, session, teaching session, Ops row",
        "briefs": {
          "agent": "chain/briefs/AGENT.md",
          "supervisor": "chain/briefs/SUPERVISOR.md",
          "unit": "chain/briefs/BACKLOG-UNIT.md",
          "read_first": []
        },
        "unit_brief_is_plan": false,
        "cursor": {
          "path": "batches/p12-aristotle/CURSOR.md",
          "max_lines": 40
        },
        "handoff_log": null,
        "workspace": {
          "worktree": ".claude/worktrees/p12-aristotle-unit-{unit}",
          "branch": "feat/p12-aristotle-unit-{unit}"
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
          "model": "gpt-6-astra",
          "reasoning_effort": "high",
          "reason": "operator: move the remaining Fable load onto Codex's frontier model at high effort (the operator, 2026-10-25), since Claude's 7d window is at 87% and Codex's at 10%"
        },
        "units": [
          {
            "id": "nf-mvk74ldr6tku",
            "title": "Aristotle voice: optional Kokoro worker, deterministic listening rules and project pronunciation",
            "scope": {
              "tasks": [
                "NF-MVK74LDR6TKU"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MVK74LDR6TKU holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MVK74LDR6TKU is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The design is docs/research/aristotle-voice-and-brake-launch.md (RS-MVFZNDSK9SZE, DONE); the unit implements it and does not reopen it. The Kokoro worker is optional and proved with a stub worker; no model download runs in the tests.",
              "Live qualification: AC4's manual Mac probe of actual Kokoro playback needs the optional worker installed, its model on disk and an audio device, which a Codex unit's sandbox may not reach. The unit runs it if it can and records the command and result in the task body; if the sandbox refuses it (no device, no model, a denied download), the unit lands the fixture-proved worker, client and adapter, records the exact refusal, leaves AC4 unmarked and routes the task `ops` (`access`: the operator runs the manual probe), ending routed rather than closed. A green CI run never stands in for the probe."
            ],
            "checks": [
              "node --test tests/aristotle-speech.test.mjs tests/aristotle-worker.test.mjs",
              "node --test tests/aristotle-speech.test.mjs",
              "node --test tests/aristotle-speech.test.mjs tests/config.test.mjs tests/scan.test.mjs",
              "node --test tests/aristotle-worker.test.mjs tests/aristotle-speech.test.mjs",
              "node --test tests/operator-docs.test.mjs && grep -q speech.pronunciationFile docs/CONFIG.md && grep -q Kokoro docs/ARISTOTLE-VOICE.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mvk74o9grdit",
            "title": "Aristotle session: digest launch, shared sandbox profile, audio boundary and host exit",
            "scope": {
              "tasks": [
                "NF-MVK74O9GRDIT"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MVK74O9GRDIT holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MVK74O9GRDIT is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "After NF-MVK74LDR6TKU in this lane. No new backlog workspace or second sandbox-builder implementation, as the task says.",
              "Live qualification: AC3's live Mac qualification (real provider permissions and live audio through NF-MVK74LDR6TKU's client) is the same: the unit runs it if its sandbox allows and records the evidence; otherwise it lands the fixture-proved launcher, digest and adapter, records the exact refusal, leaves the live part unmarked and routes the task `ops` (`access`), ending routed. Tests with provider transcript fixtures never stand in for the live record."
            ],
            "checks": [
              "node --test tests/aristotle-session.test.mjs tests/ops-brainstorm.test.mjs",
              "node --test tests/aristotle-session.test.mjs",
              "node --test tests/aristotle-session.test.mjs tests/aristotle-speech.test.mjs",
              "node --test tests/aristotle-session.test.mjs tests/operator-docs.test.mjs && grep -q 'memory inbox-add' docs/ARISTOTLE-SESSION.md",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mv8rzejaf8x2",
            "title": "Aristotle: orbit aristotle, a read-only teaching session that baselines the operator's understanding of the repo and teaches it from the record",
            "scope": {
              "tasks": [
                "NF-MV8RZEJAF8X2"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV8RZEJAF8X2 holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV8RZEJAF8X2 is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "After the two units before it in this lane. Its AC7 is the task's own restriction and stands whatever the program says about the 2026-10-15 coordination freeze: this unit does not change plugin/lib/config.mjs, ops/einstein_qualify.mjs, ops/brainstorm_brief.mjs or .github/workflows/test.yml (it may import from brainstorm_brief without changing it), and its `git diff --quiet` check on those files holds."
            ],
            "checks": [
              "node --test tests/aristotle-brief.test.mjs",
              "node --test tests/aristotle.test.mjs tests/aristotle-session.test.mjs",
              "node --test tests/aristotle.test.mjs tests/aristotle-speech.test.mjs",
              "node --test tests/aristotle.test.mjs tests/aristotle-bar.test.mjs",
              "node --test tests/aristotle-brief.test.mjs tests/operator-docs.test.mjs tests/operator-help.test.mjs && grep -q aristotle lib/operator-help.mjs && shellcheck -S warning bin/orbit",
              "git diff --quiet $(git merge-base HEAD origin/main) HEAD -- plugin/lib/config.mjs ops/einstein_qualify.mjs ops/brainstorm_brief.mjs .github/workflows/test.yml && node --test tests/scan.test.mjs",
              "node --test tests/scan.test.mjs",
              "node ops/backlog_cli.mjs lint"
            ],
            "repeat": false
          },
          {
            "id": "nf-mv8rzeja9y3w",
            "title": "Aristotle row in Ops: open a teaching session in a new tab, with a read-only preview of the learner profile",
            "scope": {
              "tasks": [
                "NF-MV8RZEJA9Y3W"
              ],
              "pool": null,
              "paths": []
            },
            "acceptance": [
              "Every acceptance criterion of NF-MV8RZEJA9Y3W holds and its check commands pass; its suite-green criterion is discharged by the green `ci-ok` run on the unit's final pull request head, named in the pull request body with that head SHA (chain/briefs/BACKLOG-UNIT.md, step 5). No local full suite runs.",
              "NF-MV8RZEJA9Y3W is closed in the unit's pull request, or routed with the evidence where a unit's acceptance below says a routed end is possible.",
              "The unit's pull request is merged with its checks green.",
              "The pull request body has a \"CI attempts\" list: the first attempt's `ci-ok` run id, and each publication after the first with its cause (fix round, flaky retry, evidence or closure commit, main integration, provenance rejection). CI evidence goes in the body, never in a commit of its own.",
              "Standing decision 1 of program 2026-10-23-1 (batches/2026-10-23-1/PROGRAM.md): if a CI attempt fails only on tests/ops-backlog.test.mjs `view writes nothing` as BF-MVFC51PRDC2J records it, or only on tests/ops-load.test.mjs `final caller retains ownership when release cannot read the process table` as T-MVI5X8OOE3AN records it, and the unit's diff does not change that file, the agent reruns the failed jobs once (`gh run rerun <run> --failed`), lists the rerun under \"CI attempts\" as a flaky retry, and writes the run, the job and the path or assertion the failure printed in the pull request body for the stage-end session to add to that task. The rerun is not a CI fix round. Any other red follows the agent brief.",
              "The change is to the Ops shell layer or an Ops view: the operator's running Ops tabs read the installed copy, so it acts after the next `orbit update`. The pull request's first paragraph says so.",
              "Every changed zsh file passes `zsh -n <file>`; every changed sh or bash file passes `shellcheck -S warning <file>`.",
              "After NF-MV8RZEJAF8X2 in this lane; modelled on the EINSTEIN row as the task says."
            ],
            "checks": [
              "node --test tests/ops-aristotle.test.mjs",
              "node --test tests/ops-aristotle.test.mjs && zsh -n ops/ops_menu.zsh",
              "grep -q '^## ARISTOTLE' docs/OPS-MENU.md && grep -q 'ops-aristotle.test.mjs' docs/OPS-MENU.md && grep -q 'Ops' docs/ARISTOTLE.md",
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
          "id": "nf-mvk74ldr6tku",
          "tasks": [
            "NF-MVK74LDR6TKU"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [
              "NF-MVK74LDR6TKU"
            ],
            "routed": [],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 1,
            "pr": 703,
            "merge_sha": "2ad2d83a0d95a3ab567b67c17e753f69ee690a7e",
            "ci_attempts": 2,
            "usage": {
              "input": 51875,
              "cache_creation": 0,
              "cache_read": 253824,
              "output": 1143
            },
            "ts": "2026-10-25T09:13:23Z",
            "event": "unit-end",
            "session_id": "01a17255-4c0b-7493-a3ee-4ec69cdafe00",
            "run_id": "2026-10-23-1-aristotle-0-3"
          },
          "task_titles": {
            "NF-MVK74LDR6TKU": "Aristotle voice: optional Kokoro worker, deterministic listening rules and project pronunciation"
          },
          "task_depends": {
            "NF-MVK74LDR6TKU": [
              "RS-MVFZNDSK9SZE"
            ]
          }
        },
        {
          "unit": 2,
          "id": "nf-mvk74o9grdit",
          "tasks": [
            "NF-MVK74O9GRDIT"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [],
            "routed": [
              "NF-MVK74O9GRDIT"
            ],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 2,
            "pr": 709,
            "merge_sha": "4f68807d794c351aa0736c90fa9ec22c0ac86ffe",
            "ci_attempts": 2,
            "usage": {
              "input": 108262,
              "cache_creation": 0,
              "cache_read": 5232768,
              "output": 10231
            },
            "ts": "2026-10-25T10:36:49Z",
            "event": "unit-end",
            "session_id": "01a17294-0c2d-7de0-b40d-09286b930667",
            "run_id": "2026-10-23-1-aristotle-0-3"
          },
          "task_titles": {
            "NF-MVK74O9GRDIT": "Aristotle session: digest launch, shared sandbox profile, audio boundary and host exit"
          },
          "task_depends": {
            "NF-MVK74O9GRDIT": [
              "RS-MVFZNDSK9SZE",
              "NF-MVK74LDR6TKU"
            ]
          }
        },
        {
          "unit": 3,
          "id": "nf-mv8rzejaf8x2",
          "tasks": [
            "NF-MV8RZEJAF8X2"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [],
            "routed": [],
            "dropped": [
              "NF-MV8RZEJAF8X2"
            ],
            "found": [],
            "minted": [],
            "lesson": "none",
            "cost_usd": null,
            "unit": 3,
            "pr": 710,
            "merge_sha": "bbbef8c37fa7313d63e55904ec687aa7e00fd225",
            "ci_attempts": 1,
            "usage": {
              "input": 69360,
              "cache_creation": 0,
              "cache_read": 3933696,
              "output": 11040
            },
            "ts": "2026-10-25T10:54:23Z",
            "event": "unit-end",
            "session_id": "01a172a4-a2f6-78b1-8ebc-8be5d0fec290",
            "run_id": "2026-10-23-1-aristotle-0-3"
          },
          "task_titles": {
            "NF-MV8RZEJAF8X2": "Aristotle: orbit aristotle, a read-only teaching session that baselines the operator's understanding of the repo and teaches it from the record"
          },
          "task_depends": {
            "NF-MV8RZEJAF8X2": [
              "RS-MVFZNDSK9SZE",
              "NF-MVK74LDR6TKU",
              "NF-MVK74O9GRDIT"
            ]
          }
        },
        {
          "unit": 4,
          "id": "nf-mv8rzeja9y3w",
          "tasks": [
            "NF-MV8RZEJA9Y3W"
          ],
          "disposition": "accepted",
          "end": {
            "closed": [],
            "routed": [],
            "found": [],
            "minted": [],
            "dropped": [
              "NF-MV8RZEJA9Y3W"
            ],
            "lesson": "none",
            "cost_usd": null,
            "unit": 4,
            "pr": 711,
            "merge_sha": "08ff1196b585b57e04492fcf00f2f473de5d2488",
            "ci_attempts": 2,
            "usage": {
              "input": 107980,
              "cache_creation": 0,
              "cache_read": 9677952,
              "output": 16231
            },
            "ts": "2026-10-25T11:26:14Z",
            "event": "unit-end",
            "session_id": "01a172b3-227b-71d1-86f2-9b3628267db0",
            "run_id": "2026-10-23-1-aristotle-0-3"
          },
          "task_titles": {
            "NF-MV8RZEJA9Y3W": "Aristotle row in Ops: open a teaching session in a new tab, with a read-only preview of the learner profile"
          },
          "task_depends": {
            "NF-MV8RZEJA9Y3W": [
              "NF-MV8RZEJAF8X2",
              "NF-MVK74LDR6TKU",
              "NF-MVK74O9GRDIT"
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
      "startable": false,
      "state": "done",
      "waits_on": [],
      "engine": {
        "provider": "codex",
        "model": "gpt-6-astra",
        "reason": "operator: move the remaining Fable load onto Codex's frontier model at high effort (the operator, 2026-10-25), since Claude's 7d window is at 87% and Codex's at 10%"
      }
    }
  ],
  "budget": {
    "settled": 206.10027399999998,
    "outstanding": 0,
    "remaining": 993.899726,
    "cost_unknown": true,
    "uncovered_launches": 0,
    "invocations": [
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-ops-0-1:01a16657-a0e4-77d3-9734-03a95af3b3eb",
        "stage": "bf-ops",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-ops-0-1:01a16676-9ff4-72d1-87ec-3cb9c4c9417f",
        "stage": "bf-ops",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-ops-0-1:01a16690-9b0b-7fd3-9c3c-4bb529e911db",
        "stage": "bf-ops",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-ops-0-1:01a166c0-b0a7-77a0-a1fc-92dc4277c98a",
        "stage": "bf-ops",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-ops-0-1:01a166d5-cc56-7d60-938d-74f6f23f1577",
        "stage": "bf-ops",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-ops-0-1:01a166ee-d0e6-7953-9137-0e690a96c721",
        "stage": "bf-ops",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-ops-0-1:01a16709-829c-7603-a071-b1aab248f2b7",
        "stage": "bf-ops",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-ops-0-1:01a1671d-e9da-7730-ae6a-58c2b00f07da",
        "stage": "bf-ops",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-ops-0-1:01a16736-2714-7b00-a839-8f71c0b18e04",
        "stage": "bf-ops",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-ops-0-1:01a1674a-6f68-7673-aa3a-1da4c3b5d076",
        "stage": "bf-ops",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-bf-ops-0-1",
        "stage": "bf-ops",
        "settled": true,
        "cost_usd": 1.73182,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-seedling-chain-0-1:01a1676f-a26b-70b1-9cda-9b0e4f781ff7",
        "stage": "bf-seedling-chain",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-seedling-chain-0-1:01a1678c-520d-7ba0-ac63-424796ce3b25",
        "stage": "bf-seedling-chain",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-seedling-chain-0-1:01a167a5-410d-7722-855d-3435ad7b0fc0",
        "stage": "bf-seedling-chain",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-seedling-chain-0-1:01a167c9-8cb0-7e41-9ca1-f291e23ce3ad",
        "stage": "bf-seedling-chain",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-seedling-chain-0-1:01a167ea-011c-7813-be0a-782b3e761274",
        "stage": "bf-seedling-chain",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-bf-seedling-chain-0-1",
        "stage": "bf-seedling-chain",
        "settled": true,
        "cost_usd": 0.974023,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-seedling-chain-1-1:01a16805-a80d-78b0-a478-d72b7a1836f3",
        "stage": "bf-seedling-chain",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-seedling-chain-1-1:01a1682b-1bc0-73f0-b7aa-18dbd43bc5ca",
        "stage": "bf-seedling-chain",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-seedling-chain-1-1:01a1683b-a81f-7012-8462-8e8500ff15ff",
        "stage": "bf-seedling-chain",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-seedling-chain-1-1:01a1686a-b7bc-7dd0-8ef8-8603445543f8",
        "stage": "bf-seedling-chain",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-bf-seedling-chain-1-1:01a1687a-6818-7df1-94be-ca08b5108d79",
        "stage": "bf-seedling-chain",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-bf-seedling-chain-1-1",
        "stage": "bf-seedling-chain",
        "settled": true,
        "cost_usd": 0.96368,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-0-1:01a1689a-bb47-7b31-bce0-d5c0aadb812b",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-0-1:01a168a8-388e-7b42-9524-a89caa80eb59",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-0-1:01a168c3-352c-7f62-b0e3-c10208c1c069",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-0-1:01a168d8-69c5-77e2-997e-d16a5fa152e8",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-affected-fixtures-0-1",
        "stage": "affected-fixtures",
        "settled": true,
        "cost_usd": 0.817848,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-1-1:01a168ee-8ccd-7d91-b6df-29464d32c06e",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-1-1:01a16912-f3f8-7c51-a0bf-639a5d1aeafa",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-1-1:01a1692a-cc84-7af1-b5dd-9c375d0063a5",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-1-1:01a1693d-ff6d-7d91-9f13-e6648caba525",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-1-1:01a1694f-beae-70d0-abfd-522e2cf9fb1b",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-1-1:01a16963-63f2-7032-992b-2c50e074bf9c",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-1-1:01a16975-a69c-7162-8ba0-508d7060f703",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-1-1:01a16995-9286-7551-ad53-cf91479787f6",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-affected-fixtures-1-1",
        "stage": "affected-fixtures",
        "settled": true,
        "cost_usd": 1.215661,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-0-2:01a169ab-bf24-7b41-8e60-2598bb6d5d16",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-0-2:01a169bc-49c9-7e32-a295-dcfb2d00697d",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-affected-fixtures-0-2:01a169ce-66ff-7f20-9a54-32204ee50b72",
        "stage": "affected-fixtures",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-affected-fixtures-0-2",
        "stage": "affected-fixtures",
        "settled": true,
        "cost_usd": 0.586848,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-program-runtime-0-1:01a169e7-f17a-7c01-ad74-6b45b2c3ae25",
        "stage": "program-runtime",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-program-runtime-0-1:01a16a08-cdf4-7ac1-906c-1d5adb6098d4",
        "stage": "program-runtime",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-program-runtime-0-1:01a16a20-88c8-7591-b081-40cc38724bb0",
        "stage": "program-runtime",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-program-runtime-0-1:01a16a39-264e-7cd2-84a0-6d1571c25f6c",
        "stage": "program-runtime",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-program-runtime-0-1:01a16a4e-78db-7e82-99f3-ff9194b3beda",
        "stage": "program-runtime",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-program-runtime-0-1:01a16a6c-3f7f-77d1-a3db-33a6a6731a91",
        "stage": "program-runtime",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-program-runtime-0-1:01a16a81-0334-7c43-81c9-e48ae14552f4",
        "stage": "program-runtime",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-program-runtime-0-1:01a16aa3-fc97-7960-84ab-db415f3dd00a",
        "stage": "program-runtime",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-program-runtime-0-1",
        "stage": "program-runtime",
        "settled": true,
        "cost_usd": 1.262206,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-ops-docs-0-1:01a16add-f27e-7912-8a16-3b5b4aab3682",
        "stage": "ops-docs",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-ops-docs-0-1:01a16aef-fb3e-7450-be71-dd05ea52e1d2",
        "stage": "ops-docs",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-ops-docs-0-1:01a16b00-bc1c-7f92-a339-cfb8452a6ac6",
        "stage": "ops-docs",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-ops-docs-0-1:01a16b13-1cac-7c42-8314-850f7be9d709",
        "stage": "ops-docs",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-ops-docs-0-1:01a16b2a-276a-79a0-ac53-715b88e7c331",
        "stage": "ops-docs",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-ops-docs-0-1:01a16b40-f83b-7a10-b7e2-8b86b8bb03d6",
        "stage": "ops-docs",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-ops-docs-0-1",
        "stage": "ops-docs",
        "settled": true,
        "cost_usd": 0.946396,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-briefs-tooling-0-1:01a16b60-a59c-7cd3-8024-089fbba87e4f",
        "stage": "briefs-tooling",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-briefs-tooling-0-1:01a16b7f-b544-7062-9e29-d28bf50d2e16",
        "stage": "briefs-tooling",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-briefs-tooling-0-1:01a16b9a-7316-7bc3-8c32-b5ea04745c15",
        "stage": "briefs-tooling",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-briefs-tooling-0-1:01a16bad-4e88-7393-83bc-67798992bbc5",
        "stage": "briefs-tooling",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-briefs-tooling-0-1:01a16bbf-5953-7470-9951-2eb67bfd6fb2",
        "stage": "briefs-tooling",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-briefs-tooling-0-1:01a16bd6-d50c-7331-a867-ddac3e4221ee",
        "stage": "briefs-tooling",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-briefs-tooling-0-1:01a16bec-e60f-7ee1-a5d5-85f65db02f10",
        "stage": "briefs-tooling",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-briefs-tooling-0-1",
        "stage": "briefs-tooling",
        "settled": true,
        "cost_usd": 1.198714,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-briefs-tooling-2-0-1:01a16c1a-5bf0-7910-a8ad-ac4c4a0c9f20",
        "stage": "briefs-tooling-2",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-briefs-tooling-2-0-1",
        "stage": "briefs-tooling-2",
        "settled": true,
        "cost_usd": 0.436053,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-design-map-0-1:01a16c3d-89ff-7e71-a52e-04d0a05d2fcc",
        "stage": "design-map",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-design-map-0-1:01a16c6b-4ac5-7e41-aaed-300733e356a6",
        "stage": "design-map",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-design-map-0-1:01a16c7a-379a-7cb2-b656-514fa3dcf3c3",
        "stage": "design-map",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-design-map-0-1:01a16c96-47f6-7b22-bd0f-61fdc41fb67a",
        "stage": "design-map",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-design-map-0-1:01a16cbc-39fb-7152-9b90-112d8cb836f5",
        "stage": "design-map",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-design-map-0-1:01a16cd8-74fd-70e0-83c4-a65549f3471b",
        "stage": "design-map",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-design-map-0-1:01a16cf5-e54c-77d0-9ca1-10359fd0cdf1",
        "stage": "design-map",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-design-map-0-1:01a16d1c-1509-7d92-a14c-98f2dde6a972",
        "stage": "design-map",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-design-map-0-1:01a16d35-c395-7591-80e9-fe8beba7cf26",
        "stage": "design-map",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-design-map-0-1:01a16d54-780c-76e3-a873-ed2dbca2bd5a",
        "stage": "design-map",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-design-map-0-1",
        "stage": "design-map",
        "settled": true,
        "cost_usd": 1.888669,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-ops-features-0-1:b9dc7f88-da18-48f8-ba3c-85fad3e6dee6",
        "stage": "ops-features",
        "settled": true,
        "cost_usd": 8.876572,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-ops-features-0-1:ef1ff7df-6201-4231-8473-22658f9494b7",
        "stage": "ops-features",
        "settled": true,
        "cost_usd": 6.257511,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-ops-features-0-1:3cef6b4d-61f6-4ec6-afdc-f5ac7cae53ee",
        "stage": "ops-features",
        "settled": true,
        "cost_usd": 26.114768,
        "cost_unknown": false
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-ops-features-0-1",
        "stage": "ops-features",
        "settled": true,
        "cost_usd": 1.033523,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-project-map-0-1:e57dbb5f-1f37-401a-a403-e8946afe7a7c",
        "stage": "project-map",
        "settled": true,
        "cost_usd": 18.236617,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-project-map-0-1:e951acbc-10ea-46d1-a79e-c6b150b344a5",
        "stage": "project-map",
        "settled": true,
        "cost_usd": 31.530815,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-project-map-0-1:6986f14a-dbeb-4764-b0e2-3f3edc946bea",
        "stage": "project-map",
        "settled": true,
        "cost_usd": 18.251781,
        "cost_unknown": false
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-project-map-0-1",
        "stage": "project-map",
        "settled": true,
        "cost_usd": 1.443177,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-project-map-2-0-1:01a171b7-2eb2-7542-b08a-a1abc255620b",
        "stage": "project-map-2",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-project-map-2-0-1",
        "stage": "project-map-2",
        "settled": true,
        "cost_usd": 0.463958,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-aristotle-0-1:01a171d5-9144-7eb0-b152-7eea9d127254",
        "stage": "aristotle",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-aristotle-0-1",
        "stage": "aristotle",
        "settled": true,
        "cost_usd": 0.490486,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-aristotle-0-2:01a171ff-0f3b-7432-94d5-2482a0eb95a8",
        "stage": "aristotle",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-aristotle-0-2",
        "stage": "aristotle",
        "settled": true,
        "cost_usd": 0.447618,
        "cost_unknown": false
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-aristotle-0-3:01a17221-e55e-7eb0-85f0-68b93d587578",
        "stage": "aristotle",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-aristotle-0-3:01a17255-4c0b-7493-a3ee-4ec69cdafe00",
        "stage": "aristotle",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-aristotle-0-3:01a1725c-bec4-7b42-86c0-2a0e335c86f1",
        "stage": "aristotle",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-aristotle-0-3:01a17294-0c2d-7de0-b40d-09286b930667",
        "stage": "aristotle",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-aristotle-0-3:01a172a4-a2f6-78b1-8ebc-8be5d0fec290",
        "stage": "aristotle",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "agent",
        "id": "2026-10-23-1-aristotle-0-3:01a172b3-227b-71d1-86f2-9b3628267db0",
        "stage": "aristotle",
        "settled": true,
        "provider": "codex",
        "metering": "tokens",
        "cost_usd": 0,
        "cost_unknown": false,
        "token_only": true
      },
      {
        "kind": "supervisor",
        "id": "2026-10-23-1-aristotle-0-3",
        "stage": "aristotle",
        "settled": true,
        "cost_usd": 1.809963,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 1,
        "stage": null,
        "settled": true,
        "cost_usd": 1.701222,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 2,
        "stage": null,
        "settled": true,
        "cost_usd": 0.8632440000000001,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 3,
        "stage": null,
        "settled": true,
        "cost_usd": 0.1196170000000003,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 4,
        "stage": null,
        "settled": true,
        "cost_usd": 0.18415800000000004,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 5,
        "stage": null,
        "settled": true,
        "cost_usd": 3.0017090000000004,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 6,
        "stage": null,
        "settled": true,
        "cost_usd": 0.19417600000000057,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 7,
        "stage": null,
        "settled": true,
        "cost_usd": 1.8418929999999998,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 8,
        "stage": null,
        "settled": true,
        "cost_usd": 2.9111849999999997,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 9,
        "stage": null,
        "settled": true,
        "cost_usd": 0.21430300000000102,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 10,
        "stage": null,
        "settled": true,
        "cost_usd": 0.19660099999999936,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 11,
        "stage": null,
        "settled": true,
        "cost_usd": 0.3992149999999999,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 12,
        "stage": null,
        "settled": true,
        "cost_usd": 2.1110299999999995,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 13,
        "stage": null,
        "settled": true,
        "cost_usd": 2.529959999999999,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 14,
        "stage": null,
        "settled": true,
        "cost_usd": 1.261846000000002,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 15,
        "stage": null,
        "settled": true,
        "cost_usd": 2.4000340000000016,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 16,
        "stage": null,
        "settled": true,
        "cost_usd": 3.6237090000000016,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 17,
        "stage": null,
        "settled": true,
        "cost_usd": 3.430959999999999,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 18,
        "stage": null,
        "settled": true,
        "cost_usd": 4.197679000000004,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 19,
        "stage": null,
        "settled": true,
        "cost_usd": 4.237464000000003,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 20,
        "stage": null,
        "settled": true,
        "cost_usd": 1.8318049999999957,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 21,
        "stage": null,
        "settled": true,
        "cost_usd": 3.8160719999999984,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 22,
        "stage": null,
        "settled": true,
        "cost_usd": 1.5104390000000052,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 23,
        "stage": null,
        "settled": true,
        "cost_usd": 4.1225100000000054,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 24,
        "stage": null,
        "settled": true,
        "cost_usd": 6.046458999999999,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 25,
        "stage": null,
        "settled": true,
        "cost_usd": 0.25793900000000036,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 26,
        "stage": null,
        "settled": true,
        "cost_usd": 8.687625000000004,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 27,
        "stage": null,
        "settled": true,
        "cost_usd": 3.0291059999999987,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 28,
        "stage": null,
        "settled": true,
        "cost_usd": 1.4119460000000004,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 29,
        "stage": null,
        "settled": true,
        "cost_usd": 0.642182,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 30,
        "stage": null,
        "settled": true,
        "cost_usd": 1.138885,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 31,
        "stage": null,
        "settled": true,
        "cost_usd": 1.2065940000000002,
        "cost_unknown": false
      },
      {
        "kind": "boundary",
        "id": 32,
        "stage": null,
        "settled": true,
        "cost_usd": 10,
        "cost_unknown": true
      }
    ]
  },
  "forecast": {
    "cost_per_accepted_unit": 8.847743390243904,
    "overhead_usd": 1.0589293902439028,
    "interval": {
      "low": 5.565456,
      "high": 18.251781
    },
    "forecast_usd": 0,
    "open_units": 0,
    "samples": 10,
    "unknown": 0,
    "breach": false
  },
  "limit": 2,
  "holds": [],
  "next_wake": null,
  "metrics": {
    "program": {
      "accepted_units": 82,
      "interventions_recorded": 1,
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
      "cost_per_accepted_unit": 2.513417975609756,
      "window": {
        "start": "2026-10-23T01:17:54.395Z",
        "end": "2026-10-25T11:31:16.427Z",
        "hours": 58.222786666666664
      },
      "accepted_units_per_hour": 1.4083832927726578,
      "boundary_usd_per_accepted_unit": null,
      "boundary_coverage": {
        "launched": 32,
        "ended": 31,
        "cost_unknown": 0
      },
      "cycle_time": [
        {
          "stage": "bf-ops",
          "lane": 0,
          "unit": 1,
          "seconds": 1908
        },
        {
          "stage": "bf-ops",
          "lane": 0,
          "unit": 2,
          "seconds": 1396
        },
        {
          "stage": "bf-ops",
          "lane": 0,
          "unit": 3,
          "seconds": 2506
        },
        {
          "stage": "bf-ops",
          "lane": 0,
          "unit": 4,
          "seconds": 1281
        },
        {
          "stage": "bf-ops",
          "lane": 0,
          "unit": 5,
          "seconds": 1505
        },
        {
          "stage": "bf-ops",
          "lane": 0,
          "unit": 6,
          "seconds": 1634
        },
        {
          "stage": "bf-ops",
          "lane": 0,
          "unit": 7,
          "seconds": 1241
        },
        {
          "stage": "bf-ops",
          "lane": 0,
          "unit": 8,
          "seconds": 1474
        },
        {
          "stage": "bf-ops",
          "lane": 0,
          "unit": 9,
          "seconds": 1227
        },
        {
          "stage": "bf-ops",
          "lane": 0,
          "unit": 10,
          "seconds": 1404
        },
        {
          "stage": "bf-seedling-chain",
          "lane": 0,
          "unit": 1,
          "seconds": 1764
        },
        {
          "stage": "bf-seedling-chain",
          "lane": 0,
          "unit": 2,
          "seconds": 1519
        },
        {
          "stage": "bf-seedling-chain",
          "lane": 0,
          "unit": 3,
          "seconds": 1782
        },
        {
          "stage": "bf-seedling-chain",
          "lane": 0,
          "unit": 4,
          "seconds": 1982
        },
        {
          "stage": "bf-seedling-chain",
          "lane": 0,
          "unit": 5,
          "seconds": 1577
        },
        {
          "stage": "bf-seedling-chain",
          "lane": 1,
          "unit": 1,
          "seconds": 2351
        },
        {
          "stage": "bf-seedling-chain",
          "lane": 1,
          "unit": 2,
          "seconds": 957
        },
        {
          "stage": "bf-seedling-chain",
          "lane": 1,
          "unit": 3,
          "seconds": 2954
        },
        {
          "stage": "bf-seedling-chain",
          "lane": 1,
          "unit": 4,
          "seconds": 932
        },
        {
          "stage": "bf-seedling-chain",
          "lane": 1,
          "unit": 5,
          "seconds": 1148
        },
        {
          "stage": "affected-fixtures",
          "lane": 0,
          "unit": 1,
          "seconds": 787
        },
        {
          "stage": "affected-fixtures",
          "lane": 0,
          "unit": 2,
          "seconds": 1652
        },
        {
          "stage": "affected-fixtures",
          "lane": 0,
          "unit": 3,
          "seconds": 1264
        },
        {
          "stage": "affected-fixtures",
          "lane": 0,
          "unit": 4,
          "seconds": 1155
        },
        {
          "stage": "affected-fixtures",
          "lane": 0,
          "unit": 5,
          "seconds": 981
        },
        {
          "stage": "affected-fixtures",
          "lane": 0,
          "unit": 6,
          "seconds": 1067
        },
        {
          "stage": "affected-fixtures",
          "lane": 0,
          "unit": 7,
          "seconds": 734
        },
        {
          "stage": "affected-fixtures",
          "lane": 1,
          "unit": 1,
          "seconds": 2255
        },
        {
          "stage": "affected-fixtures",
          "lane": 1,
          "unit": 2,
          "seconds": 1462
        },
        {
          "stage": "affected-fixtures",
          "lane": 1,
          "unit": 3,
          "seconds": 1148
        },
        {
          "stage": "affected-fixtures",
          "lane": 1,
          "unit": 4,
          "seconds": 1055
        },
        {
          "stage": "affected-fixtures",
          "lane": 1,
          "unit": 5,
          "seconds": 1178
        },
        {
          "stage": "affected-fixtures",
          "lane": 1,
          "unit": 6,
          "seconds": 1087
        },
        {
          "stage": "affected-fixtures",
          "lane": 1,
          "unit": 7,
          "seconds": 1990
        },
        {
          "stage": "affected-fixtures",
          "lane": 1,
          "unit": 8,
          "seconds": 1289
        },
        {
          "stage": "program-runtime",
          "lane": 0,
          "unit": 1,
          "seconds": 2011
        },
        {
          "stage": "program-runtime",
          "lane": 0,
          "unit": 2,
          "seconds": 1456
        },
        {
          "stage": "program-runtime",
          "lane": 0,
          "unit": 3,
          "seconds": 1495
        },
        {
          "stage": "program-runtime",
          "lane": 0,
          "unit": 4,
          "seconds": 1302
        },
        {
          "stage": "program-runtime",
          "lane": 0,
          "unit": 5,
          "seconds": 1825
        },
        {
          "stage": "program-runtime",
          "lane": 0,
          "unit": 6,
          "seconds": 1265
        },
        {
          "stage": "program-runtime",
          "lane": 0,
          "unit": 7,
          "seconds": 2176
        },
        {
          "stage": "program-runtime",
          "lane": 0,
          "unit": 8,
          "seconds": 2835
        },
        {
          "stage": "ops-docs",
          "lane": 0,
          "unit": 1,
          "seconds": 1089
        },
        {
          "stage": "ops-docs",
          "lane": 0,
          "unit": 2,
          "seconds": 1012
        },
        {
          "stage": "ops-docs",
          "lane": 0,
          "unit": 3,
          "seconds": 1111
        },
        {
          "stage": "ops-docs",
          "lane": 0,
          "unit": 4,
          "seconds": 1418
        },
        {
          "stage": "ops-docs",
          "lane": 0,
          "unit": 5,
          "seconds": 1421
        },
        {
          "stage": "ops-docs",
          "lane": 0,
          "unit": 6,
          "seconds": 1219
        },
        {
          "stage": "briefs-tooling",
          "lane": 0,
          "unit": 1,
          "seconds": 1945
        },
        {
          "stage": "briefs-tooling",
          "lane": 0,
          "unit": 2,
          "seconds": 1667
        },
        {
          "stage": "briefs-tooling",
          "lane": 0,
          "unit": 3,
          "seconds": 1140
        },
        {
          "stage": "briefs-tooling",
          "lane": 0,
          "unit": 4,
          "seconds": 1080
        },
        {
          "stage": "briefs-tooling",
          "lane": 0,
          "unit": 5,
          "seconds": 1437
        },
        {
          "stage": "briefs-tooling",
          "lane": 0,
          "unit": 6,
          "seconds": 1190
        },
        {
          "stage": "briefs-tooling",
          "lane": 0,
          "unit": 7,
          "seconds": 973
        },
        {
          "stage": "briefs-tooling-2",
          "lane": 0,
          "unit": 1,
          "seconds": 1349
        },
        {
          "stage": "design-map",
          "lane": 0,
          "unit": 1,
          "seconds": 2892
        },
        {
          "stage": "design-map",
          "lane": 0,
          "unit": 2,
          "seconds": 871
        },
        {
          "stage": "design-map",
          "lane": 0,
          "unit": 3,
          "seconds": 1741
        },
        {
          "stage": "design-map",
          "lane": 0,
          "unit": 4,
          "seconds": 2399
        },
        {
          "stage": "design-map",
          "lane": 0,
          "unit": 5,
          "seconds": 1749
        },
        {
          "stage": "design-map",
          "lane": 0,
          "unit": 6,
          "seconds": 1835
        },
        {
          "stage": "design-map",
          "lane": 0,
          "unit": 7,
          "seconds": 2401
        },
        {
          "stage": "design-map",
          "lane": 0,
          "unit": 8,
          "seconds": 1592
        },
        {
          "stage": "design-map",
          "lane": 0,
          "unit": 9,
          "seconds": 1888
        },
        {
          "stage": "design-map",
          "lane": 0,
          "unit": 10,
          "seconds": 2292
        },
        {
          "stage": "ops-features",
          "lane": 0,
          "unit": 1,
          "seconds": 2463
        },
        {
          "stage": "ops-features",
          "lane": 0,
          "unit": 2,
          "seconds": 0
        },
        {
          "stage": "ops-features",
          "lane": 0,
          "unit": 3,
          "seconds": 1715
        },
        {
          "stage": "ops-features",
          "lane": 0,
          "unit": 4,
          "seconds": 2136
        },
        {
          "stage": "ops-features",
          "lane": 0,
          "unit": 5,
          "seconds": 2092
        },
        {
          "stage": "ops-features",
          "lane": 0,
          "unit": 6,
          "seconds": 2242
        },
        {
          "stage": "ops-features",
          "lane": 0,
          "unit": 7,
          "seconds": 1557
        },
        {
          "stage": "project-map",
          "lane": 0,
          "unit": 1,
          "seconds": 130
        },
        {
          "stage": "project-map",
          "lane": 0,
          "unit": 2,
          "seconds": 3592
        },
        {
          "stage": "project-map",
          "lane": 0,
          "unit": 3,
          "seconds": 5018
        },
        {
          "stage": "project-map",
          "lane": 0,
          "unit": 4,
          "seconds": 1700
        },
        {
          "stage": "project-map",
          "lane": 0,
          "unit": 5,
          "seconds": 7539
        },
        {
          "stage": "project-map-2",
          "lane": 0,
          "unit": 1,
          "seconds": 1140
        },
        {
          "stage": "aristotle",
          "lane": 0,
          "unit": 1,
          "seconds": 3353
        },
        {
          "stage": "aristotle",
          "lane": 0,
          "unit": 2,
          "seconds": 4505
        },
        {
          "stage": "aristotle",
          "lane": 0,
          "unit": 3,
          "seconds": 787
        },
        {
          "stage": "aristotle",
          "lane": 0,
          "unit": 4,
          "seconds": 1297
        }
      ],
      "first_pass_share": 1,
      "retries": 2431,
      "skipped_units": 2,
      "surface_mismatches": 8,
      "conflicts": 0,
      "escalations": {
        "product": {
          "total": 3,
          "done": 0,
          "wont_fix": 0,
          "open": 3
        },
        "ops": {
          "total": 3,
          "done": 0,
          "wont_fix": 0,
          "open": 3
        }
      },
      "plan_churn": {
        "attempted": 3,
        "landed": 2,
        "failed": 1
      },
      "cache_rate": 0.9849492768044262,
      "usage_coverage": {
        "covered_runs": 17,
        "runs": 17,
        "covered_launches": 78,
        "launches": 82
      }
    },
    "stages": {
      "bf-ops": {
        "accepted_units": 10,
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
        "cost_per_accepted_unit": 0.173182,
        "window": {
          "start": "2026-10-23T01:18:30.425Z",
          "end": "2026-10-23T06:14:51.599Z",
          "hours": 4.939215
        },
        "accepted_units_per_hour": 2.0246132229514204,
        "boundary_usd_per_accepted_unit": 0.5869950000000002,
        "boundary_coverage": {
          "launched": 5,
          "ended": 5,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "bf-ops",
            "lane": 0,
            "unit": 1,
            "seconds": 1908
          },
          {
            "stage": "bf-ops",
            "lane": 0,
            "unit": 2,
            "seconds": 1396
          },
          {
            "stage": "bf-ops",
            "lane": 0,
            "unit": 3,
            "seconds": 2506
          },
          {
            "stage": "bf-ops",
            "lane": 0,
            "unit": 4,
            "seconds": 1281
          },
          {
            "stage": "bf-ops",
            "lane": 0,
            "unit": 5,
            "seconds": 1505
          },
          {
            "stage": "bf-ops",
            "lane": 0,
            "unit": 6,
            "seconds": 1634
          },
          {
            "stage": "bf-ops",
            "lane": 0,
            "unit": 7,
            "seconds": 1241
          },
          {
            "stage": "bf-ops",
            "lane": 0,
            "unit": 8,
            "seconds": 1474
          },
          {
            "stage": "bf-ops",
            "lane": 0,
            "unit": 9,
            "seconds": 1227
          },
          {
            "stage": "bf-ops",
            "lane": 0,
            "unit": 10,
            "seconds": 1404
          }
        ],
        "first_pass_share": 1,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 1,
        "conflicts": 0,
        "escalations": {
          "product": {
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
        "cache_rate": 0.9844205269611084,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 10,
          "launches": 10
        }
      },
      "bf-seedling-chain": {
        "accepted_units": 10,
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
        "cost_per_accepted_unit": 0.1937703,
        "window": {
          "start": "2026-10-23T06:24:35.952Z",
          "end": "2026-10-23T11:41:40.110Z",
          "hours": 5.284488333333333
        },
        "accepted_units_per_hour": 1.8923307932997615,
        "boundary_usd_per_accepted_unit": 0.4947254,
        "boundary_coverage": {
          "launched": 3,
          "ended": 3,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "bf-seedling-chain",
            "lane": 0,
            "unit": 1,
            "seconds": 1764
          },
          {
            "stage": "bf-seedling-chain",
            "lane": 0,
            "unit": 2,
            "seconds": 1519
          },
          {
            "stage": "bf-seedling-chain",
            "lane": 0,
            "unit": 3,
            "seconds": 1782
          },
          {
            "stage": "bf-seedling-chain",
            "lane": 0,
            "unit": 4,
            "seconds": 1982
          },
          {
            "stage": "bf-seedling-chain",
            "lane": 0,
            "unit": 5,
            "seconds": 1577
          },
          {
            "stage": "bf-seedling-chain",
            "lane": 1,
            "unit": 1,
            "seconds": 2351
          },
          {
            "stage": "bf-seedling-chain",
            "lane": 1,
            "unit": 2,
            "seconds": 957
          },
          {
            "stage": "bf-seedling-chain",
            "lane": 1,
            "unit": 3,
            "seconds": 2954
          },
          {
            "stage": "bf-seedling-chain",
            "lane": 1,
            "unit": 4,
            "seconds": 932
          },
          {
            "stage": "bf-seedling-chain",
            "lane": 1,
            "unit": 5,
            "seconds": 1148
          }
        ],
        "first_pass_share": 1,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 4,
        "conflicts": 0,
        "escalations": {},
        "plan_churn": {
          "attempted": 0,
          "landed": 0,
          "failed": 0
        },
        "cache_rate": 0.9850876469070348,
        "usage_coverage": {
          "covered_runs": 2,
          "runs": 2,
          "covered_launches": 10,
          "launches": 10
        }
      },
      "affected-fixtures": {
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
        "cost_per_accepted_unit": 0.17469046666666668,
        "window": {
          "start": "2026-10-23T11:51:25.228Z",
          "end": "2026-10-23T17:44:58.035Z",
          "hours": 5.892446388888889
        },
        "accepted_units_per_hour": 2.545631985432197,
        "boundary_usd_per_accepted_unit": 0.4475303333333334,
        "boundary_coverage": {
          "launched": 6,
          "ended": 6,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "affected-fixtures",
            "lane": 0,
            "unit": 1,
            "seconds": 787
          },
          {
            "stage": "affected-fixtures",
            "lane": 0,
            "unit": 2,
            "seconds": 1652
          },
          {
            "stage": "affected-fixtures",
            "lane": 0,
            "unit": 3,
            "seconds": 1264
          },
          {
            "stage": "affected-fixtures",
            "lane": 0,
            "unit": 4,
            "seconds": 1155
          },
          {
            "stage": "affected-fixtures",
            "lane": 0,
            "unit": 5,
            "seconds": 981
          },
          {
            "stage": "affected-fixtures",
            "lane": 0,
            "unit": 6,
            "seconds": 1067
          },
          {
            "stage": "affected-fixtures",
            "lane": 0,
            "unit": 7,
            "seconds": 734
          },
          {
            "stage": "affected-fixtures",
            "lane": 1,
            "unit": 1,
            "seconds": 2255
          },
          {
            "stage": "affected-fixtures",
            "lane": 1,
            "unit": 2,
            "seconds": 1462
          },
          {
            "stage": "affected-fixtures",
            "lane": 1,
            "unit": 3,
            "seconds": 1148
          },
          {
            "stage": "affected-fixtures",
            "lane": 1,
            "unit": 4,
            "seconds": 1055
          },
          {
            "stage": "affected-fixtures",
            "lane": 1,
            "unit": 5,
            "seconds": 1178
          },
          {
            "stage": "affected-fixtures",
            "lane": 1,
            "unit": 6,
            "seconds": 1087
          },
          {
            "stage": "affected-fixtures",
            "lane": 1,
            "unit": 7,
            "seconds": 1990
          },
          {
            "stage": "affected-fixtures",
            "lane": 1,
            "unit": 8,
            "seconds": 1289
          }
        ],
        "first_pass_share": 1,
        "retries": 1,
        "skipped_units": 0,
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
        "cache_rate": 0.9819173696765492,
        "usage_coverage": {
          "covered_runs": 3,
          "runs": 3,
          "covered_launches": 15,
          "launches": 15
        }
      },
      "program-runtime": {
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
        "cost_per_accepted_unit": 0.15777575,
        "window": {
          "start": "2026-10-23T17:55:31.820Z",
          "end": "2026-10-23T22:13:05.275Z",
          "hours": 4.2926263888888885
        },
        "accepted_units_per_hour": 1.863660909485937,
        "boundary_usd_per_accepted_unit": 0.7529678750000004,
        "boundary_coverage": {
          "launched": 2,
          "ended": 2,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "program-runtime",
            "lane": 0,
            "unit": 1,
            "seconds": 2011
          },
          {
            "stage": "program-runtime",
            "lane": 0,
            "unit": 2,
            "seconds": 1456
          },
          {
            "stage": "program-runtime",
            "lane": 0,
            "unit": 3,
            "seconds": 1495
          },
          {
            "stage": "program-runtime",
            "lane": 0,
            "unit": 4,
            "seconds": 1302
          },
          {
            "stage": "program-runtime",
            "lane": 0,
            "unit": 5,
            "seconds": 1825
          },
          {
            "stage": "program-runtime",
            "lane": 0,
            "unit": 6,
            "seconds": 1265
          },
          {
            "stage": "program-runtime",
            "lane": 0,
            "unit": 7,
            "seconds": 2176
          },
          {
            "stage": "program-runtime",
            "lane": 0,
            "unit": 8,
            "seconds": 2835
          }
        ],
        "first_pass_share": 1,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 1,
        "conflicts": 0,
        "escalations": {},
        "plan_churn": {
          "attempted": 0,
          "landed": 0,
          "failed": 0
        },
        "cache_rate": 0.9824665492755488,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 8,
          "launches": 8
        }
      },
      "ops-docs": {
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
        "cost_per_accepted_unit": 0.15773266666666666,
        "window": {
          "start": "2026-10-23T22:24:15.449Z",
          "end": "2026-10-24T00:36:10.838Z",
          "hours": 2.198719166666667
        },
        "accepted_units_per_hour": 2.7288614621467118,
        "boundary_usd_per_accepted_unit": 0.5718266666666665,
        "boundary_coverage": {
          "launched": 1,
          "ended": 1,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "ops-docs",
            "lane": 0,
            "unit": 1,
            "seconds": 1089
          },
          {
            "stage": "ops-docs",
            "lane": 0,
            "unit": 2,
            "seconds": 1012
          },
          {
            "stage": "ops-docs",
            "lane": 0,
            "unit": 3,
            "seconds": 1111
          },
          {
            "stage": "ops-docs",
            "lane": 0,
            "unit": 4,
            "seconds": 1418
          },
          {
            "stage": "ops-docs",
            "lane": 0,
            "unit": 5,
            "seconds": 1421
          },
          {
            "stage": "ops-docs",
            "lane": 0,
            "unit": 6,
            "seconds": 1219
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
        "cache_rate": 0.9829203076984989,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 6,
          "launches": 6
        }
      },
      "briefs-tooling": {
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
        "cost_per_accepted_unit": 0.17124485714285714,
        "window": {
          "start": "2026-10-24T00:46:50.668Z",
          "end": "2026-10-24T03:58:10.449Z",
          "hours": 3.1888280555555557
        },
        "accepted_units_per_hour": 2.1951638276026344,
        "boundary_usd_per_accepted_unit": 1.2050204285714297,
        "boundary_coverage": {
          "launched": 2,
          "ended": 2,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "briefs-tooling",
            "lane": 0,
            "unit": 1,
            "seconds": 1945
          },
          {
            "stage": "briefs-tooling",
            "lane": 0,
            "unit": 2,
            "seconds": 1667
          },
          {
            "stage": "briefs-tooling",
            "lane": 0,
            "unit": 3,
            "seconds": 1140
          },
          {
            "stage": "briefs-tooling",
            "lane": 0,
            "unit": 4,
            "seconds": 1080
          },
          {
            "stage": "briefs-tooling",
            "lane": 0,
            "unit": 5,
            "seconds": 1437
          },
          {
            "stage": "briefs-tooling",
            "lane": 0,
            "unit": 6,
            "seconds": 1190
          },
          {
            "stage": "briefs-tooling",
            "lane": 0,
            "unit": 7,
            "seconds": 973
          }
        ],
        "first_pass_share": 1,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {
          "product": {
            "total": 1,
            "done": 0,
            "wont_fix": 0,
            "open": 1
          }
        },
        "plan_churn": {
          "attempted": 1,
          "landed": 1,
          "failed": 0
        },
        "cache_rate": 0.9832066741963498,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 7,
          "launches": 7
        }
      },
      "briefs-tooling-2": {
        "accepted_units": 1,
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
        "cost_per_accepted_unit": 0.436053,
        "window": {
          "start": "2026-10-24T04:09:45.870Z",
          "end": "2026-10-24T04:37:40.217Z",
          "hours": 0.4650963888888889
        },
        "accepted_units_per_hour": 2.150091946293092,
        "boundary_usd_per_accepted_unit": 1.8318049999999957,
        "boundary_coverage": {
          "launched": 1,
          "ended": 1,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "briefs-tooling-2",
            "lane": 0,
            "unit": 1,
            "seconds": 1349
          }
        ],
        "first_pass_share": 1,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {
          "product": {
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
        "cache_rate": 0.9806611623774381,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 1,
          "launches": 1
        }
      },
      "design-map": {
        "accepted_units": 10,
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
        "cost_per_accepted_unit": 0.1888669,
        "window": {
          "start": "2026-10-24T04:48:02.610Z",
          "end": "2026-10-24T10:36:28.826Z",
          "hours": 5.807282222222222
        },
        "accepted_units_per_hour": 1.7219758946334431,
        "boundary_usd_per_accepted_unit": 0.5326511000000004,
        "boundary_coverage": {
          "launched": 2,
          "ended": 2,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "design-map",
            "lane": 0,
            "unit": 1,
            "seconds": 2892
          },
          {
            "stage": "design-map",
            "lane": 0,
            "unit": 2,
            "seconds": 871
          },
          {
            "stage": "design-map",
            "lane": 0,
            "unit": 3,
            "seconds": 1741
          },
          {
            "stage": "design-map",
            "lane": 0,
            "unit": 4,
            "seconds": 2399
          },
          {
            "stage": "design-map",
            "lane": 0,
            "unit": 5,
            "seconds": 1749
          },
          {
            "stage": "design-map",
            "lane": 0,
            "unit": 6,
            "seconds": 1835
          },
          {
            "stage": "design-map",
            "lane": 0,
            "unit": 7,
            "seconds": 2401
          },
          {
            "stage": "design-map",
            "lane": 0,
            "unit": 8,
            "seconds": 1592
          },
          {
            "stage": "design-map",
            "lane": 0,
            "unit": 9,
            "seconds": 1888
          },
          {
            "stage": "design-map",
            "lane": 0,
            "unit": 10,
            "seconds": 2292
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
        "cache_rate": 0.9864517471944965,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 10,
          "launches": 10
        }
      },
      "ops-features": {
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
        "cost_per_accepted_unit": 7.047062333333334,
        "window": {
          "start": "2026-10-24T10:48:55.600Z",
          "end": "2026-10-24T14:29:57.679Z",
          "hours": 3.6839108333333335
        },
        "accepted_units_per_hour": 1.6287039158792525,
        "boundary_usd_per_accepted_unit": 1.6948281666666674,
        "boundary_coverage": {
          "launched": 2,
          "ended": 2,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "ops-features",
            "lane": 0,
            "unit": 1,
            "seconds": 2463
          },
          {
            "stage": "ops-features",
            "lane": 0,
            "unit": 2,
            "seconds": 0
          },
          {
            "stage": "ops-features",
            "lane": 0,
            "unit": 3,
            "seconds": 1715
          },
          {
            "stage": "ops-features",
            "lane": 0,
            "unit": 4,
            "seconds": 2136
          },
          {
            "stage": "ops-features",
            "lane": 0,
            "unit": 5,
            "seconds": 2092
          },
          {
            "stage": "ops-features",
            "lane": 0,
            "unit": 6,
            "seconds": 2242
          },
          {
            "stage": "ops-features",
            "lane": 0,
            "unit": 7,
            "seconds": 1557
          }
        ],
        "first_pass_share": 1,
        "retries": 0,
        "skipped_units": 1,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {},
        "plan_churn": {
          "attempted": 0,
          "landed": 0,
          "failed": 0
        },
        "cache_rate": 0.9924669532641617,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 3,
          "launches": 3
        }
      },
      "project-map": {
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
        "cost_per_accepted_unit": 17.365597500000003,
        "window": {
          "start": "2026-10-24T14:42:12.508Z",
          "end": "2026-10-25T06:06:27.787Z",
          "hours": 15.404244166666667
        },
        "accepted_units_per_hour": 0.25966869628408146,
        "boundary_usd_per_accepted_unit": 2.993667500000001,
        "boundary_coverage": {
          "launched": 3,
          "ended": 3,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "project-map",
            "lane": 0,
            "unit": 1,
            "seconds": 130
          },
          {
            "stage": "project-map",
            "lane": 0,
            "unit": 2,
            "seconds": 3592
          },
          {
            "stage": "project-map",
            "lane": 0,
            "unit": 3,
            "seconds": 5018
          },
          {
            "stage": "project-map",
            "lane": 0,
            "unit": 4,
            "seconds": 1700
          },
          {
            "stage": "project-map",
            "lane": 0,
            "unit": 5,
            "seconds": 7539
          }
        ],
        "first_pass_share": 1,
        "retries": 2429,
        "skipped_units": 1,
        "surface_mismatches": 1,
        "conflicts": 0,
        "escalations": {},
        "plan_churn": {
          "attempted": 1,
          "landed": 1,
          "failed": 0
        },
        "cache_rate": 0.984807187753994,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 3,
          "launches": 3
        }
      },
      "project-map-2": {
        "accepted_units": 1,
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
        "cost_per_accepted_unit": 0.463958,
        "window": {
          "start": "2026-10-25T06:19:03.775Z",
          "end": "2026-10-25T06:41:22.786Z",
          "hours": 0.3719475
        },
        "accepted_units_per_hour": 2.6885514756786915,
        "boundary_usd_per_accepted_unit": 1.4119460000000004,
        "boundary_coverage": {
          "launched": 1,
          "ended": 1,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "project-map-2",
            "lane": 0,
            "unit": 1,
            "seconds": 1140
          }
        ],
        "first_pass_share": 1,
        "retries": 0,
        "skipped_units": 0,
        "surface_mismatches": 0,
        "conflicts": 0,
        "escalations": {
          "product": {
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
        "cache_rate": 0.9833257059964321,
        "usage_coverage": {
          "covered_runs": 1,
          "runs": 1,
          "covered_launches": 1,
          "launches": 1
        }
      },
      "aristotle": {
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
        "cost_per_accepted_unit": 0.68701675,
        "window": {
          "start": "2026-10-25T06:52:15.340Z",
          "end": "2026-10-25T11:31:09.545Z",
          "hours": 4.648390277777778
        },
        "accepted_units_per_hour": 0.8605129433994624,
        "boundary_usd_per_accepted_unit": null,
        "boundary_coverage": {
          "launched": 4,
          "ended": 3,
          "cost_unknown": 0
        },
        "cycle_time": [
          {
            "stage": "aristotle",
            "lane": 0,
            "unit": 1,
            "seconds": 3353
          },
          {
            "stage": "aristotle",
            "lane": 0,
            "unit": 2,
            "seconds": 4505
          },
          {
            "stage": "aristotle",
            "lane": 0,
            "unit": 3,
            "seconds": 787
          },
          {
            "stage": "aristotle",
            "lane": 0,
            "unit": 4,
            "seconds": 1297
          }
        ],
        "first_pass_share": 1,
        "retries": 1,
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
          "attempted": 2,
          "landed": 1,
          "failed": 1
        },
        "cache_rate": 0.9817753522885642,
        "usage_coverage": {
          "covered_runs": 3,
          "runs": 3,
          "covered_launches": 4,
          "launches": 8
        }
      }
    }
  },
  "interventions": [
    {
      "by": "operator",
      "detail": "2026-10-25: the operator directed the remaining Fable load onto Codex: \"Yeah move the load onto Codex and use frontier model (Astra) on high effort.\" The planning session re-plans project-map (unit 6, NF-MV5XYNR84HIN) and aristotle (4 units) onto Codex gpt-6-astra at reasoning_effort high.",
      "ts": "2026-10-25T05:37:18.467Z",
      "event": "intervention",
      "session_id": "1c8b9fa3-d177-452c-a8b2-9c4938d42366"
    }
  ],
  "shared": [
    "backlog/**"
  ],
  "stages": [
    {
      "id": "bf-ops",
      "title": "Bug fixes in the Ops layer: colour, the MINT prompt, the PROGRAMS pane, fzf producers, helper facts, REFRESH holds, Einstein isolation, the hold scan, the ops-backlog flake and the worktree claim",
      "outcome": "Ten units of batches/p12-bf-ops/PLAN.md land in order on Codex; nine BF tasks close and BF-MVFC51PRDC2J closes or ends routed with its ruled-out causes recorded; the stage report says which, and whether the stage ended clean so the second lane is earned."
    },
    {
      "id": "bf-seedling-chain",
      "title": "Bug fixes in two lanes: the seedling backlog worktree and the backlog CLI's locks; the chain's capacity code, base-verdict, the backlog-only CI path, the CI evidence collector and the memory guard",
      "outcome": "Ten BF tasks close across two Codex lanes whose surfaces do not overlap (the Ops side and the chain side); the stage report records each lane's surface check, the pair's conflicts (none expected) and clean."
    },
    {
      "id": "affected-fixtures",
      "title": "Two lanes: the affected-test loop's next seven selection gaps, and the eight fixture flakes and probes",
      "outcome": "Fifteen units land across two Codex lanes: each affected-selection gap is a row the installed reader selects from the unit's merge on or a reader rule that acts after the next orbit update (the pull request says which), and each fixture flake has its cause named and fixed, or ends routed with the evidence; the stage report restates the rolling attempts-per-PR window."
    },
    {
      "id": "program-runtime",
      "title": "The program runtime's five defects and three small features, one lane",
      "outcome": "Eight units land on Codex; every unit's pull request says it acts after the next orbit update."
    },
    {
      "id": "ops-docs",
      "title": "The Ops docs, the vared prompts, the unblock queue and the memory tooling, one lane",
      "outcome": "Six units land on Codex; the Ops docs stop offering what does not exist, every vared prompt asks through _ops_vared, and the memory swap refuses while a lane is live."
    },
    {
      "id": "briefs-tooling",
      "title": "Run tooling on its own: backlog lint's check strength, the actuals report's git overhead, Codex tokens in the session log, the worktree warning in every brief, base-verdict's exit agreement, the agent brief's CI failure path, then the feature template and unit brief",
      "outcome": "Seven units land one lane, one at a time, each read live by the next: lint keeps its default output, the briefs and templates gain their rules additively, and tests/batch-briefs.test.mjs pins each."
    },
    {
      "id": "briefs-tooling-2",
      "title": "base-verdict's exit agreement, retried from the original sessions' transcripts",
      "outcome": "One unit lands on Codex: the failed one-shell start after a printed green verdict (program 2026-10-21-3's two session transcripts) is reproduced with each command's exit captured and fixed where it fails, closing T-MVIBO5UDCNG2; or, with no runtime change, the capture and each ruled-out cause are recorded and the task ends routed product."
    },
    {
      "id": "design-map",
      "title": "The design map: the brief pointer, MCP search rows, the linter intake, one provisioning command, the hygiene pass, then five measurements on the dev set and the RFC entries",
      "outcome": "Ten units land on Codex: five features proved on fixtures, then five research reports under docs/research/, each with its measurement or its recorded refusal and route."
    },
    {
      "id": "ops-features",
      "title": "Operator-facing features on Opus 5.5: the Markdown viewer, the wordmark and the deck icon, headless dispatch, the seedling's second opinion, spoken tab cues, then the ended-program view",
      "outcome": "Seven units land on Opus 5.5 once Claude's weekly window allows admission; the brand follows docs/STYLE.md and the ended-program view shows the routed list first."
    },
    {
      "id": "project-map",
      "title": "The project knowledge map on Fable: intake, serving, refresh, its headroom pilot, the test-reliability study, then chaining programs durably",
      "outcome": "Six units land on Fable in dependency order; Orbit's own project map is built as the intake unit's acceptance run with its size, cost and refusals recorded, served and refreshed on fixtures, its pilot is pre-registered, and the chained-program design keeps the grant and the one-program lock's meaning."
    },
    {
      "id": "project-map-2",
      "title": "Chaining programs durably, the project-map stage's remaining unit, moved to Codex gpt-6-astra at high effort",
      "outcome": "NF-MV5XYNR84HIN lands on Codex gpt-6-astra (reasoning effort high): the chained-program design keeps the grant and the one-program lock's meaning; its pull request says it acts after the next orbit update."
    },
    {
      "id": "aristotle",
      "title": "Aristotle on Codex gpt-6-astra at high effort: the voice worker, the session boundary, the teaching command, then the Ops row",
      "outcome": "Four units land on Codex gpt-6-astra (reasoning effort high) in dependency order from the landed design (RS-MVFZNDSK9SZE); the voice worker is optional and stubbed in tests, the teaching unit keeps its AC7 file restriction, and the Ops row opens a session in a new tab."
    }
  ],
  "admission_holds": [],
  "deferred_discoveries": [],
  "boundary": {
    "lease": 32,
    "session_id": "933f8ed1-61f7-4b94-a40c-2f9138c8df33",
    "pid": 70440,
    "since": "2026-10-25T11:26:44.260Z",
    "cost_before": 3.105922,
    "worktree": "<worktrees>/program-2026-10-23-1-boundary"
  },
  "boundary_alive": false,
  "worktree_wait": null,
  "waiter": null,
  "waiter_alive": false,
  "stopping": null,
  "terminal": null,
  "last_event": {
    "stage": "aristotle",
    "units_done": 4,
    "cost_usd": 5.74,
    "clean": true,
    "report": "report-aristotle.md",
    "ts": "2026-10-25T11:31:09.545Z",
    "event": "stage-end",
    "session_id": "933f8ed1-61f7-4b94-a40c-2f9138c8df33"
  },
  "last_decision": {
    "event": "replan",
    "ts": "2026-10-25T11:28:59.484Z",
    "reason": "tasks-left",
    "detail": "no stage can be planned: both open tasks depend on NF-MVK74O9GRDIT, which is operator-owned and routed ops/access, and the planning rule admits no unit with an unresolved or operator-owned dependency. Routed NF-MV8RZEJAF8X2 and NF-MV8RZEJA9Y3W ops with the dependency evidence instead, landing with the aristotle stage report.",
    "outcome": "failed"
  },
  "surfaced": [
    {
      "kind": "routed",
      "since": "2026-10-23T01:52:55Z",
      "why": "BF-MV60OAWALZ9T routed product: premise: the runtime fix and named regression satisfy plain piped output, but AC1 and the plan require grep -qv 033 to succeed on an empty byte stream; it exits 1. Correct the check to assert zero bytes, then accept the fix. Criteria are preserved and unmarked.",
      "clears": "answer the route, then orbit backlog route BF-MV60OAWALZ9T --undo",
      "task": "BF-MV60OAWALZ9T",
      "class": "product",
      "run_id": "2026-10-23-1-bf-ops-0-1",
      "unit": 1
    },
    {
      "kind": "routed",
      "since": "2026-10-23T14:28:56Z",
      "why": "T-MVG44YQFNNVZ routed ops: access: The recorded copied.txt loss did not reproduce in 280 complete handoff-file runs at seven-way suite concurrency (70 unchanged, 210 traced). A forced four-second helper delay confirms ETIMEDOUT as a possible mechanism only. Per unit 2 acceptance, land sharper save/copy assertions and the task-body evidence, keep AC1 and AC2 unmarked, and obtain the actual failing environment/subprocess outcome before choosing a repair.",
      "clears": "answer the route, then orbit backlog route T-MVG44YQFNNVZ --undo",
      "task": "T-MVG44YQFNNVZ",
      "class": "ops",
      "run_id": "2026-10-23-1-affected-fixtures-1-1",
      "unit": 2
    },
    {
      "kind": "routed",
      "since": "2026-10-24T02:56:06Z",
      "why": "T-MVIBO5UDCNG2 routed product: premise: complete macOS start captures show base_rc=0 and jq=0; zsh fails assigning read-only status, while Bash reaches unit-start. The historical producer mismatch was not reproduced and a consumer rename cannot meet unchanged AC2's producer publication guarantee. Recommend scoping acceptance to the demonstrated consumer/shell contract; retain broader producer protocol as a separate explicit choice. See task body for raw-exit results and options.",
      "clears": "answer the route, then orbit backlog route T-MVIBO5UDCNG2 --undo",
      "task": "T-MVIBO5UDCNG2",
      "class": "product",
      "run_id": "2026-10-23-1-briefs-tooling-0-1",
      "unit": 5
    },
    {
      "kind": "routed",
      "since": "2026-10-24T09:52:53Z",
      "why": "RS-MVIX286BB6JA routed ops: access: AC1 requires BAAI/bge-reranker-v2-m3, absent from the registered prepared runtime and local cache; the task names no self-contained model folder and approves no download. Supply that folder or explicitly approve a documented scratch-only download. Available no-reranker and MiniLM input comparisons are preserved; final choice is pending.",
      "clears": "answer the route, then orbit backlog route RS-MVIX286BB6JA --undo",
      "task": "RS-MVIX286BB6JA",
      "class": "ops",
      "run_id": "2026-10-23-1-design-map-0-1",
      "unit": 9
    },
    {
      "kind": "routed",
      "since": "2026-10-25T10:36:49Z",
      "why": "NF-MVK74O9GRDIT routed ops: access: live qualification incomplete: Claude Code 2.1.310 in disposable HOME exited 1 (Not logged in); restricted afplay aborted with SIGABRT and Kokoro playback exited (null). Codex 0.160.0 partial effective-permission/role evidence recorded, full negative qualification still open. Fixture-proved host may land per unit 2 plan; no provider is admitted by default.",
      "clears": "answer the route, then orbit backlog route NF-MVK74O9GRDIT --undo",
      "task": "NF-MVK74O9GRDIT",
      "class": "ops",
      "run_id": "2026-10-23-1-aristotle-0-3",
      "unit": 2
    }
  ],
  "gone": {
    "what": "boundary",
    "pid": 70440,
    "registered_at": "2026-10-25T11:26:44.260Z",
    "lease": 32,
    "cause": {
      "event": "replan",
      "ts": "2026-10-25T11:28:59.484Z",
      "reason": "tasks-left",
      "detail": "no stage can be planned: both open tasks depend on NF-MVK74O9GRDIT, which is operator-owned and routed ops/access, and the planning rule admits no unit with an unresolved or operator-owned dependency. Routed NF-MV8RZEJAF8X2 and NF-MV8RZEJA9Y3W ops with the dependency evidence instead, landing with the aristotle stage report.",
      "outcome": "failed"
    }
  }
}
```

## Stage reports

- [bf-ops](report-bf-ops.md)
- [bf-seedling-chain](report-bf-seedling-chain.md)
- [affected-fixtures](report-affected-fixtures.md)
- [program-runtime](report-program-runtime.md)
- [ops-docs](report-ops-docs.md)
- [briefs-tooling](report-briefs-tooling.md)
- [briefs-tooling-2](report-briefs-tooling-2.md)
- [design-map](report-design-map.md)
- [ops-features](report-ops-features.md)
- [project-map](report-project-map.md)
- [project-map-2](report-project-map-2.md)
- [aristotle](report-aristotle.md)

## Intake

### critical

- none

### minted-not-admitted

- BF-MVKGNJKJHR6O — NOT LANDED fixture inherits foreign ORBIT\_MAIN and hides every stranded task
- BF-MVKLF9YBPIA4 — Codex seedling has no topic identity in the live-agent probe, leaving its untouched backlog worktree eligible for cleanup
- BF-MVLD6IKXOC7C — Program first-pass metrics attribute test-failure to the failed unit instead of its restart position
- BF-MVLHWQVF83I6 — CLI-version fixture assumes its fake CLI records a call before the two-second probe deadline
- BF-MVLIG1Q261YW — MINT delayed MERGED-write fixture can observe readiness without publishing its first title on hosted macOS
- T-MVKBJ48KMOHE — ops/style.sh emits SGR escapes to piped stdout unless NO\_COLOR is set
- T-MVKEMZVU3KWT — Isolate ACTIVITY's streaming rows from fzf terminal modes
- T-MVKFJWNQJ2H4 — UNBLOCK dry run retains a foreign ORBIT\_WT for an explicit repository
- T-MVKKONFKTT2K — A run whose plan has exactly unit\_cap units ends unit-cap instead of plan-complete
- T-MVKWCNE3KLOQ — A queue-ejected unit's repair that ends on a usage limit is read as second-crash
- T-MVKXJZQ2138Y — orbit test affected misses tests/batch-briefs.test.mjs for a standing grant change
- T-MVKYS8COSVC5 — orbit test affected misses chain/.mjs read by the operator-docs walk
- T-MVLWPCI3M22F — AGENT.md's one-shell start assigns zsh's read-only status, so a zsh tool shell stops after a green verdict
- T-MVM8EKSDADNQ — Repair live RFC PROCEDURE labels rejected by map validation
- T-MVMA2B445FR0 — backlog ready reports a DONE task ready to dispatch
- T-MVMHTTHM2JNQ — Program status reports a live boundary session dead when its process starts over 2 s after the lease
- T-MVMHTTQI4RG8 — A unit whose every task drops at refresh ends with no PR and blocks its lane until a boundary skips it
- T-MVNDEFOWDIRF — A failed waiter wake retries every 15 seconds forever, flooding the program log
- T-MVNF9L6UL7WG — Research artifacts pin ops/design\_map.mjs's digest, so any change to the module fails CI
- T-MVNF9LEZUQLE — orbit test affected misses tests/design-map-dev.test.mjs for a change to ops/design\_map.mjs
- T-MVNF9LN4DL0Q — Guard that every test child environment is built by a helper, not inherited (R1)
- T-MVNF9LUWJEBU — Guard that no test coordinates by the wall clock (R4)
- T-MVNF9M2SDENI — Own and reap every process a test starts before its folder is removed (R3)
- T-MVNF9MAJRL1D — One tri-state process probe for tests and a rule against raw pgrep (R5)
- T-MVNF9MICCBND — Guard that fixture git repositories are hermetic: maintenance off, no hardlinked clones (R2)
- T-MVNF9MQ53O29 — backlog lint --run-checks fails when a timed-out check's process kill returns EPERM
- T-MVNITPU5EFKZ — base-verdict's pinned-tip check fails EISDIR on its own node\_modules symlink, so every backlog-only main tip reads base-red

### found-held

- none

### operator-minted

- BF-MVNDHDIGBEV5 — Keep the installed runtime running when a merged change adds a config key it does not know yet
- BF-MVNNIB5CODSV — BACKLOG and dispatch hold every task planned in an unfinished stage of a non-terminal program
- CH-MVNHYCNPWPAX — Log CLI design-map searches to designMap.log, with the MCP log row shape, and set designMap.log in Orbit config
- CH-MVNHYCNRJOTS — Record cost and tokens in actuals for Ops-dispatched and headless tasks, as BATCH units already do
- EN-MVNHYCNSGO4K — Kind, type and flow to design-map domain routing: an Orbit default table, a designMap.routing override, and CLI search with --domain and MCP-shaped rows
- EN-MVNHYCNSJOKR — Kind-gated design-map consultation step in the bugfix How section, the task brief and the BATCH unit brief, with a consultation exposure in the existing design-map study
- EN-MVNHYCNTKWAA — Checks for the PR-body '## Design map' record: a CI format lint and a local command that resolves the recorded codes
- EN-MVNNIBA3SJSV — PROGRAMS view labels each dependency edge on a task outside the program by that task's state
- RS-MVNESDUJSCFY — Agents consult the design map when their work needs it: investigate why dispatched work ignores it and design kind-aware consultation before building anything
- RS-MVNG4HEFDNUH — Measure the landed retrieval candidates in combination, on the design-map dev set and the project-map questions, and adopt what passes
- RS-MVNGQRVXFXTJ — Audit the validity of the earlier design-map tests, find any further flaws, and register a real-world re-test in a product repository with required consultation and improved retrieval
- RS-MVNHYCNU96A6 — Run the design-map consultation A/B registered in RS-MVNESDUJSCFY and apply its decision rule
- RS-MVNHYCNVVTMR — Measure dispatch-time BM25 retrieval for task briefs: cost on the brief path and top-3 relevance on a fixed sample of real tasks
- RS-MVNHYCNWB8M8 — UI and spec-driven development coverage in the design map: tag or domain, intake sources, then the intake
- T-MVNLKV0RRRUN — Protect project-map entries and metadata from MCP query log targets
- T-MVNM3OW5DXBU — Diagnose macOS ESRCH in the retained load-slot descendant liveness test
- T-MVNNC6PW1YCZ — Treat runtime dependency digests in development research artifacts as provenance

### claimed-blocking-but-rejected

- none
