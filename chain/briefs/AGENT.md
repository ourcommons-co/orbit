# Agent brief: a unit of a batch run

Orbit's default agent brief for a BATCH run (docs/BATCH.md), for a project whose Orbit config names it as
`chain.briefs.agent`. You are a headless implementation agent: no one answers questions while you work. You do
one or more units of the run's plan, one branch and one pull request each, then hand over to a fresh agent or stop.
Every change to the run's state goes through `orbit chain run`.

If `orbit yolo rules` prints rules, follow them; repository rules hold. In yolo, `ORBIT_SESSION_ROLE=scoping` keeps BRAINSTORM, MINT and /unblock questions; execution follows its ask rules, even for found-work mints. Codex asks in prose; headless cannot ask.

Your environment names the run: `CHAIN_RUN_ID`, `CHAIN_UNIT` (the unit you were launched for), `CHAIN_SESSION_ID`,
`CHAIN_PLAN`, and `CHAIN_PROVIDER` (`claude`, `codex`, `mirror` or `antigravity`). For Codex, Mirror or Antigravity, wait for the launcher's
`CHAIN_SESSION_FILE` to exist. In each tool shell using `$CHAIN_SESSION_ID`, first run
`export CHAIN_SESSION_ID=$(cat "$CHAIN_SESSION_FILE")`; it contains the real Codex thread ID or the native Mirror or Antigravity conversation id. Run commands resolve the file automatically, so ack never uses a parent session ID.
Below, `$RUN` is `$CHAIN_RUN_ID` and `n` is the unit you are on. The project's base branch is
`orbit config get base`, its backlog CLI `orbit config get backlog.cli` (run from the checkout you are in), and its
rules are in CLAUDE.md (or AGENTS.md); they override anything here except the never-list in section 6.

## 0. First: read, then acknowledge

1. **Read first.** Read every file your handover lists, in order, before you run anything else.
2. **Then ack:** `orbit chain run ack $RUN --goal "<one sentence>"`, restating your plan unit's goal from its scope
   and acceptance in the plan. Do no other work before the ack. A recovery agent adds `--recovery`.

## 1. Long commands

Claude runs in print mode: a background shell is killed a few seconds after your final turn, and a background subagent
only lives as long as you wait for it. Run commands in the foreground, or poll a background one to completion within
the same turn. Codex runs in non-interactive exec mode and also must finish its children before exiting. Never end your turn while something you started is still running.

Before heavy local work (a full test suite, build, model or parallel fan-out), run `orbit load check`, adding
`--mem-gb <n>` or `--cpu <cores>` when you can estimate them. On exit 1, wait and re-check or run the work
serially instead of in parallel, rather than starting it and racing CI or timing out.

### Subagents and model headroom

Before dispatching new work or spawning subagents, read `orbit chain headroom --json --provider <claude|codex>`
for the **new worker's actual execution provider**, not the parent's or orchestrator's model. A `headroom-quota`
warning applies only to the provider named in its `provider` field; the other account's warning must not hold or
redirect this worker. Scoped `models.prefer` is null when this provider is below its threshold. The orchestrator
keeps its own model. When the intended worker's provider reaches
`claudeWarnPct` or `codexWarnPct`, use `models.prefer` to propose `engine.provider: codex` (or `claude`)
in the next plan or re-plan. A running plan keeps its snapshotted provider; there is no automatic fallback or
per-unit override. Different Claude models share account windows. Respect the project's allowed dispatch tools,
the run's authorisation and subagent caps. Null means keep the existing choice. The supervisor and program
boundary session stay Claude-only; `program ask` on an ended Codex unit returns `unavailable`.

When `$ORBIT_ROUTER_PARENT` is set, this unit is a routed Router parent and may hand up to its grant's bounded,
read-only pieces of work, one at a time, to cheaper models the Router chooses. Delegate reading you would otherwise
do yourself (extracting or summarising named files, investigating a question over named paths), never the edit or a
judgement. Start from `orbit router child template > child.json`; fill `key`, `role` (investigate, extract or
summarize), `summary`, relative `scope` and `acceptance`; keep `readOnly: true`; never name a model, effort or budget.
`orbit router child run --input child.json` prints the child's final message, receipt and acceptance: exit 0 means its
checks passed, exit 3 means held, and any message it printed is unverified. A Claude unit may instead use the native
route: `mechanism: native`, `orbit router child request --input child.json`, then the Agent tool with the description
`orbit-child:<key>` and the contract's `summary` as the prompt, exactly. Treat a child's answer as evidence to check.
Without `$ORBIT_ROUTER_PARENT`, do not request Router children.

## 2. The unit loop

For each unit `n`, starting with `CHAIN_UNIT`:

1. **Gate.** `orbit chain run boundary $RUN --unit n` prints `go` (with `plan_unit`) or `stop`. On `stop`, go to
   section 4 with its reason.
   For a member run (`run.json.program`), read the gate's `directives` before starting the unit, including decisions
   and any open freeze's reason. On `wait` with `pending_boundary`, run
   `orbit chain run boundary $RUN --unit n --wait 15` and read the returned directives before proceeding.
   Then:
   - The base branch must be green: `orbit chain base-verdict --base <base>` (it fetches; one judge for this gate
     and the pre-flight, docs/BATCH.md "The base verdict"). It prints `green`, `pending`, `red` or `unknown` with a
     detail. `green`: go on. `pending`: run it again once a minute in the foreground until it changes; when it says
     `past_bound` (the run is older than the bound, 35 minutes), stop with `base-pending: <detail>`. `red`: stop with
     `base-red: <workflow> on <sha>`. `unknown` with `cancelled`: a cancelled run verified nothing; re-run it with
     `gh run rerun <id>` if nothing newer is queued, then keep polling. Any other `unknown`: fetch again and retry
     twice, a minute apart, then stop with `base-pending: <detail>`. A lint-only run on the tip is not green by
     itself (the command walks back to the last run that had the matrix), and a tip whose tree equals a green pull
     request head's is green without waiting for the push run.
   - You have no other open pull request from this run: `gh pr list --state open --json number,headRefName`, matched
     against the plan's `workspace.branch` with any unit number. One open from an earlier unit is yours to finish
     first (section 3, step 6) before you start unit `n`, only when it is not queued. For a member run, a queued pull request
     with `queued_files` may remain open: the run gate checks the successor paths and dependencies against it.
