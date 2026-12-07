# The lander: orbit land

[Documentation index](README.md)

The lander is the one writer that lands pull requests on the base branch, so that the base's tip is always a SHA that
was tested as a whole. Per-pull-request merges put trees on the base that nothing tested, and they forfeit reusing a run
by its exact SHA ([§4 of the target architecture](plans/target-architecture.md)).

It has two modes. **Shadow** computes and records what it would have landed, and lands nothing. **Landing** is the real
thing, and runs only where `.orbit/config.json` says `landing.authority: lander` ([below](#landing-landingauthority-lander)).
The setting is off by default: agents merge their own pull requests, and without `--shadow` the command refuses. Nothing
starts the lander for you. Sections up to "Reading shadow records" hold for both modes unless they say otherwise.

```bash
orbit land [start|status|stop] [--shadow] [--size n] [--once] [--json]
orbit land stop [--now] [--json]                       # no new work; --now also leaves the batch under test
orbit land unhold [<batch>] [--with <pr>] [--json]     # the operator's: release a held batch (Red batches, below)
```

`--size` is how many pull requests a batch holds, from 1 to 6 (default 3). `--once` runs one tick; without it the loop
ticks every 60 seconds until SIGINT (Ctrl-C), SIGTERM, SIGHUP (a closed terminal tab) or a file named `STOP` in the
state folder. `--json` prints each tick's verdict as one JSON line. The loop makes no model call.

`start` runs the supervised loop in the foreground (keep it under your terminal or process supervisor), clearing a
previous STOP only after obtaining the local lock. It resumes persisted batches rather than making replacements.
`status [--json]` reads configuration, local process health, batch records, the STOP request and the remote lease ref;
it creates no state and takes no lease. A batch held on the current base is printed with its reason and how many ready
pull requests wait behind it (`held` in `--json`), and a spending pause with what it read and how many it holds
(`spending_pause`). An unreadable remote is reported as unknown. These commands do not install a service or change
landing authority. The remote lease remains authoritative across machines.

| Exit | Meaning |
|---|---|
| 0 | a clean end (including a tick with nothing to do) |
| 1 | a `--once` tick could not finish, or lease renewal could not be verified. Persisted batches remain available for restart |
| 2 | refused: landing off with no `--shadow`, a bad argument, no adopted project, another lander on this state folder, a held or unreadable lease, a lease it could not read, or one it lost; for `unhold`, nothing held, another batch named, or a `--with` pull request not ready at its pinned head |

### Stopping

`stop [--json]` persists STOP, which means no new work: the lander starts no new batch and no direct landing. A batch
under test is not abandoned. The loop keeps ticking it, and nothing else, until it lands, a pull request is evicted
from it, it is held or it is rebuilt; then the loop releases its lease and exits. The command's message names the batch
and its run (`draining` in `--json`), and the log records `draining` once. The drain is bounded by that one run, with two
exceptions the operator ends with `--now`: a green batch waiting on a red base, and a run GitHub never lists. A batch
whose member or base moves while it drains is cancelled and rebuilt by the watch, which ends the drain early. With
nothing under test, as in shadow mode or on an idle lander, the loop ends as soon as it reads STOP.

`stop --now` also writes `STOP_NOW`: the current tick finishes and the loop exits whatever is under test, as `stop` did
before the drain. Its message names the batch it abandons (`abandoned` in `--json`), and the lander's `end` entry in the
log carries the same id. All batch and evidence records remain either way.

A plain `orbit land` respects an existing STOP: it advances a batch left under test and starts nothing, and after
`stop --now` it does nothing. Use `start` explicitly to resume; it removes both markers. A `testing` record `start`
finds from a stopped lander is judged on its run if its tip can still land. If the base or a member's head has moved
since, the run's verdict is worth nothing: the record is marked `rebuild` (`stale` in the log, with the run and what
moved), its `land/` branch is deleted, nobody is evicted or held on it, and the next tick builds the queue again. So no
record stays `testing` with nobody ticking it.

## What it writes in shadow

| Where | What |
|---|---|
| `refs/orbit/land-lease` on origin | the lease: its only write to the remote |
| `<state>/land/b-<hash>.json` | one batch record |
| `<state>/land/lander.json` | the local lock and heartbeat: `pid`, `holder`, `started`, `ticks`, `last_tick`, `ended` |
| `<state>/land/log.jsonl` | events: `lease-taken`, `start`, `tick` (when the verdict changes), `problem`, `lease-lost`, `end` |

`<state>` is `$ORBIT_STATE_DIR`, else the main checkout's `.orbit`. It pushes no branch or tip, and in shadow it never
comments on or relabels a pull request. Building a tip adds unreachable objects to the main checkout's object store,
which git's garbage collection removes; no local ref, `FETCH_HEAD` or working file moves.

## The lock and the lease

Two guards keep it to one lander:

- **The local lock** is `lander.json`, one lander per state folder. A second run refuses while the recorded pid is a
  live `land.mjs`; a dead or reused pid frees it.
- **The lease** is `refs/orbit/land-lease`, one lander per repository across machines. Its value is a parentless commit
  whose message is JSON: `{holder, at, expires}`. The TTL is 10 minutes and it is renewed every tick.

Every write is a compare-and-set: `git push --force-with-lease=refs/orbit/land-lease:<expected>`, so origin moves the
ref only if it still holds the value this lander read. No commit has a parent, so renewing grows no history, which is
why the push replaces the ref instead of fast-forwarding it.

- A live lease held by another lander refuses the run, naming the holder and the expiry.
- An expired lease is taken over, and `lease-taken` names the old holder.
- A lease whose message is not JSON counts as held. Nothing steals it: delete the ref once no lander is running
  (`git push origin :refs/orbit/land-lease`).
- A clean end, by `STOP` (after any drain), SIGINT (Ctrl-C), SIGTERM or SIGHUP (a closed terminal tab), deletes the
  lease. After a crash it stands until it expires, so a new lander refuses for up to 10 minutes.
- A renewal the ref moved under ends the lander with exit 2, leaving the new holder's lease alone. A renewal that origin
  did not answer stops the process with exit 1 (`lease-unverified`), preserving its batch for restart.

Expiry is compared with the local clock, so machines with skewed clocks see it that much early or late.

## What it reads

Each tick reads GitHub fresh; nothing carries over from the tick before but the lease's value:

```bash
gh pr list --state open --base <base> --label ready-to-land --limit 100 \
  --json number,headRefOid,isDraft,statusCheckRollup,comments
```

A pull request is **ready** when it has the label, is not a draft, has a pin equal to its head, and has a green `ci-ok`
on that head. GitHub keeps the check runs of every workflow run on a head, so the verdict is the newest run's (by the
run id in each check's `detailsUrl`, newest by its start): a re-run that passes clears a superseded run's failure, and a
newer run that is pending, failed or cancelled decides whatever older runs concluded. Otherwise it is:

| On the tick and record | Reason |
|---|---|
| `dropped` | `head-moved`: its head is no longer the pinned SHA, which names both, or the pinned commit is gone |
| `skipped` | `draft`, `unpinned`, `ci-ok <state>` for any state but success, or `seat-hold` (a High-tier drain member without an independent seat accept record for its pinned head while `router.seat.enabled: true`; the PR keeps `ready-to-land` and `<state>/land/seat-holds.json` records the hold for `orbit drain`) |

### The pin

The pin is a line in a pull request comment, written when the label is applied:

```text
ready-to-land: <40-character head SHA> [plan=<n>]
```

A later pin replaces an earlier one. The comment's time is the pull request's age. `plan=<n>` is its position in a plan,
for whoever applies the label and knows one. Nothing applies labels or pins automatically, so:

```bash
gh pr edit <n> --add-label ready-to-land
gh pr comment <n> --body "ready-to-land: $(gh pr view <n> --json headRefOid --jq .headRefOid)"
```

The label needs write access and the pin must equal the head that `ci-ok` passed on, which is what a pin can vouch for.
A comment is not itself an authorisation, so the landing path counts only a pin written by someone with write access
(`authorAssociation` `OWNER`, `MEMBER` or `COLLABORATOR`), and takes no pull request from a fork.

## Which batch

Ready pull requests are ordered by plan position, then age, then number. One with no plan position comes after all that
have one. What goes next:

- **A barrier at the head goes at once and alone.** A barrier is a pull request that changes `CHANGELOG.md`, the only
  barrier file (`BARRIER_FILES` in `ops/land.mjs`): it conflicted in 40 of 48 catch-up merges, and CI refuses a direct
  edit to its `[Unreleased]` section, so an everyday pull request no longer touches it. One further back never joins a
  batch; it keeps its place until it reaches the head.

  The review inventory's two files, `docs/REVIEW.md` and `tests/fixtures/review-coverage.json`, were barriers until
  T-MWBJSKG0V1O2, and about half of runtime pull requests touch one, so each landed alone. They batch like any other
  file now. Measured over 496 landings (2026-10-26 to 2026-11-10), their edits are insertions: of 54 pairs of pull
  requests open at once that shared one of them, 3 conflicted when merged as a batch would, and 28 that merged cleanly
  left the inventory's test passing. Every conflict was two insertions at one point, such as two rows appended at the
  end of the map. The barrier did not avoid it: a batch of one is merged onto the tip too, so the second of two such
  pull requests is handed back whether it lands beside the first or after it, with the tip and the conflicting files
  named as for any other file. To judge the change, count batch records whose `handed_back` files name either file
  (`orbit pr audit` reads the same records): the replay puts it at about one in five days. If it passes one a day over
  a week, put the two files back in `BARRIER_FILES`.
- **Backlog-only pull requests never wait.** One whose every changed path is under `backlog/`, with no suite test
  naming a changed task file, is classified with the rule CI uses (`isBacklogOnly` in `chain/base-verdict.mjs`), from
  `git diff --name-only --no-renames <base>...<head>`, so a rename into `backlog/` is not one. When every ready pull
  request that is not a barrier is backlog-only they go at once, up to `--size` (`reason: backlog-only`). When the
  runtime ones beside them would wait for size or for the maximum wait, the backlog-only ones are built alone first,
  and the runtime ones keep their place. When a runtime batch builds anyway (full, or at the maximum wait), they ride
  in it. CI classifies the `land/<id>` push the same way, so a batch of task files runs backlog lint, the scan and the
  doc integrity checks and no matrix, about three runner-minutes. A batch with one runtime file runs the matrix.
  The lander still tests one batch at a time, so a backlog-only pull request that arrives while a runtime batch is
  under test waits for its verdict, at most one run: landing it sooner would move the base and waste that run.
- **A full batch goes at once**, when at least `--size` pull requests that are not barriers are ready.
- **Otherwise it waits**, until the oldest ready pull request has waited 20 minutes. Then the batch is whatever is
  ready, even one (`reason: max-wait`). A tick that waits prints how long and writes no record.

Under `landing.direct: when-idle` nothing waits: one ready pull request lands directly, and two or more go at once
(`reason: queue`), the barrier and backlog-only rules unchanged ('Landing at once when idle', below).

### Actions spending governor

Landing mode reads the existing machine Actions billing configuration and its bounded cache on each tick. Above 95%
of the configured budget, or when billing reports usage blocked, the lander pauses.

- **What the pause stops:** new batch runs and direct landings. A batch already under test continues to its verdict
  and lands, so ownership and evidence survive the pause.
- **What it does not stop:** each pull request's own checks, and the run on `main` after a merge made by hand. These
  went on spending through the pause of 2026-11-10, which lasted 9 hours 55 minutes; the pull requests it held were
  merged by hand, and each of those merges ran the full suite on `main`. The pause puts the shared batch run off and
  removes no other run.
- **What ends it:** spending at or below 95% of the budget with usage not blocked, which in practice is a raised budget
  or a new billing period.

The reading changes nothing else: the batch size stays as configured (`--size`) at every percentage, and the 20-minute
maximum wait and barrier rules are the same below the threshold.

**What the log records.** Tick JSON and each `tick` entry in the lander log carry `governor`: `net` and `budget` (the two
numbers behind the percentage, so a reader can tell a raised budget from a fall in spend), `pct`, `blocked`, `state`
(`known`, `unknown` or `held`), `held`, the configured `size` and the reason. A changed reading is a new log entry.
Missing, stale or invalid billing data is explicitly `unknown`, with a reason, and `net`, `budget` and `pct` null: never
zero usage, and never a pause. While paused the tick still reads the queue, and its entry adds `ready` (the pull
requests that are ready) and `waiting` (how many).

**What a held pull request is told.** Each ready pull request gets one comment per pause, `paused-at-landing:`, with
the percentage, the two numbers, what the pause stops and what ends it; it keeps `ready-to-land` and its place in the
queue. One that becomes ready during the pause is told on the next tick. A comment that fails to post is logged as a
`problem`, named in the tick's `untold`, and tried again on the next tick; the tick does not fail. `orbit land status`
prints the same reading and count while the pause lasts. `<state>/land/pause.json` holds the pause between ticks, and
the first tick that is not paused removes it.

Configure billing through the existing machine token settings; an absent allocation does not impose a fabricated limit.

## Building the tip

From the base's SHA on origin, each pull request in order is merged on the tip so far with
`git merge-tree --write-tree`, and `git commit-tree` makes the merge commit. A batch's merges use one identity and the
base's date, so the same base and the same pull requests always build the same SHA.

A pull request that conflicts is **handed back**: the record names its head, the conflicted files and the exact tip it
would not merge on, and the rest of the queue goes on. The batch fills to `--size` with the ones that do merge. Any other
`merge-tree` failure stops the tick, since it says nothing about the pull request.

## The batch record

`<state>/land/b-<hash>.json` is written atomically. The hash covers the base and the pull requests, so an unchanged queue
is the same batch however many ticks see it, and keeps its first record.

| Field | Meaning |
|---|---|
| `id`, `created` | the batch's id, and when it was first recorded |
| `mode`, `state` | `shadow` for both: nothing tests or lands it |
| `base`, `base_sha` | the base branch, and the SHA it was built on |
| `tip_sha` | the tip it would test and land; equal to `base_sha` when nothing merged |
| `run_id` | `null`: no run tests it |
| `size`, `reason` | the size asked for; `full`, `max-wait` or `barrier` |
| `prs` | `[{number, head_sha, pinned_at, plan, barrier}]`, in merge order; empty when every one conflicted |
| `handed_back` | `[{number, head_sha, tip_sha, files}]` |
| `dropped`, `skipped` | as above |
| `left` | ready pull requests this batch had no room for, or barriers that wait their turn |
| `landed_at` | when the tip reached the base, set as the batch is marked `landed` (landing mode only; `orbit land costs` reads it for pin-to-landed latency, and `orbit pr audit` reads the same interval from the pin and `landed:` comments on the pull request, so the two agree on the same pull requests) |

## Reading shadow records

Shadow mode is the replay test running live: compare the records with what really landed. Keep in mind that nothing
leaves the queue when a batch is recorded. A pull request stays ready until its agent merges it, so a pull request
joining the queue makes a new record overlapping the last, and the base moving makes another. The records show what
could have been batched at each moment, not a sequence of landings.

## Landing: landing.authority: lander

With `{ "landing": { "authority": "lander" } }`, `orbit land` without `--shadow` lands. A tick does the first of these that
applies, on what it reads fresh, so a crash at any step costs nothing but the tick:

1. **Finish** a landed or red batch whose comments and deletions a crash left undone.
2. **Advance the batch under test.** One batch is under test at a time (`testing`): no speculation. While its run is
   pending, the tick reads the base and every member's head from the git remote (one `git ls-remote`, nothing from the
   GitHub API pool every session shares): a move cancels the run, since its verdict would be worthless (below).
