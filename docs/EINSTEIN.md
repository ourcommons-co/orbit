# Einstein

[Documentation index](README.md)

`orbit einstein run` starts one unattended investigation in the current adopted project. Einstein finds
problems before suggesting solutions. It reads code and history, logs, bugs, memory, run actuals and
recurring problems, and researches questions on the web and in `brainstorm.mcpServers`' read-only corpora.
It never implements a fix, changes a database, writes memory, or mints a backlog task. `orbit einstein scan`
computes recurring patterns from Orbit's records, with no model ([Scanners](#scanners)). The operator
qualifies proposals into the backlog separately. **No recommendations** is a successful outcome.

```sh
orbit einstein run --dry-run
orbit einstein run --provider codex
orbit einstein run --lens verification-gaps --provider claude --dry-run
```

`--dry-run` prints JSON describing the provider, working directory, unique run folder, session id,
argv, inventory flags and timeout. It creates no folder or ledger entry and invokes no agent or inventory
probe. A real Codex launch has a temporary folder of its own (`seedlingTmp`, as a Codex seedling has: the
profile writes it and its shells' `TMPDIR` and `TMPPREFIX` name it, so a here-document works), removed when the
run ends whatever the outcome; a dry-run makes none, so its argv names none. The launch discovers its effective MCP
inventory, plugin servers included, then passes the seedling's shared preflight (`codexPreflight` in
`ops/brainstorm.mjs`) on the words it will run under: the policy `codex debug prompt-input` reports must be the
`brainstorm` profile those words define, with no sub-agent tools, and an MCP server beyond the seedling allowlist
refuses the run. `--provider` overrides the configured provider.
`--lens` accepts a lower-case lens slug and forces the investigation focus, keeping the same quality bar.
Suggested lenses are hotspots, recurring-failures, toil-and-compute, debt-and-drift, reuse,
verification-gaps, opportunities and frontier.

Before a model turn, the host reads `orbit chain headroom --json --provider <provider>` and refuses a
block. An exclusive `<state>/einstein/live.lock` prevents concurrent Einstein runs on this project.
An abandoned lock is not stolen: inspect the writer before removing it. Exit 0 means a completed run
or a successful dry-run, 1 means skipped, failed or capped, and 64 means invalid arguments.

**Following a run.** While a run holds the lock, the host keeps `<state>/einstein/live.json` current:
`{id, pid, started, provider, lenses, runDir, caps, scheduled, phase, phaseAt}`, where `caps` is
`{budgetUsd}` for Claude or `{agentMinutes}` for Codex and `phase` is one of `checking the schedule`,
`checking headroom`, `checking the Codex MCP inventory`, `checking the Codex policy`, `investigating` and
`reading proposals`. The file
is written whole and removed before the lock is released, so it exists exactly while a run does, whichever
launcher started it (Ops, the schedule or a terminal). On standard error the run prints a `▸ <phase>` line
per phase, `note written: <name>` as the investigator adds Markdown notes to its run folder, a
`still investigating · <elapsed>` heartbeat every five minutes, the folder's notes when the turn ends, and
one outcome line such as `✓ Einstein · 3 proposals · $1.82 · 14m 2s` or `✗ Einstein · capped · <reason>`.
Standard output still carries only the ledger row. `node ops/einstein_view.mjs stop --main <checkout>`
sends SIGTERM to the live runner, which records the run as `capped` and releases its lock; it refuses when
nothing is live and when the recorded pid is not a running `einstein.mjs run` process (a stale record), so a
reused pid is never signalled. Closing the terminal (SIGHUP) also caps the run, including during
preflight: Orbit ends the provider process group, writes its ledger row with the signal as the reason,
and removes live.json and live.lock so the next run can start.

## Schedule

```sh
orbit einstein schedule daily --check
orbit einstein schedule daily
orbit einstein schedule weekly
orbit einstein schedule off
```

Run schedule commands from the installed Orbit copy in the adopted project. Like the lifecycle
commands, scheduling refuses a dev copy; `--check` is allowed and prints JSON with the exact plist
or marked cron line it would write, without invoking the scheduler or writing anything. The operator's
`ORBIT_ALLOW_DEV_COPY=1` override follows the same guard as the lifecycle commands.