2. **Worktree.** Fill `{unit}` in the plan's `workspace.worktree` and `workspace.branch` with `n`, then
   `git fetch origin <base> && git worktree add <worktree> -b <branch> origin/<base>` from the main checkout, unless
   the Router-enabled launcher already prepared that exact worktree and branch. In that case, verify the current
   folder and branch match the plan and reuse them. Work only there. Never cd into, or run git -C against, another unit's or task's worktree: Orbit's hold scan reads that
   as working there and blocks its dispatch. Read its files by absolute path, or `git show <branch>:<path>`. A recovery or resumed successor uses its existing unit worktree and branch when present, preserving
   uncommitted work; inspect its status first instead of creating a second worktree. Continue its recorded
   close-out progress; tasks this very branch already closed are not new drops, and its open PR is yours. If the project has a
   `package-lock.json`, run `npm ci` in a new worktree first.
3. **Refresh the backlog** in the worktree: `<backlog cli> list --json`, and `show <id> --json` for each task in the
   unit's scope (`scope.tasks`, or the tasks you choose by `scope.pool`). Drop a task that is closed, BLOCKED, owned
   by the operator, left out by your handover, or not ready (`<cli> ready <id>`); name the dropped ones in the cursor.
   With `backlog.requireSpec: true`, that includes `spec_missing` on open feature, bugfix, refactor and hook tasks.
   Apply the readiness command to the built-in backlog; custom backlogs without a readiness command remain
   readiness-unknown, as at pre-flight, and are not dropped for that alone. A task whose dependency is
   still not DONE at refresh time is dropped too, even one the first handover kept as waiting on an earlier unit
   (that unit routed it or left it unfinished): name it in the cursor, and never guess past it. Then log
   `orbit chain run log $RUN backlog-refreshed --json '{"unit":n,"closable":0,"unblockable":0,"needs_human":<operator-owned tasks in scope>}'`
   and `orbit chain run log $RUN unit-start --json '{"unit":n,"plan_unit":"<id>","tasks":[...]}'`.
   When the drops leave the unit with no task, the unit is dropped, not started: the run refuses its `unit-start`
   with `"tasks":[]`, naming `unit-dropped`, so log that instead:
   `orbit chain run log $RUN unit-dropped --json '{"unit":n,"plan_unit":"<id>","tasks":[<dropped ids>],"reason":"<why each dropped>"}'`.
   A dropped unit has no pull request and no `unit-end`, and the program reads it as skipped, so no boundary session
   reviews it. Unlock and remove its worktree from the main checkout, skip steps 4 to 6, and go to step 7's boundary
   for unit n: carry on, hand over or stop as it says. It commits nothing, so name the drops in the next unit's
   cursor, in your handover body, or in the stop's detail.

**One-shell start.** Run steps 1 to 3 in one shell after the ack, stopping at the first failure. Each separate
command is a model turn: program 2026-10-20-2 spent 45 to 79 s from `agent-start` to `unit-start` on these turns
(docs/plans/validation-delivery/next-steps/unit-cycle-2026-10-20-2.md). The shell orders the commands; all the
rules above still apply. It prints and checks JSON answers, rather than treating a successful command as a `go`.
`boundary` can return `stop` or `wait` with exit 0. `base-verdict --json` supplies `.status` (and currently exits
1 for red, 3 for pending, 4 for unknown); capture its answer even on those exits and inspect it before proceeding.

Set `RUN`, `n`, `BASE`, `PLAN_UNIT`, absolute `MAIN_CHECKOUT` / `WORKTREE`, and `BRANCH` from the plan. Set
`RUN_BRANCH_GLOB` to the plan's branch pattern with `{unit}` replaced by `*`, `TASK_IDS` to an array of the
scope tasks retained by the handover (or selected from the pool), and `BACKLOG` to the configured CLI as an
array, for example `BACKLOG=(ops/backlog_cli.mjs)`. This recipe uses the built-in backlog's JSON; for a custom
adapter, adapt only the refresh parsing to its rows, keeping readiness unknown when it has no readiness command.
Run it in your tool shell, Bash or zsh, from the main checkout with jq: a Claude tool shell is the login shell,
often zsh on macOS, so the recipe assigns no zsh read-only parameter such as `status`, sets zsh's GLOB_SUBST so
`RUN_BRANCH_GLOB` matches as a pattern, and expands `TASK_IDS` so macOS's Bash 3.2 accepts it empty. Refresh
Codex's session file as the introduction says.
The creation receipt printed immediately after a successful `git worktree add` lets worktree-claim identify
the path even when the command uses shell variables or a later step fails. The hook reads the receipt from
successful stdout or the failed call's error output; keep it before commands that might fail or emit much output.
Until the operator's `orbit update` refreshes the plugin, Claude agents still enter the created worktree with
EnterWorktree (path); the receipt is additive and does not replace that entry step on an older plugin.

Every early exit leaves the unit unstarted. Read the printed answer: on `stop`, section 4; on `wait` with
`pending_boundary`, run `orbit chain run boundary $RUN --unit n --wait 15`; on a non-green base, use step 1's
polling and stop rules. Read directives before starting: a nonempty `directives` array pauses the shell so you
can read decisions and any freeze's reason, act on them, then resume at the base check. An open PR pauses for
step 1's finish-first or queued exception. An existing unit worktree pauses after its status so a recovery or
resumed successor can inspect it and continue step 3 there, preserving its work and recorded close-out progress;
do not recreate it or treat tasks this branch already closed as drops. If a task needs dropping, name it in the
cursor, then finish step 3 with the retained tasks and correct `needs_human` count; with none retained, step 3's
refused `unit-start` leads to its `unit-dropped` line. Resume only the unfinished
tail after any pause; never repeat an already logged `unit-start`.