3. **Build the next**, unless a held batch or a red base stops it: the tip goes to `land/<id>`, and `test.yml` runs the
   Linux matrix on it, and the Darwin subset only where `MACOS_ON_LANDING` places it (docs/REVIEW.md; it is `'false'`,
   so a batch run has no macOS job, and the lander judges it on its Ubuntu jobs). That run is never cancelled by another push.

A green run on the tip lands it with **one fast-forward push** of the tested SHA to the base. It is the only landing action,
so nothing lands by halves (under `landing.direct: when-idle` there is a second, below). Before it the tick checks that every pull request is still labelled at its pinned head, since
the tip vouches only for what was queued: one that moved or was withdrawn rebuilds the batch without it.

| The push | Then |
|---|---|
| goes through | `landed`: each pull request gets a comment with the batch id, the tip SHA and the run id, its branch is deleted, and so is `land/<id>`. GitHub marks the pull requests merged, and "merged by" shows the pusher |
| is rejected because the base moved | `rebuild`: nothing landed, no comment, and the next tick builds on the new base |
| answered nothing, with the tip on the base | as `landed`: a crash just after the push ends the same way |
| is refused with the base unmoved | a problem for the tick, tried again next tick; red runs never reach the fast-forward |

`.githooks/pre-push` refuses every other push to `main`. The lander sets `ORBIT_ALLOW_MAIN_PUSH=1` on this one child
process, because the operator's setting asked for it. An agent still never sets it.

