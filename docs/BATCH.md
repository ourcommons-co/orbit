# BATCH: orchestrator-led batch runs

[Documentation index](README.md)

The BATCH chain engine (`chain/`) runs a large batch of a project's work as a supervised chain of
headless agents: the **plan** a batch is written in, the **run** state a chain keeps, the **unit
loop** each agent follows, and the **run-log event contract** a watcher (the Ops PROGRAMS tiles,
`wt chain`) relies on. The engine knows nothing about any one project or batch: everything
project-specific comes from the project's Orbit config (`chain` in `.orbit/config.json`,
docs/CONFIG.md) and its adapter (docs/ADAPTER.md), and everything batch-specific from the plan.

`run.mjs` below is `orbit chain run`.

## 1. What a project supplies

- **Briefs** (`chain.briefs`): the agent brief every agent follows (`agent`), the supervisor's
  brief (`supervisor`), and optionally a standard unit brief for batches of ordinary backlog work
  (`backlogUnit`). They are the project's: how its agents land work, close tasks and stop.
- **Plans** (`chain.plans`): the folder holding `<batch>/PLAN.md` files, landed on the base
  branch before a run.
- **A standing grant** (`chain.standingGrant`, optional): a file and the terms that put a plan
  outside it. `orbit chain start` records it as the run's grant for a plan inside it.
- **Stop codes** (`chain.stopCodes`, optional) on top of Orbit's standard ones, and the
  supervisor's model (`chain.supervisorModel`).
- **Or Orbit's defaults**: `chain/briefs/AGENT.md`, `SUPERVISOR.md` and `BACKLOG-UNIT.md` are generic briefs for a
  project on Orbit's built-in backlog (docs/CONFIG.md), whose agents land each unit through a pull request they
  merge once its checks pass (`authorisation.merge: coordinator`). Ops → PROGRAMS → New program uses
  `chain/program_brief.mjs` by default to plan and coordinate these runs (docs/PROGRAM.md).
  Orbit's own config uses these defaults, with `batches/` as its plans folder. Where `landing.authority: lander`
  and the standing grant select the `lander` handoff, workers pin their head, apply `ready-to-land` and finish
  without polling or merging. A push cancels that PR's superseded CI run. Orbit's own repository has set
  `landing.authority: agents` since 2026-11-11, while the lander is fixed (docs/plans/pr-pipeline.md); its standing
  grant still names the `lander` handoff, so a run under that grant waits for the setting to return.
  Other adopters choose their own landing authority (docs/LAND.md).
- **Its own judgement** through the adapter: which backlog rows are free to hand out, the base
  branch's CI, which open PRs hold which tasks (the pre-flight's DROP class and lock warnings).

### CI concurrency budget

Orbit's own workflow (`.github/workflows/test.yml`) runs once per merge commit on `main` and once per push on a
branch, and merges to `main` are serialised, so at most two `main` runs overlap: the tail of the previous merge's
run and the new one. A normal pull request runs `scope`, `prescreen` and `ci-ok`: three executed jobs, one at a time. `prescreen` is one Ubuntu runner, bounded at 25 minutes, over what `orbit test affected` selects, every
changed test file and the floor (docs/REVIEW.md); selection that falls open replaces it with the three Ubuntu shards. The Ubuntu setup installs zsh beside ShellCheck so `static-safety.test.mjs` parses the
zsh layer before merge. macOS runs no pull request and, since 2026-11-11, no landing tree either (docs/REVIEW.md): a push
to `main` or `land/**` and a merge group run the Linux matrix, and `test-macos-full` runs the whole suite on the schedule
and on request. The Darwin subset, `test-macos-subset`, sits behind `MACOS_ON_LANDING` in `ci-ok`'s env, `'false'`; set it
`'true'` and restore the job's `if:` to put the subset back on every landing tree. Those
two crons have their own concurrency group, so a main push never queues behind one. Only a pull request's run is cancelled
by a newer one; a `land/**` run keeps going, since it is the verdict on the tree a lander is about to land.
The macOS runner is selectable with `${{ vars.CI_MACOS_RUNNER || 'macos-latest' }}`. An unset or empty
repository variable keeps GitHub-hosted macOS; a custom value is one exclusive macOS runner label (not JSON or
a comma-separated label list). The first step of both jobs checks `RUNNER_OS` and Darwin before checkout; checkout does
not persist its token. A pull request with no macOS execution is not tested-tree proof, so main runs its shards after
every one, a fall-open run included. (Until 2026-11-06 macOS ran on every pull request, and GitHub's hosted-Mac capacity
bounded how many could be in flight; neither placement since puts a Mac on a pull request.)
Changing the runner does not relax `chain/base-verdict.mjs`, job-level skipping or the single `ci-ok` verdict.
No runner or variable is provisioned by this workflow change.

Full suite jobs have a 30-minute execution limit; `scope`, `ci-ok` and PR-body lint have five
minutes, and backlog checks ten. Recent suite p90s were 13–17 minutes; the cap bounds a measured six-hour hang
without turning timeout into success. Investigate legitimate overruns before changing the bound. These are
execution limits, not queue deadlines or monthly budgets. See the [October cost audit](research/actions-cost-2026-10.md).

With a custom label the workflow keeps unreviewed code off the machine. `test-macos-full` runs on the schedule and on a
`workflow_dispatch` whose ref is `refs/heads/main`; a dispatch on any other ref is skipped, `scope` prints a notice
saying why, and `ci-ok` accepts the skip. `test-macos-subset` never runs while the label is custom, whatever
`MACOS_ON_PR` and `MACOS_ON_LANDING` say, so a pull request, a `land/**` push and a merge group never reach the
machine and `ci-ok` does not wait for a job that was never started (it reads the variable as `MACOS_OWNED`). Leave
`MACOS_ON_LANDING` at `'false'` with an owned runner: `chain/base-verdict.mjs` reads that flag from the file and cannot
see the variable. With the variable unset every rule is as before. (tests/ci-macos-placement.test.mjs evaluates both
conditions over every event, ref and flag.)

#### Switching on an owned macOS runner

The full suite is about 18 runs in 4.5 days at about 19 minutes each (measured 2026-11-06 to 2026-11-11), well inside
one machine, and GitHub [does not bill self-hosted runner usage](https://docs.github.com/en/actions/concepts/billing-and-usage);
hardware, maintenance and the remaining hosted Linux jobs still cost money. Hosted macOS for that suite is about $52 a
month on the schedule and $89 on request at that pace (job minutes at $0.062, not billing figures). Do the steps in
this order; the variable comes last, so nothing runs on the machine before it has passed.

1. **A dedicated account or a rebuilt machine.** A dedicated user and `--ephemeral` registration alone do not isolate
   a job: an ephemeral runner serves one job and unregisters, but does not wipe the host. Use a disposable VM or a
   machine you can rebuild, with no operator home, keychain, SSH agent, cloud credentials, production access or peer
   worktrees on it. Only code already on `main` runs there, but the suite executes that code's scripts.
2. **One exclusive label.** Register one macOS runner under a label no other runner carries (for example
   `orbit-mac`). The variable takes that one label, not JSON or a comma-separated list.
3. **A runner group restricted to this repository**, holding the runner.
4. **Run `node ops/macos_runner_check.mjs` on the machine**, as the runner's account, from a checkout of Orbit
   (`--work <folder>` names the runner's work folder, default `~/actions-runner/_work`; `--json` prints the same as one
   object). It exits 0 only when the machine qualifies and otherwise names each failed requirement on its own line:
   Darwin; Node 22 or newer, git, zsh, Python 3, ripgrep and ShellCheck on PATH; `osascript` compiles a script;
   `sandbox-exec` runs a child under a deny-default profile; an empty work folder; and none of the operator's account
   on it: no installed Orbit copy, no `gh` login, no SSH agent socket, no Claude or Codex credentials folder.
5. **Set `chain.headroom.macosConcurrency` in `.orbit/config.json` to the number of owned runners** (one), so the
   pre-flight's `ciWarnRuns`, derived from it, stops assuming five hosted jobs.
6. **Set the variable last:** `gh variable set CI_MACOS_RUNNER --body orbit-mac`.
7. **Watch the first scheduled run** (or dispatch one on `main`): that `test-macos-full` starts on the machine, passes
   in about the hosted time, and leaves the work folder to be cleaned before the next job.
8. **The way back is unsetting the variable:** `gh variable delete CI_MACOS_RUNNER`. Future runs select hosted macOS
   again; changing it does not reroute a job already queued, so cancel those and start a fresh run on the same head.
   Never treat a cancelled or pending run as green.

There is **no automatic availability fallback**, and an offline runner costs less than it did while macOS ran on every
pull request. An unavailable label queues the full-suite job for up to
[24 hours](https://docs.github.com/en/actions/reference/runners/self-hosted-runners#routing-precedence-for-self-hosted-runners).
Version tags wait, since each needs a green full macOS run. `ci-ok` and the lander do not: a pull request, a landing
tree and a merge group run no macOS job, so merges are not held by the runner. A scheduled or requested run's `ci-ok`
waits on its `test-macos-full`, which is the only thing waiting. Hosted fallback also needs available Actions billing
capacity. The independent placement rollback (`MACOS_ON_PR`, `test-macos-subset.if`) stays the documented two-line
change; do not combine it with runner qualification.

Ubuntu setup suspends needrestart during the apt install because the apparmor upgrade on the hosted ubuntu-24.04 image makes it restart php8.3-fpm, which times out after 90 s; nothing the suite uses is restarted, and the step reloads the bwrap profile itself.
A main push without verified reuse or merge group runs scope and all three Ubuntu shards, then `ci-ok`: five executed
jobs in total, at most three at once (six and four with the Darwin subset placed on landing by `MACOS_ON_LANDING`).
Ubuntu shard 1 keeps the named scan, adopt and propagation acceptance
steps for separate failure labels. Each Ubuntu functional step expands `tests/*.test.mjs` and excludes exactly
`tests/scan.test.mjs`, `tests/adopt.test.mjs` and `tests/propagation.test.mjs`, which those named steps already run.
The full macOS run drops the three named steps and runs the complete glob in its functional suite, allowing those files to
overlap the rest of the suite instead of adding serial work. Suite steps therefore cover every file exactly once
per platform. The two isolated performance budgets still run once per OS, on Ubuntu shard 1 and in the full macOS run; their
`ORBIT_PERF_CHECK` runs of named tests are outside that suite-file count. They run before the functional
suites and acceptance audit: an interrupted check can leave detached descendants alive after its parent exits.
The three Ubuntu shards use `tests/helpers/ci-shard.mjs`: sort the remaining current files by descending recorded duration
(`tests/fixtures/ci-timings.json`), then put each on the lightest shard, including shard 1's recorded fixed overhead
in that shard's starting load. The separate `shard1_overhead` record is 78 seconds from one observation:
ordinary unit-2 PR run `39418033060`, Ubuntu shard 1 job `118611813253`, after the
scan/adopt/propagation selection change. Its step timestamps sum scan (36 s), adopt (4 s), propagation (3 s),
acceptance audit (32 s), evidence upload (2 s), token budget (0 s), map budget (1 s) and advisory (0 s).
Shared setup and teardown are excluded. The timestamps have one-second resolution; this is a single estimate,
not a latency distribution. Equal durations use lexical filename
order; equal shard totals use the lower index. New files use the median of the current files with recorded
measurements (one second if none have measurements); deleted files are ignored. The file glob stays authoritative,
so timing data never exclude a test. Each Ubuntu functional job prints its predicted functional `duration_ms`,
`overhead_ms`, combined `predicted_total_ms` and exact file list,
then runs Node's normal test runner with TAP and per-file timing output. The full macOS run takes the complete suite once,
including the three acceptance files; the subset runs its list through the same shard runner, as one shard.
An empty shard prints its prediction and succeeds without invoking Node's automatic test discovery.
The `CI_SHARD` line also carries the runner's `parallelism` (`os.availableParallelism()`). Before its suite,
the full macOS run prints `# CI_MACOS` with `parallelism` and `test_concurrency`: Node's default file concurrency,
`Math.max(1, parallelism - 1)`, with no concurrency flag set. Local `npm test` prints `CI_TIMING` rows beside
the spec output.
Refresh the whole timing snapshot with one command, from a successful main-side run (a `push` to `main` or a merge
group, whose head is the tested commit):

```sh
node tests/helpers/ci-timings-budget.mjs refresh <run-id>   # gh run list --branch main --event push --status success
```

It reads the run, its jobs and the three Ubuntu shard logs through `gh`, then rewrites `tests/fixtures/ci-timings.json`:
every shard's `CI_TIMING` rows replace the file durations; the three named acceptance steps emit no rows, so scan,
adopt and propagation take the same run's step timestamps (one-second resolution; a step within it counts as one
second); rows for deleted test files are dropped; a current file the run did not measure keeps the shard runner's
median fallback until the next refresh; `shard1_overhead` is carried over unchanged, since its observations describe
the named steps separately from `source`, `duration_ms` and `ceilings`. Every ceiling is recomputed from the new
measurements with the unchanged calibration, and the generated `reason` records the run, the previous snapshot's run,
file counts and serial sums, the named-step seconds and every file over its previous ceiling, for the reviewer. The
command refuses, writing nothing, a run that did not succeed, a pull-request run, a missing or failed shard job or
named step, and a shard log whose rows are incomplete, duplicated or failed; the result always passes
`ci-timings-budget.mjs check`. Commit the fixture and open the pull request as any other change. The pull-request
pre-screen reads the same durations to decide whether a selection fits its bound (docs/REVIEW.md), so a stale
snapshot shows there as a pre-screen timeout with no failing test.
The snapshot also carries a serial-total ceiling and a ceiling for each measured file. The deterministic
`tests/ci-timings-budget.test.mjs` check governs **refreshes**, using only committed numbers: it names a file or
the serial total that exceeds its ceiling and rejects missing/malformed ceiling records. It cannot catch a
slowdown in the pull request that causes it while the snapshot is unchanged, and saves no minutes itself.

Each ceiling records its measured snapshot value, added margin and limit, with the measurement's source and a
reason in `ceilings`. The initial calibration uses the landed-C3 Ubuntu serial-sum range, 976.4–1344.3 s
([research, “Execution remains dominant”](research/validation-after-optimisation.md)): `(1344.3−976.4)/976.4`,
about 37.68%. Multiply each measured duration (or serial sum) by that ratio and round the **margin** up to the
next millisecond, then add it to the unchanged measurement. Applying the observed proportional envelope to
files and shards is conservative calibration, not a measured per-file distribution or confidence interval;
those runs also differ in revision. The fixture records this derivation beside the ceilings.

Ubuntu shard 1 writes a **suite timing advisory** beside the isolated performance budgets. It compares its own
`CI_TIMING` rows with the current snapshot plus that margin, naming every over-margin file and its shard total
in the job summary. It also says when a refresh is **due**: the snapshot's prediction for the shard's measured
files is more than 25% under their observed total, or more than 10% of the current test files have no snapshot
row. Either line names the refresh command, with this run's id on a main-side run (`<run-id>` on a pull request,
whose head is not the tested commit). Its coverage is shard 1 only; other shards retain their rows in the logs.
Missing, malformed, duplicate or failed rows are reported as unavailable evidence. The step has
`continue-on-error: true`, exports no status, and adds no dependency to `ci-ok`; live timings and a stale snapshot
never fail the gate.

Read the restated release gate with the **CI evidence collector**, beside that per-shard advisory:

```sh
node tests/helpers/ci-evidence.mjs --last 10
node tests/helpers/ci-evidence.mjs --last 10 --exclude 'measurement/*' --json
```

The repository comes from `--repo owner/name` or `gh repo view`; fetching needs authenticated, read-only
Actions access through `gh`. Repeat `--exclude '<branch glob>'` for runs made to measure (quote `*` and `?`
against shell expansion). The newest N ordinary `pull_request` runs have executed test jobs: backlog-only,
verified-reuse and partially skipped matrices do not count. With fewer than N available, the report names the
actual sample size. API failures stop collection without printing partial evidence.