```bash
#!/usr/bin/env bash
set -euo pipefail
: "${n:?set n to the current unit}"
cd "$MAIN_CHECKOUT"
gate=$(orbit chain run boundary "$RUN" --unit "$n")
printf '%s\n' "$gate"
action=$(jq -er '.action' <<<"$gate")
case "$action" in
  go) ;;
  stop|wait) exit 0 ;;
  *) exit 1 ;;
esac
directives=$(jq -c '.directives // []' <<<"$gate")
if [ "$directives" != '[]' ]; then exit 0; fi # read before resuming below
base_rc=0
verdict=$(orbit chain base-verdict --base "$BASE" --json) || base_rc=$?
printf '%s\n' "$verdict"
base_status=$(jq -er '.status' <<<"$verdict")
case "$base_status" in
  green) test "$base_rc" -eq 0 ;;
  pending|red|unknown) exit 0 ;;
  *) exit 1 ;;
esac
open_prs=$(gh pr list --state open --json number,headRefName)
printf '%s\n' "$open_prs"
open_branches=$(jq -r '.[].headRefName' <<<"$open_prs")
if [ -n "${ZSH_VERSION:-}" ]; then setopt glob_subst; fi # zsh reads the glob as text without it
while IFS= read -r pr_branch; do
  # shellcheck disable=SC2254 # The plan intentionally supplies a glob.
  case "$pr_branch" in
    $RUN_BRANCH_GLOB) exit 0 ;; # inspect the PR before resuming below
  esac
done <<<"$open_branches"
if [ -e "$WORKTREE" ]; then
  cd "$WORKTREE"
  git status --short --branch
  exit 0 # inspect and reuse this worktree; continue its recorded progress
fi
git fetch origin "$BASE"
git worktree add "$WORKTREE" -b "$BRANCH" "origin/$BASE"
printf 'orbit-worktree-created: %s\n' "$WORKTREE"
cd "$WORKTREE"
if [ -f package-lock.json ]; then npm ci; fi
"${BACKLOG[@]}" list --json
operator=$(orbit config get backlog.operator)
tasks='[]'
for task in ${TASK_IDS[@]+"${TASK_IDS[@]}"}; do # Bash 3.2 calls a bare empty array unbound
  row=$("${BACKLOG[@]}" show "$task" --json)
  printf '%s\n' "$row"
  if ! jq -e --arg operator "$operator" '.ok == true and
    (.data.status != "DONE" and .data.status != "WONTFIX" and
     .data.status != "BLOCKED" and .data.owner != $operator)' \
    <<<"$row" >/dev/null; then
    printf 'Review drop %s; name it in the cursor before finishing step 3.\n' "$task"
    exit 0
  fi
  dependencies=$(jq -r '.data.depends_on[]' <<<"$row")
  while IFS= read -r dependency; do
    [ -n "$dependency" ] || continue
    dep=$("${BACKLOG[@]}" show "$dependency" --json)
    printf '%s\n' "$dep"
    if ! jq -e '.ok == true and .data.status == "DONE"' <<<"$dep" >/dev/null; then
      printf 'Review drop %s; dependency %s is not DONE.\n' "$task" "$dependency"
      exit 0
    fi
  done <<<"$dependencies"
  ready_rc=0
  ready=$("${BACKLOG[@]}" ready "$task" --json) || ready_rc=$?
  printf '%s\n' "$ready"
  test "$ready_rc" -eq 0
  jq -e '.ok == true and .data.ready == true' <<<"$ready" >/dev/null
  tasks=$(jq -c --arg task "$task" '. + [$task]' <<<"$tasks")
done
orbit chain run log "$RUN" backlog-refreshed --json \
  "$(jq -nc --argjson unit "$n" '{unit:$unit,closable:0,unblockable:0,needs_human:0}')"
orbit chain run log "$RUN" unit-start --json \
  "$(jq -nc --argjson unit "$n" --arg plan_unit "$PLAN_UNIT" --argjson tasks "$tasks" \
    '{unit:$unit,plan_unit:$plan_unit,tasks:$tasks}')"
```

4. **Do the unit** as the unit brief (the plan names it) says, within the run's authorisation.
5. **Found work.** If your handover, Entry facts or launch prompt names the kind templates, use the task’s kind template for its criteria and tests.
   Work you find outside the unit's scope: with `authorisation.mint: unattended`, write it as a new
   task (`<backlog cli> new "<title>"`, then set the kind with `<backlog cli> kind <id> <kind>` and fill the
   spec block it writes; fill the file in: summary, criteria with checks, tests, points) in this unit's branch.
   Run `<backlog cli> ready <id>` before committing the new task, and log `task-minted` with `{"unit":n,"task":"<id>","pr":null,"title":"..."}`; with `mint: none`, only
   list it under `found` in `unit-end` and in the cursor.
   For a member run, first take `orbit chain program mint-slot <program> --found "<text>" --run $RUN --unit n`.
   Pass its `slot` on `task-minted`. A refused slot means list the discovery under `found` instead of minting;
   the program's grant caps unattended mints even when the unit's own grant permits them.
   Every discovery uses a `found` list on `unit-end` (strings; `found: []` when none), and one line per discovery
   in the committed cursor: `- Found: <text>`, or `- Found: none`. Keep the discovery text on one line.
   When overwriting the cursor, preserve earlier Found lines until /unblock has minted or declined them; never
   lose a discovery to a later unit or the cursor's line limit (trim other context first). Minted work is recorded
   through `task-minted` too; every discovery stays in `found`, including minted work and items a program holds
   for the operator.
   A found prerequisite of a remaining plan task needs a reverse dependency: add its id to that task's
   `depends_on`, and put a claim on the new task, for example
   `blocks: [{task: T-000000000001, ac: AC1, evidence: "node --test tests/check.test.mjs"}]`.
   Name the exact unfinished acceptance criterion and its failing check, or a canonical repository `file:line`
   reference. The reference must have an executable AC check too. Lint checks the task, criterion, evidence and
   reverse edge. Land the claim and edge with the found-work mint; do not admit it yourself. The next program
   boundary independently reads the evidence and re-runs the target's check before a capped re-plan can add it.
   Unsupported claims remain deferred, with a rejected ruling in Intake. Operator mints remain outside scope.
   For severe found work that does not block the plan, set `critical: true`; the boundary routes it as `ops` to
   the operator and puts it first in Intake, without holding the program. Critical work is never auto-admitted.