### While the lander is stopped

`landing.authority: lander` sends every pull request through the lander, and nothing starts it. When it is stopped
(`lander.json` says it ended, or a `STOP` file sits beside it, and no live process holds it), the hand-off goes on as
before and nobody lands the pull request until the operator starts a lander.

- **An agent** starts a session under rule 4 and, when this machine's `<state>/land/` says stopped, is told no lander is
  running here: it still labels the pull request `ready-to-land` and pins the head, and its final message says the pull
  request waits for the operator to start one. It never merges: the guard still refuses `gh pr merge`. The rule reads
  local files only, with no network call at session start, so a lander on another machine is not seen; a state it cannot
  read or no state at all leaves the rule as it was.
- **The operator** sees a `lander:` line under `orbit status`, and `lander` in `--json`, whenever the setting is on: `running`,
  `stopped since <time>` with how many open pull requests carry `ready-to-land` and `orbit land start`, `no lander has
  run here`, or `unavailable` when `lander.json` cannot be read, which is never taken for running. Unlike the session
  rule, `orbit status` also reads the remote lease: a held lease beside a stopped local lander means one may be running
  on another machine.

### Red batches

Red means evidence to judge, not a verdict. The code's oracle goes first, and evicts **only a confirmed culprit**:

1. The failing files come from `gh run view --log-failed`, per failed job, and each failed job's first failed step from
   `gh run view --json jobs`. The `ci-ok` job fails because another did and is left out. A step before the one that runs
   the tests (in Orbit's workflow `Ubuntu functional shard`, `Darwin subset`, `macOS functional suite`; elsewhere a step
   named for tests, a suite or a shard) is **setup**: no test ran. A failed job whose tests ran and named no file (a lint
   step, a killed runner) is `unclassified`. Beside a job that named files, a job that failed in setup leaves the
   judgement to those files: it is not retried as setup.