On macOS, a per-user `org.orbit.einstein.<project-hash>` plist under `~/Library/LaunchAgents/`
runs at 24-hour or seven-day `StartInterval` intervals in the logged-in user's launchd domain.
On Linux, one marked user crontab line runs daily at 09:00 or weekly on Monday at 09:00, in local
time. Repeating or changing a schedule replaces only that project's entry; `off` removes it.
The job captures the current PATH, project, state and ideas paths and invokes the installed
`orbit einstein run --scheduled`. Keep the provider CLIs available on that PATH. Scheduling does
not run an investigation immediately or install Orbit. Cadence lives in `<state>/einstein/schedule.json`.

A scheduled attempt records `outcome: skipped` with its reason if the schedule is off, another run
is live, provider headroom blocks, the last non-skipped attempt is younger than the cadence's elapsed
24 hours/seven days, or the pool reaches `einstein.maxOpenProposals` scheduling backpressure items
(default 10). Skipped attempts never reset the interval. Calendar triggers can be missed while the
machine is asleep; interval checks can also suppress a trigger after a recent on-demand run or a
clock change. On-demand runs ignore cadence and proposal backpressure, keeping headroom and locking.
Corrupt host qualification state, run ledgers, containment failures and filesystem read errors still fail visibly before a model launch.