Each row gives first-attempt run creation to `ci-ok` seconds and verdict, the last test job and its lead over
the next, all attempt counts, whether a first-attempt test failure was a flaky red, and each test job's platform
evidence. A flaky red is `yes` (`rerun` in JSON) when a later attempt on the same head succeeded, and
`republication` when the pull request's next ordinary run passed and its **CI attempts** section states a flaky
retry or republication, regardless of the diff. For different heads, one `compare/<red head>...<next head>` call
per such red supplies the fallback evidence; a malformed or failed compare stops collection. With no stated
cause, only added `backlog/` files or no changes leave the row `republication (unverified)`, never a counted flake.
Modifications, deletions, renames, non-backlog paths, diverged heads and a capped file list leave it a plain failure.
The summary gives nearest-rank p50 and p90 over known verdict times, flaky-red count (both kinds),
dependency-edge delay count and job-close delay count. A missing verdict is `unknown`, never zero, and is
absent from the percentile sample; check that the sample is complete before qualifying the gate. Red verdict times are included. The collector does not release the gate itself.

Delays are first-attempt observations: a job created more than 60 s after the latest completion of its needs
is named with that edge and seconds; a job closing more than 60 s after its last completed step is named with
that job and seconds. The graph is `scope` to backlog/reuse/test jobs, then those jobs to `ci-ok` (all Ubuntu
matrix members count as needs). Skipped jobs are not delay targets. A job-close delay catches scope's 227 s
stall in run 39280507122, which the dependency-edge calculation alone misses. Retry job lists may carry
earlier executions with rewritten creation times, so retry wait is not mixed into these scheduling metrics.
Classify reported delays from the job logs; timestamps alone cannot identify the cause.