2. The oracle reruns those files on the batch tree and on `base_sha`, in a throwaway clone that shares the repository's
   objects, one process per file through `landing.rerun` (`node --test`), bounded at 5 minutes a tree. The lease is renewed
   between reruns. The reruns execute the pull requests' code on the machine running the lander, with no `ORBIT_*` variable.
3. It asks a gate ([GATES.md](GATES.md)): `macos-only-class` when only macOS jobs failed, else `ci-failure-class`. Each writes
   its ledger row. Only a gate in `enforce` changes what happens, and only by calling every failure a flake. A run with no
   macOS job, the placement with `MACOS_ON_LANDING` `'false'`, never reaches the macOS-only class, the Darwin quarantine or
   the `no-macos-rerun` hold: its failed shards name the files, and the oracle reruns them where the lander runs. With the
   Darwin subset placed again, a macOS job that fails in setup is the same setup class.

| What it found | Then |
|---|---|
| A job no runner took | rerun the failed jobs once (`infrastructure`), then held |
| Every failed job stopped in setup | rerun the failed jobs once (`infrastructure`); in setup again, held as `setup: <job>: <step>` |
| A gate in `enforce` says `flake` or `timing-flake` | rerun the failed jobs once, then hold if still red. Only a green run permits the fast-forward, regardless of branch protection |
| Red on the batch, green on the base, not quarantined | the batch's own: bisect by the failing files over its prefixes. The first prefix they fail on names the culprit: `red` |
| Green on the rerun | rerun the failed jobs once (`not-reproduced`), then held |
| Red on both | `pre-existing`: held, nobody evicted |
| Only quarantined failures, gate in `audit` | `quarantined`: held |
| No macOS to rerun on (the lander is not on a Mac) | `no-macos-rerun`: held |
| A rerun that failed or passed its bound | `oracle-failed`: held |