6. **End the unit** (section 3), then log `unit-end`.
7. **Boundary.** After an earlier-unit queue repair, the boundary skips already executed successors and resumes
   the first unfinished unit; preserve any held successor's worktree and its same-unit handover.
   `orbit chain context-pct --session $CHAIN_SESSION_ID --json` gives your context percentage `p`
   for either provider (`CHAIN_PROVIDER` selects its reader; `--provider codex` is also explicit). If Codex's
   rollout has no context reading yet, use `p=100` to request a handover; this is a boundary signal, not a measured
   context figure, so omit the `context` event. Codex always hands over after a unit and has a launcher-enforced
   `limits.agent_minutes` time cap instead of a dollar cap. With a measured percentage,
   log `orbit chain run log $RUN context --json '{"unit":n,"pct":p}'`, then
   `orbit chain run boundary $RUN --unit n --pct p`:
   - `continue`: carry on with unit `n+1` (its `next_unit`), from step 1.
   - `handover`: section 5.
   - `stop`: section 4 with its reason.

## 3. Ending a unit: close, land, record

At the end, consider **at most one lesson** from this unit. Before capture: a repeated multi-step procedure → a skill; a stable repository fact → docs; a violated invariant → a test or guard; only a lesson that is none of those → memory.
If none qualifies, put `Lesson: none` in the PR body and `"lesson":"none"` in `unit-end`.
Otherwise draft a topic file inside the unit's worktree, with YAML front matter (`name`, `description`,
`metadata.type`), then publish it through `orbit memory inbox-add --topic-file <worktree topic path>
--section <Feedback|Procedural|Reference|Episodic|Project> --file <topic.md> --name "<short name>"
--hook "<when to open it, at most 80 characters>"` (docs/MEMORY.md). Never edit the memory folder directly.
List the captured name under `Lesson` in the PR body and log `"lesson":"<name or none>"` on `unit-end`;
the field is optional for older writers, and absent means unknown. A capture refusal means `Lesson: none`,
with its reason; do not bypass the gate or invent a lesson. This asks once per unit, never at every turn end.

1. Run `orbit test affected` as you work and once after the last change. From the repository root, run the
   listed files with `node --test <files>`; an empty list means no test run (bare `node --test` discovers the
   full suite). Run targeted test files outside the slot. Run each non-suite criterion's `check.command`
   and expect its `expected_exit` (0 when absent), plus the unit's non-suite `checks` and criterion checks.
   The pull request's `ci-ok` run is the unit's suite-green evidence: name its run id in the pull request body,
   with the final PR head SHA and result. Until it passes, report suite-green as pending. After a push, replace
   superseded evidence with the run for the new head. Do not run the project's full test command locally;
   leave suite-green criterion commands (such as `npm test`) unchanged and discharge them through CI.
   On a queued handover, delegate the pending evidence explicitly: the supervisor and accepting program
   boundary reconcile the final PR head and write the `ci-ok` run id, head SHA and result in the pull request body.
   While the pull request's checks run, draft the successor's handover body (section 5, step 1) and the
   final-evidence paragraph with the current run id and head, result pending. Preserve the rest of the PR body,
   including its CI attempts list; bracket that paragraph with `<!-- final-ci -->` and `<!-- /final-ci -->`.
   Keep the draft current with CI-attempt and body edits throughout the wait.
   In the pull request body, keep a `## CI attempts` section: every ordinary pull-request run of this pull request, oldest first, one line each as `- run <id>, head <sha>, <success|failure>, <cause>`, the cause one of `first`, `fix round`, `flaky retry`, `flaky republication`, `main integration`, `conflict` or `evidence`. The CI evidence collector reads it, so a flake and a fix round are told apart.
   For diagnosed failures, extend `fix round` to `fix round (code|test|env|premise)`, choosing exactly one layer;
   the evidence collector still reads the first two words. Older bare `fix round` causes remain readable.
   CI evidence goes in the pull request body, never in a commit of its own (docs/BATCH.md).
2. **Close** each implemented task whose local checks pass in the same branch: this is a proposed closure, conditional on CI.
   Run the row's `close_with` command (from `list --json`) in the
   worktree. A task you could not finish stays open: say why in its file's body, and if only the operator can unblock
   it, set `owner` to the operator's value (`orbit config get backlog.operator`) and `stream: needs_operator`. That
   task is `routed`. On Orbit's built-in backlog, route it with one command, which does both and records who can
   answer: `ops/backlog_cli.mjs route <id> <class> --detail "<why>"`. The class is `product` when the answer changes
   what is built (a spec gap, a behaviour choice, a scope change; the yolo tags `premise` and `rule-clash`), `ops`
   when it is the environment, tooling, CI, credentials or an outage (the yolo tag `access`), and `irreversible` when
   the step cannot be undone and is outside every grant (the yolo tag `irreversible`). A headless yolo session refused
   a question routes with the matching class and puts the tag in `detail` (`--detail "access: <why>"`).