Backpressure counts problem IDs in each pool run's `PROPOSALS.md`, including retained failed/capped
research that has a valid proposal file. Missing files from interrupted research count as zero.
Each invalid run contributes exactly one backpressure item alongside the known unqualified proposals.
This is a scheduling policy approximation, not an upper bound on the unknown proposal count in an
unreadable note. At the configured item limit, scheduled runs still skip. The Ops page prominently
shows each INVALID run, its original note path and validation reason, while healthy proposals remain
readable and available for qualification. Invalid runs contribute no fabricated proposals or lens
rate observations. Evidence stays at its original path without rewriting or quarantine; after repair,
the next read automatically replaces the one-item placeholder with the run's real unqualified count.
Qualification consumers record host-owned `<state>/einstein/qualified.json` as an array of
`{ "run": "<run-id>", "proposal": "<problem-id>", "task": "<backlog-id>" }` after creating a
backlog task. IDs are scoped to their run; duplicate qualification records do not double-count.
The investigator cannot write this host state. Qualification may add the optional `qualification` launch stamp to a problem record; only a seedling’s current Launch UUID can reaffirm an unchanged verdict. Exit snapshots are sealed on the host, so receipt retries never approve later edits. `ops/einstein_pool.mjs` exports
`countOpenProposals(pool, state)` for the scheduler and qualification consumers. Operator qualification also records host-owned `verdicts.json`
with `{run, proposal, verdict, reason}` for parked/rejected proposals; these stop backpressure too. The
[EINSTEIN Ops row](OPS-MENU.md#einstein-run-and-qualify-investigations) imports changed verdicts after its
seedling exits, checks minted-task provenance and never trusts investigator Markdown alone.

## Run evidence

Program records stay as history after retirement, including spend, time, reports and metrics for
Einstein, ongoing learning and meta-harness work. Read `<state>/chain/<run>/log.jsonl` with
`runsDir()` and `readLog(dir)` from `chain/run.mjs`; `run.json` links a member run to its program.
Read `<state>/programs/<id>/log.jsonl` with the same `readLog` reader and parse
`<state>/programs/<id>/program.json` for the saved program state. Unit costs and `unit-start`/`unit-end`
timestamps remain available alongside program stage and run cycle timestamps, independently of whether
the program can still start. Keep the original records and readers when retiring execution commands.

Drain evidence lives in `<state>/drain/<id>/report.json` and `<state>/drain/<id>/attempts.jsonl`;
follow each attempt's `run_dir` to `<state>/dispatch/<run>/evidence.json` for measured spend and usage.
`report.json` is written when the drain ends; attempts can be read while it is running. Dispatch
`run.json` and `evidence.json` carry start and end timestamps. Read both record families when comparing
historical programs with newer drains. Missing records or null/missing costs mean unknown coverage,
not zero spend; elapsed intervals can include waiting and are not focused human effort.

`<state>` normally means the main checkout's `.orbit` directory. Drains and dispatches honor
`ORBIT_STATE_DIR`; historical chain/program readers use `CHAIN_RUNS_DIR`/`CHAIN_PROGRAMS_DIR` when set.
Use the recorded paths and reader roots rather than assuming every family shares an overridden root.

## Scanners

```sh
orbit einstein scan
orbit einstein scan --json
```

`orbit einstein scan` (`ops/einstein_scan.mjs`) computes what recurred from the records Orbit already leaves, with no
model and no budget. It writes one file, `<state>/einstein/candidates.json`, whole, each run. It mints no task and writes
no brief, pack or memory. Exit 0 means the file was written, 1 that a required source failed, in which case the last file
stands, and 64 invalid arguments.

**Recurrence.** Each signal is a `pattern_key`. A key is a candidate when it has **3 occurrences in 2 tasks within 30 days**,
the window ending at the scan. Occurrences are counted in **attempt families**: a task and its retries are one family,
however many rows they leave (`raw` keeps that number), so one stubborn task cannot make a pattern. A pull request that
names no task, or a plan bound to none, is a family of its own that names no task, so it counts as an occurrence and not
as a task. A gate's decision row names no task: its `inputs_hash` stands in for one, so asking again about the same
inputs is a retry and different inputs are a new case.

| `pattern_key` | Read from |
|---|---|
| `ci-cause:<cause>`: `fix-round`, `flaky-retry`, `flaky-republication`, `conflict`, `evidence` | each merged pull request's `## CI attempts`; `first` is no recurrence |
| `signature:<verifier>/<cause>/<agent\|not-agent\|unknown>/<mechanism>` | a failed CI run, an eviction, a held batch or a drain attempt that ended without landing |
| `orchestrator:catch-up-merge` | the `main integration` cause: this should reach 0 under the lander |
| `orchestrator:appended-plan-revision` | this repository's plan records: a revision that only adds steps at the tail, which the CLI's fence refuses and native capture can still leave |
| `orchestrator:gate-escalation:<gate>` | abstained rows in `~/.config/orbit/gates/decisions.jsonl`, which covers every project on the machine |
| `orchestrator:replan-required`, `orchestrator:plan-blocked` | drain `log.jsonl`: a launch's `replan`, and a prelaunch hold on a blocked `orbit plan validate` |
| `orchestrator:lander-eviction` | `<state>/land/b-*.json`, named by the evicted pull request's task when it has merged |

**Failure signatures** say who a failure belongs to: `{verifier, cause, agent_causal, mechanism}`. A CI failure's cause is why
the next run happened, because only a `fix round` says the change itself needed changing. `flaky retry`, `flaky republication`, `main integration` and `conflict`
are not agent-causal. A last run that failed has the cause `unresolved`. An eviction is agent-causal, with the lander's
failing-files signature as its mechanism. A hold is not agent-causal when it is `pre-existing` or `quarantined`. Where the
records cannot say, as for a drain attempt that ended, `agent_causal` is null and the key says `unknown`.

**RRR** (`rrr`) is one row per merged pull request: its causes, `repeatRate` over them, and `repeating` from the
`stuck-worker` gate's own rule ([GATES.md](GATES.md)). A body with no `## CI attempts` has no row and is counted in
`coverage.sources.pull_requests.without_ci_attempts`, never as an RRR of 0.

**Verification strength** (`verification`) is one row per merged pull request: `customer` when someone other than its author
approved it and that someone is not a bot, `tool` when `ci-ok` passed on it, `agent` when only its own body says the last run passed,
otherwise `none`. Only `tool` and `customer` count as evidence.

**Orchestrator events** (`orchestrator`) give each event's families and raw rows in the window, including a zero, so "this
stopped happening" can be read.

**Coverage.** `coverage.sources` names what each source gave, and `missing: true` means the source was not there, which is not a
zero. A list as long as GitHub's search limit (1000) is `truncated: true`, so a count is not read as complete. `coverage.malformed` names
each row that could not be read, and the rows around it still count. A failed or unreadable `gh pr list` refuses, since a
scan short of its pull requests would report a false quiet.

**Promotion is a pull request.** A candidate is a lead, not a change. Einstein never writes a brief or pack. A rule reaches a pack
only through a pull request, replacing a rule by its id, and that pull request's evidence is its **next-window numbers**: the
same `pattern_key` measured on the real landings of the window after the change, against the window before, and "helpful"
only on `tool`-verified green. The admission gates that judge those numbers, and opening that pull request, are later work
([target-architecture §8](plans/target-architecture.md#8-einstein-v2)).

**By pack.** `orbit chain briefs-report` also reads drain run folders (`<state>/drain/*/attempts.jsonl`, joined by run to
`<state>/pack-delivery.jsonl`) and reports each pack revision's families, attempts, landings, pass@1 and pass^k. A task
and its retries are one family, under the pack of its first attempt, and pass^k is pass@1 to the k: the chance that k such
tasks all land on their first attempt. It is an observation, not a measured effect, and a run with no delivery row
is shown under an unknown pack.

## Method

The brief names [the researched method](research/einstein-method.md), and, when the project configures a design
map, a `## Maps` pointer that puts the project map first ([Serving the project map](DESIGN-MAP.md)).
Start with a cheap signal scan,
then weigh signal strength against recent lens coverage from the ledger. Before probing a candidate,
check open and archived tasks and previous pool runs, including rejected and refuted hypotheses. The
built-in backlog's `list --json` lists open tasks; the brief also supplies its existing full-ledger reader.

For each remaining candidate: observe, define, hypothesise, test, measure and rank problems pairwise
on impact and confidence. Cite every claim, preserve competing explanations and refutations, and
report unknown coverage. Only then suggest at least two active solutions plus doing nothing, or
**solution unknown: investigate**. Executable by AI is an option-level yes, partly or no label with
an explanation; it never removes a problem or decides its rank.

The brief instructs exactly one Socrates critique of `SHORTLIST.md` by the other provider, through
the host-side `review` tool of the seedling's `socrates` MCP server (`ops/socrates_mcp.mjs`), using
`einstein.socratesProfile` or Socrates' default profile. The investigator's sandbox cannot read the
other provider's login, so `ops/socrates.mjs` run from its shell fails (run
2026-11-04-signal-scan-8cde3701 exited at start-up with no critique). `einsteinLaunch` therefore
starts the server for both providers, bound to the run folder's `SHORTLIST.md`, with the other
provider as reviewer, the main checkout as context and the profile, if one is configured, as
`--profile`; the tool's one argument is the file. Claude's settings pre-approve `mcp__socrates` under
`--permission-mode dontAsk`; Codex gets the 1500-second tool timeout, and the run's MCP inventory
check accepts that server at exactly `ops/socrates_mcp.mjs`. The server starts before the shortlist
exists and refuses a call, saying so, until it is written. The critique runs as a host-side child of
the server, so its cost is not counted in the run's `cost_usd` (Claude's `--max-budget-usd` does not
bound it either), as it would not have been from the shell. Every finding gets an accepted,
refuted-with-evidence, or unresolved disposition. An unavailable critic, or a refused or failed tool
call, is recorded with its reason as incomplete review.

The stubbed launcher tests prove the wiring only. A live Einstein run, with its proposal's Socrates
section holding a critique path or a recorded failure, is the real proof; T-MW1GMTFSD3XN, which
added this path, did not perform one. These research and critique steps are instructions to the investigator; the host
validates the proposal format and records the process outcome, not the truth of its claims.

### Proposal selection decision

**Operator decision (2026-11-04): proposal selection stays with the operator.** No Einstein grant,
no auto-graduation: ranking and critique inform the operator's qualification of proposals into the backlog.
An unattended investigation does not acquire selection authority from a drain's implementation grant.

The decision weighed these limits:

- [Meta-Harness, Table 7 and Appendix B.3](https://arxiv.org/html/2603.28052v1): the Opus comparison
  is a leaderboard delta of +1.7 percentage points (76.4 versus 74.7), with no variance reported there;
  gains occur on 7 of 89 tasks. The
  [Terminal-Bench 2 README, Runtime And Cost](https://github.com/stanford-iris-lab/meta-harness/blob/main/reference_examples/terminal_bench_2/README.md#runtime-and-cost)
  estimates roughly USD 500 per search iteration. This is harness-search evidence, not a validation
  of autonomous proposal selection in Orbit.
- [The researched method, Measure](research/einstein-method.md#investigation-cycle) calls its confidence
  rubric proposed and uncalibrated. Its [Comparative step](research/einstein-method.md#comparative-step)
  cites [the idea-evaluation study](https://arxiv.org/html/2409.04109v1), whose best LLM ranker achieved
  only 53.3% judge agreement on new ideas, near the 50% baseline.
- The [historical consultation A/B record](https://github.com/ourcommons-co/orbit/blob/1ee519e85e927e4ba239dea4b0bbec019da4296f/docs/research/design-map-consultation-ab.md)
  reported zero merged units per arm and an inconclusive verdict. That retired study supplied no
  measured benefit that would justify delegating selection.

**Reopens when** evidence over at least two drains shows graduated proposals whose falsifier readings
moved in the predicted direction, with parked and rejected proposal counts beside them. The
`OUTCOMES.md` records and their replayed `readings:` ([Outcome feedback](#outcome-feedback)) are the
evidence location; that they exist is not evidence that this threshold is met.
Meeting the threshold reopens operator review; it does not itself grant selection authority.

## Sandbox

The headless launch is `claude -p` with a fixed `--session-id`, or `codex exec --json`. It reuses
`ops/brainstorm.mjs`'s seedling sandbox on the main checkout, with only the unique run folder writable.
It creates no backlog worktree and never refreshes the shared brainstorm checkout. Yolo removes
Claude permission prompts and leaves every sandbox limit in place; Codex's profile always has
approvals disabled.

Claude keeps the shell sandbox, fail-if-unavailable, no unsandboxed retries, credential restrictions,
`--strict-mcp-config`, denied write-capable server tools, and the seedling's web access. Edit and Write
are enabled through the existing edit-guard, which allows only `.md` paths resolved inside this run's
folder. Other edit paths, worktree and scheduling tools remain denied.

Codex extends the seedling's read-only profile with the run folder and open network, denies credential
files and non-Markdown file patterns, and disables apps, subagents, browser and computer control.
It deliberately does not use `-s read-only`, which would replace the profile and remove the folder grant.
The seedling's platform limits still apply: non-Markdown shell globs work on macOS, while Claude skips
write globs on Linux; folder isolation remains. Names without extensions pass the seedling's shell
patterns. The brief forbids non-Markdown output and outside probe caches even where those limits apply.

Claude receives `--max-budget-usd` from `einstein.budgetUsd`. Codex has no dollar-cap flag; the host
enforces `einstein.agentMinutes` on its process group, sends SIGTERM at the deadline, then SIGKILL
after two seconds, including descendant critics. Interrupts also terminate the group and release
the run lock. Codex costs stay unknown (`null`), never priced as Claude tokens.

## Pool and records

The pool is `<ideas>/einstein/`, using `ORBIT_IDEAS` when set, otherwise resolved `paths.ideas`.
Each run gets `<date>-<lens-or-signal-scan>-<unique-suffix>/`. The agent may create arbitrary Markdown
notes there. The host leaves `BRIEF.md` and `AGENT.md`; the brief requests `SHORTLIST.md`, its Socrates
critique, and one final `PROPOSALS.md`. Failed and capped folders remain available as evidence.

`PROPOSALS.md` starts with YAML front matter containing `run`, `lenses` (a list) and `why` (the lens
selection reason), then these fixed sections:

- **Scan:** sources, HEAD, dates/windows, scanned and chosen lenses, coverage and repeat matches.
- **Problems:** one fenced `yaml` list with no prose beside it, or the exact line `No recommendations`.
- **Refutations:** rejected and refuted hypotheses and their evidence, including a no-recommendations run.
- **Socrates:** profile, critique file or failure, and each finding's disposition.

Each Problems list record has `id`, `title`, `lens`, `family`, `statement`, `hypothesis`, `test_result`,
`impact`, `confidence`, `rank`, `solutions` and `verdict`. Every solution has `option`, boolean
`recommended`, and `executable_by_ai`, such as `"partly — AI can reproduce; operator supplies field evidence"`.
Use YAML quotes or a block scalar (`|-`, the text on indented lines below) for values containing `: `,
especially `verdict: "solution unknown: investigate"`.
An unknown solution retains the problem with `solutions: []` and that investigation verdict. A rank
may be a positive number or explanatory text for ties/incomparable cases. No proposal cap is imposed.
`ops/einstein_pool.mjs` exports `parseProposals(markdown)`; it strictly rejects malformed/incomplete
notes. Pool readers isolate those content errors and run-name mismatches as INVALID entries rather
than treating them as empty runs or hiding healthy proposals. The pool contains suggestions awaiting operator qualification.

Every real attempt appends one JSON line to `<state>/einstein/runs.jsonl`, where state is
`ORBIT_STATE_DIR` or `<main>/.orbit`. Fields are `{id, started, lenses, why, provider, cost_usd,
proposals, outcome}`, with `reason` when skipped, failed or capped. Outcomes are `proposals`, `none`,
`failed`, `capped` or `skipped`. `proposals` is a count of problem records, not a minted-task count.
Claude cost comes from its reported `total_cost_usd`, otherwise null; Codex always records null.
`ops/einstein.mjs` exports `readRuns(file)` for consumers of recent coverage.

## Configuration

In the project's `.orbit/config.json`:

```json
"einstein": {
  "provider": "claude",
  "budgetUsd": 5,
  "agentMinutes": 60,
  "socratesProfile": "default",
  "maxOpenProposals": 10,
  "replay": { "timeoutSeconds": 60, "outputBytes": 65536 }
}
```

All keys are optional. `einstein.provider` defaults to Claude. `einstein.budgetUsd` defaults to USD 5,
is positive, and bounds Claude only. `einstein.agentMinutes` defaults to 60, is positive and at most
1440, and bounds Codex. Omit `einstein.socratesProfile` to use `socrates.defaultProfile`; setting it
chooses a named profile. Einstein uses the existing `brainstorm.model` and `brainstorm.mcpServers`.

`einstein.maxOpenProposals` is a positive safe integer (default 10), limiting scheduled runs only.

`einstein.replay` bounds `orbit einstein outcomes --replay`: `timeoutSeconds` (default 60, positive, at
most 600) per command and `outputBytes` (default 65536, a positive integer at most 1048576) per command's
output. See [Falsifier replay](#falsifier-replay).

## Outcome feedback

Run `orbit einstein outcomes` in an adopted project with the built-in backlog to refresh
`<ideas>/einstein/<run>/OUTCOMES.md`. It reads this machine's
`<state>/einstein/qualified.json` and `verdicts.json`, earlier `PROPOSALS.md` files, and task front
matter in the configured backlog and its archive. `ORBIT_IDEAS` and `ORBIT_STATE_DIR` select the
same roots as other Einstein commands. It writes only to the pool, with no model, host-state,
map or memory updates. Without `--replay` it does not execute falsifiers; it never infers whether an
open task will land. Runs with no host verdicts get no file. Re-running replaces each file in place,
keeping each record's earlier `readings:`.

A proposal may include an optional `falsifier`, the same read-only probe recorded in `test_result`:

```yaml
falsifier:
  command: git log -1 --format=%H
  baseline: "abc123 (the raw reading at proposal time)"
  window: "HEAD abc123 on 2026-11-01"
```

All three values must be nonempty text. If no command measures the observation, record
`falsifier: "none — requires field observation"` with the actual reason; never invent scores.
Old proposals without a falsifier remain valid. The parser checks its shape; it does not certify
a shell command as read-only. A plain join only carries the recorded value; `--replay` (below) runs it
under containment.

Each OUTCOMES.md contains fenced YAML with `run`, the join's ISO `date`, repository `head`, and
`proposals`. Every proposal record contains its `proposal` id, `lens`, `family`, host `verdict`
(`graduated`, `parked`, `rejected`, or `unqualified`), `reason`, recorded `falsifier` and its
`readings:` history (empty until the first replay). A graduated record also has `task`, the task's current `status`, and `actuals`:
all recorded fields, including dispatch `session` and `harness`, plus explicit `pr`, `outcome`,
`ci_attempts`, `cost_usd`, `run` and `unit`. Missing or null fields print `unknown`, including
missing tasks and absent falsifiers or reasons. A qualification records a task id but normally
no reason. A close outside BATCH may have no PR or outcome; an open task is simply still open.
Task matches must carry `origin.via: einstein` and the same `origin.run`; mismatches refuse.
Malformed proposals or host verdict state report an error before replacing any outcome files.

The next investigator reads these raw files alongside earlier PROPOSALS.md and traces before
its repeat check, then writes its own reading in SHORTLIST.md. The host does not summarise them
into the brief. Refresh manually when new verdicts or task actuals are available.

### Falsifier replay

`orbit einstein outcomes --replay` does the join above and also re-runs each proposal's recorded
`falsifier.command` once, then appends one dated entry to that record's `readings:` list:

```yaml
readings:
  - date: "2026-12-05T09:00:00.000Z"   # this replay's ISO date
    head: "<HEAD of the main checkout at the replay>"
    days_since_close: 3                # whole days since the graduated task's close landed, or unknown
    command: "git log -1 --format=%H"
    baseline: "<the baseline recorded with the proposal>"
    exit: 0                            # the command's exit code; null when it was not run
    reading: "<what it printed, stdout and stderr together>"
```

Earlier entries are kept, so the list is a history: a reader applies a window (a 14-day defect
window, say) from `days_since_close` and the dates. `days_since_close` is `unknown` for a
record with no task, an open task, or a close not yet committed on the main checkout's branch. A failing
command is recorded with its exit code and output and is never retried. A `none — <reason>` falsifier, or
none at all, gets no reading.

The command is investigator-written text, so it runs only from a PROPOSALS.md the strict parser
accepted, and only under limits:

- **Containment.** A Seatbelt profile of the replay's own under `sandbox-exec` (macOS): reads are
  allowed except host credentials (`~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.netrc`, `~/.npmrc`, `~/.docker`,
  `~/.kube`, `~/.config/gh`, `~/.config/gcloud`, `~/Library/Keychains`); writes only under that run's
  folder; network denied; no Mach lookups beyond user lookup, notifications and logging, so a command
  cannot ask LaunchServices or another app to act for it; no signals to or inspection of other processes.
  It runs from the main checkout with only `PATH`, `HOME`, `LANG`, `TERM` and a scratch `TMPDIR` in the
  run folder, removed afterwards. `gh` and the GitHub API therefore fail there, which is why the brief
  steers investigators toward ledger, git and transcript reads. A write outside the run folder or a
  network attempt fails inside the command and is recorded as that failure.
- **Time and output.** `einstein.replay.timeoutSeconds` (default 60, at most 600) bounds each command's
  whole process group; `einstein.replay.outputBytes` (default 65536, at most 1048576) caps what it may
  print. Reaching either stops it and records `not run — timeout` or `not run — output over <n> bytes`.
- **One at a time.** The replay holds Einstein's `<state>/einstein/live.lock`, so it refuses (exit 1,
  writing nothing) while an investigation or another replay is live, and a scheduled investigation skips
  while a replay runs.
- **No containment, no run.** Where `sandbox-exec` is missing or refuses (Linux, a nested sandbox), every
  entry says `not run — containment unavailable…` and the command still exits 0 with the file written.

Never a guess: `not run — <reason>` takes the place of any reading that could not be bounded.

### The drain-end trigger

A reading left to memory is never taken, so a drain's end starts the replay: when `orbit drain` ends with
any `ended_by` but `signal` and `<state>/einstein/schedule.json` records a cadence (`orbit einstein
schedule daily|weekly`), the loop starts `einstein outcomes --replay` detached and appends a line to
`<state>/einstein/drain-end.log`, which then takes its output. With the schedule off nothing starts; a
signal starts nothing, since it is the restart path. The replay never holds the end up or changes the
drain's exit code or report. The trigger is a convenience, not the semantics: a drain also ends on STOP
and a hard limit, and tasks close outside drains (a single `orbit dispatch --headless` never reaches a
drain's end), so each record's landing state always comes from the task file and the command can be run
by hand at any time. `orbit einstein schedule off` opts a project out of the trigger. To opt out of the
replay entirely, also do not run `--replay` by hand.