**Eviction** comments `red-at-landing` on the culprit with the failing files and the prefix, and removes its label; its head
stays out of the queue while it stands. The rest rebuild next tick. A second red in a row on one pull request with the same
files adds `test-failure`, for the operator.

**Held** is the operator's: it evicts nobody, and no batch builds until the base moves or the operator runs
`orbit land unhold`. The reasons, and who clears each:

| Hold reason | What it means | Who clears it |
|---|---|---|
| `setup: <job>: <step>` | the named step failed before any test ran, twice: the runner image, a package mirror or the workflow, not a pull request | a pull request that fixes the step, landed by `orbit land unhold --with <pr>`; or the base moving |
| `unclassified: <job>: <step>` | the job's tests ran, or it has no test step, and the log names no test file | the operator reads the run; the base moving, or `orbit land unhold` once the cause is gone |
| `infrastructure` | a job no runner took, twice | `orbit land unhold` once runners are back |
| `not-reproduced`, `flake`, `timing-flake` | still red after its one retry, and nothing confirms a culprit | the operator: `orbit land unhold` to build again, or a quarantine |
| `pre-existing`, `quarantined` | the failures fail on the base too, or only quarantined ones failed | a fix on the base (`orbit land unhold --with <pr>`), or the base moving |
| `no-macos-rerun`, `oracle-failed` | the oracle could not judge the files here | the operator, by running the lander where it can, or `orbit land unhold` |