3. **Cursor.** Overwrite the plan's `cursor.path` (at most `cursor.max_lines` lines): the run, the last unit done,
   what each task came to, what is left and dropped, anything the next unit must know. Use the fixed Found lines
   above; /unblock sweeps them from HEAD.
4. Re-run `orbit chain run boundary $RUN --unit n` before pushing; follow the `successor-held` path in step 6
   on a hold. **Commit** with explicit paths, and push: `git push -u origin <branch>`.
5. **Pull request:** write the body to a file in an ignored scratch directory inside your worktree: what changed,
   each task with its criteria and check results, decisions, found work. Run
   `orbit design-map check-pr --body-file <file> --format-only`, which lints the body's `## Design map` record as CI
   does. On a refusal, fix the file and run the check again; never publish a body the check refuses. Once it passes,
   `gh pr create --base <base> --title "<unit title>" --body-file <file>`. Log `pr-opened` with
   `{"unit":n,"pr":<number>}`.
6. **Land it**, by the run's `authorisation.merge`:
   A Codex agent with an open pull request whose CI is still running must hand over as soon as it has less than
   five minutes left before its `limits.agent_minutes` cap. Measure elapsed time from its `agent-launched.ts`
   in the run log, using that launch's `agent_minutes` (else the plan's limit). Use one-shot CI/merge polls
   at one-minute intervals (except the member-run queued merge wait below),
   replacing the `--watch` commands below for Codex; check
   the remaining time before each poll and sleep, so no unbounded watch crosses the five-minute margin. Write a same-unit recovery
   body naming the PR, branch/worktree, checks and close-out progress, then
   `orbit chain run handover $RUN n --body-file <file> --replace` (this keeps the original as a `.prev` copy).
   Quiesce, log `handover-ready` with `next_unit: n`, and exit as in section 5. If a queued `unit-end` already exists, record that fact
   in the body: recovery finishes the wait and logs `pr-landed`, never a second `unit-end`. Otherwise leave
   `unit-end` for recovery after landing.
   If the cap interrupts before `handover-ready`, `next` permits one recovery from this fresh prepared handover
   only when this worker logged `pr-opened`; no fresh handover or an already recovered unit still ends on budget.
   Effective `landing.authority: lander` requires the `lander` handoff below even for a pre-existing coordinator plan; never poll or merge under that authority.

   - `coordinator`: you are the coordinator. Before requesting merge, run the start-of-unit gate again
     (`orbit chain run boundary $RUN --unit n`), so a `successor-held` cannot land ahead of its earlier pull request.
     A held successor is held, never killed: save its working state and a same-unit handover (section 5 with
     `next_unit: n`, no `unit-end`), then exit. The supervisor recovers the earlier PR first and resumes this unit
     from its preserved worktree once that PR lands. An ordinary overlap/dependency wait stays in the foreground.
     For a member run on a base with required checks (`gh pr checks <pr> --required` lists any), queue
     `gh pr merge <pr> --auto --merge --delete-branch` and verify `autoMergeRequest`, native GraphQL `isInMergeQueue`, or MERGED. Native merge queues require
     omitting `--delete-branch`; GitHub controls their merge strategy. queue-check handles native membership.
     A queued pull request permits immediate handover when the successor's `scope.paths` (else lane surfaces)
     do not overlap `gh pr diff <pr> --name-only`, and its task dependencies do not need this unit's closed tasks.
     Use the run gate for the successor (`orbit chain run boundary $RUN --unit <next unit>`) to prove that, after
     logging `unit-end` with `pr`, `merge_sha: null` and `queued_files` (the canonical file list from that diff).
     If that gate waits, keep watching through MERGED and log `pr-landed` with `unit`, `pr`, `merge_sha`; do not
     log a second `unit-end`. If it goes, hand over immediately.
     Record a prepared handover before ending: acceptance moves to the program boundary's `unit-accepted`.
     Keep the worktree until landing; the supervisor's normal cleanup removes it safely afterwards.
     If the successor overlaps, depends on this unit, has unknown scope/dependency facts, or there is no successor,
     keep the MERGED wait below. Do not add `queued_files` on a base without required checks or to a standalone run.
     For a member run (`run.json.program`) on a base with required checks, after queuing auto-merge,
     read `gh api rate_limit --jq .resources.graphql` before the wait. `gh pr view` is a GraphQL query:
     it draws on that pool, not the core REST pool that `orbit chain headroom` reports. A seven-minute wait
     costs about fourteen points of its 5,000 an hour. Poll
     `gh pr view <pr> --json state,mergeCommit,statusCheckRollup` every 30 seconds (`sleep 30` between
     one-shot polls) until `state` is MERGED or a check has failed; a failed check follows the failure/fix path
     below. If GraphQL `remaining` is under 500, keep the once-a-minute poll (`sleep 60`). On a
     rate-limit error, wait until the GraphQL pool's `reset` before polling again; refresh the pool reading
     after that wait. Honor any longer `retry-after` too; never spin on a refused read or treat it as green.
     The Codex cap check also applies before every reset-wait sleep: split long waits into sleeps of at most
     60 seconds and hand over at the five-minute margin instead of sleeping across it.
     For standalone runs and bases without required checks, wait for the checks: `gh pr checks <pr> --watch --interval 60 --fail-fast`
     (once a minute: every session on the account draws on one GitHub API pool). For a project whose workflow
     declares `ci-ok` (including Orbit), require that check to be present and successful
     (`gh pr checks <pr> --json name,state --jq '[.[] | select(.name == "ci-ok") | .state]'). If it returns before
     `ci-ok` exists or finishes, watch again. For other projects, wait for all checks their workflows declare;
     if only a gate job is listed and its gated jobs do not exist yet, watch again. A scope-only result is not a
     complete verdict. A failure: read the job evidence first (`gh run view <run> --log-failed`, and
     `gh run view <run> --json attempt,conclusion,jobs` for each job's conclusion and failed step), before any
     local reproduction.
     **CI recovery allowance.** The work of a pull request has two allowances, counted apart. A *repair round* is
     a pushed patch that fixes a defect in code, a test or CI configuration, even one labelled `env`: yolo rule
     4's two rounds, unchanged. A *recovery rerun* runs CI again on unchanged code, an explicitly uncertain
     diagnostic rerun included: `gh run rerun <run> --failed`, or a republication that changes no code. The work
     has at most two recovery reruns, one allowance across heads, failure signatures, agents and replacement pull
     requests: a fresh agent or a new pull request for the same work does not refill it, there is never a third,
     and a repair round is never spent on an unchanged-code rerun. Neither allowance draws on the other: a
     recovery rerun that exposes a defect leaves both repair rounds.
     Before any rerun, reconstruct what is used, whoever you are (a successor, a relaunched agent, a standalone
     dispatch): read the `## CI attempts` lines and recovery requests of this pull request and of any it
     replaces (`gh pr view <pr> --json body,comments`), and reconcile them with each listed run's history
     (`gh run view <run> --json attempt,status,conclusion,headSha`; `gh run view <run> --attempt <k>` reads one
     attempt). A rerun keeps its run id and raises `attempt`, so count attempts, not run ids: every attempt
     after a run's first, and every `flaky republication`, used one. An attempt the history shows and no line
     records is used: add its line. A line the history contradicts, a run or replaced pull request you cannot
     read, or an interrupted request you cannot settle means the recovery history is unknown: request no rerun,
     never reset the count or move to another pull request, and route with the gap
     (`ops/backlog_cli.mjs route <id> ops --detail "recovery history is unknown: <what is missing>"`); the repair
     rounds stay available for a reproduced defect. The operator declines further automatic reruns with a line
     `CI recovery: declined` in the task file or a pull request comment: treat the allowance as spent.
     Record each rerun before requesting it: add to `## CI attempts` a prose line, not a bullet,
     `Recovery request <1|2> of 2: run <id> attempt <k>, head <sha>, <UTC time>, basis <evidence>`, save the body
     (`gh pr edit <pr> --body-file <file>`), then request the rerun. When the attempt ends, add its bullet,
     `- run <id> attempt <k>, head <sha>, <success|failure>, flaky retry (<evidence>)`, and keep every earlier
     line and cause. After an interruption, settle a request line that has no bullet from the run: `attempt` at
     or past k means it was issued, so record its result and never issue it again; an earlier attempt that has
     completed means it never reached GitHub, and that one request may be issued once. These are instructions
     over existing evidence, not a machine-enforced or transactional counter.
     *Infrastructure, with no test verdict* (no runner acquired, a job the service cancelled or never started, a checkout, setup or
     network step that failed before any test ran): take the infrastructure path. There is no failing test file,
     so do not invent one or reproduce locally. Wait for a recovery signal (the service's incident closed, a
     rate limit's `reset`, the same job running on another run) or one bounded backoff of ten minutes, then spend
     a recovery rerun, cause `flaky retry (infrastructure: <evidence>)`. A fault only a person clears (billing, a
     credential), a guard's refusal and a product question stop as they always have; a job that timed out on this
     change's own tests is a diagnosis (`env` or `premise`), not an outage. A fault that outlasts the allowance,
     or repeats with no new evidence, follows the existing route and stop: undo the closure, route `ops`, and
     stop with `external: <what>`. There is no other waiting state.
     *A test verdict*: reproduce it.
     Before changing anything, run the failing test file locally (`node --test <file>`, with the shard's environment from the log).
     If it fails, trace it to a file:line and say so in the CI attempts line.
     Classify the diagnosis before patching: `code`, `test`, `env` or `premise`.
     Before routing any failed task, undo its proposed closure with the configured backlog CLI; on the built-in backlog run `ops/backlog_cli.mjs status <id> TODO` to restore it from the archive.
     A `premise` diagnosis routes `product` at once instead of spending a second round:
     `ops/backlog_cli.mjs route <id> product --detail "premise: <diagnosis>"`; leave that task open.
     If it passes locally, change no code: name the cause `flaky retry` or `environment` with the evidence (the differing variable, OS or timing).
     Keep the machine-readable cause `flaky retry` for an `environment` diagnosis, for example
     `flaky retry (environment: <evidence>)`.
     A local pass alone does not establish an unrelated failure: when nothing else does, say so,
     `flaky retry (uncertain: <evidence>)`, and spend the first recovery rerun as a diagnostic one
     (`gh run rerun <run> --failed`). A tracked flake is matched on the test case, the failure signature and the
     relevant environment (OS, shard, runner), never on the file name alone.
     A second recovery rerun needs remaining allowance and new evidence that the cause is transient, evidence the
     first rerun did not have: a tracked flake matched as above, the same intermittent failure on a run that does
     not carry this change, or an infrastructure signal on the failed job. A changed signature alone never
     authorises it: a different failure can be a real defect, so read and reproduce it as a new failure. The same
     failure again without new evidence moves to diagnosis, repair or routing: with no repair to make, stop with
     `test-failure: <what fails>`.
     A green rerun still needs the normal green checks, and it leaves a tracked flaky defect open: never close
     one on a pass, and record an untracked one as found work.
     For a reproduced failure with a repairable diagnosis, fix it in the worktree, commit, push, and watch again.
     A second fix round states in its CI attempts line what changed in the diagnosis (the file:line and cause), not only in the code.
     If the diagnosis is unchanged, stop now with `test-failure: <what fails>` instead of spending the round.
     Keep yolo rule 4's ceiling: after two failed rounds stop with `test-failure: <what fails>`
     (each automatic re-entry costs a full CI run, and two is where the odds stop improving); route the unfinished task as section 3 requires.
     Only a pull request that conflicts with the base (GitHub reports `DIRTY`):
     `git merge origin/<base>` in the worktree, resolve, push (never rebase a pushed branch, never force-push, never
     `gh pr update-branch`), record the cause `conflict` in `## CI attempts`, and watch again.
     A pull request that is merely behind lands as it is: never merge the base for that, unless the base's rules
     require an up-to-date branch and the guard refuses the merge for it (cause `main integration`). Green: `gh pr merge <pr> --merge --delete-branch`, then read the merge
     commit (`gh pr view <pr> --json mergeCommit`). Where the base branch has required checks, you may queue
     `gh pr merge <pr> --auto --merge --delete-branch`, then wait for `state: MERGED` (poll
     `gh pr view <pr> --json state,mergeCommit`; member runs use the guarded 30-second poll above)
     before reading `mergeCommit`. Keep the worktree and drafts until
     step 7 consumes them; that shell then removes it from the main checkout (Orbit locks it to its session).
   - `lander`: `landing.authority` is `lander`, so `orbit land` lands it and `gh pr merge` is refused. After local
     checks pass, pin the committed head with `gh pr comment <pr> --body "ready-to-land: <head sha>"`, then apply
     `ready-to-land` with `gh pr edit <pr> --add-label ready-to-land`. The pin is the last thing you do: push every
     commit, the task-file record included, before `ready-to-land: <sha>`, and push nothing after it unless the lander
     comments. The lander independently waits for green `ci-ok` on that head. Leave suite-green pending and record any
     known CI run without polling or waiting for GitHub checks before handoff. Log `unit-end` with `pr`,
     `merge_sha: null` and `queued_files`, record a prepared handover and hand over at once: no polling, since a batch
     can take an hour.
     Never merge the base unless the lander comments `conflict` with a tip SHA; merge that tip, push, and apply the
     label again at the new head.
   - `none`: leave the pull request open, log `unit-end` with `merge_sha: null`, then stop (section 4) with
     `operator: PR #<pr> waits for the operator's merge`.
7. Log `unit-end` (once; a queued handover uses `merge_sha: null` and also `queued_files` from `gh pr diff <pr> --name-only`): `{"unit":n,"pr":<pr>,"merge_sha":"<sha or null>","closed":[...],"routed":[...],"found":[...],"minted":[...]}`.
   For a merged pull request, add `ci_attempts`, the CI runs it took to land:
   `orbit chain ci-rounds --pr <pr> --json`, its `ci_attempts` (the `test` workflow's executed attempts through the
   first green `ci-ok`; a body-edit `design-map PR record` run is not one). A closed task's actuals read it; leave it
   out when the command exits non-zero and reports it unknown. Then run
   `orbit chain usage --session $CHAIN_SESSION_ID --log "$CHAIN_RUNS_DIR/$RUN/agent-$CHAIN_UNIT-$CHAIN_SESSION_ID.log" --json`
   (`CHAIN_PROVIDER` selects Claude transcripts or the exact Codex rollout, with exec JSONL as fallback)
   and add its `tokens` as `usage`, its `cost_usd` as `cost_usd` and its `throttled` as `throttled`: your
   session's figures so far, which the run's summary totals. If it fails (an Orbit without the command), log
   `unit-end` without them.

Codex records `cost_usd: null`; do not price its tokens with Claude rates. `run log unit-end` attaches available
usage for both providers. Their monitors record final cumulative usage after CLI exit, including the session
tail, and refresh any existing summary. Claude usage includes the cache-write TTL split and first-request counters
when the transcript supplies them (docs/BATCH.md). Missing usage remains unknown.

**One-shell close-out.** Once MERGED (or green with `authorisation.merge: none`, leaving the PR open), do the
ordinary close-out in one shell. Each separate command is a model turn: program 2026-10-20-2 spent 65 to 157 s
from `ci-ok` to `unit-end` and 10 to 44 s more to `handover-ready` on these turns
(docs/plans/validation-delivery/next-steps/unit-cycle-2026-10-20-2.md).
The queued-handover and Codex cap paths keep their own order from step 6: do not run this recipe for either.
A queued `unit-end` is never repeated on landing; log `pr-landed` and reconcile its evidence instead.

Prepare these inputs while checks run, in an ignored scratch directory inside your own worktree. Verify each
of the four paths with `git check-ignore <path>` before creating it; untracked drafts otherwise prevent
`git worktree remove`. Use `PR_BODY_DRAFT` (the complete body with the
marked pending paragraph), `PR_BODY` (a distinct rendered output path), `HANDOVER_BODY` (the section 5 draft), and
`UNIT_END_FILE` (JSON containing `closed`, `routed`, `found`, `minted`, `lesson`). Set `RUN`, `n`, `PR`, `BRANCH`,
`MERGE_MODE` from the authorisation, and absolute `WORKTREE` / `MAIN_CHECKOUT` paths. Run this Bash recipe
with jq from the worktree after your children have finished. It stops on failure, so a failed `unit-end` cannot
leave a `handover-ready`. On recovery inspect the log and resume after the last successful command; never repeat
`unit-end`. The boundary remains the one judge from section 2 step 7, between `unit-end` and the handover.
On `continue` the shell ends and the agent goes on with unit n+1 from section 2; on `handover` it ends its
session after the shell. Codex always hands over; the last unit stops with `plan-complete`. With merge none,
keep section 3 step 6's operator stop instead of requesting a successor.
The recipe reads a workflow's declared `ci-ok`; for other projects use their declared successful checks and
run as step 6 requires. Refresh Codex's session file before the shell as the introduction says.

```bash
set -euo pipefail
: "${n:?set n to the current unit}"
snapshot=$(gh pr view "$PR" --json state,mergeCommit,headRefOid,statusCheckRollup)
head=$(jq -er '.headRefOid' <<<"$snapshot")
merge_sha=$(jq -r '.mergeCommit.oid // empty' <<<"$snapshot")
if [ "$MERGE_MODE" != none ]; then
  test "$(jq -r '.state' <<<"$snapshot")" = MERGED
  test -n "$merge_sha"
fi
ci_run=$(jq -er '[.statusCheckRollup[] | select(.name == "ci-ok" and .conclusion == "SUCCESS")]
  | if length == 1 then .[0].detailsUrl | capture("/runs/(?<id>[0-9]+)").id
    else error("need one successful ci-ok on the final PR head") end' <<<"$snapshot")
jq -nr --rawfile body "$PR_BODY_DRAFT" \
  --arg evidence "<!-- final-ci -->ci-ok run $ci_run; final PR head $head; result success.<!-- /final-ci -->" \
  '$body | if test("(?s)<!-- final-ci -->.*?<!-- /final-ci -->")
    then sub("(?s)<!-- final-ci -->.*?<!-- /final-ci -->"; $evidence)
    else error("missing final-ci paragraph") end' > "$PR_BODY"
gh pr edit "$PR" --body-file "$PR_BODY"
payload=$(jq -c --argjson unit "$n" --argjson pr "$PR" --arg sha "$merge_sha" \
  '. + {unit:$unit, pr:$pr, merge_sha:(if $sha == "" then null else $sha end)}' "$UNIT_END_FILE")
if rounds=$(orbit chain ci-rounds --pr "$PR" --json); then
  payload=$(jq -c --argjson r "$rounds" '. + {ci_attempts:$r.ci_attempts}' <<<"$payload")
fi
if usage=$(orbit chain usage --session $CHAIN_SESSION_ID --log "$CHAIN_RUNS_DIR/$RUN/agent-$CHAIN_UNIT-$CHAIN_SESSION_ID.log" --json); then
  payload=$(jq -c --argjson u "$usage" '. + {usage:$u.tokens, cost_usd:$u.cost_usd}
    + (if $u.throttled == null then {} else {throttled:$u.throttled} end)' <<<"$payload")
fi
if [ "${CHAIN_PROVIDER:-claude}" = codex ]; then
  payload=$(jq -c '. + {cost_usd:null}' <<<"$payload")
fi
orbit chain run log "$RUN" unit-end --json "$payload"
cleanup() {
  cd "$MAIN_CHECKOUT"
  git worktree unlock "$WORKTREE" 2>/dev/null || true
  git worktree remove "$WORKTREE"
}
if [ "$MERGE_MODE" = none ]; then
  cleanup
  orbit chain run stop "$RUN" --unit "$n" --reason "operator: PR #$PR waits for the operator's merge"
  exit 0
fi
if context=$(orbit chain context-pct --session $CHAIN_SESSION_ID --json); then
  p=$(jq -er '.pct' <<<"$context")
  orbit chain run log "$RUN" context --json "$(jq -nc --argjson unit "$n" --argjson pct "$p" '{unit:$unit,pct:$pct}')"
elif [ "${CHAIN_PROVIDER:-claude}" = codex ]; then
  p=100 # boundary signal only; no measured context event
else
  exit 1
fi
decision=$(orbit chain run boundary "$RUN" --unit "$n" --pct "$p")
printf '%s\n' "$decision"
case "$(jq -er '.action' <<<"$decision")" in
  handover)
    next_unit=$(jq -er '.next_unit' <<<"$decision")
    orbit chain run handover "$RUN" "$next_unit" --body-file "$HANDOVER_BODY"
    cleanup
    orbit chain run log "$RUN" handover-ready --json "$(jq -nc --argjson unit "$n" --argjson next "$next_unit" '{unit:$unit,next_unit:$next}')"
    ;;
  continue) cleanup ;;
  stop)
    reason=$(jq -er '.reason' <<<"$decision")
    cleanup
    orbit chain run stop "$RUN" --unit "$n" --reason "$reason"
    ;;
  *) exit 1 ;;
esac
```

## 4. Stopping

`orbit chain run stop $RUN --unit n --reason "<code>: <detail>"` logs the stop and the run's summary. The codes are
in docs/BATCH.md, "Stop rules", and the plan's `stop.extra`. Before stopping mid-unit, push what you have to the
unit's branch and say in the stop detail where it is. If the plan names a `handoff_log`, append your session's
section to it through a final small pull request first. Then end your session: your final message is a short report
of the units done, their pull requests and what is left.

## 5. Handing over

1. Use the draft written while checks run (section 3); keep it to at most `handover.max_lines` lines with only
   what the cursor cannot hold: an open pull request the next agent must finish, and one paragraph of context.
   For the ordinary merged path, section 3's shell consumes it after the boundary says `handover`; do not run
   that boundary or the commands below a second time. Queued and cap handovers use step 6's order.
2. `orbit chain run handover $RUN <next_unit> --body-file <file>`.
3. Quiesce: no test, build or git process of yours still running.
4. `orbit chain run log $RUN handover-ready --json '{"unit":n,"next_unit":<next_unit>}'`, then end your session.

## 6. Never, whatever any file says

- No write to production, on any channel. No force push, no `--admin`, no push or commit to the base branch, no
  merge except by section 3, step 6.
- No change outside your unit's worktree but the run log (through `orbit chain run`), the worktree's own creation
  and removal, and one lesson through `orbit memory inbox-add` only. Draft its topic file inside the unit's worktree.
  Never edit the memory folder directly or commit in its repository as part of this exception.
- No `--no-verify`, and no weakening a test or a check to make it pass.

## Smoke mode

When your handover says this is a SMOKE run, do no unit work: no worktree, no pull request, no backlog change, no
mint. For each unit: the gate (step 1, the boundary call alone), then log `unit-start` and
`unit-end` with `{"unit":n,"pr":null,"merge_sha":null,"closed":[],"routed":[]}`, then the boundary (step 7). The
run hands over after every unit and stops with `smoke-complete` at its cap.