The JSON's `pull_requests` and the table's publication list also retain **every pull_request run and attempt
for each selected PR**, outside the timing window too, including skipped and cancelled publications. Merged
PRs with empty Actions `pull_requests` arrays are resolved through commit associations. Branch history and
jobs are paginated; an API history limit or an ambiguous PR association fails explicitly rather than claiming
complete evidence. The raw attempts/PR total includes cancellations and names its selected-PR cohort.
This is evidence for the **1.35 attempts-per-PR rule**, whose window is ten accepted implementation units,
not ten ordinary runs: select that accepted cohort from the program's unit records (`docs/PROGRAM.md`,
section 8.1), reconcile its `ci_attempts` with these full publication lists and each PR's **CI attempts** causes,
and retain cancellations separately. The displayed raw ratio does not apply the reversal rule automatically.
Each unit and dispatch brief makes the pull request body carry a `## CI attempts` section, one line per ordinary run,
oldest first: `- run <id>, head <sha>, <success|failure>, <cause>`, the cause one of `first`, `fix round`,
`flaky retry`, `flaky republication`, `main integration`, `conflict` or `evidence`. The collector reads it for a red run whose
next ordinary publication passed (BF-MVHEM41UU9V4): a stated flake is a flaky red by republication, and a stated
fix round or other cause is not. For a body that states neither, the adds-only fallback above narrows the unverified
class (BF-MVHE11ZMV1D6); it never upgrades that row to a counted flake.
For diagnosed failures the agent brief extends the cause to `fix round (code|test|env|premise)`, choosing
one layer. The collector still reads the first two words, `fix round`; it does not parse or aggregate the layer.
Older bare causes remain valid. Keep the layer and the reproduced file:line in that CI attempts line so the
reversal-rule review can split fix rounds by layer. A no-code environment diagnosis uses
`flaky retry (environment: <evidence>)`, preserving the recognized retry prefix and the differing variable,
OS or timing as evidence. The agent reads the job evidence first; for a test verdict it reproduces the failing
file locally under the shard environment from the log before a patch. A rerun on unchanged code draws on the
separate allowance of two recovery reruns, the second only on new evidence ("CI recovery allowance" below).
A `premise` diagnosis routes `product` immediately. Before routing, undo any proposed closure; the built-in
backlog's `ops/backlog_cli.mjs status <id> TODO` restores an archived task to the open backlog, then
`ops/backlog_cli.mjs route <id> product --detail "premise: <diagnosis>"` records the route.
A second fix round must change the diagnosis as well
as the code; an unchanged diagnosis stops without spending that round (chain/briefs/AGENT.md, section 3).
The original research collectors still provide per-file timings and full timelines (see
[the gate study's tooling note](research/gate-reachability.md#measurement-tooling)).

A refresh is due when the advisory **names it due** (the 25% and 10% rules above), when it names the **same file
or shard over its margin on two consecutive ordinary main-side runs**, or when **any test file is added or
removed**. Use successful main-side runs that actually execute the functional suite; reuse-only/backlog-only runs
have no timing observation and do not count, and retries or infrastructure failures are not ordinary observations.
A refresh takes all shards of one successful run, through the command above. Until then new files use the shard
runner's existing median fallback; do not invent a duration locally.

A refresh above a ceiling must be a **reviewed diff** recording the reason and measured snapshot in both the
fixture and the pull request. An agent may raise a ceiling under the delegated suite-shape authority; no separate
operator wait is required unless the operator tightens that authority. The refresh command recomputes every
ceiling (measured values, margins, limits and `measured_source`) and writes the `reason`, naming each file over
its previous ceiling; the review judges that list, and the pull request repeats it. The check finds the revision introducing the current ceiling record and compares it
with the preceding record in Git, so later duration-only refreshes cannot hide an unreasoned raise. This requires
full history, as CI's `fetch-depth: 0` provides. Review assesses the reason's substance; the test verifies its
presence and that it changed.

These are wall-time estimates from shared hosted runners, so a balanced prediction is not a guarantee of equal
actual times. CH-MV7I005ZYOSR's first main run demonstrated that limitation (267 versus 453 seconds).
A backlog-only run (a change whose files all sit under `backlog/`) executes scope, then the backlog job (backlog lint
and the generality and secret scan, `tests/scan.test.mjs`, followed by the doc-to-task integrity tests), then `ci-ok`,
serially, so it uses one runner at a time.
The scan runs there because task text can leak a home folder or a key that would otherwise reach `main` unchecked.
It scans the changed files from scope's classification list with the same per-file scanner: the base already
passed the full scan, and changing the scanner or denylist cannot be backlog-only. The list travels as bounded
JSON into the file named by `ORBIT_SCAN_FILES`; missing, unreadable, invalid, empty or oversized input falls back to the full scan.
Deletions are skipped and renamed files are scanned at their new paths. An existing hit on main is not reported
here; the push that introduced it and the next non-backlog pull request catch it with the full scan. The suite,
pre-screen and the reader's pinned-tip `validateTip` scan remain whole-repository checks.
A change to a task file that a suite test names (its id or file name appears anywhere under `tests/`, as
`tests/operator-docs.test.mjs` reads the archived EN-MV9GSKJYWB8L) is suite input, which lint and scan do not cover, so
it is not backlog-only and runs the matrix (`node chain/base-verdict.mjs backlog-only`, `suiteNamedTasks`). The
green-base reader's backlog exception applies the same rule. A search that cannot run keeps the matrix.
`BACKLOG_INTEGRITY_TESTS` in `chain/base-verdict.mjs` lists `tests/program-spec.test.mjs` and
`tests/program-pm-practice.test.mjs`, `tests/operator-docs.test.mjs`, `tests/static-safety.test.mjs` and
`tests/design-map-retrieval.test.mjs`: doc/fixture-derived task references and repository discovery. The backlog job imports this list, and the
reader runs the same list with its pinned scan. The suite preloads `tests/helpers/backlog-read-audit.mjs` through
`npm test`, the Ubuntu shard runner and the macOS functional command. It rejects an unlisted test's access to a
repository task file whose id appears nowhere under `tests/`; add that reader to the shared list or name its
inputs in tests. This audit observes synchronous, callback and promise file access and backlog directory listings, rather than
parsing test source. Child Node processes inherit the preload and originating test through the environment.
After backlog classification, scope asks `node chain/base-verdict.mjs proof`, which proves a push from a green `push` or
`merge_group` run on its exact commit with the shards and macOS executed (docs/REVIEW.md), and otherwise from a PR run whose
recorded tested tree equals the main merge commit's tree. The `reuse-verified` step of `ci-ok`, after its verdict,
prints the compact proof JSON and names the proving run in the job summary; the raw run, attempts, jobs and artifact responses it judged are printed in full in the scope job's log. Scope has
`contents: read` and `actions: read`; `ci-ok`, which checks out nothing, has `actions: read` and `checks: read` to read
the macOS job's record; other jobs receive no added Actions permission. PR scope records and
prints `tested-tree/1` from its default merge-ref checkout and uploads `tested-tree` with overwrite enabled.
No checkout sets `ref`. The record's `base_sha` and `head_sha` are that merge's own first and second parents, never
the event payload's, whose base can name an older main than the one GitHub merged onto; a checkout that is not
exactly a two-parent merge writes no record, so main runs in full.

`MACOS_ON_PR` is `'false'`: a pull request passes `ci-ok` on the pre-screen, or on all three Ubuntu shards when selection
fell open, with every macOS job skipped. `MACOS_ON_LANDING` is `'false'` too: every other non-backlog push and every merge
group runs the full Linux matrix, and `ci-ok` requires `test-macos-subset` skipped there; with it `'true'` the subset must
succeed on those events unless an exact-SHA run proved the push. A value that is neither fails every run, and is never
read as off. A scheduled or requested run starts only scope and, when scope asks for it, `test-macos-full`; its
`ci-ok` accepts that suite's success, or the skip scope asked for on a tip with a green full run. ci-ok accepts exactly one of
backlog, reuse-verified, pre-screen, the matrix (plus the subset where placed), or that full run. A failed scope, inconsistent selection or
unexpected skip fails the aggregate. Tree reuse still requires a real successful `test-macos` execution on the pull
request, which no pull request has now, so on Orbit's own pushes only exact-SHA reuse fires; with the subset off landing, an
exact-SHA run proves the push on its three shards alone, and `chain/base-verdict.mjs` reads that placement from the judged
commit's own `test.yml` (`node chain/base-verdict.mjs macos-placement --tip <commit>`), never the checkout's: a workflow
with no flag, one it cannot read, or a flag that is neither value keeps a macOS job required, so a project's own workflow
reads as it did. A project still running `test-macos` on its pull requests keeps its tree reuse.

In the rollback placement (`MACOS_ON_PR: 'true'`) a capacity shortage at GitHub is the one exception, and only on a pull
request. When GitHub gives up placing the macOS job on a hosted runner it cancels the job at about 15 minutes, and `ci-ok`
sees `abandoned` where the documented result names say `cancelled`. So `ci-ok` passes on green Linux, with a `macOS did not run`
warning, only when the jobs API shows that execution with no runner and no steps and its annotations carry the failure
"The job was not acquired by Runner of type hosted". A started job, a superseded or manual cancellation, a custom
runner and an unreadable answer all keep macOS required. Push and merge group events still require macOS success where
`MACOS_ON_LANDING` places the subset.

The revision-bound switch is `ci.reuse` in the **judged tip's** `.orbit/config.json`. A readable object with
no switch defaults to enabled. Explicit false, an unreadable config or a malformed config disables every
reuse form, including backlog-only skipping on pushes and PRs. Disabled scope runs the full matrix (and
macOS where placed) on pushes; the reader is green only from the tip's own complete run. No repository variable or local
working file can change a historical verdict.

Placement has two reversals, each one value and the subset's `if:`. Putting the subset back on landing trees changes
`MACOS_ON_LANDING` to `'true'` in `ci-ok` and `test-macos-subset.if` to
`(github.event_name == 'push' || github.event_name == 'merge_group') && needs.scope.outputs.backlog_only != 'true' && needs.scope.outputs.proven_via != 'sha'`;
the base verdict and exact-SHA reuse follow from the commit that carries it. Putting it back on pull requests as well
changes `MACOS_ON_PR` to `'true'` and the condition to
`needs.scope.outputs.backlog_only != 'true' && needs.scope.outputs.proven != 'true'`. Do not skip main macOS on a
`proven` output while pull requests run no macOS and landing runs it: a Linux-only PR cannot supply its platform evidence.
The runner selector remains independent. Tests exercise the aggregate with each flag both ways. **Disabling
unsafe reuse is a distinct procedure:** on a false green or an unsubstantiated proof, immediately halt
dependent dispatch and stop any program at its next boundary; land `ci.reuse: false`; fix with a regression
test; have the operator install at an idle boundary; re-enable in a second commit. The disabling PR's merge push
runs the full matrix. Never widen the token on a permission failure: fall back
and route the permissions question.

Activation checkpoint C is mandatory after this task lands: the operator updates the installed reader at
an idle boundary, and the coordinator verifies its revision and negative fixtures before dependent dispatch.
The older reader can say green on head-tree equality during a pending/fallback main run; its observed
verdict is not the new guarantee. The PR body's Landing evidence records main's proof or fallback, both
readers and the effective Actions permission; checkpoint C copies it into the evidence record for
RS-MVA7HZQGJ4PK. This worker does not update installed Orbit or dispatch the next task.

Two main runs and one fall-open PR peak at eleven test runners; two fall-open PR lanes peak at fourteen. A merge
queue group adds four. Scope and ci-ok run before and after validation. Actual availability may queue
work. Status observers (`gh run list`, `gh run view`, `gh pr checks --watch`) poll once a minute per lane;
a rate-limited reading is unknown. The proof collector gathers one complete snapshot per decision.

### CI recovery allowance

A pull request's work has two allowances, counted apart (chain/briefs/AGENT.md, section 3; yolo rule 4, which
`orbit yolo rules` prints; the dispatch brief from `ops/task_brief.mjs`). They are instructions over evidence the
pull request already carries. Nothing in the engine counts or enforces them, and no run state, schema or waiting
state was added for them.

| | Repair round | CI recovery rerun |
|---|---|---|
| What it is | a pushed patch that fixes a defect in code, a test or CI configuration, even one labelled `env` | CI run again on unchanged code: `gh run rerun <run> --failed`, or a republication that changes no code; an explicitly uncertain diagnostic rerun counts |
| Limit | two rounds an agent, as before; a program's `test-failure` retry still gives a fresh agent its own (docs/PROGRAM.md, section 10), and there is no cumulative repair limit across agents | two for the work, across heads, failure signatures, agents and replacement pull requests; never a third |
| Cause in `## CI attempts` | `fix round (code\|test\|env\|premise)` | `flaky retry (...)` or `flaky republication`, as before |
| A new agent | starts its own rounds | reconstructs what is used; nothing refills it |

Neither allowance draws on the other. A recovery rerun that exposes a defect leaves both repair rounds, and an
exhausted recovery allowance is never topped up by spending a repair round on an unchanged-code rerun.

**Read the job evidence first** (`gh run view <run> --log-failed`; `gh run view <run> --json attempt,conclusion,jobs`),
before any local reproduction. It decides the path:

- **Infrastructure, with no test verdict:** no runner acquired, a job the service cancelled or never started, a
  checkout, setup or network step that failed before any test ran. There is no failing test file, so none is
  invented and nothing is reproduced locally. The agent waits for a recovery signal (the service's incident
  closed, a rate limit's reset, the same job running on another run) or one bounded backoff of ten minutes, then
  spends a recovery rerun with the cause `flaky retry (infrastructure: <evidence>)`. A fault only a person clears
  (billing, a credential), a guard's refusal and a product question stop as they always have. A job that timed out
  on the change's own tests is a diagnosis (`env` or `premise`), not an outage. A fault that outlasts the
  allowance follows the existing route and stop: the proposed closure undone, the task routed `ops`, the stop
  `external: <what>` (section 7).
- **A test verdict:** the agent reproduces the failing file locally under the shard's environment. A reproduced
  failure is a repair. A local pass changes no code, and alone it does not establish that the failure is unrelated:
  with nothing else, the first rerun is a diagnostic one and its cause says so, `flaky retry (uncertain: <evidence>)`.
  A tracked flake is matched on the test case, the failure signature and the relevant environment (OS, shard,
  runner), never on the file name alone: one file can hold both a flake and a repairable defect
  (docs/research/test-reliability.md).

**The second rerun** needs remaining allowance and new evidence that the cause is transient, evidence the first
rerun did not have: a tracked flake matched as above, the same intermittent failure on a run that does not carry
the change, or an infrastructure signal on the failed job. A changed signature alone never authorises it, since a
different failure can be a real defect: it is read and reproduced as a new failure. The same failure again without
new evidence moves to diagnosis, repair or routing.

**A green rerun** still needs the normal green checks. It closes nothing else: a tracked flaky defect stays open,
and an untracked one is recorded as found work.

**Reconstructing what is used.** Every agent does this before a rerun: a successor, a program's relaunched agent
and a standalone dispatch alike. It reads the `## CI attempts` lines and recovery requests of the pull request and
of any it replaces (`gh pr view <pr> --json body,comments`) and reconciles them with each listed run
(`gh run view <run> --json attempt,status,conclusion,headSha`; `gh run view <run> --attempt <k>` reads one attempt).
A rerun keeps its run id and raises `attempt`, so attempts are counted, not run ids: every attempt after a run's
first, and every `flaky republication`, used one. An attempt the history shows and no line records is used, and
its line is added. A line the history contradicts, a run or replaced pull request that cannot be read, or an
interrupted request that cannot be settled leaves the recovery history **unknown**: the agent requests no rerun,
never resets the count or moves to another pull request, and routes with the gap
(`ops/backlog_cli.mjs route <id> ops --detail "recovery history is unknown: <what is missing>"`). Repair rounds
stay available for a reproduced defect.

**Recording a request.** Before requesting a rerun the agent adds a prose line, not a bullet, to `## CI attempts`
and saves the body (`gh pr edit <pr> --body-file <file>`):

```text
Recovery request 1 of 2: run 41000000001 attempt 2, head 1a2b3c4d, 2026-11-12T09:14Z, basis no runner acquired for test (ubuntu-latest, 2)
```

When the attempt ends it adds the bullet, `- run 41000000001 attempt 2, head 1a2b3c4d, failure, flaky retry
(infrastructure: no runner acquired)`, and keeps every earlier line and cause. `parseCiAttempts` in `ops/einstein_scan.mjs` reads bullets only and accepts
`run <id> attempt <k>`; `attemptCauses` in `tests/helpers/ci-evidence.mjs` keeps the first cause stated for a run
id, which is the earlier bullet of the run being rerun. So the seven cause prefixes are unchanged and a request
line is evidence for a reader, not a new cause. After an interruption a request line with
no bullet is settled from the run: `attempt` at or past the requested number means it was issued, so its result is
recorded and it is never issued again; an earlier attempt that has completed means it never reached GitHub, and
that one request may be issued once. The order narrows the window for a duplicate rerun; it is not transactional.

`ci_attempts` and `first_pass` keep their definitions (`orbit chain ci-rounds --pr <pr> --json`): a recovery
rerun is an executed attempt and is counted as one, so the allowance makes no pull request look more reliable
than it was. The allowance is read from the per-attempt lines, never inferred from that total.

**Declining.** The operator stops further automatic reruns for a piece of work with a line `CI recovery: declined`
in its task file or in a pull request comment. An agent reads both before a rerun and treats the allowance as
spent.

Worked examples (each line is the outcome the instructions give; they are reviewed prose, not a simulation):

| Case | What the evidence shows | Outcome |
|---|---|---|
| Runner outage, then a defect | attempt 1: no runner acquired, no test ran. After a ten-minute backoff, attempt 2 runs and a test the change touches fails, reproduced locally | one recovery rerun used (`flaky retry (infrastructure: ...)`); the fix is repair round 1 of 2, and both rounds were available |
| Same failure, nothing new | attempt 2 fails the same test with the same signature; no tracked flake matches and no run without the change shows it | no second rerun: diagnose, repair or stop with `test-failure` |
| Changed signature alone | attempt 2 passes the first test and fails a different one | the new failure is read and reproduced as a new failure; the change of signature is not evidence for a rerun |
| New infrastructure evidence | attempt 2 fails again, and its failed job carries the service's annotation that the runner was lost, on a job that passed its tests in attempt 1 | the second rerun is authorised and recorded as request 2 of 2; a third never is |
| Recovery, then repairs | two reruns end red, the second exposing a reproduced defect | recovery is spent; two repair rounds remain, and neither may be an unchanged-code rerun |
| Successor after two recoveries | a relaunched agent finds two `flaky retry` attempts in the body, matching the run's `attempt: 3` | no rerun; it repairs a reproduced defect within its own rounds, or routes |
| Replaced pull request | pull request B replaces A for the same task; A's body shows one recovery rerun | B starts with one left, and says so in its `## CI attempts` |
| Interrupted request | the body holds `Recovery request 1 of 2 ... attempt 2` and no bullet; the run reads `attempt: 2`, `completed`, `failure` | the request was issued: record the result, one rerun is used, do not issue it again |
| Missing history | the body's section was rewritten, or `gh` cannot read the replaced pull request's runs | the recovery history is unknown: no rerun, route `ops` with the gap |

#### CI recovery evidence

A bounded, read-only audit made on 2026-11-12 before this policy was written, at `main` commit 8a5688a4. It
describes what the policy addresses; it does not show that two reruns is the right number, which stays an initial
policy value. No run was rerun and no paid call was made for it.

**Sample.** The task asked for the latest ten `test-failure` stops since 2026-10-24, or all available if fewer.
Two sources were read: the `stop` and `health` events of the eight BATCH run logs and two program logs dated
2026-10-27 to 2026-11-04 on the auditing machine, and the commits on `main` since 2026-10-24 that route a task
after a red pull request (found by subject: `retry limit`, `rounds`, `ci-ok cannot`, `red only`, `route ... CI`).
The run logs hold no `test-failure` stop and no `test-failure` health event in that window, so no fresh-agent
restart is in the sample; they hold one `external` stop (row 5). The route commits give the other seven. The
denominator is **eight stops**, all that were found, not ten.

| # | Stop | Task, pull request | Runs read | What ended the work | Class |
|---|---|---|---|---|---|
| 1 | 2026-10-26, 51cfa174 | T-MVP5ADEIURL5, 774 | 40319250017, 40319527180, 40321970941 | round 1 went to the pull request body's design-map record; round 2 was a `flaky republication` for an unrelated macOS timeout; the third run found the change's own scan failure | repair exhaustion; a flake used a round |
| 2 | 2026-10-30, 4ef70f2e | T-MVTZXBIYE5NM, 1001 | 41056752713, 41057005037 | both runs refused at job start by the account's billing limit; no test ran | infrastructure without a test verdict; an `access` route, unchanged by this policy |
| 3 | 2026-10-30, 3b28d1c5 | EN-MVUDFV8OFX13, 976 | 41012451369, 41012617188, 41014550972 | the design-map record, then missing coverage rows, then a guard newly merged on `main` | repair exhaustion; no flake or outage |
| 4 | 2026-11-04, 27a0b474 | T-MW1M7LKNZNLS, 1079 | 41782158003, 41782320139, 41784655058 | the design-map record, then coverage rows, then only an unrelated fixture's `database is locked` (BF-MW1R0NT9OOY4) | repair exhaustion; stopped on an unrelated flake with no rerun taken |
| 5 | 2026-11-04, run log `external`; 550c4ccf | BF-MVWZRR37RAYF, 1100 | 41848542835, 41849591314, 41853763953 (attempts 1 and 2) | the design-map record, then a test repair, then no hosted macOS runner acquired on either attempt | one-rerun stop; infrastructure without a test verdict |
| 6 | 2026-11-06, a9faf609 | T-MW1RBMCMXLC3, 1157 | 42210547558, 42210873803, 42211124715 | a first diagnosis on the changelog check, then the pre-screen cancelled at its bound with no failing test | repair exhaustion; a CI configuration bound on `main`, not transient |
| 7 | 2026-11-07, f1745992 | T-MW3D1HUOOO2T, 1159 | 42218722840, 42218960838, 42220913462 | the pre-screen cancelled at its bound twice with no failing test | repair exhaustion; the same bound as row 6 |
| 8 | 2026-11-12, ea730d4a | T-MW1G3UHXXI25, 1269 | 43146532639, 43150406008 | the change's own defect and a test red on `main`; then only the test red on `main` | repair exhaustion; a base failure, not transient |

Each class is read from the route commit's detail and the pull request's `## CI attempts` lines, which are the
agents' own statements; the job logs were not re-read, so a misdiagnosis by the stopping agent is carried here.

**Reading.** One of the eight is a one-rerun stop (row 5). Two more ended with a flake holding or using a repair
round (rows 1 and 4). Those three are the class this policy separates out. Two had no test verdict from the
service (rows 2 and 5); row 2 needed a person and still routes. Rows 6, 7 and 8 were deterministic failures
outside the change (a CI bound, a red base): a rerun replays them, so they are repairs or waits for `main`, not
recovery, and this policy does not shorten them. Four of the eight (rows 1, 3, 4 and 5) also spent their first
round on the pull request body's design-map record, the class docs/research/pr-pipeline-audit-2026-11.md counts
separately (126 of 482 merged pull requests, 2026-10-26 to 2026-11-09); that is a repair with its own fixes
(EN-MWBGD0IN4P79, T-MW2ALAIIIM2N), neither a code defect nor a flake.

**Unavailable.** Run logs on other machines; stops by standalone or drain-dispatched agents that left no route
commit, or one whose subject the search did not match; the first-run cause of row 7, which its line does not
state; and pull request 1001's original attempts section, rewritten when it later landed. Eight stops in three
weeks is a count of what was found, not a rate.

**Outside the sample**, for the shape of the cases rather than their frequency: pull request 499 recorded its
unchanged-head rerun (run 39536084521, attempt 2) as ordinary failure round 1, the repeat `kill EPERM` teardown
failure ended reruns, and the repair arrived through `main` (EN-MVHE446NTQ2U, BF-MVHJ9V8FTU6P). Pull request 1004
is the outage-then-defect case: attempt 1 of run 41169122415 was refused at job start, and attempt 2 ran and
found real failures. Pull request 785 is the same-signature case: attempt 2 of run 40439271878 repeated the
assertion, which was a race the change made reliable, fixed in a repair round. Pull request 759 took two
unchanged-head reruns of run 40278524379 for a macOS-only failure in a test the change did not touch, the
second green.

### The base verdict

`orbit chain base-verdict [--base <branch>] [--bound <minutes>] [--depth <n>] [--json]` serves the agent
brief's green-base gate and the readiness adapter (`baseCiStatus`, docs/ADAPTER.md). `judgeProof` is pure
and shared by scope and the reader; `gatherProof` collects facts through injectable gh/git runners.

| Verdict | Evidence | Gate |
|---|---|---|
| `green` | the tip's newest completed successful push or merge-group run executed all three Ubuntu shards, and macOS (`test-macos-subset`, or `test-macos` where a project or an older tip still runs it) unless the tip's own `test.yml` says `MACOS_ON_LANDING: 'false'`; a completed successful main run has reuse-verified and ci-ok; or the shared judge proves sha/tree/tree-backlog reuse | go on |
| `pending` | newest main is active without proof, or is executing its own matrix regardless of PR proof; past_bound after 35 minutes by default | poll once a minute; stop with base-pending at the bound |
| `green` through a version (`via: tag`) | the verdict below was `red`, and on `main` the last eligible version (`orbit version target`, docs/OPS-MENU.md "Orbit's versions") is followed by exactly one red commit, on a first attempt | go on |
| `red` | newest main failed/timed out/failed to start (except a proven never-acquired macOS runner), or pinned-tip backlog lint or scan failed; unreadable runner-shortage evidence leaves a failed run red | stop with base-red |
| `unknown` | cancelled; a failed main push with three successful Ubuntu shards, a never-acquired macOS hosted runner and only ci-ok failing; missing, malformed or unreadable evidence otherwise; or exhausted ancestry | re-run cancelled runs or the runner-shortage run's failed jobs only if nothing newer is queued; otherwise retry readings twice a minute apart, then stop with base-pending |

A red run is **judged** once a re-run failed it again or a second commit since the version failed too. Until then it may
be a flake, and the version says the code under it was good, so a stale red does not stall the queue. The next landing
judges it, so a real break cannot pass for long. A commit whose run proves it green ends the count, so an older red no
longer weighs. A red from the pinned tip's lint or scan stays red, since no run holds it. No eligible version, a project
with none, a base other than `main`, `--no-fetch` (revocations need a fresh fetch), more than 50 commits since the
version, or any fact that cannot be read leaves the red as it was. `green`, `pending` and `unknown` never read a version.
Only this judge reads a base's health: the drain and a dispatch hold no green-base check of their own, so a red main
does not stall them at all.

The runner-shortage exception requires one completed macOS job of those two names with `conclusion: cancelled`,
`runner_id: 0`, no steps, and a failure annotation beginning `The job was not acquired by Runner of type hosted`.
Every other job besides the failed `ci-ok` must have succeeded or been skipped. Missing or unreadable annotations,
an assigned runner, executed steps or another failed job preserve `red`. This reader verdict never makes main's
`ci-ok` pass: main still requires successful macOS evidence where `MACOS_ON_LANDING` places it.

Proof first reads the reuse switch from the judged revision, then selects the **newest** pull_request run of
`test.yml` for the merge's second parent; it never skips a newer failed, cancelled or running run. It reads
attempts 1..n and all pages of attempt jobs plus `filter=all&per_page=100`. Required job executions are keyed
by started_at and completed_at; carried-over listings with new ids remain one execution. The latest
completed execution of each Ubuntu shard and test-macos must succeed. Its executing attempt is the greatest
attempt start at or before the job start, with the whole execution contained by that attempt's observed
start/update interval. Missing/unparsable timestamps, conflicting identical-time conclusions, overlaps,
gaps, unordered or incomplete attempts, or a writer attempt outside the run reject reuse. This conservative
rule is grounded in observed run 38704568701 and GitHub's filter semantics, not a universal timestamp guarantee.
A legitimate rerun losing the optimisation is intentional.

The artifact must be present, unique, unexpired, schema tested-tree/1, identify the same run/head, and name
the successful scope execution's writer attempt. Recomputing `git merge-tree --write-tree base_sha head_sha`
must cleanly reproduce tested_tree; only an unsupported git feature permits the ancestor fallback (base is
an ancestor of head and tested_tree is head's tree). Missing objects and merge conflicts reject. The recorded
workflow blob must resolve from that tested tree. The run is read again after gathering; changed status,
conclusion, attempt, updated_at or identity rejects. Any API/permission/read error rejects. Scope prints the full proof, raw facts included, in its own log and passes on only the compact proof (`node chain/base-verdict.mjs transport`), because Linux limits one environment string to 128 KiB; a compact proof above 110000 UTF-8 bytes, or one that cannot be read, still selects the matrix. The CLI flushes the complete JSON before exit. Every proof
failure on a non-backlog push selects the full matrix and macOS. Merge groups always validate fully.

The reader's `tree-backlog` exception compares the **recorded tested tree directly with the final tip**,
including through a bounded first-parent walk (default three commits). `git diff --name-only --no-renames -z`
must return a nonempty list exclusively under backlog/. Backlog lint, the generality/secret scan and
`BACKLOG_INTEGRITY_TESTS` must succeed on a disposable checkout pinned to that final tip; caller dirt cannot supply evidence.
Failure is red, unreadable is unknown, and any other path rejects reuse. The `sha-backlog` exception holds an
ancestor to the same rule within that walk: a green `push` or `merge_group` run on the ancestor's exact commit, with the
shards (and macOS, where the tip's placement runs it) executed, proves that commit's tree, and the diff from it directly to the final tip must pass all of the above.
Only a successful backlog-only run permits walking; a parent's matrix proves the final tip only through that direct comparison, never transitively. The old head-tree
shortcuts are removed. Details identify run, executing attempts, job ids, tested tree, workflow blob and
switch state; raw proof responses remain in the proof JSON, which the scope job's log prints in full.

### Acceptance evidence

Every pull request run that closes a task uploads an `acceptance-evidence` artefact. On Ubuntu shard 1, after
the functional suite, `ops/acceptance_evidence.mjs` finds the task files under `backlog/` whose status the change
closed (closed at head, open or absent at base: a close in place, a task minted and closed in one change, or an
older branch's move under `backlog/archive/`), keeps those DONE, reads each task's criteria through the backlog CLI
(`show <id> --json`) and runs every criterion's check command through `sh -c` in the checkout, each with a
120-second default timeout that kills the check's whole process group. A focused check can declare a bounded
`check.timeout_s` override ([CONFIG.md](CONFIG.md#the-built-in-backlog)); suite classifications are unchanged.
It writes `acceptance-evidence.json`: the run's
`requested` base and head, `tested_rev` (the revision actually checked out: on a pull request GitHub's merge ref,
so it differs from the requested head, and `tested_rev_is_head` says so), the `runner` (`by: ci`, the OS and
Node version), and one record per closed task with each criterion's `command`, `expected_exit`, `exit`,
`timed_out`, `duration_ms`, `covers` and `outcome` (`pass`, `fail`, `timeout`, `covered`, `uncovered`,
`no-check`), with the effective `timeout_s` on executed criteria, and a `disposition`: `accepted` when every
executed check met its expected exit, otherwise
`not-accepted`. A push to main audits the merge commit against its first parent. Read a run's record with
`gh run download <run id> -n acceptance-evidence` (or from the run's Artifacts panel); the run's `::warning::`
annotations name the criteria whose exit was wrong, that timed out or that were left uncovered. Each check's
output is in the step log under its task and criterion.

This is audit R of [acceptance-evidence.md](research/acceptance-evidence.md), produced by the runner on Ubuntu shard 1
instead of by hand: on the push run of a merge commit, and on a pull request whose selection fell open. A pre-screen
does not run it, since it has no full-suite job to name as a criterion's dependency. **It gates nothing.** A failing criterion is a warning and a row; `ci-ok` does
not read the record, and no gate reads it until the artefacts of twenty accepted units have been measured
against the research's thresholds: m1, false acceptance (a criterion marked done whose check fails in CI), at
or above 1 in 20 turns the record into an input to code-side acceptance (NF-MV7I001HTHP9, which then reads it
instead of the agent's marks); below that it stays a measurement (RS-MVA7HZQGJ4PK reads it; m4, unproved
substance, is the share of heading-only checks, read from `covers` and the commands). The trust boundary is
the research's: `runner.by: ci` is executed proof, while an agent's own `done: true` marks and its pull request
prose remain assertions, and the step runs the checks whether or not the agent marked them.

**The full suite is not run again.** A criterion whose check is the project's full-suite command (`npm test`),
alone or behind `env -u NAME` prefixes (`env -u NO_COLOR npm test`, `env -u NO_COLOR -u CHAIN_PROVIDER npm test`:
whitespace-separated words, no quotes, no operators) is recorded as `covered`, with `covered_by` naming the
suite job that ran on this checkout (`job: test`, its `shard`, the `ci-ok` `aggregate`, the `rev`, and each
variable the criterion requires unset confirmed unset in that job's environment) and `proof: dependency`. A
dependency is not proof: the step runs on one shard, before `ci-ok`, so a reader of the record requires the
run's `ci-ok` (every required shard green) before treating a covered criterion as met, and a still-running
aggregate stays a dependency. The `disposition` describes executed criterion results only and never stands in
for that aggregate. When the evidence does not match (a variable the criterion unsets is set in the job, the
evidence is for another revision, a shard without a named aggregate, or no suite evidence at all), the
criterion is `uncovered` with the reason, the task is `not-accepted` and the run warns; nothing is waived
silently. A command that runs the suite in any other form (`npm test && shellcheck …`, `NO_COLOR=1 npm test`,
`npm test -- --test-concurrency=4`, a pipeline, redirection, substitution, subshell or wrapper such as
`timeout 600 npm test`) is `uncovered` too, and is not executed: starting another full suite inside the audit
is what the rule avoids, and a check killed at the timeout proves nothing. Substrings never match:
`grep -q 'npm test' docs/X.md` is an ordinary check and runs. So write a suite-green criterion as the plain
command, with `env -u` prefixes only, and put any other step in a criterion of its own.

**Coverage gaps are gaps, not accepted units.** No record exists for a run without shard 1: a backlog-only pull
request or push (lint alone, which is how a boundary pull request that only moves task files to the archive
lands), a reuse-verified main push, and a run whose suite failed before the step. A task closed in such a run has
no audit; the measurement counts it as missing, never as accepted. The script's own failure (an unreadable task,
a missing CLI: exit 2) fails the step so that it is seen, and no `continue-on-error` or `if: failure()` hides
it; `tests/ci-workflow.test.mjs` pins the step and `tests/acceptance-evidence.test.mjs` the script. Anyone can
re-run the audit on a checkout (`node ops/acceptance_evidence.mjs --base <rev> --head <rev>`); away from
GitHub's runner the record says `by: recheck`, and without `--suite-job` every full-suite criterion is
uncovered, since the script saw no suite run.

## Starting a run

1. **Plan:** Ops → PROGRAMS → New program writes and lands the program and its member plans.
   A small job can use one stage and one lane. The standalone batch planner is retired from Ops.
2. **Start:** the program starts member runs through `orbit chain start <plan> <run-id> --program <id>`.
   The CLI still accepts standalone plans for maintenance. Starting a run brings the main
   checkout level with `origin/<base>`, runs the fire-time pre-flight (`orbit chain ready`:
   block, drop, warn, and a dry run on stub agents), asks for your OK on any drop, offers a smoke
   run off the standard unit brief, initialises the run, records its grant, and opens a fresh
   supervisor in a new Ghostty tab. A plan task the hand-out rule turns down is a drop, but for one
   case: a task whose only reason is dependencies planned for earlier units of the same plan, none
   of them dropped, is kept with an `in-plan-dependency` WARN, because units land in order, and the
   first handover says which unit waits on which. A dependency outside the plan and not DONE, one
   in the same or a later unit (a plan-order fault), and one whose own task was dropped (the
   cascade) are still drops, each saying which case it is.
   Built-in backlog tasks also receive a separate readiness verdict: absent criteria, kind/coverage gaps,
   verbatim template placeholder checks, blank commands and invalid expected exits cause a `not_ready` DROP,
   with the readiness reasons. With `backlog.requireSpec: true`, missing spec blocks on open feature, bugfix,
   refactor and hook tasks also cause this drop (`spec_missing`). A not-ready earlier task cascades to its dependents. Custom adapter rows whose
   criteria are absent or which have not opted into the built-in verdict receive a `readiness-unknown` WARN,
   preserving their hand-out rule. No adapter contract changes: this gate enforces Orbit's default reader of a
   built-in backlog; a custom records reader remains warning-only. PROGRAM pre-flight inherits this gate for
   stage 0; its planner and unit refresh use `<cli> ready <id>` on built-in tasks for later stages. Lint remains
   permissive for drafts and retrofit defaults; readiness does not certify the quality of a check.
   The pre-flight also reads the machine's and the account's **headroom** (`orbit chain headroom` shows the same
   readings), against the project's `chain.headroom` thresholds (docs/CONFIG.md). Blocks: `headroom-memory`
   (critical memory pressure; clears when it eases, or a lane stops), `headroom-quota` (the selected provider’s window at its block
   percentage with the reset ahead; clears at the reset), `headroom-processes` (the user's processes at the block
   share of the per-user limit; clears when some end), `headroom-actions-budget` (a GitHub Actions budget spent with usage
   stopped, so CI cannot run; clears when the budget is raised, at the next UTC month, or with `chain.headroom.actionsBlock:
   false`, and needs `github.enterprise` or `github.org` in the machine file to read at all). Warnings: `headroom-memory` at warn pressure, `headroom-quota`
   at the warn percentage, `headroom-cpu` (CPU idle under the threshold), `headroom-github` (the API pool under its
   share), `headroom-ci` (queued and running workflow runs at the count: a new lane's checks will queue), `headroom-actions-budget`
   at `actionsWarnPct` of the budget, and
   `headroom-unknown` for any resource that could not be read, which never blocks. The `sessions` reading (active
   Claude Code sessions for the user, from Claude Code's per-process registry) warns `headroom-sessions` only in
   program admission, for a second lane at `sessionsHoldCount` (five) or more; the pre-flight shows the count. It
   counts only active sessions: the daemon's pre-warmed `spare` and a record `idle` for over `sessionsIdleMinutes`
   (ten) show beside the count, as `sessions 4 (2 idle, 1 spare)`, and are not in it. The Ops PROGRAMS pane shows the same
   readings in one line under the run tiles, from the caches only.
3. **Watch:** PROGRAMS → Run history or `wt chain --browse` lists all runs with selected-run events and live refresh. `wt chain [run]` prints events; `orbit chain run status <run>` gives next-action detail.
4. **Stop:** `touch <runs>/<run>/STOP` stops it at the next unit boundary.

Before dispatching each unit, including recovery, the supervisor reads `orbit load forecast --json`. It holds
or serialises units whose projected dispatch crosses memory or CPU thresholds and re-reads after competing
work ends, avoiding CI races, timeouts and parallel waits. This is advice in the supervisor brief, not a new
launch gate; the actual headroom pre-flight and `orbit load check` still enforce their existing refusals.
The forecast learns process-tree medians from at least five distinct local units per kind. Insufficient kinds,
missing recent machine readings and unknown successor timing remain explicit uncertainty. It projects local
program stages, lane limits and BATCH unit order in 15-minute slots; see [LOAD](OPS-MENU.md#load-machine-load)
for history retention, command options and estimation limits.

## 2. Vocabulary

| Term | Meaning |
|---|---|
| **Batch** | A body of work large enough to need several units, such as an audit remediation or a sweep. Named by a slug. |
| **Plan** | The batch's committed Markdown file: YAML front matter (section 3) plus a body. |
| **Run** | One execution of a plan, from `run.mjs init` to the last `supervisor-stop`. A batch may take several runs. State lives in the run dir (section 5). |
| **Unit** | One branch, one PR, one CI cycle of the batch's work. Units are numbered; unit n works on plan position n (section 3.3). |
| **Supervisor** | A session the operator starts on the supervisor brief. It launches agents one at a time and never does unit work. |
| **Agent** | A headless implementation session launched by `orbit chain launch`. It does one or more units, then hands over or stops. |
| **Cursor** | A short committed file the agents overwrite each unit: where the batch is up to. Git and the backlog outrank it. |
| **Handover** | The prompt file for the next agent, `handover-<n>.md`. |

## 3. The plan format

A plan is a Markdown file, conventionally `<chain.plans>/<batch>/PLAN.md` in the project, with YAML
front matter between `---` lines. The front matter is strict: an unknown key is an error, so a
typo cannot silently fall back to a default. `orbit chain plan-check` (chain/plan-check.mjs) is the
enforcement, and `run.mjs init` refuses a plan it rejects.

### 3.1 Front matter

| Key | Required | Type and rule | Default |
|---|---|---|---|
| `plan_version` | yes | `1` | |
| `batch` | yes | lowercase slug, 2 to 64 of `a-z 0-9 -` | |
| `title` | yes | non-empty string | |
| `briefs.agent` | no | repo path; the chain-layer brief every agent follows | the project's `chain.briefs.agent` |
| `briefs.supervisor` | no | repo path; the supervisor's brief | the project's `chain.briefs.supervisor` |
| `briefs.unit` | no | repo path; what a unit of this batch is and how to do one | the plan file itself: its body is the unit brief |
| `briefs.read_first` | no | list of repo paths an agent reads before anything else | `[]` |
| `cursor.path` | yes | repo path ending `.md`; need not exist yet (unit 1 creates it) | |
| `cursor.max_lines` | no | integer 5 to 200 | `40` |
| `handoff_log` | no | repo path ending `.md`, or null; where a stopping agent appends its session section | `null` |
| `workspace.worktree` | yes | repo-relative path containing `{unit}` | |
| `workspace.branch` | yes | branch name containing `{unit}`, starting with one of the project's branch types (`branches.prefixes`) | |
| `authorisation.merge` | yes | `none`, `coordinator` (merges only through the project's merge flow), or `lander` (`orbit land` lands it; the unit hands over queued: [LAND.md](LAND.md)) | |
| `authorisation.migrations` | yes | `none`, `additive` or `destructive-staging` (destructive on a non-production environment only) | |
| `authorisation.mint` | yes | `none` or `unattended` (agents may mint newly found work through the project's mint flow) | |
| `authorisation.production` | yes | exactly `never` | |
| `limits.unit_cap` | yes | integer 1 to 500: the most units that may end in one run | |
| `limits.wall_clock_hours` | yes | number above 0, at most 72, counted from the run's first `supervisor-start` | |
| `limits.budget_usd_per_agent` | yes | number above 0, at most 1000; passed to `claude --max-budget-usd`; retained but unused for time-limited workers | |
| `limits.ack_timeout_minutes` | no | integer 1 to 60 | `10` |
| `limits.hang_minutes` | no | integer 5 to 240 | `45` |
| `handover.pct` | no | integer 0 to 95: an agent hands over when its context is above this | `60` |
| `handover.max_lines` | no | integer 10 to 200: the most lines of agent-written handover body | `60` |
| `stop.extra` | no | list of `{code, when}`: batch-specific stops on top of section 7's; `code` is a new slug | `[]` |
| `engine.provider` | no | unit execution provider: a harness id of chain/harnesses.mjs, `claude`, `codex`, `mirror` or `antigravity` | `chain.defaultProvider` (`claude` or `codex`), otherwise `claude` |
| `engine.model` | no | model matching the harness row's `model_pattern` (Claude IDs/aliases, or `gpt-*` for Codex; Mirror and Antigravity require model rows) or a model row of that harness in chain/harnesses.mjs; a row's id may be a host slug with one `/` (`reflection/beam-1.0-501b-a23b`, a row for Codex and one for Mirror) | the row's `default_model`: `claude-opus-5-5[1m]` / `gpt-6.1-sol` / `reflection/beam-1.0-501b-a23b` / `gemini-4-carbon-medium` |
| `engine.reasoning_effort` | no | Codex: `minimal`, `low`, `medium`, `high`, `xhigh`, `max`, `ultra`; Mirror: `none`, `low`, `medium`, `high`, `xhigh`, `max` (its `--reasoning-effort`); Antigravity takes the effort in the selected slug; refused for Claude | CLI/model default |
| `engine.model_provider` | no | the provider id the model's row names (`provider` in chain/harnesses.mjs MODELS). Beside `engine.provider: codex`: the id of a `[model_providers.<id>]` table in the machine's Codex config, passed to the launch as `-c model_provider="<id>"` (below, "The open-weight door"). Beside `engine.provider: mirror`: the hosted route Mirror is launched on (`reflection` or `openrouter`), required since every Mirror model enters by its row (below, "Mirror workers"). Antigravity requires `google` | none: the harness's own account |
| `engine.reason` | no | why the planner chose this engine, kept on the run snapshot so the routing ledger records it (`ops/backlog_cli.mjs ledger`): `quota`, `operator`, `default`, `gate-trial` or `capability`, optionally followed by `: <detail>` | none |
| `limits.agent_minutes` | no | Codex, Mirror and Antigravity elapsed-time cap per invocation, above 0 and at most 4320; clamped to the run's wall-clock allowance | `60` |
| `units` | yes | non-empty list (section 3.2) | |

Every path is repo-relative with no `..`. The briefs and `read_first` files must exist.

### Unit providers

Planning reads `orbit chain headroom --json` without `--provider` before shaping candidates. Choose
`models.prefer`, or `claude` when it is null, and write explicit `engine: { provider, model }` into every plan:
`claude-opus-5-5[1m]` for Claude or `gpt-6.1-sol` for Codex, unless choosing another model belonging to that
provider. Each candidate in the single AskUserQuestion names its provider, that provider's usage window
(`label`, `pct`, `resets_at` from `readings.<provider>.windows`) and why it was chosen. Unknown readings stay
unknown, never zero. In yolo the ask guard refuses the question: take the recommended candidate and follow
`models.prefer` (`claude` when null). Record `Agent decision (YYYY-MM-DD, yolo): <choice>. Why: <reason>.
Alternatives: <...>` in the PLAN.md body and pull request body, naming the provider, model and both providers'
readings, including unknowns.

For plans without `engine.provider`, including unattended callers without a planning question,
`.orbit/config.json` may set `chain.defaultProvider` to `claude` or `codex`. Without it the default remains
`claude`; an explicit plan provider wins. Invalid defaults and provider/model mismatches fail plan-check.
A model-only plan must use a model belonging to the resolved provider. A Codex plan without `engine.model`
uses `gpt-6.1-sol`. This config fallback never overrides an explicit headroom choice.

`engine.provider` is snapshotted with the plan and applies to every unit and recovery in it. Changing config
or headroom does not change an existing snapshot. There is no per-unit override or automatic provider
fallback; re-read headroom and choose the provider in the next plan or re-plan.

What a provider's id means at each decision is a row of the harness registry, chain/harnesses.mjs: `title`, `metering`
(`dollars`: a per-agent dollar budget and estimated cost; `tokens`: token counts only, `cost_usd` null, no dollar
allowance in the program budget or forecast), `time_limited` (`limits.agent_minutes` always in the snapshot),
`model_pattern`, `default_model` and `effort_values` (what plan-check accepts), `resume` (whether a question can
fork the session), `guards`, and the names of the harness's headroom reader and sandbox translation. The registry
chooses nothing: plan-check, the program budget, headroom advice and the account fetch read the row for the id
instead of asking whether it is `codex`, and the run-log `provider` fields are its keys (section 8.2).

The registry's **model rows** (`MODELS`: `id`, `harness`, `provider`) are the allow-list beyond each harness's
`model_pattern`: `engine.model` must match the pattern or be a row of that harness, so a Claude id never enters a
Codex plan, and an id outside the pattern enters only by a row. Every shipped default and every engine model of a
plan on `main` has a row. A row's `provider` is the id the harness's launch selects the model's provider by, or null
where the harness selects none (Claude Code runs on its account alone).

**The open-weight door.** A Codex plan may name `engine.model_provider: <id>`, the `provider` of its model's row:
plan-check refuses any other id, and refuses the key for a model whose row names none. The launcher passes the id
to chain/codex-agent.mjs, which adds `-c model_provider="<id>"` to `codex exec` and never reads the machine's
global `model_provider`, so one plan reaches a custom provider while the account's own Codex plans do not. The
provider table itself, `[model_providers.<id>]` with its `base_url`, `env_key` and `wire_api = "responses"`, lives
in the machine's Codex config and never in a plan: a plan names a provider id, never an endpoint or a key. The
unit's dollars are capped at the provider (a prepaid balance or a hard spend limit), not by Orbit: its launch and
usage events carry `model_provider`, the program budget marks the unit `metering: metered-dollars` with its cost
unknown (never zero, never an allowance), the dollar forecast counts it as unknown, and `orbit chain headroom
--provider codex` notes that the plan limits it reads do not cover such a provider. The verification behind the
door (what Codex accepts on the wire, what the rollout records, why the pattern stays a pattern) is in
docs/research/model-intake-harnesses.md, "Open-weight door"; adding a model is a row in chain/harnesses.mjs.

**Mirror workers.** A plan may run its units on Reflection's Mirror, the native harness for Beam through a hosted
provider ([PROVIDERS.md, "Mirror native adapter"](PROVIDERS.md#mirror-native-adapter); EN-MVOJ0ATHSDVY):
`engine.provider: mirror`, `engine.model: Beam-1.0-501B-A23B` and `engine.model_provider: reflection` select the
Reflection route qualified by RS-MVUBTHCDWW48 against `mirror 0.1.1`. The existing OpenRouter pair remains
selectable (`engine.model: reflection/beam-1.0-501b-a23b`, `engine.model_provider: openrouter`), but its tool-using
Mirror route is unqualified. The BATCH default model remains the OpenRouter slug for existing explicit-host plans. The `mirror` row in chain/harnesses.mjs has a
`model_pattern` that matches nothing, so a model enters only by its row and the plan names the pair explicitly:
plan-check refuses a plan without `engine.model_provider`, an unknown host or mismatched model/host pair, a Claude or Codex
id, an unrowed slug and a Codex-only effort (Mirror's `engine.reasoning_effort` values are `none`, `low`, `medium`,
`high`, `xhigh`, `max`). `chain.defaultProvider` stays `claude` or `codex`: Mirror is always an explicit plan choice.
The Codex row of the same slug (the open-weight door) is untouched; a lookup names its harness, so the two never
collide.

Before anything is held or logged, `chain/mirror.mjs preflight` must pass in the main checkout, else the launcher
refuses with the reasons and starts no other harness: `mirror` on PATH (`uv tool install reflection-mirror==0.1.1`),
`REFLECTION_API_KEY` (Reflection) or `OPENROUTER_API_KEY` (OpenRouter) in the supervisor's shell (its presence is checked, never its value; it reaches Mirror from the
launch environment and is never logged, recorded or put in a brief), no `OPENROUTER_BASE_URL` for an OpenRouter launch (it would redirect that
hosted route; Reflection fixes its endpoint and honors no base-URL environment override), and Mirror's consent for the main checkout (`usage_warning_acknowledged` and the resolved folder in
`trusted_directories` of `~/.mirror/config.json`). Agent decision (2026-10-30, yolo): a BATCH launch requires the
operator's own trust of the main checkout and refuses otherwise with "open mirror interactively there once"; Orbit
records trust only for the task worktrees it cuts (the Ops and headless dispatches), never for the operator's own
checkout. Why: the unit starts in the main checkout like a Claude or Codex unit and cuts its worktree itself, and
that checkout is the operator's, not a folder Orbit made for the task; one interactive `mirror` there is the same
consent Mirror asks for, given once. Alternatives: Orbit writes the main checkout into `trusted_directories` on the
first launch (rejected: widens the trust Orbit grants from folders it cut to the operator's checkout, silently);
launch the unit inside a pre-cut worktree Orbit trusts (rejected: a different unit contract from the other
harnesses, with the worktree cut before the agent reads the handover).

Then chain/mirror-agent.mjs, the unit's monitor, runs the handover as one unattended `mirror exec` turn through the
shared adapter (lib/mirror-adapter.mjs; nothing in the chain parses Mirror's output or records) with
`--approval-mode auto`, every tool call approved as `--dangerously-skip-permissions` does for Claude; no Orbit plugin
hook runs in it, the git hooks and the brief hold. Mirror assigns the conversation id (32 hex digits) and prints it;
the monitor records it as `agent-launched.session_id`, renames the log to `agent-<unit>-<id>.log`, publishes
`CHAIN_SESSION_FILE` as the Codex monitor does, and logs the launch's `provider: mirror`, `model`, `model_provider`,
`host` (the hosted endpoint the requests go to) and `cli_version` (`mirror --version`). A Mirror that exits without
printing a session fails the launch ("Mirror did not publish a session id"); one that prints none within 30 seconds
is ended. `limits.agent_minutes` is enforced as for Codex: `agent-time-limit`, the process group ended (SIGTERM,
then SIGKILL after two seconds), the run ending `budget: agent time limit`, the prepared-CI-handover exception
included; a Mirror boundary always hands over (`mirror-unit`), so each unit gets a fresh allowance. When the CLI
exits the monitor logs `agent-exited` (the adapter's state: `answered`, `failed` with its kind and message,
`interrupted`, `unknown`, and the exit code) and, when Mirror's agent store holds a whole reading, `agent-usage`
(`cost_usd: null`); a store with a malformed or unnormalisable record leaves usage unknown, never a partial sum.
`unit-end` reads the same store. An answered turn is a finished turn, not a finished unit: only the agent's own
`unit-end` and the run's evidence (PR, CI, acceptance) close a unit, and a turn that ends without a terminal event is
a crash the supervisor recovers once, on Mirror again, never through another harness.

Mirror is metered at its hosted provider (`metering: metered-dollars` in the registry): no dollar allowance is
reserved, `unit-end.cost_usd` and `agent-usage.cost_usd` are null, the program budget marks the unit cost-unknown
(never zero), the forecast counts it unknown, and headroom reads no account window for it (`orbit chain headroom
--provider mirror` says so and warns nothing); the spend cap is the provider's, held at OpenRouter. There is no context
reader: a Mirror unit hands over with `orbit chain run boundary --pct 100` and logs no measured context, and
`orbit chain usage --provider mirror --session <id>` reads the store (tokens, cost unknown). Unattended resume is
unsupported in this release (`exec` refuses `--conversation-id`), so a recovery is a fresh turn on the handover; a
design-map study arm is not qualified for Mirror and the launcher refuses one. The run supervisor, boundary session
and `program ask` stay Claude-only and refuse a Mirror (or Codex) model before launch; the read-only seats (SEEDLING,
Einstein, Socrates, the design-map refresh) refuse `mirror` by name. Tests: tests/mirror-workers.test.mjs, against a
fixture `mirror` that reproduces exec's printed contract and its stores, with stub `claude` and `codex` asserted
never to run; no model is called, and none of it is real-model qualification.

#### Antigravity workers

Select a registered Gemini model (`gemini-4-hydrogen-low`, `gemini-4-hydrogen-xhigh`, `gemini-4-carbon-medium`, `gemini-4-neon-high` or `gemini-4-neon-xhigh`) and its Google provider (`google` for API-key billing or `google-sub` for subscription) in the plan.

```yaml
engine: { provider: antigravity, model: gemini-4-carbon-medium, model_provider: google }
```

Prepare the dedicated worker HOME with `orbit router provider-home --provider google` (or `--provider google-sub` for subscription mode). The launcher checks the
activated Google home when present, otherwise the standard home created by that command. It checks the Gemini
settings, project API key (for `google`), repository push credential and installed `agy 1.5.18` before holding a worker.
The same adapter prepares the command for the detached monitor. [Credential setup](PROVIDERS.md#antigravity-adapter)

Each unit runs one unattended `agy -p` turn on its handover. The monitor publishes the native conversation UUID to
`CHAIN_SESSION_FILE` before the worker acknowledges the unit. It passes `limits.agent_minutes` as `--print-timeout`
and enforces the same deadline on the process group. Each unit hands over with `boundary --pct 100`.

The worker's `unit-end` reads usage when a result is available and records `cost_usd: null` while it is pending.
After exit, `agent-usage` supplies the final cumulative counters and their estimated dollar cost at the reported
model's list rates. The run totals count that session once. Missing usage or price leaves cost unknown.
To read a saved stream, run `orbit chain usage --provider antigravity --transcript <agent-log> --json`. Inside
the unit, `--session <conversation-id>` resolves its log from the run environment. The Google account holds the spend cap.

The flags each provider's unit launch passes, its sandbox, what Codex and Mirror lack against Claude Code and the
version each fact was checked against are in [PROVIDERS.md](PROVIDERS.md). The plan's `engine.reasoning_effort` becomes
Codex's `model_reasoning_effort` or Mirror's `--reasoning-effort`; the rest of this section is the unit contract built on those launches.
The checkout, hold-file release, process ulimit, CI and `ORBIT_HEADLESS=1` are shared with Claude launches.
Claude's `CLAUDE_CODE_*` helper caps do not constrain Codex. Its monitor owns a process group and enforces
`limits.agent_minutes` (60 by default), terminating the group and escalating to SIGKILL after two seconds.
The CLI has no `--max-budget-usd`, maximum-turn or elapsed-time flag; this Orbit time cap replaces the dollar
cap and ends an interrupted run with `budget: agent time limit`. One exception preserves a prepared CI
close-out: if the capped Codex worker logged `pr-opened` and a same-unit `handover-written` since its launch,
the handover file exists, and the unit has had no previous recovery/launch, `next` returns `recover` with
`reason: agent-time-limit: prepared CI handover`. It reuses that handover; a second cap still ends on budget.
Agents prepare this same-unit handover with less than five minutes left while CI is running, then log
`handover-ready` and exit cooperatively. Codex units hand over after each unit,
so each successor gets a fresh time allowance. SIGTERM to the printed pid also terminates the worker group.

Codex assigns its thread ID in `thread.started`; the monitor records that as `agent-launched.session_id`
and renames the log to `agent-<unit>-<thread>.log`. The inherited `CHAIN_SESSION_FILE` publishes that ID after
launch logging; run commands resolve it automatically. In each tool shell using `$CHAIN_SESSION_ID`, set
`CHAIN_SESSION_ID=$(cat "$CHAIN_SESSION_FILE")` after the file appears. Do not reuse a parent session ID.
A missing thread event fails startup within 30 seconds. Codex has no cozempic guard (`guard=none`).

[Official OpenAI non-interactive documentation](https://learn.chatgpt.com/docs/non-interactive-mode) describes
`thread.started`, `turn.completed.usage`, `turn.failed` and `error` JSONL events.
[Configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference) describes reasoning effort.
Usage and context commands accept `--provider codex` (defaulting to `CHAIN_PROVIDER` in units) and look up the
exact thread rollout under `$CODEX_HOME/sessions` or `~/.codex/sessions`. Usage falls back to the exec log.
Cached input is separated from input, output includes reasoning, and `cost_usd` stays null. `unit-end` reads
Codex telemetry automatically; `agent-usage` records the final cumulative reading after CLI exit so status
includes the final turn. Missing telemetry stays unknown. Context may be unavailable until the rollout has
`token_count`; never substitute a Claude transcript or a fabricated window.

The run supervisor, program boundary session and `program ask` remain **Claude-only**. Asking an ended Codex
or Mirror unit returns `unavailable`. Usage-limit errors use the existing machine-wide HOLD protocol; a hold without
an unambiguous reset time requires operator release, just like a Claude spend cap.

### 3.2 Units

Each entry of `units`:

| Key | Required | Rule |
|---|---|---|
| `id` | yes | slug, unique in the plan |
| `title` | yes | non-empty string |
| `scope.tasks` | one of these two | list of backlog ids (`T-` and 12 of `0-9 A-Z`) the unit may close |
| `scope.pool` | one of these two | prose rule for choosing tasks from the backlog at unit time |
| `scope.paths` | no | list of path globs the unit is expected to touch |
| `acceptance` | yes | non-empty list of statements that must all be true at `unit-end` |
| `checks` | no | list of commands the agent runs before `unit-end` |
| `repeat` | no | `true` on the last unit only: that unit repeats until a stop |

The **scope** is what the agent may take; the **acceptance** is how the unit is judged done.
Acceptance is per unit and is on top of each backlog task's own acceptance criteria, which
still decide whether a task closes.

Write acceptance a unit can run. A unit in a worktree-isolated session cannot set `HOME` on a command: the
harness refuses it, and that refusal is a guard, so the agent stops rather than finds another way. A criterion
that needs an observer, daemon or other tool started under a temporary HOME, so that it leaves the machine's own
alone, is therefore written one of two ways when the plan is written. Either it is a test in the suite that hands a
child process its own environment (`tests/helpers/ops-fixture.mjs` is the pattern), or it is the operator's from
the start, named as such in the unit's acceptance. Leaving it as a by-hand run costs the unit its attempts and
ends it routed, with its code landed and the criterion open.

While the run is live, the tasks its units not yet ended name in `scope.tasks` are the run's: Ops → BACKLOG
shows each in flight with a 🧩 batch tag and its dispatch guard refuses to hand it to a second agent
(docs/OPS-MENU.md, "Tasks a batch run will take"). Once the run ends, or a unit does, any task it left TODO is
dispatchable again.

### 3.3 Unit numbers

Unit numbers are 1-based plan positions: unit n works on `units[n-1]`. A repeating last unit
absorbs every number past the list, so a pool-driven batch is a plan with one repeating
unit. When the plan has no unit n, the run stops with `plan-complete`. A run starts at
`--first-unit` (default 1), so a later run resumes a list plan where the last one ended, and
a repeating plan can keep a batch's historical numbering.

### 3.4 Body

The body is free Markdown for humans and agents. When `briefs.unit` is absent, the body IS
the unit brief and must contain at least one `## ` section. Say there what a unit of this
batch is, how to do one, and the traps already paid for. When `briefs.unit` names a file,
the body only needs to explain the batch.

### 3.5 Authorisation

The plan **declares** the most the batch is designed to do. It does not grant it. A run
may start only when the run's `authorisation.md` records the operator granting it: who, when,
their words, and anything they narrowed or widened for that run (or, for a plan inside the
project's standing grant, `orbit chain start` records that grant there). `run.mjs next` reports
`blocked: authorisation-missing` until that file exists.

**Which grant each command reads**, first found wins: the run's own `authorisation.md`; the plan's own,
landed beside it; in yolo (`orbit yolo rules` prints rules), the yolo grant; the project's standing grant,
for a plan inside its terms.

| Command | Reads | In yolo |
|---|---|---|
| `orbit chain ready` | the run's own, the plan's own, the standing grant; reports them as facts | no yolo rule: it blocks `authorisation-missing` when all three are absent |
| `orbit chain program ready` | the same three for each first-stage plan, and the program grant | the yolo rule below, so a plan it passes is one `start` accepts |
| `orbit chain start` | the same three, then records the first found in the run, the yolo grant ahead of the standing grant | the yolo rule below |
| `orbit chain program start` | as `orbit chain start`, for a member run | the yolo rule below |

The yolo rule: with yolo on, a plan with no grant of its own is no `authorisation-missing` block, since the
yolo grant covers it (it allows `mint: unattended`, and migrations up to the repository's `yolo.migrations`).
The standing grant's `atMost` limits still apply: a plan above one is refused `yolo-limits`, whatever grant
it has. Its `exactly` terms (merge, migrations, mint) do not apply in yolo.

`authorisation.md` outranks the plan for its run. It can narrow the plan (a smaller pool, a
hands-off list) or widen it (destructive migrations on staging under stated conditions),
but a widening must quote the operator. Limits the operator changes for a run are passed to `init` as flags
so the snapshot holds them. These never change, whatever either file says:

- no production write, on any channel
- no merge to `main`
- no merge except through the coordinator
- no force push
- no `--admin`

## 4. The unit loop

The project's agent brief (`chain.briefs.agent`) is normative; this is its shape. Every step
that changes run state goes through `orbit chain run` (chain/run.mjs).

1. **Acknowledge** (once per agent): read the handover's reading list, then
   `run.mjs ack <run> --goal "..."`, which writes `ack-<n>.json` and logs `agent-start`.
2. **Gate:** `run.mjs boundary <run> --unit n` says `go` or `stop` (STOP file, wall clock,
   unit cap, no plan unit n). Then the base branch must be green and the agent must have no
   other open PR.
3. **Worktree** from the plan's `workspace` templates, cut from `origin/<base>`.
4. **Refresh the backlog:** the project's backlog CLI's fresh query in the unit worktree. The
   unit's scope is re-read against current records:
   - tasks that closed, moved to the operator or became BLOCKED are dropped, and so is a task
     whose dependency is still not DONE, such as one kept at fire time with an
     `in-plan-dependency` WARN whose earlier unit routed or left its dependency; a built-in task that
     `<cli> ready <id>` refuses is dropped too;
   - closable rows inside the scope are closed in this unit;
   - everything else is left and named in the cursor.

   Log `backlog-refreshed`, then `unit-start`. When the drops leave the unit with no task, the run refuses that
   `unit-start` (`tasks: []`) and the agent logs `unit-dropped` instead: the unit has no pull request and no
   `unit-end`, the boundary steps over it, a crash after it recovers the next unit, and it counts toward no unit
   cap. A program member's reconciliation mirrors it as `unit-skipped`, so `next` neither waits on it nor
   launches a boundary session for it. An installed engine older than the record accepts the empty `unit-start`;
   the agent then ends the unit as before (`unit-end` with `pr: null`) and a program boundary skips it.
5. **Do the unit** as the unit brief says, within the authorisation.
6. **Mint newly found work** outside the unit's scope through the project's mint flow when
   `authorisation.mint` is `unattended` (headless: the agent answers the interview from the
   evidence and says so), logging `task-minted`. With `mint: none` it is listed in
   `unit-end.found` (a list of strings, `[]` when none) and the cursor instead.
   Each discovery has one fixed line in the committed cursor: `- Found: <text>`; no discoveries is `- Found: none`.
   Keep the text on one line and preserve earlier Found lines when overwriting a cursor until they are minted,
   declined or recorded as covered. Trim other context before dropping a discovery to meet the cursor limit. /unblock sweeps committed
   `<chain.plans>/*/CURSOR.md` lines (`batches/*/CURSOR.md` in Orbit) and local program `found-held` events into
   one `found` cluster, after ranked backlog holds. It deduplicates case and whitespace, omits existing task titles
   (including archived tasks on the built-in backlog), and asks mint / decline / covered per item. Only whole-text
   no-discovery statements are automatically filtered: `none`, `none else`, `none in unit 2`, `none (unit 5)`,
   ``none. Routed: none. Minted: none (plan `mint: none`).``, `nothing`, `no discoveries` and `n/a`, ignoring case
   and trailing punctuation. Longer findings stay reviewable. Cited task IDs never suppress a finding: each item's
   `refs` lists `{ id, status }`, shown in the CLI and Ops pane. Status includes archived DONE/WONTFIX tasks on the
   built-in backlog, uses ledger rows on a custom CLI, and is `unknown` for missing IDs.
   Mint reads the kind template and writes a checked task; minted associations, declines and covered answers are recorded in
   `<backlog.dir>/found-decisions.json` and land with the task answers in one backlog-only PR. An answered
   discovery never resurfaces, even if its minted task has a different title. Covered is an operator answer that
   existing work handles the discovery, recorded as
   `{"found":"<original text>","decision":"covered","task":"<existing task id>","date":"YYYY-MM-DD","reason":"<operator answer>","sources":["<source>"]}`.
   The task must exist open or archived on the built-in backlog; custom CLIs require a nonempty task value.
   A nonempty list of original sources is required; malformed rows fail with the file and offending value.
   One answer removes case/whitespace variants at every source. Cursors and program logs remain untouched by
   reconciliation; use portable cursor paths or program/run/unit and log line when committing sources.
   Legacy free-text findings need a
   fixed Found line to enter this sweep; it does not infer discoveries from arbitrary report prose.
   Minted work reaches a later unit only through
   that unit's refresh and the plan's scope.
7. **End:** close records through the lifecycle, meet the unit's acceptance and checks,
   overwrite and commit the cursor, log `unit-end`. Without a safe queued member handover (section 8.2), a coordinator agent watches its pull request's checks once a
   minute and stops at the first failure (`gh pr checks <pr> --watch --interval 60 --fail-fast`), and fixes at most
   two red rounds before it stops with `test-failure`: each automatic re-entry costs a full CI run.
   Reruns of CI on unchanged code are counted apart, at most two for the work (section 1, "CI recovery allowance").
   At the end, consider at most one lesson: a repeated multi-step procedure belongs in a skill, a stable
   repository fact in docs, and a violated invariant in a test or guard; only a lesson that is none of those
   belongs in memory. Draft its topic file in the unit worktree and publish it through
   `orbit memory inbox-add --topic-file <worktree topic path>` with the usual row flags (docs/MEMORY.md).
   This is the sole memory-write exception to the worktree boundary; never edit the memory folder directly
   or commit in its repository. List the captured name under `Lesson` in the PR body and set
   `unit-end.lesson` to that name. If none qualifies or capture is refused, use `Lesson: none` and
   `lesson: "none"` (with the refusal reason in the PR). The field is optional; absent means unknown.
8. **Boundary:** measure context (`orbit chain context-pct`), log `context`, then
   `run.mjs boundary <run> --unit n --pct <p>` says `continue`, `handover` or `stop`.

### Local, presubmit and post-submit validation

1. **Local:** edit, run `orbit test affected`, then run its listed files with `node --test <files>` from the
   repository root. Repeat as you work and once after the last change; an empty list means no test run,
   never bare `node --test`. Run non-suite criterion checks and file-specific linters locally. Targeted tests
   stay outside the heavy slot. Unit agents do not run the full suite locally. Backlog edits (closing the task,
   minting found work) are covered by that run, with no separate lint step: a change under `backlog.dir`
   selects `tests/backlog-lint.test.mjs`, which runs the backlog lint on the checkout.
2. **Presubmit:** the runner executes the pre-screen, or the full suite across three Ubuntu shards when selection
   fell open, on the pull request; no macOS.
   The required `ci-ok` is the merge gate and the unit's suite-green evidence. Name its run id, final PR head
   SHA and result in the pull request body; pending or superseded runs are not proof. Leave suite-green
   criterion commands (`npm test`) unchanged. Proposed task closure travels in the submitted branch and is
   conditional on CI; leave local suite-green marks unset and use the PR evidence without an evidence-only
   commit. Local criteria are marked normally. A failed run leaves closure unaccepted until repaired or routed.
   On a queued handover the supervisor updates the PR's pending evidence when checks finish; the accepting
   program boundary reconciles final-head run evidence if the supervisor ended first.
3. **Post-submit:** the main run executes the three Ubuntu shards, unless an exact-SHA run proved the push; the
   Darwin subset joins only where `MACOS_ON_LANDING` places it. macOS in full is the scheduled or requested run,
   which every version tag needs (docs/REVIEW.md). This follow-up does not replace the Linux evidence required
   before merge.

`orbit test affected [--base <ref>] [--json]` compares the current checkout to its merge base with
`origin/<base>` (configured `branches.base`, otherwise `main`). An explicit base accepts a branch or an
`origin/<branch>` ref. It includes committed, staged, unstaged and non-ignored untracked changes, uses
`tests/fixtures/review-coverage.json` plus the further tests the extra map names (one or a list per row, unioned
across the `*.json` files in `tests/fixtures/review-coverage-extra/`), and adds changed/added `tests/**/*.test.*`
files. A change under the configured `backlog.dir` selects
`tests/backlog-lint.test.mjs` by rule, not by a map row (the map's keys stay runtime files); a project without that
test selects nothing for it. A doc or brief (`docs/**`, `chain/briefs/**`, a top-level `*.md`) selects the tests
that read it by path through its extra-map row. A change to any file under `chain/` whose name ends in `.mjs`
(a bare `chain/.mjs` too) also selects
`tests/operator-docs.test.mjs`, whose recursive walk reads every chain module, including new modules without
an extra-map row; this rule does not satisfy the runtime inventory's required execution-test row.
`README.md` and `docs/**/*.md` changes also select `tests/operator-docs.test.mjs` for its recursive Markdown
link and anchor check, including new docs without per-doc rows. These reader rules reach the installed command
after the operator's next `orbit update`; a project without the named test selects nothing for them.
Changed working files whose text names the manual prototype outside its allowlist select
`tests/jev-retrieval.test.mjs`, sharing that guard's reference check; deleted, unreadable and binary files are skipped.
This content rule reaches the installed command after the operator's next `orbit update`.
The output is sorted and
de-duplicated; deleted test paths are omitted. Renamed or deleted runtime paths still select their old mapped tests from the base map even when their inventory rows are removed; changed mappings select both
old and current tests. JSON output is an array of paths; diagnostics stay on stderr. Unmapped runtime paths are named
as `unmapped` with exit 0; the review inventory remains CI's backstop. Without a map it says `map absent` and
prints changed tests. Invalid refs, malformed maps or arguments exit 2. No import graph or remote fetch runs.

**Reversal rule:** if CI attempts per pull request rise above **1.35 over ten accepted units**, restore the
local full-suite requirement in the unit and dispatch briefs, through the load slot, and record the reversal
as an agent decision with the window, PR/run IDs and retry causes. Keep the full-suite `ci-ok` merge gate.
Monitor `test-failure` stops alongside this rate. The provider change adds no new minimum-unit release gate.
A unit's recorded `ci_attempts` is `orbit chain ci-rounds --pr <n>`'s count (ciRounds, docs/CONFIG.md): the `test`
workflow's executed attempts through the first green `ci-ok`. Before it, units summed every non-cancelled run on
the branch, any workflow, so the brief's own PR-body edit (a `design-map PR record` run) inflated the count. Rows
from PR 727 up were recomputed by `node ops/backlog_ci_reconcile.mjs --since-pr 727 --write` (T-MW1G3UHXXI25);
recorded rows below PR 727 keep the older branch-wide count, so compare across that cutover with care.
In the reversal-rule series, split fix rounds by layer (`code`, `test`, `env`, `premise`) from each PR's
CI attempts lines; retain older unlayered rounds as unknown. Keep the aggregate attempts-per-PR series and its threshold unchanged.
The collector preserves the `fix round` prefix; the layer split is a review of the recorded causes, not a new
collector metric. Record a premise route or an unchanged-diagnosis stop without inventing another CI attempt.

The operator released this rollout on 2026-10-20 after reviewing the ten runs listed in
[program 2026-10-20-1's stage report](../batches/2026-10-20-1/report-fixtures.md): 39365011320,
39367028628, 39369271316, 39369371794, 39371503454, 39373845263, 39376502902, 39378304550,
39380991987 and 39384372795. First-attempt ci-ok p50 was 417 s and p90 433 s, with no flaky red or
long dependency/job-close delays; 39369271316 was a superseded publication cancellation. Publications
averaged 1.25 per PR in the selected window. The report records two operator interventions (load-history
lock and boundary worktree branch), no fix rounds and no provenance regression; the operator explicitly
accepted that exception to the unattended-stage criterion. The ten-accepted-unit reversal rule now applies.

### Long commands

The slot remains for side sessions and operator runs that need a full suite:
`orbit load run --priority side -- <test command>` (for Orbit, `npm test`). Unit agents use the affected
loop above. Preserve environment assignments with, for example,
`orbit load run --priority side -- env TZ=UTC npm test`; argv is executed directly, so use
`sh -c '…'` explicitly for shell syntax.

A local full suite consumes 12 to 15 minutes of all cores; the machine fits one at a
time with headroom. On 2026-10-15 two side sessions' suites beside a program unit's pushed
load to 35 on 8 cores and the unit's pull request 30 minutes late. `load check` advises;
`load run` holds the slot across all participating checkouts for the same OS user.

The slot is in `~/.cache/orbit/load-slot`, never in a repository or the project-specific
`ORBIT_STATE_DIR`. A waiting `program` precedes waiting `side` callers; it never preempts
a running holder. `CHAIN_RUN_ID` defaults priority to program, otherwise side; explicit
`--priority` overrides it. Side commands run under `nice -n 10`. Waiters report the holder
PID, command, priority and age immediately and once a minute. `--wait <minutes>` bounds
acquisition (default 30, fractional values and zero allowed). Exit 3 with
`load run: wait expired` means no command ran; 2 is usage/internal failure. Otherwise the
command's exit code passes through (including 3); signals use 128 plus the signal number,
and an unlaunchable executable uses 126/127. The bound does not time-limit a running suite.

The holder is a process-group supervisor. Launcher death cancels its group (TERM, then
KILL after a three-second cleanup grace); normal completion waits for group descendants.
A dead supervisor is reclaimed only after its group has drained. To cancel a stuck run,
signal the holder PID shown in the wait message; do not delete the lock while work is live.
PID start identity protects against stale records after PID reuse, and unreadable process
state retains ownership. `events.jsonl` beside `holder.json` records acquisitions, releases
and reclaims with timestamps. Direct commands and deliberately detached daemons bypass this
cooperative boundary; test fixtures that detach must keep their explicit teardown.

`orbit load check` also reports advisory `git-maintenance` when the main checkout leaves
`maintenance.auto` unset/on or `gc.auto` unset/nonzero. Its detail supplies the two `git config`
commands to disable them on the shared git directory. Detached `git maintenance` children
were still writing when a fixture or worktree folder was removed (BF-MUZGHYVXR4BB), so turn
automatic maintenance off on the main checkout, just as fixture repositories already do.
The warning never independently makes the load verdict critical or refuses work; it changes
no configuration itself.

After landing the initial slot, activation requires the operator to update the installed
copy at an idle runtime boundary and verify its revision and briefs. Existing sessions need
refreshed instructions. Do not install from a unit worktree or update beneath active workers.

## 5. Run state

A run lives in `<runs>/<run-id>/`, where `<runs>` is `<main checkout>/.orbit/chain`
(gitignored, shared by every worktree) unless `CHAIN_RUNS_DIR` says otherwise.

| File | Written by | Meaning |
|---|---|---|
| `run.json` | `run.mjs init` | `run_version`, `run_id`, `batch`, `plan` (repo path), `plan_sha256`, `first_unit`, `smoke`, `created_at`, `overrides`, and `plan_snapshot`: the validated plan with defaults filled. Every limit is read from the snapshot, so editing the plan mid-run changes nothing for that run. |
| `authorisation.md` | whoever sets up the run, with the operator | The operator's grant for this run (section 3.5). |
| `log.jsonl` | `run.mjs` only | The run log (section 8). |
| `handover-<n>.md` | `run.mjs init` (first unit), `run.mjs handover` | The prompt for unit n's agent. A replaced one is kept as `handover-<n>.prev-<time>.md`. |
| `ack-<n>.json` | `run.mjs ack` | `{session_id, unit, read, restated_goal, started_at}`. |
| `agent-<n>-<session>.log` | `orbit chain launch` | The agent process's stdout and stderr. |
| `STOP` | the operator | Stop at the next unit boundary. |

One file sits beside the run dirs, in `<runs>` itself, because the account's allowance is every run's:

| File | Written by | Meaning |
|---|---|---|
| `HOLD` | `run.mjs next`, when it ends a run with `usage-limit` | `{until, reason, run_id}`: the allowance is spent until `until` (ISO UTC; null for a spend cap, which names no reset). While it holds, `next` answers `wait` with `hold_until` for every run and `run.mjs preflight` (so `orbit chain launch`) exits 4. An expired one is removed on the next execution read (`next`, `preflight`, a launch or a boundary); `orbit chain run status` and `orbit chain program status` observe it as expired and leave the file in place. One with `until` null, or unreadable, holds until the operator removes it. |

**What an agent runs with.** `orbit chain launch` gives each agent `CHAIN_RUN_ID`, `CHAIN_UNIT`, `CHAIN_SESSION_ID`,
`CHAIN_PLAN`, `CHAIN_RUNS_DIR` and `CHAIN_REPO_ROOT`, `CI=true`, `ORBIT_HEADLESS=1` and
`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`, and caps its helpers from the project's `chain.launch` (docs/CONFIG.md):
`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` (default 5), `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` (default 1), and a
`ulimit -u` (default 2000, at most the hard limit) so one unit's test fan-out cannot take the machine to its per-user
process limit. That limit counts every process of the user, not only the agent's: below what the machine already
runs, the agent cannot fork at all. The launcher prints the three values it used. Claude Code documents no memory
ceiling for its per-session language-server helper, so none is set. `install.sh`'s `claude-settings` step merges
`claude/settings.json`, turning `typescript-lsp@claude-plugins-official` off at user scope. After that step succeeds,
the symptom appears only where an operator re-enables the plugin: one TypeScript language-server process per agent
session at several gigabytes.

A run dir made before `run.json` existed can be attached to a plan with
`run.mjs init <plan> <run-id> --adopt`.

## 6. Handover rules

An agent hands over when `boundary --pct` says `handover`: its context is above
`handover.pct` and the plan has a next unit within the limits.

1. It writes a body of at most `handover.max_lines` lines holding only what the cursor
   cannot: any open PR the successor must finish, and one paragraph of context.
2. `run.mjs handover <run> <n+1> --body-file <f>` wraps the body in the standard header and
   the closing ack line. The header names the run, unit n+1, the plan unit, and the reading
   list: `read_first`, the plan, the unit brief, the cursor, the agent brief and
   `authorisation.md`.
3. It quiesces (no test, type-check, pnpm or git process of its own still running).
4. It logs `handover-ready` with `next_unit`, then ends its session.

The supervisor launches the successor only after the process has exited. For a member run, the ended unit's
program boundary is part of the launch: `orbit chain launch` notifies it before preflight, then takes the
launch lock for preflight, the checkout refresh and publication. The boundary can start another lane, so it
must precede that lock. The receipt includes `boundary=accepted`, `boundary=pending`, or `boundary=skipped`;
standalone, first and recovery launches skip the notification. A pending review still holds the successor's
first unit gate. A refused boundary fails the launch with its reason and publishes no agent. STOP still exits 3
and an allowance HOLD exits 4. The supervisor calls `orbit chain program boundary <run> --unit <ended>`
separately only after a failure before notification or on an older launcher without the `boundary=` receipt;
a previous notification is idempotent. The supervisor's end-of-run boundary after `supervisor-stop` remains.
A smoke run
(`init --smoke`) uses threshold 0, so it hands over after every unit.

## 7. Stop rules

A `reason` is a stop code, optionally followed by `: ` and free detail
(`wall-clock: #1025 is green but lock-blocked`). A project adds its own codes in its Orbit config
(`chain.stopCodes`), and a plan may add more in `stop.extra`; Orbit's standard codes are:

| Code | Who | When |
|---|---|---|
| `stop-file` | agent, supervisor | `STOP` exists in the run dir |
| `unit-cap` | agent, supervisor | as many distinct units have logged `unit-end` as `limits.unit_cap`, and the plan has a next unit |
| `smoke-complete` | agent, supervisor | the unit cap of a smoke run, even when the plan has no next unit |
| `wall-clock` | agent, supervisor | `limits.wall_clock_hours` since the first `supervisor-start` |
| `plan-complete` | agent, supervisor | the plan has no next unit, even at the unit cap: a plan exactly `limits.unit_cap` units long ends here |
| `base-red` | agent | the base branch is red, or the project's merge flow timed out watching it |
| `base-pending` | agent | the base branch's run was still going when the gate's bound passed (`orbit chain base-verdict` said `pending` with `past_bound`), or its verdict stayed `unknown` after the retries; the playbook retries at 2, 4 and 8 minutes |
| `coordinator-refused` | agent | the coordinator refused the same PR twice for a reason that cannot be waited out |
| `test-failure` | agent | a failure the agent cannot resolve within the unit |
| `oom` | agent | three OOM exits (134) in a row |
| `external` | agent | an obstacle outside the repo the agent cannot resolve (CI billing, an outage, a merge queue that cannot merge), named in the detail |
| `budget` | supervisor | the agent exhausted `budget_usd_per_agent`, or the Codex monitor reached `agent_minutes` |
| `recovery-complete` | agent | a recovery agent finished its recovery scope |
| `second-crash` | supervisor | a unit's recovery agent also exited without `handover-ready` or `stop` |
| `hang` | supervisor | Claude/Codex: a found transcript whose newest change (subagents included) and agent log are older than `limits.hang_minutes`; lookup failure is not idleness: do not kill, tell the operator and go round again. Mirror: no run log or agent log change for the limit. |
| `launch-failed` | supervisor | the launcher refused or failed |
| `no-handover` | supervisor | the next handover is missing and cannot be written |
| `authorisation-missing` | supervisor | no `authorisation.md` |
| `operator` | supervisor | an instruction from the operator |
| `usage-limit` | supervisor (`next`) | a crashed agent's log shows the account's session, weekly or model limit, or a spend cap, spent (`usage-limit: resets <ISO time or unknown>`); `next` writes `<runs>/HOLD` |
| `vendor-capacity` | supervisor (`next`) | a Codex log ends with a model-at-capacity refusal or exhausted 503 Service Unavailable reconnects; ends before crash recovery, without writing an account HOLD; the program retries after 5 min, then parks for 15 min on another refusal |

When a run ends, its supervisor removes the worktrees the run left (a crash, a stop or a kill leaves its unit's)
with `orbit wt clean -n` and then `orbit wt clean`: the shell layer's own `wt clean`, with its merged-PR guard and
lock rules, never a second clean-up. It reports what it removed and what it kept, and why.

An agent that stops runs `run.mjs stop <run> --unit n --reason "<code>: <detail>"`, which
logs `stop` and then a `summary` computed from the log. If the plan names a `handoff_log`,
the agent appends a session section to it through a final small PR before ending.

**Supervisor decisions.** `run.mjs next <run>` turns the log and the run dir into the
supervisor's next action:

| Situation | `action` |
|---|---|
| no `authorisation.md` | `blocked`, `authorisation-missing` |
| no agent launched yet | `launch` `first_unit` |
| the last agent is alive | `wait` |
| it logged `stop` | `end` with its reason |
| it logged `handover-ready` | `launch` `next_unit` |
| it exited with a spent allowance in its log | `end`, `usage-limit` with `hold_until` and `hold_reason` (before capacity and crash counting) |
| it exited with a terminal Codex capacity refusal or exhausted 503 reconnects | `end`, `vendor-capacity` (before crash counting) |
| it exited with neither, first time for that unit | `recover` that unit |
| it exited with neither, second time for that unit | `end`, `second-crash` |

"That unit" is the unit the agent was in: its last `unit-start`, which can be past the
unit it was launched for, or the next unit when that one had already logged `unit-end`.
Before any `launch` or `recover`, STOP, the unit cap, the wall clock and the plan's unit
list are applied (giving `end` with that code). A missing handover gives `blocked`,
`no-handover` for a launch; a `recover` carries `handover_exists` instead, because the
recovery handover is the supervisor's to write.

The process check matches the pid and requires it to have started no later than the
`agent-launched` line, so a pid the OS has reused never reads as a live agent.

## 8. The run-log event contract

`log.jsonl` is append-only, one JSON object per line. It is written only through
`run.mjs` (`log`, `ack`, `stop`, `init`, and the launcher's `agent-launched` and `guard-checked`), which
rejects a line that breaks this contract. `validateEvent` in `run.mjs` is the executable
form of this section.

### 8.1 Fields on every line

| Field | Type | Meaning |
|---|---|---|
| `ts` | string | ISO-8601 UTC, whole seconds (`2026-09-30T12:04:29Z`) |
| `event` | string | an event name below, or an extension event |
| `session_id` | string or null | the session that wrote the line; for `agent-launched`, the launched agent's session; null for a line written outside any session |

Optional on any line: `note` (string), `recovery` (bool), `dry_run` (bool, true only in dry
runs). Writers may add other fields. A watcher must ignore fields and event names it does
not know.

A member coordinator can hand over a queued pull request with `merge_sha: null` and `queued_files` on a base
with required checks, when the successor's paths and task dependencies are independent. The supervisor checks
each queued PR once per round with `orbit chain run queue-check <run>`; `pr-landed` releases the run gate,
`pr-ejected` triggers earlier-unit recovery (null auto-merge is checked against native GraphQL `isInMergeQueue`),
and the program boundary logs normal `unit-accepted` acceptance.
`next` refreshes an ejected PR's diff and holds started successors whose planned paths now overlap. Holds preserve
working state through a same-unit handover, never kill the successor. A repair agent that exits without a terminal
event is read as any crashed agent is: a spent allowance in its log ends `usage-limit` (and `next` writes the HOLD),
then a Codex capacity refusal ends `vendor-capacity`; only a repair with neither ends `second-crash`. The MERGED wait remains without required
checks, for standalone runs, and for overlapping or dependent successors. See docs/PROGRAM.md section 5.1.

### 8.2 Events

Each event lists the fields a watcher can rely on. `int|null` fields are present but may be
null. Task lists hold backlog ids. A reason is a stop code as in section 7.

| Event | Writer | Required fields | Optional fields |
|---|---|---|---|
| `run-init` | `run.mjs init` | `run_id`, `batch`, `plan`, `plan_sha256`, `first_unit` (int) | `smoke` |
| `supervisor-start` | supervisor | `run_id`, `first_unit` (int) | `staging_tip`, `pid` (int) |
| `agent-launched` | launcher | `unit` (int), `pid` (int), `model`, `budget_usd` (number or null for time-limited workers) | `provider` (a harness id of chain/harnesses.mjs: `claude`, `codex`, `mirror` or `antigravity`), `agent_minutes`, `model_provider` (the plan's `engine.model_provider`, when it names one), `host` (the hosted endpoint a Mirror unit's requests go to), `cli_version` (optional string: trimmed `claude --version`, `codex --version` or `mirror --version`, read once at launch with a two-second timeout; absent means unknown, including a failed or blank read), `briefs` (optional blob hash set; section 8.3) |
| `agent-usage` | Codex, Mirror or Antigravity monitor | `unit`, `provider`, `usage`, `cost_usd` (number or null) | `model_provider`, `host`, `model` and known `cli_version` as on the launch; final cumulative reading, after the CLI exits |
| `agent-time-limit` | Time-limited worker monitor | `unit`, `minutes` | deadline reached; terminates the worker group |
| `agent-exited` | Mirror or Antigravity monitor | `unit`, `provider`, `state` (`answered`, `failed`, `interrupted` or `unknown`: the adapter's reading of how the CLI ended), `exit_code` (int or null) | `failure` (`<kind>: <message>`), `model_provider`, `host`, `model`, known `cli_version`; a record of the turn, never a unit outcome: `answered` closes nothing |
| `guard-checked` | launcher | `unit` (int), `guard` (`"stopped"`: it stopped the session's cozempic guard; `"none"`: none appeared during its watch) | |
| `agent-start` | agent (`ack`) | `unit` | |
| `handover-complete` | supervisor | `unit`, `agent_session_id`, `pid` | |
| `ack-timeout` | supervisor | `unit`, `agent_session_id`, `pid` | |
| `backlog-refreshed` | agent | `unit`, `closable`, `unblockable`, `needs_human` (ints: the `backlog.sh fresh` piles) | |
| `unit-start` | agent | `unit`, `plan_unit` (the plan unit id) | `staging_tip`, `tasks` |
| `unit-dropped` | agent | `unit`, `plan_unit`, `tasks` (the dropped ids), `reason` (why each dropped) | instead of `unit-start` and `unit-end` when the refresh leaves the unit no task; once per unit, never after its `unit-start`. A `unit-start` with empty `tasks` is refused |
| `pr-opened` | agent | `unit`, `pr` (int: the unit's own PR, logged once it exists) | |
| `task-minted` | agent | `unit`, `task` (the new id), `pr` (int or null) | `title` |
| `unit-end` | agent | `unit`, `pr` (int or null), `merge_sha` (string or null), `closed` (tasks), `routed` (tasks) | `queued_files` (nonempty canonical literal file paths from `gh pr diff <pr> --name-only`, only with `pr` and `merge_sha: null`): a member PR queued on a base with required checks; `lesson` (nonempty string): the captured topic name or `none`; absent means unknown; `filed`, `minted` (tasks), `found`, `migrations` (strings), `usage` (`input`, `cache_creation`, `cache_read`, `output`: non-negative ints; `cache_creation_5m`, `cache_creation_1h`: counts or null; `first_request`: counter object or null), `cost_usd` (number or null), `throttled` (non-negative int): the session's cumulative figures from `orbit chain usage`, so a unit's own is the difference between the session's consecutive `unit-end` lines; `ci_attempts` (int above 0): the CI runs the unit's pull request took to land, from `orbit chain ci-rounds --pr <pr>` (the `test` workflow's executed attempts through the first green `ci-ok`; omitted when unknown), which a closed task's `actuals` read (docs/CONFIG.md) |
| `agent-usage` | launcher monitor, after CLI exit | `unit`, `provider` (a harness id of chain/harnesses.mjs: `claude`, `codex`, `mirror` or `antigravity`; any other value is refused), `usage`, `cost_usd` (number or null) | `throttled`, `model_provider` (the plan's `engine.model_provider`, when it names one), `host`, `model`, `cli_version`; final cumulative session figures, including turns after `unit-end` |
| `pr-landed` | supervisor (`queue-check`) | `unit`, `pr`, `merge_sha` | observed MERGED; boundary acceptance is still `unit-accepted` |
| `surface-check` (program log) | `program next` / boundary reconciliation for mechanical acceptance; otherwise the boundary session | `run_id`, `stage`, `lane`, `outside` | `prs` names the PRs read; mechanical acceptance writes an empty outside list only after complete GitHub reads (docs/PROGRAM.md section 8.1) |
| `pr-ejected` | supervisor (`queue-check`) | `unit`, `pr`, `reason`, `head_sha`; optional `requeued` | ejected/disabled auto-merge, closed without merge, or DIRTY/UNSTABLE; `next` prioritises recovery |
| `queue-revalidated` | `next` | `unit`, `pr`, `ejection_index` (log index), `files` (strings); optional `queued_index` | fresh diff at the ejected head, once per ejection |
| `successor-held` | `next` | `unit` (successor), `queued_unit`, `pr` (earlier PR), `path` | overlap discovered after ejection; held, never killed, until earlier integration |
| `context` | agent | `unit`, `pct` (number) | |
| `handover-ready` | agent | `unit`, `next_unit` (int) | |
| `stop` | agent (`stop`) | `unit`, `reason` | `pr` |
| `summary` | agent (`stop`), launcher monitor | `units_done` (ints), `prs` (ints), `merge_shas` (strings), `closed`, `routed`, `minted` (tasks), `stop_reason` | `found`, `usage` and `cost_usd` (the totals over each session's latest `unit-end` or final `agent-usage`; `cost_usd` null when any session's is null or missing) |
| `recovery-launched` | supervisor | `unit`, `agent_session_id`, `pid`, `reason` (free text) | |
| `agent-killed` | supervisor | `unit`, `agent_session_id`, `pid`, `reason` (free text) | |
| `supervisor-stop` | supervisor | `reason` | |
| `question` | program only | `id` (uuid), `to` (enum: `supervisor`, `agent`), `unit` (int or null; int for agent), `text`, `timeout_minutes` (positive int), `context_id` (program id) | |
| `answer` | addressed supervisor, or `program ask` | `question_id`, `via` (enum: `run-dir`, `resume`), `outcome` (enum: `answered`, `no-transcript`, `hook-failed`, `budget-exhausted`, `late`, `unavailable`), `text`, `unit` (int or null, matching the question); with `via: resume`, also `agent_session_id`, `fork_session_id` (string or null), `cost_usd` (number or null, incremental fork cost) | |
| `freeze` | program only | `id` (uuid), `reason` (free text), `context_id` | |
| `decision` | program only | `text`, `question_id` (string or null), `freeze_id` (string or null), `context_id` | |
| `handover-written` | `run.mjs handover` | `unit` (int; append-order cursor for decisions delivered) | |

Only the current program session in `program.json` may write `question`, `freeze` or `decision`;
`CHAIN_PROGRAM_SESSION_ID` or `--session` identifies it. Supervisors answer through `run.mjs log` under the
latest `supervisor-start.session_id`. The ask command writes resume answers on behalf of the session that logged
the addressed unit's `unit-end`. The per-run lock covers validation and append for every writer.

Every question has a timeout, measured from its persisted `ts`. An answer never creates a question: it must name
an existing one in the same run, match its unit and recipient, and cannot follow an answer other than `late`.
Before the deadline `late` is refused; at or after it only `late` is accepted, as evidence without resolution.
At most one unresolved question is allowed per run, including an expired question until a `decision` names it.
`program next` reports `question-timeout`; no automatic re-question or transport retry occurs.

Logging a freeze creates STOP; the freeze line itself is STOP for boundary/launch decisions if the file write
was interrupted. A decision naming `freeze_id` releases the lane's freeze but never removes that run's STOP or
kills a live agent. Decisions since the last handover go into the next handover's **Decisions from the program**
paragraph. A replacement `start --program <id> --first-unit N` carries those decisions and open freeze reasons
from the lane's previous run. See docs/PROGRAM.md, “The message protocol,” for the transport interface.

### 8.3 What a watcher can rely on

- **Brief versions.** New `agent-launched` lines carry optional `briefs: {agent, unit, supervisor}`.
  Each value is the git blob hash of the selected brief's bytes, read after the launch checkout is synced
  and before the worker starts. On a clean checkout it equals that file's blob at the launch commit.
  `unit` hashes the plan file when its body is the unit brief. The launcher snapshots once and publishes the
  same set through ordinary dry, held Claude/dry and Codex launches; an unreadable file has a null hash.
  Older logs without `briefs` have an unknown version. Join `unit-end` to launches within the run by unit and
  `session_id`; a continued unit shares its session's earlier launch, and a recovery uses its own launch.
- **Order.** Lines are in append order. `agent-launched` precedes the launched agent's own
  first line (`agent-start`): the launcher holds Claude until publication; Codex run commands wait for
  its monitor to publish `thread.started` as `agent-launched` and release the session file.
  An ordinary dry stub publishes its own `agent-launched` before acknowledging, in the same process.
  `guard-checked` follows the launcher's guard watch, so it can come after a short agent's
  outcome; an ordinary dry stub skips the watch and records `none` after its duties.
  (Before 2026-10-03 `agent-launched` was logged after that watch and carried
  `guard_stopped`; older logs keep that shape.)
- **Units done** = the distinct `unit` values of `unit-end`. A recovered unit can log
  `unit-end` twice; count it once.
- **An agent's outcome** = its last `handover-ready` or `stop`, matched by `session_id`;
  neither means it crashed or was killed.
- **A run is live** while its latest lifecycle event is `supervisor-start`, its supervisor PID is alive
  (including the process start-time check against PID reuse), and its program has no `run-ended` for it.
  `runIsLive` supplies this rule to status, Ops, BACKLOG claims and pre-flight. Identity comes from the start's
  `pid` and `ts`, `run.json`'s `supervisor_pid` and `supervisor_started_at`, or the matching program
  `run-started` record. Older standalone runs use the supervisor's matching Claude session registry record.
  Missing identity cannot establish liveness. A new supervisor on the same run logs its own `supervisor-start`.
- **The latest summary** is the run's totals so far; `run.mjs stop` computes it from the log. After CLI exit,
  the launcher monitor logs `agent-usage` and refreshes any existing summary under the run lock. Status and program
  settlement use this final session reading, replacing its last `unit-end` snapshot rather than adding it twice.
  If the monitor cannot read usage, the snapshot remains the latest available figure; no tail is invented.
- **A unit's cost.** `usage` and `cost_usd` on `unit-end` are the session's cumulative figures at that moment, so
  a unit's own share is the difference between that session's consecutive `unit-end` lines (the first one's whole
  figure for its first unit). `cost_usd` is an estimate from list prices (`chain/prices.json`), not a bill; a model
  the table lacks, or fast mode, gives null. `throttled` counts the 429 retry lines the CLI wrote to the agent's log.
- **Cache-write evidence.** Claude's `usage.cache_creation_5m` and `usage.cache_creation_1h` are the five-minute
  and one-hour token totals from the transcript's `cache_creation` breakdown. Both are null if any counted request
  lacks a complete, valid breakdown; pricing keeps its existing five-minute default when none is present.
  `usage.first_request` holds the first main-chain request's `input`, `cache_creation`, `cache_read`, `output`,
  `cache_creation_5m` and `cache_creation_1h`, using its final deduplicated message counters. It is null if that
  request has no valid TTL breakdown or there is no main-chain request. With no breakdown anywhere, all three new
  fields are null and the original four totals remain available. Older records and Codex readings may omit these
  optional fields. Run totals sum TTL counts only when every session supplies them; otherwise the split is null.
  First-request counters belong to individual sessions and are not summed in run summaries.
  `run log unit-end` attaches available transcript telemetry automatically; the usage command also returns these
  fields inside `tokens` for agents that attach it themselves.
- One line per event suits a watch view (`wt chain`): local time, event, unit (or
  `next_unit`), PR, short merge SHA, closed and routed counts, context %, reason.

## 9. Command surface

| Command | Used by | Does |
|---|---|---|
| `orbit chain plan-check <plan> [--json]` | plan author | Validates a plan. Exit 0 valid, 1 invalid with every error, 2 usage. |
| `run.mjs init <plan> <run> [--first-unit N] [--smoke] [--unit-cap N] [--wall-clock-hours H] [--budget-usd B] [--handover-pct P] [--body-file F] [--adopt]` | whoever sets up a run | Validates the plan with the overrides applied, writes `run.json` and the first handover, logs `run-init`. |
| `orbit chain launch <run> <unit> [--dry-run]` | supervisor | `run.mjs preflight`, checkout checks, starts the agent detached and logs `agent-launched` before releasing it, stops its cozempic guard and logs `guard-checked`. |
| `orbit chain briefs-report [--since <YYYY-MM-DD>] [--units] [--json]` | operator, brief author | Read local run logs and group accepted and stopped units by the complete launch brief hash set, with unit count, accepted count, median `ci_attempts`, median `cost_usd`, stops, routes and the run/unit list; also drain outcomes by pack revision ([EINSTEIN.md](EINSTEIN.md#scanners)). |
| `run.mjs queue-check <run>` | supervisor | Observe each member queued PR once per round; log `pr-landed` or `pr-ejected`. Failed reads refuse. |
| `orbit chain transcript --provider <claude\|codex> --session <id> --json` | supervisor | Finds the session by id across Claude projects folders (newest parent match) or the existing Codex rollout lookup. Provider defaults to CHAIN_PROVIDER, else claude. JSON: `transcript`, `subagents`, `changed_at` (newest parent/subagent mtime), `idle_minutes` (one decimal). Exit 0 found, 2 missing/unreadable (no path), 1 invalid arguments; Mirror unsupported. No assistant usage is needed. |
| `run.mjs next <run> [--wait M]` | supervisor | The next action (section 7). With `--wait`, it blocks up to M minutes while the answer is `wait`, and a wait it gives up on carries `idle_minutes` (since the log's last line) for the hang check. |
| `run.mjs await-ack <run> <unit> --session <id> [--minutes M]` | supervisor | Waits up to the plan's ack timeout (or M minutes) for that session's ack of the unit; prints `{acked, ...}`. |
| `run.mjs status <run> [--json]` | the operator, supervisor | Live or not, units done, the current agent, the cost so far (when known), the last event, the next action. |
| `orbit chain headroom [--json] [--cached] [--line]` | the operator, the pre-flight | The machine's and the account's headroom: memory pressure, CPU idle, the user's processes against the limit, active Claude Code sessions (the spare and long-idle ones beside the count), GitHub's API pool, Claude's windows, queued and running CI, each null with a reason when it cannot be read, and the verdict (`headroom-*` codes, section "Starting a run"). `--cached` reads GitHub and CI only from their sixty-second caches, and a cached CI reading older than ten minutes (`CI_MAX_AGE`) as unknown, shown `CI stale <age>`. Exit 0, 1 a block, 2 usage. |
| `orbit chain base-verdict [--base <branch>] [--bound <minutes>] [--depth <n>] [--json]` | agent, the adapter | The base branch's CI verdict by one rule ("The base verdict" above): `green`, `pending` (with `past_bound`), `red` or `unknown`, each with a detail. Exit 0 green, 1 red, 3 pending, 4 unknown, 2 usage. |
| `orbit chain usage --session <id> [--log <agent log>] [--json]` | agent | The session's cumulative `tokens` (`input`, `cache_creation`, `cache_read`, `output`, each message once; Claude also reports `cache_creation_5m`, `cache_creation_1h` and `first_request`, with nulls as above), the last `model`, `cost_usd` (estimated from `chain/prices.json`, null for a model it lacks) and, with `--log`, `throttled`. `--transcript <path>` reads a file instead. Exit 0, 2 no usage or unreadable, 1 usage error. |
| `run.mjs log <run> <event> --json '<fields>' [--session <id>]` | agents, supervisor | Appends one contract-checked line. |
| `run.mjs ack <run> --goal "..." [--recovery]` | agent | Writes the ack, logs `agent-start`. |
| `run.mjs boundary <run> --unit N [--pct P]` | agent | `go` / `continue` / `handover` / `stop` with a reason. |
| `run.mjs handover <run> <unit> [--body-file F] [--replace]` | agent, supervisor | Writes a handover with the standard header. |
| `run.mjs stop <run> --unit N --reason "..."` | agent | Logs `stop` and the computed `summary`. |
| `run.mjs supervise <run> --dry-run` | tests, plan authors | The supervisor loop against `dry-agent.mjs`: no model, no checkout, no network. |

`orbit chain briefs-report --since 2026-10-01` compares recorded versions across local runs without
network calls or log changes. `--since` includes outcomes on or after that UTC date, using recorded acceptance
or landing time for deferred acceptance and the unit's end time otherwise. A merged `unit-end`,
a matching `pr-landed`, or a matching program `unit-accepted` supplies acceptance; queued executions remain
pending until then. Stops include supervisor endings attributed to the final worker. A completed unit's
terminal run stop does not add another stopped unit. Routes count tasks in the matching `unit-end.routed`.
Medians exclude missing values; Codex dollar costs remain unknown. Continued-session costs use the difference
between consecutive cumulative `unit-end` readings. Unknown legacy brief sets form their own group.
The report lists each run/unit and outcome so authors can compare two versions pairwise. These are
observations with differing tasks and models, rather than evidence of a causal improvement. Change one
brief section per pull request (AGENTS.md) to keep that comparison attributable.

`orbit chain briefs-report --units` adds a detail table under each brief-version row: `run` (run id),
`unit` (number), `outcome`, `pr`, `run_dir`, `handover` and `agent_log`. `--json` includes these fields
in each version's `units` array, with or without `--units`. The default table stays unchanged.
Paths are absolute and per machine, joined from discovered `run.json` and `log.jsonl` records.
The handover is `handover-<unit>.md`; the agent log uses the matched `agent-launched` unit and
`session_id` (`agent-<launch-unit>-<session>.log`), including the original launch for continued units.
Missing files or missing PRs print `unknown`; an unrelated session's log is never substituted.
These paths are never written into a committed file: a task body, PR or research note cites the
run id and unit instead. Keep the local output on the machine that owns the traces.

The report's median `ci_attempts` uses the unit-end value BATCH records (falling back to program
acceptance when missing). The first Einstein run on the dev machine, 2026-11-04, found that this
counts every non-cancelled workflow run on the branch. This differs from the dispatched-row
`test`-workflow-through-first-green definition in docs/CONFIG.md; do not compare those medians
as though they measure the same thing.

A real run is supervised by a session on the supervisor brief, not by `supervise`: recovery
needs judgement (reading a crashed agent's evidence and writing a recovery handover). The
dry-run loop shares `next` with that session, so the decisions it exercises are the ones a
real supervisor acts on.

Ordinary dry launches keep preflight, the launch lock, resource caps and event validation, but skip the
launcher's held-shell polling and guard watch. Each stub calls `run.mjs`'s command entry in-process, sequentially,
with the project environment fixed before import. The dry supervisor still enforces acknowledgment and overall
deadlines and cleans up its launcher process group. This proves decisions and event contracts, not model startup
or the real launcher's holding and guard timing. `CHAIN_DRY_GUARD=1` retains the held launch and guard watch,
starting a stand-in guard which the launcher must actually stop; the launch tests cover that path.
Guard matchers use a byte locale for their ASCII session patterns. An unreadable process list fails
the launcher with its probe diagnostic; it cannot publish a successful `guard=none` observation.

## 10. Example plan

The plan checker's tests (tests/plan-check.test.mjs) validate this example against the fixture
project in `tests/fixtures/project`, whose Orbit config names the briefs it uses.

<!-- batch-plan-example:start -->
````markdown
---
plan_version: 1
batch: column-lists
title: "Name the columns on the API routes that still select every column"
cursor:
  path: plans/column-lists/CURSOR.md
  max_lines: 30
workspace:
  worktree: ".worktrees/column-lists-unit-{unit}"
  branch: "fix/column-lists-unit-{unit}"
authorisation:
  merge: coordinator
  migrations: none
  mint: unattended
  production: never
limits:
  unit_cap: 6
  wall_clock_hours: 8
  budget_usd_per_agent: 60
handover:
  pct: 60
  max_lines: 40
stop:
  extra:
    - code: pool-empty
      when: "no route under src/api still selects every column on a response path"
units:
  - id: hot-routes
    title: "Hot-path routes"
    scope:
      tasks: [T-EXAMPLE00001, T-EXAMPLE00002]
      paths: ["src/api/hot/**"]
    acceptance:
      - "Every route in scope names its columns, and its response type is unchanged."
      - "Each route has a test that fails when a column outside the list is returned."
    checks:
      - "npm test"
  - id: admin-routes
    title: "Admin routes"
    scope:
      tasks: [T-EXAMPLE00003]
      paths: ["src/api/admin/**"]
    acceptance:
      - "Every admin route in scope names its columns, and its access check still guards each one."
  - id: remainder
    title: "Remaining routes, one route family per unit"
    repeat: true
    scope:
      pool: "Routes found by searching src/api for whole-row selects, one route family per unit, largest family first."
    acceptance:
      - "Every route in the family names its columns, with the same test as unit 1."
---

# Column lists

Routes that return whole rows expose every column later added to their table. This batch names
the columns on each, one route family per unit.

## What a unit is

One route family: the routes under one `src/api/<family>/` folder. One branch, one PR. Read each
route's callers before narrowing its columns.

## How to do one

1. List the routes in scope that still select every column.
2. For each, find every field its callers read; that is the column list.
3. Write the test first, watch it fail on a row with an extra column, then narrow the select.

## Traps

- A route's callers include other services: search them too before you narrow it.
````
<!-- batch-plan-example:end -->

A repair queue close-out retains its ejection history until landing. A new queued snapshot invalidates the diff cache; `requeued` observations refresh successors without launching another repair. A deliberately held successor is observed for landing but is not recovered while its upstream PR remains pending.