**The comment.** A hold tells every pull request it keeps waiting, once: each member, and each pull request that becomes
ready while it stands, gets one `held-at-landing:` comment with the batch id, the reason with its job and step, the run's
URL, and what clears it. The label stays on, so the pull request keeps its place in the queue; the record's `told` lists
who heard. A comment that fails to post is reported (`untold` in the tick's verdict) and tried again on the next tick;
the hold stands either way. An agent whose pull request fixes the cause says so in that pull request and stops:
releasing the hold is the operator's.

**`orbit land unhold [<batch>] [--with <pr>]`** releases the batch held on the current base without a merge by hand. It
marks the held record `rebuild` (`unhold` keeps the reason and when), so the next tick builds again; a run after the
release judges it, never the one that held it (`run_floor`), and its retry starts again at none. With `--with <pr>`, that
ready pull request is built alone first, ahead of the queue, once: a fix for the cause lands through the lander, and if
it fails too, it is held in turn and nothing loops. It refuses (exit 2) when no batch is held, when the batch named is not
the held one, and when the pull request named is not ready at its pinned head. The rerun runs on the lander's own platform,
so a Linux failure that does not reproduce on a Mac takes the `not-reproduced` path rather than being called real.

`landing.quarantine` and `landing.darwinQuarantine` list the test files whose failure says nothing about a change. Both
start empty, and a quarantine is the operator's: nothing writes to them.

### Red base: one rule

The lander pauses, testing nothing new and landing nothing, while the base's last judged run is red, unless the failure is
pre-existing on the base (the oracle reruns it there) and every failing test is quarantined. A run still in progress is
no verdict, and a cancelled one judged nothing; each leaves the last judged run standing. A fix reaches a red base by the
operator's own merge, since the lander will not land it.

### The conflict and the moved head

A pull request that conflicts gets `conflict: merge tip <sha>` naming the exact tip and files, and loses the label. One whose
head moved after its pin hears so (`dropped from the landing queue`) and loses the label. Each returns by being pinned again
at its new head. The agent merges the base only on that comment.

Two reads keep a run from being spent on a tree that cannot land:

- **The settle tick.** `<state>/land/seen.json` holds the head each pull request was last seen ready at. A pull request
  joins a batch only when the tick before saw it ready at the same head; one seen ready for the first time is `skipped`
  with `settling` and goes next tick. Counted from the first sight, so it costs a pull request one tick (60 s) once,
  and nothing after a rebuild or a wait for an earlier batch. A push seconds after the pin (an agent's task-file record)
  is found at the second look and dropped, before a run is spent on it.
- **The watch.** While a batch's run is pending, each tick compares the base with the batch's `base_sha` and every
  member's `refs/pull/<n>/head` with the head it was built from. A moved base, or a member moved or merged by hand,
  cancels the run (`gh run cancel`), deletes `land/<id>` and marks the record `rebuild` with the reason (`base-moved`,
  `moved: #<n>`); the next tick drops the mover as above and builds again from what is still ready. A run that has
  completed is judged as it is: a green one finds the move at the fast-forward and lands nothing. That read is git's and
  costs the GitHub API nothing, so it does not see a pull request closed, or its label taken off, with its head and the
  base both unmoved. For that, every third tick of a pending run (three minutes; the record's `watch_ticks` counts
  them) also reads the labelled pull requests with one `gh pr list`: a member no longer listed cancels the run and
  rebuilds the same way, with the reason `closed: #<n>`, and the next tick builds from what is still ready. A member
  closed and a run that completes before that read are found at the fast-forward, as before. A failed read or cancel
  ends the tick with the record still `testing`, and the next tick reads again.

The hand-off rule (yolo rule 4 under `lander`, and the agent brief) says the pin is the last thing an agent does: every
commit, the task-file record included, is pushed before `ready-to-land: <sha>`, and nothing after it unless the lander
comments. The settle tick is what holds when a session runs no plugin hook.

### What else changes with the setting

- The rule-bypass guard (`plugin/lib/rule-guard.mjs`) refuses every `gh pr merge` and every `orbit land unhold`
  (`node ops/land.mjs unhold` too), in a Claude session only: a Codex or Mirror session keeps the rules from its brief.
  The operator's own shell, a terminal or `!` in Claude Code, runs no hook, so the operator releases a hold as before.
- Yolo rule 4 says: push, open the pull request, apply `ready-to-land`, write the final message.
- A batch unit with `authorisation.merge: lander` hands over queued (`merge_sha: null`), with no polling
  (`chain/briefs/AGENT.md`). Orbit's standing grant uses `lander`; existing coordinator instructions yield to effective lander authority. Other adopters must explicitly delegate landing in their grants.

Turning it on means the operator accepting that "merged by" changes in GitHub's UI. A batch record's `state` is one of `testing`,
`landed`, `rebuild`, `red` or `held`, with `mode: land` (a direct landing's, `mode: direct`, is below); the landed and red ones gain `finished`, and a red run adds `red`:
the files, each failed job's first failed step, the run's URL, both reruns and the gate's answer. A held one adds
`hold_reason`, `held_at`, `told` and `waiting`; a released one, `unhold` and `run_floor`; one whose run was pending, `watch_ticks`.

## Landing at once when idle

`{ "landing": { "authority": "lander", "direct": "when-idle" } }` gives the lander a second landing action. The default,
`never`, is everything above, unchanged. Config validation refuses any other value; under `landing.authority: agents`
the key is valid and has no effect, and `orbit config check` prints a note saying so.

**Why.** A batch run takes about 27 minutes, so batching pays only when pull requests become ready faster than about 2.2
an hour. Below that there is rarely a queue, and the lander made each pull request wait for a batch and then for a full
run on top of the check it had already passed.

**When.** The lander is idle when no batch is under test or held, no direct landing waits for its verdict, the base is
not red (the red-base rule), the spending governor is not holding, and the base's newest run is complete. Then, on one
tick:

- **One ready, settled pull request that is not backlog-only lands directly.** The lander builds its merge onto the base
  as for a batch, so a conflict is handed back as before, then runs
  `gh pr merge <n> --merge --match-head-commit <pinned sha>`: never `--admin`, so the base's required check holds and
  the pull request's own `ci-ok` satisfies it, and never `--auto`. A head moved since the pin makes GitHub refuse, and
  the pull request is dropped as a moved head is. Any other refusal leaves it ready, logs `merge-refused` and does not
  try that head again. The lander is not a Claude session, so the guard that refuses `gh pr merge` does not reach it;
  agents still never merge.
- **Two or more go as a batch at once**, up to the size: no wait for size or for the maximum wait.
- **A lone backlog-only pull request is batched**, as above: its batch costs about three runner-minutes and keeps the
  tested tip.

A direct landing writes its record beside the batch records, in the same shape, so `orbit land status`, `orbit land
costs` and the audit read one history: `mode: direct`, `state: merging` before the merge (a crash after it is found
merged on the next tick), then `landed` with the merge commit as `tip_sha`, `landed_at`, and `judged: false` until the
push run on that commit completes, when it gains `run_id` and `verdict`. A merge GitHub refused ends `refused` or
`dropped`; one closed first ends `withdrawn`. The pull request hears `landed: directly` with the merge commit, and its
branch is deleted.

**What it trades.** The tip of the default branch is meant to be a commit tested before it landed (§4 of
docs/plans/target-architecture.md). After a direct landing it is not: the merge commit is tested by its own push run
after it lands, and the pull request's check was on its head, not on that merge.

**What bounds it.**

- **One unjudged landing at a time.** Nothing else lands, directly or by batch, until the push run on that merge commit
  is judged, so a red run names one pull request. Pull requests that become ready meanwhile wait, then go by the same two
  rules. If GitHub lists no run for that commit but a later commit's run has completed, that run judges it.
- **The red-base rule.** A red push run comments `red-after-landing` on the pull request, its record names it, and the
  lander pauses until the base is green again.
- **Version tags.** `orbit update` moves a machine only to a version tag, and a tag needs a green full run, so a red
  commit reaches no machine.

**Turning it off.** Set `landing.direct` to `never`, or remove it. The next tick batches as before; a direct landing
already waiting for its verdict is still waited for. `orbit pr audit` reports pin to landed and red after landing, to
judge the setting by.

## Cost and execution accounting

`orbit land costs --json [--limit 30] [--rates rates.json] [--actuals receipts.json]` reads the test workflow's
recent runs and their individual attempts (using the project's `landing.workflow` when configured). It reports executed jobs and suite jobs for PR pre-screen, batch,
main reuse, main full, scheduled/manual macOS and retries separately. Skipped jobs and jobs that never acquired a runner do not count as execution. Carried-forward results
with new logical job IDs but identical execution timestamps and runner identity are attributed to their original
attempt, rather than counted as another execution.
Per-PR landing latency includes the pin-to-receipt interval (and is unknown for legacy records without a pin);
`elapsed_ms` separately measures batch creation to landing. Reads are bounded to 100 runs, ten attempts per run and ten pages per attempt; incomplete reads fail visibly.

Rates are optional USD per rounded job minute: `{"linux":0.01,"macos":0.1,"windows":0.02}` is an illustrative
input format, not a price quotation. Estimates use job wall time and do not claim invoice accuracy or included-minute
discounts. Without supplied rates, estimates remain unknown. Actual costs require an explicit billing receipt,
keyed by `run:attempt`, for example `{"123:1":{"usd":0.5,"source":"billing-export:row-4"}}`. Missing actuals remain
unknown, independently of estimates. Preserve exported JSON with the rollout evidence; no accounting read reruns CI. Amounts are scoped to matched runs in the read window; missing PR attribution
is reported explicitly rather than silently treated as a complete lifetime cost.
