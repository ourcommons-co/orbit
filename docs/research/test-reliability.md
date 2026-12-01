# Test reliability and hermeticity: what a flake costs, why the suite slows under a live session, and the isolation rules that would end the class

Research for RS-MV6CIQ15LUIL, written **2026-10-25** at main 9c72381 (run 2026-10-23-1-project-map-0-1, unit 5). It
reads every bug and tech-debt record Orbit holds, the CI history since 2026-10-13, the local full suites earlier units
recorded, and nine full suites run for this report on the operator's machine. It changes no test. The rules it
recommends are listed as found work for the program boundary (the plan grants no mint).

Decision in one paragraph: **the class is seven rules, not a hundred fixtures.** Of the 224 BF and T records on
disk, 109 are failures of a test, fixture or CI verdict; 30 of them coordinate by the wall clock, 22 are a test that
should have run and did not, 15 share machine state with something still writing, 12 read the running session's
environment, 8 read an indeterminate probe as a verdict. Every one of those 87 has a rule that would have refused
it at review time, and for four of the seven rules a guard test already exists in part. The cost is paid by every
unit: a red CI attempt costs the matrix's runner minutes and a fix round of about ten minutes of agent wall time, a
red local suite costs ten to twenty minutes of a USD 50 agent and often a second run, and on the operator's
machine the suite's files take two to three times their hosted durations because they contend for eight cores with
each other and with the live sessions. The inherited environment no longer slows the suite, but it still fails one
test in every dispatched or program session. The recommendation is to write the five missing guards first, as
found-work tasks, before any further one-fixture-at-a-time plan.

Each statement is marked **observed** (a repository path at 9c72381, a backlog record, a run log on the operator's
machine, GitHub, or a measurement dated here), **inferred** (drawn from observations), or **proposed** (nobody has
built it). Source keys resolve in [Sources](#sources). Task ids are quoted as plain text; each is a file under
`backlog/` or `backlog/archive/`.

## Questions

1. What is the record: every test, fixture and CI failure Orbit has filed, by mechanism, with the fix each took and
   the rule that would have prevented it?
2. What does a flake cost, in CI runner minutes and in agent time and money?
3. How long does the suite take clean, with a dispatched session's environment, and under a live program session,
   and which files slow it?
4. Which isolation rules, each tied to the bugs it would have prevented and to a guard test, would end the class?

## Definitions

A **flake** is a red run whose re-run went green with no change: the same commit, the same test, re-run as a
further GitHub attempt or republished with an identical tree. This is the definition docs/research/delivery-baseline.md
already uses (observed, [R6]) and the one the CI evidence collector reads from a pull request's `CI attempts` list
as `flaky retry` or `flaky republication` (observed, chain/briefs/AGENT.md section 3 step 1 [R2]). RS-MV6CIPWHJBYB
counts with it. A red run fixed by a new commit is a **fix round**, not a flake, even when the new commit changed
only a fixture: the record below shows that most "flakes" ended as fix rounds, so the same-commit count is a floor.

A **local flake** is a test that fails inside a full local suite and passes unchanged in isolation or in a repeated
full run. It never reaches GitHub, so the collector cannot count it; 60 of the 109 records are of this kind
(observed, the `reproduced-isolated` column of [A1]).

**Hermetic** means a test whose result depends only on the repository at the commit under test: not on the
environment of the shell that launched it, not on other processes on the machine, not on the clock, and not on
whether another test file happens to run beside it.

## Method and sources

- **The record.** The 224 BF and T records (202 archived, 22 open) were filtered by keyword to 222 candidates and
  each read whole by three classification sessions working from one brief: include it only when the subject is a
  failed or brittle test, fixture, teardown or CI verdict; classify by one primary mechanism; quote the fix and any
  cost the body states. Their output, one JSON line per candidate with the exclusion reason for the 113 left out, is
  `docs/research/test-reliability/classified.jsonl` [A1]. The mechanism taxonomy is the one the task proposed, with
  three additions the records forced: `test-selection`, `ci-infrastructure` and `test-logic`.
- **CI minutes.** The latest 1,000 runs of `test.yml` (2026-10-13 to 2026-10-24) from `gh run list`, the per-job
  timings of every failed, cancelled and re-run run from the GitHub Actions API, and the failing test names from
  their job logs [A2].
- **Agent cost.** The cost notes the records state, the unit `stop` reasons and program `health` events on the
  operator's machine [R5], and the `Local suites` lists in the pull requests of program 2026-10-20-1, which recorded
  each local full suite with its revision, duration and load readings [G1].
- **Wall time.** Nine full suites on the operator's machine (Apple M1 Pro, 8 cores, 16 GB, Node v26.3.0, macOS
  26.3), three in each of three conditions, interleaved so machine drift spreads evenly, every one inside the side
  load slot (`orbit load run --priority side -- npm test`, which runs the command under `nice -n 10`, ops/load.mjs
  [R3]). Per-file durations come from the suite's own reporter (`CI_TIMING` lines, tests/helpers/ci-timings.mjs).
  A sampler recorded the one-minute load average every 20 s. The data is
  `docs/research/test-reliability/suite-timings.json` [A3]. The conditions:
  - **clean**: `env -i` with only `PATH`, `HOME`, `TMPDIR`, `USER`, `SHELL`, `LANG` and `TERM`; no `CHAIN_*`, no
    `ORBIT_*`, no `CI`.
  - **task**: this session's environment with every `CHAIN_*` variable, `CI` and `ORBIT_HEADLESS` removed: the
    environment of a task dispatched from the Ops menu, where the shell layer exports the project's `ORBIT_*` facts.
  - **program**: this session's environment unchanged: a program member run's `CHAIN_RUN_ID`, `CHAIN_SESSION_ID`,
    `CHAIN_REPO_ROOT`, `CHAIN_RUNS_DIR`, `CHAIN_PROGRAM_SESSION_ID` and `CHAIN_PROGRAM_LEASE` (the live lease of
    program 2026-10-23-1), `CI=true` and `ORBIT_HEADLESS=1`, on a machine where that program, its planning session,
    a Codex session and their MCP servers and Ops panes were running.
  The unit brief says a unit runs no local full suite; this task's acceptance asks for these nine runs explicitly,
  so they were run, inside the slot, and the pull request says so.

## The record

Of the 224 records, 109 are failures of a test, fixture or CI verdict (observed, [A1]). The task body's "eighteen
of 56" was the count on 2026-10-13; the class has grown faster than the rest of the backlog since: 16 records were
filed in the week of 2026-10-05, 40 in the week of 2026-10-12 and 53 in the week of 2026-10-19.

| Mechanism | Records | Of which open | Rule |
|---|---|---|---|
| Time as the coordinator (sleeps, clock boundaries, budgets measured under load) | 30 | 2 | R4 |
| Test selection (the test that would have caught it did not run locally or on the backlog-only CI path) | 22 | 2 | R7 |
| Shared state and detached writers (git maintenance, process groups, PTYs, temp folders) | 15 | 0 | R2, R3 |
| CI infrastructure and verdict reading (cancellation, gate bounds, proof transport, the evidence collector) | 13 | 2 | none |
| Inherited environment (`CHAIN_*`, `ORBIT_*`, `NO_COLOR`, `CHAIN_PROVIDER`, a session's live runs dir) | 12 | 1 | R1 |
| An indeterminate probe read as a verdict (pgrep exit 3, a half-written file, a half-read line) | 8 | 1 | R5 |
| A measurement that includes what the test does not control (path length, a tree digest, wall time) | 3 | 0 | R6 |
| Test and fixture logic (a teardown that closes twice, a missing stub) | 3 | 0 | R3, R1 |
| Other (two production races the suite found, one true positive of the scan) | 3 | 0 | none |

Where the failure was seen: 48 in a local full suite, 41 in CI, 20 found by reading. Platform where CI named one:
17 macOS, 11 Ubuntu, 5 both. How each ended: 94 DONE, 8 TODO, 7 WONTFIX (six duplicates and one external signal).
What the fix was: 60 records reproduced the failure in isolation or on a repeat and changed the fixture, 37 changed
code or a rule, 5 were cleared by a same-commit re-run, 7 do not say. One file carries a third of the class:
tests/ops-ui.test.mjs appears in 37 records, tests/run.test.mjs and tests/ops-tooling.test.mjs in 12 each.

The full record follows, one table per mechanism, in the order the records were filed. "What happened" and "Fix it
took" are condensed from each record's body; the rule column names the isolation rule below that would have refused
the test at review, or says why none applies. Rows the task body named (BF-MV3UXFSPDEY4, BF-MV3UXFVZRZ6B,
BF-MV3YEARP2C7F, BF-MV4TRZX0YARL, BF-MV4W0O4DCB86, BF-MV4Z6C15JNX9, BF-MV5ALKJGR946, BF-MV5HTLZP288V,
BF-MV61L4CHCQKC, T-MV46V1SL0M3S, T-MUVYS2RONGP4, BF-MUZFXCGZSR2F, BF-MUZGHYVXR4BB, BF-MV4B83QN7SQY, BF-MV01GUS3CILT)
are all present; every one of the ten it listed as open on 2026-10-13 is DONE at 9c72381.

### Inherited environment (12)

| Id | Created | Status | Test file | What happened | Fix it took | Rule |
|---|---|---|---|---|---|---|
| T-MUVYS2RONGP4 | 2026-10-06 | DONE | plan-check.test.mjs | Chain tests spawned plan-check, start and run.mjs with an agent's inherited CHAIN_REPO_ROOT, so code under test used the real repository; red locally, green on CI. | One shared test helper builds each child env with every CHAIN_* variable removed, then the test's own values; plan-check, start and run tests use it. | R1 |
| BF-MUZFXCGZSR2F | 2026-10-08 | DONE | program.test.mjs | Inside batch/program sessions 9-10 lease/settlement tests read inherited CHAIN_PROGRAM_SESSION_ID/LEASE and failed; suite took ~38 min not ~3. | tests/helpers/no-chain-env.mjs drops inherited CHAIN_* before any chain import; chain-env-isolation test fails any file importing chain modules first. | R1 |
| BF-MV3UXFSPDEY4 | 2026-10-11 | DONE | context-pct.test.mjs | Two context-pct CLI tests spawned with the caller's environment; in Codex units CHAIN_PROVIDER=codex made them read Claude fixtures as Codex. | Pin Claude fixture children's CHAIN_PROVIDER to claude; add a Codex-environment regression runner that runs in ordinary CI. | R1 |
| BF-MV4V6HGGCH2E | 2026-10-12 | WONTFIX | context-pct.test.mjs | In a Codex batch unit the context-pct CLI tests inherited CHAIN_PROVIDER=codex and failed; all passed with it unset. | wontfix: duplicate of BF-MV3UXFSPDEY4 | R1 |
| BF-MV4W0O4DCB86 | 2026-10-12 | DONE | ops-tokens.test.mjs | Four ops-tokens colour tests failed inheriting NO_COLOR=1 from the Codex launcher; production correctly emitted plain output. | tests/helpers/ansi-env.mjs clears inherited NO_COLOR before production imports and shell children in three Ops ANSI fixture files. | R1 |
| BF-MV5ALKJGR946 | 2026-10-12 | DONE | ops-tooling.test.mjs | Ops menu and UI colour fixtures failed under launcher-inherited NO_COLOR=1, expecting ANSI roles production correctly suppressed. | Implemented with BF-MV7SME3O93PA: ansi-env preload clears inherited NO_COLOR before imports and shell children; production unchanged. | R1 |
| BF-MV66IOVUMQMJ | 2026-10-13 | DONE | ops-tooling.test.mjs | In member runs, Ops menu fixtures inherited CHAIN_RUNS_DIR and read the project's live .orbit/chain runs, so output depended on them. | Landed in PR #299: zsh children get CHAIN_RUNS_DIR from the fixture or removed via no-chain-env helper; sentinel-run regression. | R1 |
| BF-MV6QHIXCVRWQ | 2026-10-13 | WONTFIX | context-pct.test.mjs | Codex launch environment set CHAIN_PROVIDER=codex and NO_COLOR=1; plain npm test gave false context and token-pane failures. | wontfix: duplicate of BF-MV3UXFSPDEY4 and BF-MV4W0O4DCB86 | R1 |
| BF-MV7SME3O93PA | 2026-10-14 | DONE | ops-tokens.test.mjs | ANSI assertions failed with inherited NO_COLOR=1 because ops/style.mjs snapshots NO_COLOR at import; 20 of 1795 tests failed. | Test-only ansi-env preload clears NO_COLOR before production imports and shell children in three Ops files; also closes BF-MV4W0O4DCB86 and BF-MV5ALKJGR946. | R1 |
| BF-MVG370I0IZ3D | 2026-10-20 | DONE | base-verdict.test.mjs | In a BATCH unit, inherited CHAIN_REPO_ROOT pointed at the real repo, so configuredBase read its base instead of the scratch repo's. | configuredBase prefers the supplied repository over the CHAIN_REPO_ROOT fallback; regression sets a conflicting root inside the test. | R1 |
| BF-MVHDYJN6V8F4 | 2026-10-21 | DONE | ops-ui.test.mjs | ops re-sourced agents.zsh each loop, redefining zshFixture's stubs, so tests ran the operator's real claude agents --json and agent_holds scan. | agents.zsh sources $OPS_TEST_STUBS last; zshFixture writes stubs there; a logging fake claude on PATH detects leaks. | R1 |
| BF-MVKGNJKJHR6O | 2026-10-23 | TODO | ops-ui.test.mjs | landingFixture copied process.env with the launcher's ORBIT_MAIN (and ORBIT_BASE), so the stranded-task CLI saw a foreign project and listed no tasks. | open | R1 |

### Shared state and detached writers (15)

| Id | Created | Status | Test file | What happened | Fix it took | Rule |
|---|---|---|---|---|---|---|
| BF-MUZGHYVXR4BB | 2026-10-08 | DONE | memory-swap.test.mjs | After hook failed ENOTEMPTY removing temp .git: detached git maintenance started by fixture commits was still writing. | Hermetic fixture gitconfig sets maintenance.auto=false, gc.auto=0; teardown via remove-tree helper retrying ENOTEMPTY/EBUSY to a deadline. | R2 |
| BF-MV4B83QN7SQY | 2026-10-11 | DONE | propagation.test.mjs | Linux CI fixture clone failed on a commit-graph temp file; hypothesised maintenance from the fixture push writing during clone. | DONE, but the record does not describe the fix (AC: clones safe with interleaved commit-graph writes). | R2 |
| BF-MV4Z6C15JNX9 | 2026-10-12 | DONE | ops-tooling.test.mjs | Under suite load TOKENS and MERGE QUEUE watcher menu rows stayed on the first reading while direct pane reads showed new data. | PR #299: fixtures drain startup publishers and take one baseline before mutating; production menu-publication race recorded as remaining. | R4 |
| T-MV73DGN4B35J | 2026-10-13 | DONE | ops-ui.test.mjs | PTY driver exhausted its ten-second deadline under suite load; o echoed in canonical mode and never reached the viewer; passed in isolation. | BACKLOG's Node producer gets isolated stdin and stderr piped to the terminal, so its exit no longer restores canonical/echo mode beneath fzf. | R3 |
| T-MV81V4NRQY3M | 2026-10-14 | WONTFIX | program-check.test.mjs | Local full suite cancelled three chain test files after 856036, 840883 and 746241 ms; the runner had received SIGINT/SIGTERM from outside the suite. | wontfix: signal teardown came from outside the suite (another agent's cleanup); no Orbit code path at fault. | none (external signal) |
| BF-MVD9FJJZGLYK | 2026-10-18 | DONE | ops-ui.test.mjs | Driver printed failure JSON then blocked in waitpid after SIGKILL; killed session waits for unread PTY master output while a child is mid-fork. | Teardown polls waitpid(WNOHANG) while reading the PTY master until reaped or deadline; reports unreaped child instead of waiting. | R3 |
| BF-MVDFWPHUUV2J | 2026-10-18 | DONE | ops-load.test.mjs | Full concurrent suite: holder.json remained after all callers exited; root cause was a real supervisor path skipping release when a descendant appeared between snapshots. | Supervisor drains descendants in finally and rechecks group liveness inside the metadata gate before release; gate expiry now reports an error. | none (production, found by the suite) |
| BF-MVEPBTQN4A6M | 2026-10-19 | DONE | ops-ui.test.mjs | Sibling of BF-MVD9FJJZGLYK: pty-run.py and ops-ui PTY harness block in waitpid after SIGKILL without draining, turning deadline reports into spawn timeouts. | Both timeout teardowns kill the process group and drain the master while polling WNOHANG for at most one extra second. | R3 |
| BF-MVFC51PRDC2J | 2026-10-19 | DONE | ops-backlog.test.mjs | Fixture tree digest (incl. .git) changed: Git 2.55's detached auto-maintenance removed .git/objects/maintenance.lock during the read-only view. | Disable automatic git maintenance before any fixture commit or fetch; assertion now names changed paths; Trace2 regression rejects maintenance launches. | R2, R6 |
| BF-MVFD49CS3MT6 | 2026-10-19 | DONE | ops-ui.test.mjs | setPrs overwrote prs.sh in place; the concurrently sourcing watcher read a truncated file, got no PR, and titled plain 'not landed'. | Fixture writes the PR response to a sibling file and renames it over prs.sh; no waits or retries raised. | R5 |
| BF-MVGE7RU9ONX8 | 2026-10-20 | DONE | ops-ui.test.mjs | Absence probe accepted only ESRCH; after the reaped session's PID or group id was recycled by another user's process, kill(0) gave EPERM. | Probe proves absence of the recorded session despite EPERM on a reused id; a live session still fails (PR #535). | R3 |
| BF-MVHBIAXJUL0X | 2026-10-20 | DONE | ops-ui.test.mjs | Background jobs forked by fixture zsh were reparented to init and kept writing into the temp folder, racing t.after rmSync. | fx.run spawns zsh detached (own process group); teardown SIGKILLs each group and waits up to 2 s for reaping before rmSync. | R3 |
| BF-MVHDYJIS5B1X | 2026-10-21 | DONE | ops-ui.test.mjs | Latent: two tests spawn zsh outside fx.run, so teardown cannot kill their process groups before removing the folder (ENOTEMPTY race class). | fx.track(pid) and a shared groupTeardown on zshFixture and landingFixture; both sites register their pids. | R3 |
| BF-MVHJ9V8FTU6P | 2026-10-21 | DONE | ops-ui.test.mjs | #496's endGroups treated EPERM from kill(-pgid) as failure; macOS returns EPERM while a killed group is being reaped, failing teardown on test-macos. | endGroups takes injectable kill, counts EPERM as still reaping, returns at its 2 s deadline; rmSync retries cover stragglers. | R3 |
| T-MVI1H7UM0BMM | 2026-10-21 | DONE | ops-ui.test.mjs | sessionAbsent counted a PID or group id reused by another same-user process as the surviving session, failing teardown after 2 s on busy machines. | Probe reads untruncated ps command text and checks uid plus the session marker within the probed PID/group after signal-0 success or EPERM. | R3 |

### Time as the coordinator (30)

| Id | Created | Status | Test file | What happened | Fix it took | Rule |
|---|---|---|---|---|---|---|
| BF-MUZ4F546U445 | 2026-10-08 | DONE | backlog-cli.test.mjs | One-second backlog map assertion failed repeatedly in heavily loaded local full-suite runs, even limited to two workers. | Budget enforced only under ORBIT_PERF_CHECK=1 in a dedicated isolated Linux/macOS CI step; functional test keeps no wall-clock assertion. | R4 |
| BF-MV01GUS3CILT | 2026-10-08 | DONE | ops-ui.test.mjs | Three ops-ui PTY tests failed under contention: toast over 1 s, elapsed 1s not 0s, keys sent at absolute times landed in wrong phases. | Fixture sends keys relative to readiness output with per-key acknowledgements; fixture clock for elapsed; start-record regex fixed; production unchanged. | R4 |
| BF-MV3PAEWTUNU6 | 2026-10-11 | DONE | ops-ui.test.mjs | Test wrote the rollout before the watcher captured since; child startup lag over two seconds made discovery reject the rollout. | Wait for the fake focused-terminal lookup (after since capture) before writing the rollout; stub ps/lsof empty to stop real daemon discovery. | R4 |
| BF-MV3UXFVZRZ6B | 2026-10-11 | DONE | ops-codex.test.mjs | Test spawned tab_status watch and appended the rollout at once with no readiness signal; a delayed child could skip it as older. | Fixture-only lsof shim marks readiness; separate bounded readiness phase before writing; shell builtin lsof/ps doubles; title waits unchanged. | R4 |
| BF-MV3YEARP2C7F | 2026-10-11 | DONE | ops-ui.test.mjs | Under full-suite load the healthy watcher child did not start within the fixture's 3 s readiness bound; no rollout written, stderr empty. | Shared bounded 15-second readiness wait for both Codex watcher fixtures, with early-exit and live-timeout diagnostics; title waits unchanged. | R4 |
| BF-MV5HTLZP288V | 2026-10-12 | DONE | ops-ui.test.mjs | Fixture touched READY, slept one second, touched MARKER; a loaded parent polling up to two seconds saw READY after MARKER. | Fixture work landed in PR #299: deterministic readiness/cancellation handshake replacing the sleep-based window, cleanup assertions kept. | R4 |
| BF-MV6JEY8ZSEHG | 2026-10-13 | DONE | backlog-map-render.test.mjs | Main push CI on ubuntu failed the 20 ms render budget at 22.0 ms on a task-file-only change; green-base gate ended the run base-red. | Landed in PR #299 (calibrated or justified bound per AC1); five consecutive runs of the map timing file reported. | R4 |
| BF-MV6RBJ33CDX5 | 2026-10-13 | WONTFIX | ops-ui.test.mjs | Two full local runs failed first-title and live PROGRAMS row fixtures under contention; isolated case passed in about three seconds. | wontfix: duplicate of BF-MV6LQO9HM6GW and BF-MV4Z6C15JNX9 | R4 |
| BF-MV71BQ2ZS5FG | 2026-10-13 | DONE | ops-ui.test.mjs | Under load the 250 ms idle settle consumed the 3 s title budget before the watcher began reading the session file; no first title. | Fixture-only acknowledgement of first session-file read gates the initial state transition; title budget unchanged; mint watcher siblings too. | R4 |
| T-MV72Z1BV9W7Q | 2026-10-13 | DONE | install.test.mjs | Fixture's touch started; sleep 1; touch finished window ended before a descheduled parent sent SIGINT, so finished existed after Ctrl-C. | Stub mutation gated on the parent's RELEASE file via tests/helpers/cancellation-command.mjs, released after cancellation; bounded process-group drain replaces fixed 1100 ms sleep; negative control. | R4 |
| BF-MV7TIKEZ7VEE | 2026-10-14 | DONE | ops-tooling.test.mjs | Under heavy host load TOKENS refresh, PROGRAMS generation, literal 0s header, [5-9]s preview and SIGINT cancellation tests failed; isolated reruns passed. | Serialize menu publication with zsh flock (real lost-refresh race); controlled-scheduling regressions; tests await content and generation; no waits widened. | R4 |
| BF-MV81BK42XHKS | 2026-10-14 | DONE | ops-tooling.test.mjs | Source-level finding: events timestamped before shell startup; a descheduled run crossing a minute shows a correct '1m ago' that literals reject. | Per-reader fixture clock in reader CLI subprocesses; exact table ages across 61-second advances; stale and no-refresh negatives retained. | R4 |
| BF-MV82D6415KS5 | 2026-10-14 | DONE | ops-tokens.test.mjs | Fake gh subprocess delayed past the real 5000 ms command deadline while several full suites shared the host; provider read unavailable. | Cache tests control the deadline clock and inject cache age; real shell fixtures and a separate real-time hung-command test kept; production unchanged. | R4 |
| BF-MV83B3E803VN | 2026-10-14 | DONE | ops-ui.test.mjs | Saw one busy title instead of second not-landed title, diagnostics 'helper calls: none'; delayed Node gh double consumed the 100 x 30 ms title wait. | Fixture prepares gh replies in the parent and serves them via a shell double, removing Node startup from the title wait; production unchanged. | R4 |
| BF-MV87FDAK0OMI | 2026-10-14 | DONE | ops-worktrees.test.mjs | Start time 4 s in the past with a one-digit age regex; a 6 s scheduling delay shows 10s; child inherited HOME and ORBIT_*. | Freeze date +%s, started, HOME, cwd and cache; strip ORBIT_* via withoutOrbitEnv; assert exact 4s/10s ages and missing-start 0s. | R4, R1 |
| BF-MV87G0PX1TNK | 2026-10-14 | DONE | ops-tokens.test.mjs | Pattern inspection: build asserted under a 3 s wall-clock ceiling and semantic fixtures raced the real 5 s command deadline; contention turns them into timeouts. | Freeze fixture setTimeout clocks for provider semantics, remove build-wide elapsed assertion, test real timeout separately after readiness. | R4 |
| BF-MV87RQJCY3XP | 2026-10-14 | DONE | design-map.test.mjs | Under shared-machine load the 300 ms request deadline won before child exit was observed, recording one start instead of two. | Test-local request clock with real child processes; timeout case advances 299 ms then 300 ms; real bounded watchdogs kept. | R4 |
| BF-MV885G6B9X8L | 2026-10-14 | WONTFIX | design-map.test.mjs | Full suite failed with ENOENT opening the fixture's starts log; 300ms request deadline expired before child startup log write; passed in isolation. | wontfix: already addressed by PR #329 (BF-MV87RQJCY3XP's test-local request clock); this dispatch published investigation evidence only. | R4 |
| BF-MV8969RUQ0T0 | 2026-10-14 | DONE | design-map.test.mjs | Cleanup checks assumed caller exit meant child termination observed (immediate ESRCH probe, fixed 50 x 10 ms polls); delayed reaping defeats them. | One test-only monotonic cleanup deadline with explicit PID and process-group probes (10 s budget); surviving child still fails. | R4 |
| T-MV7ZKADK45GL | 2026-10-14 | DONE | ops-ui.test.mjs | Fixture wrote a real start time five seconds back; slow shell children under load pushed the shown age to 10s, failing the [5-9]s regex. | PATH-local controlled clock with exact ages (db7fb84), plus withoutOrbitEnv isolation and a named 9s-to-10s boundary regression; no production change. | R4 |
| T-MV9BHCOQA6VR | 2026-10-15 | DONE | ops-program-watch.test.mjs | Own-cost bound from wall-clock subtraction of separate process runs attributed descheduled time to the probe under concurrent suite load. | Measure the 50 ms own-cost limit as same-process user plus system CPU from a preload through exit; elapsed time kept as diagnostics. | R6 |
| BF-MVBQBCTS9FW7 | 2026-10-17 | DONE | ops-worktrees.test.mjs | Source-level finding: holds built at now-60 s with literal '1m ago'; a further minute of scheduling delay shows a correct 2m and fails. | Fixtures use readerClock helper and a fixed hold timestamp with named 1m/2m cases; production formatting unchanged. | R4 |
| BF-MVC2RIQE4V7R | 2026-10-17 | DONE | ops-ui.test.mjs | Real 0.8 s child with elapsed-second regexes; host scheduling can push correct output past the bounds. | Control date +%s in the rendering fixture, assert exact ages and ANSI frames, gate command on two real animator frames. | R4 |
| BF-MVC2RIVBAL7X | 2026-10-17 | DONE | ops-load.test.mjs | Test controlled notice cadence clock but holderText read real Date.now(); a pause past 130s fails a correct holder display. | Fixture controls the holder-age reader clock and asserts literal age and notice text; production unchanged. | R4 |
| T-MVERDQ0BY13U | 2026-10-19 | DONE | ops-ui.test.mjs | Shell printed all output before the driver saw raw mode and sent o; the refusal was correct but the assertion required sent:true. | Assertion no longer requires sent:true; STOP/CONT barriers force both orderings; opt-in BACKLOG_PTY_OUTPUT_FIRST hook collects the complete return marker before input decisions. | R4 |
| T-MVG44YQFNNVZ | 2026-10-20 | TODO | handoff.test.mjs | Under full-suite load copied.txt was missing after save; a forced helper delay shows the 3000 ms clipboard subprocess timeout as a possible cause. | open | R4 |
| T-MVG44YUNBBCO | 2026-10-20 | DONE | ops-codex.test.mjs | The Node-based osascript double's interpreter startup consumed the 150-by-30-ms title wait under full-suite load; first title missing. | Replaced the Node osascript double with a shell double recording terminal/title arguments as TSV; title waits unchanged; helper-delay regression added. | R4 |
| T-MVG580GJALGW | 2026-10-20 | DONE | ops-open-file.test.mjs | Viewer's fixed 2000 ms lifetime could expire while the parent was descheduled after the CLI returned, failing the survival assertion (found in review). | Atomic PID-ready file and explicit release file control the real detached viewer's exit; finally cleanup; 2500 ms parent-pause regression. | R4 |
| T-MVI5X8OOE3AN | 2026-10-21 | DONE | ops-load.test.mjs | Test waited for the late descendant's start record, which a live descendant may not have written when release failed; timed out at 10 s. | Read the descendant PID from the drained-snapshot receipt, confirm release saw it, and check its liveness directly; delayed-start regression added. | R4 |
| BF-MVLHWQVF83I6 | 2026-10-23 | TODO | run.test.mjs | Startup contention let the two-second version probe deadline expire before the fake Node CLI wrote version-calls; the test opened the missing file. | open | R4 |

### An indeterminate probe read as a verdict (8)

| Id | Created | Status | Test file | What happened | Fix it took | Rule |
|---|---|---|---|---|---|---|
| BF-MUZGL5UNO17J | 2026-10-08 | DONE | run.test.mjs | Linux CI waitExit saw monitor alive: zombie reaped between kill(0) and ps; ps exit 1 with no row was read as alive. | pidAlive repeats signal zero after a failed ps; dead only on ESRCH; failed/missing ps and EPERM still count alive; nothing cached. | R5 |
| T-MV46V1SL0M3S | 2026-10-11 | DONE | run.test.mjs | pgrep -f returned 3 (internal error), not 1; macOS pgrep's regex fails on an unrelated process's non-UTF-8 argv under UTF-8 locales; stderr was discarded. | Launcher's ASCII guard matcher, dry-agent readiness probe and fixture exit probe run under LC_ALL=C; only exit 1 proves absence; probe diagnostics retained. | R5 |
| BF-MV6LQO9HM6GW | 2026-10-13 | DONE | ops-ui.test.mjs | Readiness marker fired before the watcher's initial discovery poll; slow lsof/ps/title doubles consumed the 100x30 ms first-title budget. | Readiness marker moved to end of first discovery ps; title helper doubles made /bin/sh scripts; waits and assertions unchanged. | R5 |
| BF-MV8253FXXRAX | 2026-10-14 | DONE | ops-open-file.test.mjs | Under load the CLI's real 500 ms launch-observation timer reported Opened before the failing child's exit event arrived. | Preload Node's test clock only in exit-result CLI fixtures so the observation timer stays unadvanced; production 500 ms window unchanged. | R5 |
| BF-MVBW1RRJ3G8G | 2026-10-17 | DONE | ops-load.test.mjs | Main run 39001493041 macOS job: parent saw the start file exist (existsSync) and parsed it before the child wrote its JSON. | Fixture writes the start record to a sibling temp file and renames it once complete; reader stays strict. | R5 |
| BF-MVF3QINTK7WU | 2026-10-19 | DONE | ops-ui.test.mjs | Under short PTY reads the driver refused on the 'Opened ' prefix before the rest of the line arrived; output 'Opened fixtur' failed equality. | Opt-in driver gate BACKLOG_PTY_ECHO_UNREAD waits for the complete Opened line before sending o; STOP/CONT removed; exact assertions kept. | R5 |
| T-MVG3L1RLO06J | 2026-10-20 | DONE | program-dry-launch.test.mjs | Sibling ASCII pgrep probes could get exit 3 beside non-UTF-8 argv on macOS, and some callers read that inspection failure as absence or scan completion. | Each probe runs under LC_ALL=C with explicit 0/1/error handling; persistent exit 3 is a diagnostic failure; launcher aborts its guard watch on inspection errors. | R5 |
| BF-MVLIG1Q261YW | 2026-10-23 | TODO | ops-ui.test.mjs | Fixture acknowledged readiness but published no initial busy title on hosted macOS: '1 title change(s) so far: []; helper calls: none'. | open | R5 |

### A measurement that includes what the test does not control (3)

| Id | Created | Status | Test file | What happened | Fix it took | Rule |
|---|---|---|---|---|---|---|
| BF-MUYXRBWQQJ5P | 2026-10-08 | DONE | static-safety.test.mjs | static-safety walked git ls-files --cached of the live checkout and threw ENOENT after backlog_cli done moved a file unstaged. | Skip only reads failing with ENOENT; present unsafe files and other read errors still reported. | R6 |
| BF-MV4TRZX0YARL | 2026-10-12 | DONE | program-brief.test.mjs | Brief length cap failed in a ~110-character worktree path because entry facts embed absolute checkout paths; CI's short paths passed. | Budget replaces known checkout, fixture and worktree paths with a fixed placeholder before measuring; 16000 cap unchanged. | R6 |
| BF-MV61L4CHCQKC | 2026-10-13 | DONE | program-brief.test.mjs | Brief embeds the absolute checkout path: 15942 from ~/orbit-dev, 16022 from a worktree with a 69-character branch name. | Fixed with BF-MV4TRZX0YARL: known path values replaced with fixed placeholders; padded-path regression; 16000 cap unchanged. | R6 |

### Test selection: a test that would have caught it did not run (22)

| Id | Created | Status | Test file | What happened | Fix it took | Rule |
|---|---|---|---|---|---|---|
| BF-MV8SEEILENRK | 2026-10-15 | DONE | operator-docs.test.mjs | Backlog-only PR #345 archived two cited tasks; backlog-only CI skipped the docs link check, merged green, and main's link check failed. | Docs link check follows a closed task's backlog/<id>.md link into backlog/archive/<id>.md; missing in both still fails. | R7 |
| BF-MVF5W26G1LBN | 2026-10-19 | DONE | operator-docs.test.mjs | Latent: backlog-only PRs ran only lint and scan though suite tests read task files, so such a change could land green and turn main red. | suiteNamedTasks: a backlog-only change to a task id named anywhere under tests/ runs the matrix; green-base reader refuses the exception likewise; --no-renames. | R7 |
| BF-MVFC51L7AQ49 | 2026-10-19 | DONE | program-spec.test.mjs | Latent gap: tests reading task ids from docs escape suiteNamedTasks, so a backlog-only change gets only lint and scan; main would go red. | Shared doc-integrity test list in base-verdict run by the backlog job and validateTip, plus a suite read audit flagging unlisted task-file readers. | R7 |
| BF-MVGQ727RULME | 2026-10-20 | DONE | operator-docs.test.mjs | Unit refreshed ci-timings.json; affected selection ran only ci-workflow and passed; CI run 39427993749 failed operator-docs' claim check. | The then-single extra coverage map was unioned into selection; operator-docs fails when a claim block names a file neither map attributes to it. | R7 |
| BF-MVHEJBKQ2JWQ | 2026-10-21 | DONE | backlog-cli.test.mjs | #494 wrapped Agent decision lines; affected selection printed nothing for backlog/** so lint ran only in CI, failing ubuntu shard 1 and test-macos. | Backlog lint moved into tests/backlog-lint.test.mjs, selected by rule for any change under the configured backlog.dir. | R7 |
| BF-MVHO4JI2DONL | 2026-10-21 | DONE | program-dry-launch.test.mjs | #504 changed chain run/launch files mapped only to run.test.mjs; local selection passed, CI run 39545500290 failed program-dry-launch on macOS and Ubuntu shard 1. | Extra-map rows list every test file that executes chain/run.mjs, launch-agent.sh and dry-agent.mjs, found by an execution audit. | R7 |
| BF-MVHPZWXCYKXP | 2026-10-21 | DONE | ops-test-affected.test.mjs | A docs/BATCH.md-only diff selected no test locally though eight test files read it; such edits fail only in CI. | Rows in the then-single extra coverage map for every doc or brief a test reads by path; R16 guard fails on an unrouted read. | R7 |
| BF-MVHQWA9652XJ | 2026-10-21 | DONE | ops-test-affected.test.mjs | Latent: chain/launch.mjs mapped only to program-dry-launch, though run, ready and other tests execute it; a change could pass locally and fail CI. | Extra-map row for chain/launch.mjs naming six executing test files, found by a temporary execution-count probe. | R7 |
| T-MVHB6MHIH3OW | 2026-10-21 | DONE | operator-docs.test.mjs | Runtime files operator-docs reads or imports had coverage rows naming other tests, so breaking its assertions passed affected selection and failed first in CI. | Added those files to the extra coverage map and a guard requiring every quoted tracked path and relative import in operator-docs to be attributed. | R7 |
| T-MVHYZZDWNKQQ | 2026-10-21 | DONE | ops-test-affected.test.mjs | plugin/lib/launch-lock.mjs mapped only to start.test.mjs though 16 test files execute it, so a change could pass affected selection and fail in CI. | Measured executors with a temporary JSON-lines probe; a dedicated extra-map row adds the 15 missing tests; primary map unchanged. | R7 |
| T-MVHZZVVCI9F5 | 2026-10-21 | DONE | operator-docs.test.mjs | A change to a test file whose text operator-docs asserts selected only itself, so renaming a pinned test fails operator-docs first in CI. | Exact test-path rows in a dedicated extra-map file, plus a guard failing when operator-docs reads a test file by literal path that selection would miss. | R7 |
| T-MVHZZW3LYFCV | 2026-10-21 | DONE | operator-docs.test.mjs | An escape added to an unrowed chain module passed affected selection; operator-docs' readdirSync walk of chain/ fails it first in CI. | Chain-module selection rule in ops/test_affected.mjs: chain/**/*.mjs selects tests/operator-docs.test.mjs. | R7 |
| T-MVHZZWJZPAE1 | 2026-10-21 | DONE | jev-retrieval.test.mjs | A row or line spelling the jev experiment path passed orbit test affected but failed jev-retrieval first in CI (PR #530's first run). | Selector reads changed files' contents and selects jev-retrieval when the shared referencesJev predicate matches; the guard uses the same predicate. | R7 |
| T-MVI0VH8PMW1S | 2026-10-21 | DONE | operator-docs.test.mjs | Editing a doc no test reads by path selected nothing locally; operator-docs' docs/ walk fails a broken anchor first in CI. | Extended the recursive reader rule so README.md and docs/**/*.md select tests/operator-docs.test.mjs. | R7 |
| T-MVI0VHGSIXUN | 2026-10-21 | DONE | review-inventory.test.mjs | A test newly reading a doc without a row passed orbit test affected, since a changed test selects only itself; R16 failed in CI. | Selector adds tests/review-inventory.test.mjs for any tests/*.test.mjs change through the existing testFile reader pattern. | R7 |
| T-MVI3JWQZ7FET | 2026-10-21 | DONE | review-inventory.test.mjs | A new extra-map file without its own row selected none of its readers, so a malformed map could fail first in CI. | Directory reader rule: any path under the extra-map directory selects its four consumers; existing per-file rows kept for older readers. | R7 |
| T-MVIH59CAZTX8 | 2026-10-21 | DONE | static-safety.test.mjs | An unmapped new runtime file selected no test, so static-safety never ran locally; unsafe regex exec calls passed locally and failed CI's first attempt. | Runtime reader rule beside BACKLOG_LINT selects tests/static-safety.test.mjs for every changed runtime path, mapped or not. | R7 |
| T-MVIHGGWJV3OV | 2026-10-21 | DONE | launch-agent.test.mjs | chain/launch.mjs maps omitted launch-agent, program-check and program-state, which execute the launcher, so a launcher change would not select them. | Dedicated review-coverage-extra/launch-execution.json row adds the three measured executors; existing maps unchanged. | R7 |
| BF-MVIV6WALSD7E | 2026-10-22 | DONE | headroom.test.mjs | Adding a model row changed modelProviders('codex'); affected selection omitted headroom, so CI run 39705148039 failed on one Ubuntu shard and macOS. | Dedicated extra-map file routes chain/harnesses.mjs to tests/headroom.test.mjs. | R7 |
| BF-MVK4JI81658D | 2026-10-23 | DONE | batch-briefs.test.mjs | Grant widening changed PROGRAM-GRANT.md and config; affected selection omitted batch-briefs, which deep-equals the grant terms, so CI failed. | Extra-map rows route batches/PROGRAM-GRANT.md and .orbit/config.json to tests/batch-briefs.test.mjs. | R7 |
| T-MVKXJZQ2138Y | 2026-10-23 | DONE | batch-briefs.test.mjs | batch-briefs reads the configured standing grant, but no map row covers batches/STANDING-GRANT.md, so a grant-only change selects no test. | Closed (historical selection fix). | R7 |
| T-MVKYS8COSVC5 | 2026-10-23 | DONE | operator-docs.test.mjs | The chain-module rule required a nonempty basename, so chain/.mjs selected nothing although operator-docs' recursive walk reads it. | Closed (historical selection fix). | R7 |

### CI infrastructure and verdict reading (13)

| Id | Created | Status | Test file | What happened | Fix it took | Rule |
|---|---|---|---|---|---|---|
| BF-MV3V2EB4BPUY | 2026-10-11 | WONTFIX | batch-briefs.test.mjs | Boundary merge cancelled main's CI on the prior merge commit; next unit's gate read the cancelled ubuntu run as base-red, ending the run. | wontfix: duplicate of BF-MV3V41DJK1ZV, landed by #178 | none (a CI verdict rule, not isolation) |
| BF-MV3V41DJK1ZV | 2026-10-11 | DONE | ci-workflow.test.mjs | cancel-in-progress cancelled the previous merge commit's main run; next unit's green-base gate stopped base-red on the cancelled run. | Workflow no longer cancels runs on main or merge groups; AGENT.md says a cancelled run is no verdict: re-check moved tip or re-run. | none (a CI verdict rule, not isolation) |
| BF-MV75JDOQFSN9 | 2026-10-13 | WONTFIX | ready.test.mjs | Pre-flight waited at most 20 minutes for base CI and ended base-red while the run was in progress; it went green 26 seconds later. | wontfix: duplicate of BF-MV75K811GSP1 | none (a CI verdict rule, not isolation) |
| BF-MV75K811GSP1 | 2026-10-13 | DONE | batch-briefs.test.mjs | Green-base gate stopped base-red after 20 minutes while main's ubuntu CI was still running; the run concluded success one second later. | Gate uses orbit chain base-verdict: running is pending, past_bound after 35 min maps to base-pending retried at 2/4/8 min; tree-equal green PR skips wait. | none (a CI verdict rule, not isolation) |
| BF-MVEMUCI6SKGA | 2026-10-19 | DONE | base-verdict.test.mjs | Tested-tree record paired the stale event base with the checked-out merge's tree; the judge rejected a valid proof (merge-tree mismatch). | Record step derives base_sha and head_sha from the merge's own parents via rev-list --parents; non-two-parent checkouts write no record; judge unchanged. | none (a CI verdict rule, not isolation) |
| BF-MVFEMGJCLAEA | 2026-10-20 | DONE | ci-workflow.test.mjs | Valid reuse proofs (e.g. 110,535 bytes) exceeded the scope step's 110,000-byte transport limit, so main reran the full matrix. | base-verdict transport drops raw facts from the carried proof (1,312 bytes) and prints them in the scope log; size guard kept. | none (a CI verdict rule, not isolation) |
| BF-MVGE7S0GG0PX | 2026-10-20 | DONE | ci-evidence.test.mjs | Collector listed run 39369271316, cancelled by its PR's republication, as a 114 s failure in the ten-run window, skewing p50/p90. | ordinary() rejects runs with no failed test job whose test jobs all concluded cancelled, or one-attempt cancelled runs. | none (a CI verdict rule, not isolation) |
| BF-MVGR2SPCLPEO | 2026-10-20 | DONE | ci-evidence.test.mjs | Collector exited 'Cannot resolve a unique PR for run 39433878931' and printed no table after draft #485 closed unmerged. | associate falls back to pulls?state=all&head=<owner>:<branch>; unresolved runs named on stderr and skipped. | none (a CI verdict rule, not isolation) |
| BF-MVHCTCNLBYCZ | 2026-10-20 | DONE | ci-evidence.test.mjs | Collector called a run flaky only on a same-head rerun; #490's macOS teardown flake answered by a backlog-only republication showed as plain failure. | Pair each unanswered red run with its PR's next ordinary run; backlog-only or identical compare marks flaky_red 'republication'. | none (a CI verdict rule, not isolation) |
| BF-MVHE11ZMV1D6 | 2026-10-21 | DONE | ci-evidence.test.mjs | Collector's backlog-only rule called #494's deterministic backlog-lint failure, fixed by editing a backlog file, a flaky red by republication. | Unstated-cause fallback requires every changed file to be an added backlog file; modified backlog files make a plain failure. | none (a CI verdict rule, not isolation) |
| BF-MVHEM41UU9V4 | 2026-10-21 | DONE | ci-evidence.test.mjs | Backlog-only republication heuristic called #494's backlog-lint fix round a flake; window read two flaky reds where there was one. | Collector reads cause from the PR body's '## CI attempts' section; briefs require it; unlabelled heuristic hits read 'republication (unverified)' and count apart. | none (a CI verdict rule, not isolation) |
| T-MVIBO5UDCNG2 | 2026-10-21 | TODO | base-verdict.test.mjs | Unit start shell printed base-verdict status green with a nonzero exit, pausing the start; the same command exited 0 seconds later. | open | none (start recipe) |
| T-MVLWPCI3M22F | 2026-10-24 | TODO | batch-briefs.test.mjs | Base-verdict gate consumer: start recipe assigned zsh's read-only status after a green verdict, so a zsh shell exited 1, read as green-with-nonzero-exit. | open | none (start recipe) |

### Test and fixture logic (3)

| Id | Created | Status | Test file | What happened | Fix it took | Rule |
|---|---|---|---|---|---|---|
| BF-MVCBI89SXSQ7 | 2026-10-17 | DONE | design-map.test.mjs | On watchdog failure the pending search promise was never awaited; teardown close rejected it, giving unhandled rejection and post-test activity. | Async close-and-drain teardown awaits the pending search; PIDs cached before assertions so children are cleaned on failure. | R3 |
| T-MVEQ1M3RUVO2 | 2026-10-19 | DONE | design-map.test.mjs | design-map.test.mjs failed with every subtest passing: the after hook ended reaper stdin a second time, raising write-after-end after the test. | release guarded with stdin.writableEnded so the timed release and teardown end stdin once; deterministic named regression added. | R3 |
| T-MVI2SJI3UX20 | 2026-10-21 | DONE | ops-ui.test.mjs | Fixture isolation gap, no failure seen: zshFixture lacked an _agent_holds stub, so ops tests building the clean-up pane started the real agent_holds.mjs. | Added a successful-empty _agent_holds stub to OPS_TEST_STUBS that holds across re-sourcing; a logging-wrapper regression asserts the real helper does not run. | R1 |

### Other: production races and true positives (3)

| Id | Created | Status | Test file | What happened | Fix it took | Rule |
|---|---|---|---|---|---|---|
| BF-MUYXRBTQ5DO9 | 2026-10-08 | DONE | program.test.mjs | Other: a real production race (run-log snapshot vs supervisor PID observation) made program suites fail 1 of 183 intermittently. | Refresh member logs after observing supervisor/worker exit; keep lane occupied until run-ended; five named interleaving regressions without sleeps. | none (production race) |
| BF-MV6A8E55ZZS4 | 2026-10-13 | DONE | run.test.mjs | Other: production read-ordering race; gate read member log before the decision, program log after consideration, returning go without directive. | Gate reads program context first under the member lock, then refreshes member log; preload-forced interleaving regression. | none (production race) |
| T-MVI3YB5ZDS78 | 2026-10-21 | DONE | scan.test.mjs | Other: true positive; the report writer embedded the boundary's absolute worktree path in generated REPORT.md, so scan failed CI at stage-ends. | Writer normalises the boundary lease to <worktrees>/<basename> before export rules; live status unchanged; named regression. | none (true positive) |

Three readings of the record matter for the rules (inferred):

- **The mechanism moved as the fixes landed.** The first week is inherited environment and shared git state; the
  second is clocks and sleeps; the third is test selection, process ownership and PTY teardown. Each fix removed
  one instance and the next failure came from the next weakest point of the same fixture, because no rule was
  enforced, only the instance repaired.
- **"Under load" is the common condition.** 48 of the 109 were seen only in a full local suite, and the records that
  measured it name load averages of 29, 38, 61, 70 and 147 to 197 on an eight-core machine (BF-MVD9FJJZGLYK,
  BF-MVEMUCI6SKGA, BF-MVDFWPHUUV2J, BF-MUYZQOFHBGWA, T-MV73DGN4B35J [A1]). A test that passes in isolation and fails
  at load is not a flake in the CI sense; it is a timing assumption that the machine falsified.
- **Three records were not test bugs at all.** BF-MUYXRBTQ5DO9 and BF-MV6A8E55ZZS4 were production read-ordering
  races the suite found; BF-MVDFWPHUUV2J was a load-slot supervisor that skipped its release. A hermetic suite still
  needs these to fail; the rules below leave them alone.

## Cost

### CI runner minutes on red and re-run attempts

The window is the latest 1,000 runs of `test.yml`, 2026-10-13 01:07 to 2026-10-24 17:51 UTC: 560 pull-request runs
and 440 pushes to main (observed, [A2]). Minutes are job wall-clock minutes from the Actions API, not billed minutes
(GitHub rounds each job up and bills macOS at ten times Ubuntu).

What a green run costs, from 29 sampled full-matrix first attempts:

| Full-matrix job | Median min | p90 min |
|---|---|---|
| test (ubuntu-latest, 1) | 7.4 | 10.2 |
| test (ubuntu-latest, 2) | 7.7 | 11.4 |
| test (ubuntu-latest, 3) | 6.0 | 6.9 |
| test-macos | 6.3 | 7.2 |
| all jobs of one run (runner-minutes) | 26.5 | 31.6 |
| run created to `ci-ok` (wall minutes) | 9.7 | 12.5 |

A backlog-only run takes 0.9 wall minutes and 0.8 runner-minutes; a verified-reuse push to main 0.5 and 0.3.

What red cost. 103 of the 1,000 runs had a non-green attempt (113 attempts, 104 of them non-green), together
1,937 runner-minutes, the equivalent of 73 green matrix runs:

| Outcome of the run | Runs | Runner-minutes of non-green attempts | Of which macOS |
|---|---|---|---|
| Flake: a red attempt, then a green attempt of the same run, same commit | 8 | 200 | 46 |
| Fix round: red, then a run on a new commit of the same branch | 41 | 1,114 | 202 |
| Cancelled: superseded by a push to the branch | 42 | 361 | 32 |
| Red on main (a push after merge) | 10 | 218 | 16 |
| Red and unresolved in the window | 2 | 45 | 0 |

By the definition above there were **8 flakes in 1,000 runs**, 8 of the 51 pull-request runs that were red on their
first attempt (9.1 percent of 560). The other 43 reds were fix rounds or stayed red. The two standing flakes the
program's standing decision names account for six of the eight: T-MVI5X8OOE3AN (tests/ops-load.test.mjs, four runs,
three of them re-run green on macOS) and BF-MVFC51PRDC2J (tests/ops-backlog.test.mjs, two runs, one re-run green on
Ubuntu). The remaining two were tests/ops-ui.test.mjs (two runs) and tests/design-map-mcp.test.mjs and
tests/install.test.mjs (one each; one run carried two).

By failing file, counting each red attempt's full matrix against every file that failed in it:

| Failing test file | Red attempts | Runner-minutes | How they ended |
|---|---|---|---|
| tests/ops-ui.test.mjs | 13 | 325 | 4 red on main, 7 fix rounds, 2 flakes |
| tests/operator-docs.test.mjs | 9 | 199 | 6 fix rounds, 1 red on main, 2 cancelled |
| tests/review-inventory.test.mjs | 8 | 193 | 4 fix rounds, 3 cancelled, 1 unresolved |
| tests/ops-load.test.mjs | 6 | 152 | 3 flakes, 2 fix rounds, 1 red on main |
| tests/design-map-mcp.test.mjs | 5 | 132 | 3 fix rounds, 1 flake, 1 red on main |
| tests/install.test.mjs | 5 | 119 | 3 red on main, 1 flake, 1 unresolved |
| tests/scan.test.mjs | 6 | 64 | 5 cancelled, 1 fix round |

Reading the 41 fix rounds against the record (inferred): about half failed a repository check that had not run
locally (docs anchors, the R16 inventory rule, static safety, backlog lint, a grant pin, the jev isolation rule), the
test-selection class the record calls R7, and each cost one red matrix (about 27 runner-minutes) plus the green run
after the fix (about 26.5), the agent's diagnosis turns and ten to twenty cycle minutes; a third were watcher, PTY
and resident-process fixtures under the runner's load (R3, R4, R5); the rest were real faults the suite caught,
which is the suite doing its job. The ten reds on main were all fixture failures after a green pull request
(install cancellation three times, ops-ui SIGINT three times, run, ops-load, design-map-mcp, backlog-map-render) and
each cost the next unit its green-base gate.

The weekly figures do not fall: ISO week 42 (2026-10-13 to 10-19) had 398 runs, 1 flake, 11 fix rounds, 29
cancellations, 9 reds on main and 746 non-green runner-minutes; week 43 (to 10-24) had 602 runs, 7 flakes, 30 fix
rounds, 13 cancellations, 1 red on main and 1,192 minutes. Per run that is 1.9 and 2.0 non-green runner-minutes, about
seven percent of a green matrix, steady while the suite grew. The full table of the 103 runs, each with its
failing tests, attempts and outcome, is `docs/research/test-reliability/ci-summary.md` [A2].

**What one flake costs** (inferred from the figures above): one red matrix attempt (25 to 27 runner-minutes) and
its green re-run (another 26.5), 10 to 12 minutes of wall time before `ci-ok` on the re-run, and the agent's turns
to read the log, run the file locally, write the `flaky retry` line and poll; the record's actuals put a CI-caught
round at USD 2 to 5 and 13 to 26 cycle minutes (BF-MVGE7RU9ONX8, T-MVHB6MHIH3OW, BF-MVHPZWXCYKXP). A red on main
costs more: the next unit's gate and a 30-minute `base-red` retry with a fresh agent (BF-MV3V41DJK1ZV,
BF-MV75K811GSP1).

### What the stop rules make a red cost

The agent brief gives a pull request two fix rounds before the unit stops `test-failure` (chain/briefs/AGENT.md
section 3 step 6; docs/BATCH.md "each automatic re-entry costs a full CI run" [R2, R1], observed). A red main run
costs the next unit its green-base gate: five runs on the operator's machine ended `base-red` and six
`test-failure` between 2026-10-11 and 2026-10-21 (observed, the run logs' `stop` events [R5]); program health shows
six `test-failure` and four `base-red` episodes in the same window, each answered by a retry that relaunched an
agent. Two of the `base-red` stops (BF-MV75K811GSP1, BF-MV75JDOQFSN9) were a slow runner, not a red test: the gate
gave up at 20 minutes and the run went green 26 seconds later, which the gate's 35-minute bound has since fixed.

### Agent time and money on a red local suite

The records and run logs state these costs (observed, [A1], [R5], [G1]):

| Episode | Record | Cost it states |
|---|---|---|
| tests/program.test.mjs read the live program's lease | BF-MUZFXCGZSR2F | "the suite takes ~38 min instead of ~3"; the unit's cycle time 7,643 s |
| ops-ui PTY tests under contention | BF-MV01GUS3CILT | "The second full run took about 780 seconds versus 371 seconds initially" |
| NO_COLOR inherited from the Codex launcher | BF-MV7SME3O93PA, BF-MV3K4HKXAPYN | 20 of 1,795 tests red; a first suite with 23 failures; two suites of 1,087.7 s and 792.0 s to show it |
| design-map resident cleanup fixtures | BF-MV8969RUQ0T0 | full suites of 712.975 s and 703.809 s red, green at attempt 20 after 758.183 s |
| install cancellation fixture | T-MV72Z1BV9W7Q | "Combined local full-suite wall time 1,653.5 s"; one attempt at 843.8 s with load1 up to 29 |
| a signal from another agent's cleanup | T-MV81V4NRQY3M | a 1,193.43 s suite with three files cancelled; a day of investigation closed WONTFIX |
| two unowned fixtures in a unit's suite | run 2026-10-20-1-fixtures, unit 2 | stop `test-failure: local suite 2504/2506`; a same-unit handover and a fresh agent |
| a selection miss that CI caught | T-MVHB6MHIH3OW | actuals: USD 4.98, 26 cycle minutes, 2 CI attempts |
| a selection miss that CI caught | BF-MVHPZWXCYKXP | actuals: USD 5.05 |
| a selection miss that CI caught | BF-MVGQ727RULME | "one CI fix round (about 7 min plus the agent's turn) each time it fires" |
| a backlog lint that ran only in CI | BF-MVHEJBKQ2JWQ | "one fix round, about ten minutes, for a rule a sub-second local lint enforces" |

Program 2026-10-20-1 recorded every local full suite it ran, with load readings (observed, [G1]): nine suites of
2,503 to 2,532 tests at program priority on this machine took 511 to 556 s each (8.5 to 9.3 minutes of the unit's
wall time), two of them red on fixtures the unit did not own. A unit's agent waits that time in the foreground,
then spends turns reading the failures, checking ownership and re-running isolated files; the two red suites cost
unit 2 its unit and unit 8 an `external` stop. Since 2026-10-20 the unit brief runs only the affected tests locally
and takes the final pull request head's `ci-ok` as suite evidence (observed, chain/briefs/BACKLOG-UNIT.md step 5
[R2]), which moved this cost from the agent to the runner; the selection misses in the record (R7) are the price
of that move.

### The suite's wall time in three conditions

Measured 2026-10-24 (UTC) at 9c72381, 137 test files, 3,495 tests, inside the side slot at `nice -n 10`
(observed, [A3]):

| Condition | Run | Start (UTC) | Suite duration (s) | Wall incl. slot wait (s) | Tests | Failures | load1 at start / median / max |
|---|---|---|---|---|---|---|---|
| clean | 1 | 18:01 | 704 | 704 | 3495 | 0 | 2.4 / 14.4 / 20.7 |
| task | 1 | 18:13 | 694 | 694 | 3495 | 1 (stranded tasks: every task file on a branch o...) | 7.0 / 15.2 / 18.3 |
| program | 1 | 18:25 | 692 | 693 | 3495 | 1 (stranded tasks: every task file on a branch o...) | 6.5 / 13.4 / 21.2 |
| clean | 2 | 18:36 | 687 | 688 | 3495 | 2 (Orbit holds nothing project-specific or secre...) | 6.7 / 14.4 / 18.4 |
| task | 2 | 18:48 | 699 | 700 | 3495 | 3 (stranded tasks: every task file on a branch o...; Orbit holds nothing project-specific or secre...) | 7.0 / 12.6 / 15.4 |
| program | 2 | 19:00 | 702 | 703 | 3495 | 1 (stranded tasks: every task file on a branch o...) | 5.9 / 14.2 / 17.6 |
| clean | 3 | 19:11 | 681 | 682 | 3495 | 0 | 7.0 / 13.7 / 19.6 |
| task | 3 | 19:23 | 684 | 685 | 3495 | 1 (stranded tasks: every task file on a branch o...) | 6.2 / 12.2 / 17.6 |
| program | 3 | 19:34 | 691 | 691 | 3495 | 2 (run-checks skips suite commands and suite-gre...; stranded tasks: every task file on a branch o...) | 6.0 / 14.6 / 19.4 |

Median suite duration by condition:

| Condition | Runs | Median (s) | Min (s) | Max (s) |
|---|---|---|---|---|
| clean | 3 | 687 | 681 | 704 |
| task | 3 | 694 | 684 | 699 |
| program | 3 | 692 | 691 | 702 |

The fifteen slowest files (median per-file seconds, by condition; a file's time includes its wait for a CPU while six other files run):

| File | clean | task | program |
|---|---|---|---|
| program.test.mjs | 268.3 | 271.8 | 268.5 |
| chain-isolation.test.mjs | 248.3 | 251.1 | 253.0 |
| ops-ui.test.mjs | 225.7 | 216.9 | 216.6 |
| run.test.mjs | 207.0 | 209.2 | 212.3 |
| ops-tooling.test.mjs | 193.3 | 192.5 | 189.4 |
| design-map.test.mjs | 182.6 | 184.4 | 183.8 |
| program-state.test.mjs | 179.5 | 181.9 | 179.4 |
| program-check.test.mjs | 174.1 | 176.8 | 174.9 |
| backlog-cli.test.mjs | 156.9 | 159.0 | 158.8 |
| ci-workflow.test.mjs | 154.9 | 156.1 | 158.5 |
| ops-program-watch.test.mjs | 132.8 | 134.1 | 133.0 |
| program-boundary.test.mjs | 130.2 | 131.2 | 130.1 |
| ops-test-affected.test.mjs | 113.2 | 112.8 | 113.1 |
| ops-brainstorm.test.mjs | 112.6 | 112.2 | 112.5 |
| install.test.mjs | 95.1 | 94.8 | 94.3 |

The ten files whose median moved most between conditions (seconds):

| File | clean | task | program | spread |
|---|---|---|---|---|
| yolo-briefs.test.mjs | 5.4 | 19.1 | 19.0 | 13.8 |
| ops-ui.test.mjs | 225.7 | 216.9 | 216.6 | 9.1 |
| run.test.mjs | 207.0 | 209.2 | 212.3 | 5.3 |
| program-dry-launch.test.mjs | 36.7 | 41.7 | 36.4 | 5.3 |
| chain-isolation.test.mjs | 248.3 | 251.1 | 253.0 | 4.7 |
| ops-tooling.test.mjs | 193.3 | 192.5 | 189.4 | 3.9 |
| ci-workflow.test.mjs | 154.9 | 156.1 | 158.5 | 3.6 |
| program.test.mjs | 268.3 | 271.8 | 268.5 | 3.5 |
| program-check.test.mjs | 174.1 | 176.8 | 174.9 | 2.7 |
| design-map-project.test.mjs | 56.4 | 57.9 | 59.0 | 2.6 |

What the nine runs say (observed unless marked):

- **The environment does not move the wall time.** Medians of 687, 694 and 692 s for clean, task and program are
  inside each other's spread (681 to 704 s); the load average was 12 to 15 throughout, so all nine ran on the same
  loaded machine. Since the `CHAIN_*` fixes of 2026-10-09 the inherited lease costs nothing; the remaining cost of
  inheritance is correctness, not time.
- **The inherited environment still fails a test, every time.** All six task and program runs failed
  `stranded tasks: every task file on a branch or in a worktree but not on origin/staging` in tests/ops-ui.test.mjs,
  the open BF-MVKGNJKJHR6O: the landing fixture copies `process.env` with the shell's `ORBIT_MAIN` and the CLI
  under test reads a foreign project. The three clean runs passed it. A unit that runs this suite today sees a red
  it did not cause, which is the R1 class live at 9c72381.
- **One new failure.** Program run 3 failed `run-checks skips suite commands and suite-green criteria without
  executing them` (tests/backlog-lint.test.mjs:84): ops/backlog_cli.mjs's run-checks timeout killer throws on
  `kill EPERM` because it tolerates only `ESRCH`, and macOS answers `EPERM` for a process being reaped or a reused
  pid (the same answer BF-MVHJ9V8FTU6P and BF-MVGE7RU9ONX8 met in fixtures). That is production code reading a
  probe two ways (R5) and is listed as found work.
- **Two failures were this unit's own.** Clean run 2 and task run 2 failed tests/scan.test.mjs on draft artifacts
  this report had just written into the worktree (a pull-request title naming the organisation inside the CI
  JSON); the artifacts were made generic and the scan passes. They are in the table because they happened; they
  say nothing about the suite.
- **One file reads the environment and pays for it** (inferred): tests/yolo-briefs.test.mjs takes 5.4 s clean and
  19 s whenever `ORBIT_*` is present, the largest relative spread of any file; the cause was not traced here and
  belongs with the R1 conversion.

Two dated comparison points (observed): on 2026-10-20 the same suite at 108 files and 2,505 to 2,519 tests took 511,
517, 523 and 537 s at program priority on this machine, and the per-file sum of those runs was 2,409 to 2,621 s
([G1], docs/plans/validation-delivery/fixture-reliability/*-local-suite.txt); the Ubuntu CI snapshot of 2026-10-20
(tests/fixtures/ci-timings.json, run 39425672285) sums 923 s over 111 files, and the three shards each finish in
five to eight minutes [R4].

## Why the suite slows under a live session

The answer is CPU, with the lease and the shared `.git` ruled out for today's suite and the watcher fixtures left
as the files that pay for it (observed and inferred as marked).

**The lease no longer slows it (observed).** The 38-minute suite of BF-MUZFXCGZSR2F came from tests/program.test.mjs
joining the live program's lease through inherited `CHAIN_PROGRAM_SESSION_ID` and `CHAIN_PROGRAM_LEASE`. Since the
fix, tests/helpers/no-chain-env.mjs drops every `CHAIN_*` variable before any chain module loads, and
tests/chain-env-isolation.test.mjs fails any test file that imports chain/run.mjs or chain/program*.mjs without it
([R7]). The `program` condition above inherits the live lease of program 2026-10-23-1 and its median is within the
spread of the `clean` runs: the environment is no longer the slow path.

**The shared `.git` is not on the suite's path (observed).** Fixtures build their own repositories under the
temporary folder (tests/helpers/project.mjs) with automatic maintenance off, so the suite does not fetch into or
read the main checkout's object store. The main checkout's own automatic maintenance is still on: `orbit load check`
warns about it on this machine, and detached `git maintenance` children were the writers in BF-MUZGHYVXR4BB and
BF-MVFC51PRDC2J before fixtures disabled theirs. That is a machine setting for the operator, not a test rule.

**The CPU is the contended resource (observed, inferred).** `node --test` runs files concurrently at the machine's
parallelism minus one, seven at once here, and many files spawn their own Node, zsh and Python children (PTY
drivers, watcher fixtures, nested `node --test` runners in tests/chain-isolation.test.mjs and the program suites).
On 2026-10-20 the per-file medians of four local suites summed to 2,488 s against 880 s for the same files on the
Ubuntu snapshot, 2.8 times, while the suites' wall times were 511 to 537 s: each file's duration includes its wait
for a core behind six siblings. The ratio is not uniform: tests/program.test.mjs took 4.3 times its CI duration,
tests/program-check.test.mjs 6.0, tests/start.test.mjs 7.6 and tests/base-verdict.test.mjs 13.8, all of them files
that spawn processes per test; tests/ops-tokens.test.mjs, which is mostly in-process, took 1.1 ([G1], [R4]). The
live sessions add to the same queue: during the measured runs the machine carried two interactive Claude sessions,
this headless one, a Codex app server, four design-map MCP servers, the program's wake processes, two tab-status
watchers and the Ops menu's TOKENS and LOAD panes, and the one-minute load average at the start of the first run
was 11.5 on eight cores before the suite had started its children ([A3]). Which files slow most between
conditions is in the last table above.

**The watcher and PTY fixtures are the files that pay (observed).** 37 of the 109 records are in
tests/ops-ui.test.mjs, and the mechanisms are almost all time: a readiness bound of 3 s, a title budget of
100 × 30 ms, a 250 ms idle settle, a 500 ms launch-observation window, a 2 s viewer lifetime, a 10 s PTY driver
deadline. Each is correct on an idle machine and false when the fixture's child waits behind six test files and
three agent sessions for a core. The failures are then a timing assumption falsified by load, which is why 60 of
the records passed in isolation and why the same files recur under new names (BF-MV3YEARP2C7F, BF-MV6LQO9HM6GW,
BF-MV71BQ2ZS5FG, T-MVG44YUNBBCO, BF-MVLIG1Q261YW are one watcher's first-title wait, five times).

**The load slot serialises suites, not sessions (observed).** `orbit load run` holds one user-wide slot for heavy
commands (ops/load.mjs), so two full suites no longer overlap; program priority runs the command as is and side
priority under `nice -n 10`. It does not slow the live sessions, their MCP servers or their watchers, and it cannot
make a 300 ms deadline true.

## Isolation rules

Each rule names the bugs it would have prevented, the guard that enforces it today (observed) and the guard still
to write (proposed), which the Recommendation lists as found work. The pattern is tests/chain-env-isolation.test.mjs:
a static rule over `tests/*.test.mjs` that fails the pull request which introduces the pattern, with the helper that
satisfies it beside it in `tests/helpers/`.

**R1. A child's environment is built, never inherited.** A test passes its children an environment it constructed
from a stripped copy of its own: every `CHAIN_*` and `ORBIT_*` variable, `NO_COLOR`, `CHAIN_PROVIDER`, `CI` and the
session's runs dir removed, then the fixture's own values. Production code keeps reading those variables; only the
test's copy is clean. Would have prevented: T-MUVYS2RONGP4, BF-MUZFXCGZSR2F, BF-MV3UXFSPDEY4, BF-MV4W0O4DCB86,
BF-MV4V6HGGCH2E, BF-MV5ALKJGR946, BF-MV66IOVUMQMJ, BF-MV6QHIXCVRWQ, BF-MV7SME3O93PA, BF-MVG370I0IZ3D,
BF-MVHDYJN6V8F4, BF-MVKGNJKJHR6O (open), T-MVI2SJI3UX20, and the inherited `HOME` of BF-MV87FDAK0OMI. Guard today:
tests/chain-env-isolation.test.mjs (CHAIN_* before any chain import), tests/helpers/no-chain-env.mjs,
tests/helpers/chain-project.mjs (`chainEnv`), tests/helpers/ansi-env.mjs (NO_COLOR), and since 2026-10-30
(T-MVNF9LN4DL0Q) tests/helpers/hermetic-env.mjs: `hermeticEnv(extra)` is the one helper every child environment
under `tests/` comes from, an allow-list copy of the parent (PATH, HOME, TMPDIR, the locale, TZ, FORCE_COLOR, the
suite's own read-audit preload) with the test's values on top, never CHAIN_*, ORBIT_*, NO_COLOR, CHAIN_PROVIDER or
CI; `chainEnv` and `withoutOrbitEnv` build on it. tests/env-isolation.test.mjs is the static rule: a source under
`tests/` that spreads or copies `process.env` (or `os.environ`) is refused unless the line, or the one above, carries
`env-allow: <reason>` (a child's own script inspecting or forwarding the environment it was given, a snapshot of this
process restored after the test). The rule found 148 inheriting lines in 60 files when written, not 25.

**R2. Fixture git is hermetic.** Every repository a test creates sets `maintenance.auto=false` and `gc.auto=0`
before its first commit or fetch, clones with `--no-hardlinks` (or `--no-local`), and its digests exclude `.git`.
Would have prevented: BF-MUZGHYVXR4BB, BF-MV4B83QN7SQY, BF-MVFC51PRDC2J. Guard today: tests/helpers/remove-tree.mjs
retries a busy folder, and since 2026-10-29 (T-MVNF9MICCBND) tests/helpers/hermetic-git.mjs: `hermeticGit(dir)` sets
both options in the repository at `dir` (tests/helpers/hermetic-git.sh is `hermetic_git dir` for shell tests), every
fixture `git init` and `git clone` under `tests/` calls it on the same line before the repository's first commit,
fetch or push, every clone passes `--no-hardlinks`, and tests/static-safety.test.mjs ('fixture git is hermetic')
refuses a creating line without the call or a clone with hardlinks; a test that exercises maintenance config itself
carries a `hermetic-allow` comment. The Trace2 regression BF-MVFC51PRDC2J added stays in tests/ops-backlog.test.mjs.

A fixture commit names its own author identity rather than the machine's: a developer's global config hides a
missing one and CI has none, as EN-MWK1WISW1QQ3's first run showed. tests/static-safety.test.mjs holds the rule
'a fixture commit names its own author identity'. A committing source file under `tests/` satisfies it by naming
`user.email`, `GIT_AUTHOR_EMAIL` or `GIT_COMMITTER_EMAIL`, or writing a gitconfig with an `email =` line, in itself
or a module reached through relative imports under `tests/`. A fixture whose caller supplies its identity carries
an `identity-allow: <reason>` comment naming that source. The rule exempts its own samples.

**R3. Every process a test starts is owned, and reaped before its folder goes.** A fixture spawns its children
detached in their own process group, records their pids, and its teardown signals the groups, waits for reaping
with a bounded poll (counting `EPERM` on a reused id as absence of the recorded session), drains any PTY master,
and only then removes the folder. Would have prevented: BF-MVHBIAXJUL0X, BF-MVHDYJIS5B1X, BF-MVHJ9V8FTU6P,
BF-MVGE7RU9ONX8, T-MVI1H7UM0BMM, BF-MVD9FJJZGLYK, BF-MVEPBTQN4A6M, BF-MV8969RUQ0T0, T-MVEQ1M3RUVO2, BF-MVCBI89SXSQ7,
T-MV73DGN4B35J. Guard today: tests/helpers/pty-run.py, tests/helpers/resident-cleanup.mjs, and since 2026-10-29
(T-MVNF9M2SDENI) tests/helpers/owned-processes.mjs: `ownedProcesses(t, folder)` returns `track`, and its teardown ends
every tracked group, waits for reaping through `EPERM`, then removes the folder; ops-ui's `fx.track` and every
other test file that starts a process group use it, and tests/static-safety.test.mjs refuses a test file that starts
one (`detached: true`, setsid) and removes a folder without it. Since T-MVSR1A1AWNLU it also refuses an after hook
that calls `.kill(` on a child and then removes a folder with no `await` between them: awaiting the child's exit
covers a child that writes as it exits, and a child whose own children write goes through the helper. Guard to
write: the same wait for a pid or group a teardown signals with `process.kill` (T-MVSVUVCCYK0F).

**R4. The wall clock coordinates nothing.** Readiness is a handshake (a file the child writes atomically, an
acknowledgement the parent waits for), ages and elapsed times come from an injected clock, performance budgets run
only in the isolated `ORBIT_PERF_CHECK` step, and no test sleeps a literal number of milliseconds to let something
else happen. Would have prevented the 30 time-coordination records, from BF-MUZ4F546U445 and BF-MV01GUS3CILT to
BF-MVLHWQVF83I6 (done since) and T-MVG44YQFNNVZ (open). Guard today: tests/helpers/reader-clock.mjs,
tests/helpers/tokens-command-clock.mjs, tests/helpers/cancellation-command.mjs, tests/helpers/watcher-ready.mjs; the
`ORBIT_PERF_CHECK` steps in .github/workflows/test.yml; and since 2026-10-30 (T-MVNF9LUWJEBU) the static rule in
tests/no-clock-coordination.test.mjs: it refuses a literal pause of 500 ms or more anywhere under `tests/` (a
`setTimeout`, `sleep(n)` or `Atomics.wait` literal, a shell `sleep n`, a Python `time.sleep`) and an upper bound on
a real `Date.now()` or `performance.now()` difference or a recorded `.duration_ms` property followed by `<`/`<=`
and a numeric literal, unless the line carries `clock-allow: <reason>` or names `ORBIT_PERF_CHECK`. Recorded-duration
detection is line-based, including indexed receivers; it does not trace aliases, bracket property access or
reversed comparisons. Lower bounds and bounded readiness polls remain allowed. A timer whose callback fails the
wait is a deadline, and a pause of 30 s or more stands in for a
process that never ends on its own, so neither is refused. On its parent commit it named 66 lines in 30 files: 45
were converted (a pid the child publishes and a bounded exit poll, an observed poll count, a frame or focus marker,
a sent-file gate, a deadline that rejects, a hang that only the kill ends, or the semantic assertion that already
stood beside the ceiling) and 21 keep their literal under a stated reason (a command that outlasts a production
deadline, a claim about production source, the two refresh-fixture windows T-MVTSY2QFM8L2 converts). Guard to
write: none.

**R5. A probe answers alive, dead or unknown, never one of two.** `pgrep` and `ps` run under `LC_ALL=C`; exit 3,
a failed `ps` or a dropped stderr is `unknown`, retried or failed loudly, never read as absence; a file another
process writes is published by rename and read whole; a line is complete before it is compared. Would have
prevented: T-MV46V1SL0M3S, T-MVG3L1RLO06J, BF-MUZGL5UNO17J, BF-MVBW1RRJ3G8G, BF-MVF3QINTK7WU, BF-MVFD49CS3MT6,
BF-MV8253FXXRAX, BF-MV6LQO9HM6GW, BF-MVLIG1Q261YW (open). Guard today: tests/helpers/pgrep-fixture.mjs, the
launcher's ASCII guard matcher, and since 2026-10-28 (T-MVNF9MAJRL1D) tests/helpers/probe.mjs: `probe` runs
`pgrep` under `LC_ALL=C` and answers alive, dead or unknown, `waitForExit` fails at once on unknown, `publish`
replaces a file by rename, and tests/static-safety.test.mjs refuses a raw `pgrep` call in `tests/`. Since
2026-10-30 (BF-MVRU3BWX0TC5) the same file refuses a `JSON.parse` of a file guarded only by `existsSync` on it in
`tests/`: the line carries a `safety-allow` comment saying the writer publishes the file whole or has exited, and a
reader that has to wait polls probe.mjs's `readParsed`, which answers null until the parse succeeds (it found 25
readers; two polled a live writer and now use `readParsed`, two teardown writers now publish by rename, the rest
read after the writer exited). Since 2026-10-30 (T-MVTP336SWRBL) the rule also refuses `Number`, `parseInt`,
`parseFloat` or a unary plus of such a read: `Number('12')` of a half-written pid `123` is another, possibly live,
process and raises no parse error to retry on, so every pid file a test's stub writes is published by rename and
its teardown or wait loop reads `readParsed(file, Number)` (it found 11 readers: seven pid files, now all
published by rename and read through `readParsed`; four counters a stand-in keeps for itself across exited
invocations, allowed with that reason). Since 2026-10-30 (BF-MVRU3BTRVF7N) probe.mjs's `readPs` runs `ps` under `LC_ALL=C` and
answers alive with its rows, dead or unknown. T-MVTQS270DUCM adds the equivalent Python reading in
`tests/helpers/ps_probe.py`, shared by the acceptance and PTY helpers and embedded Python probes; the static rule
also refuses Python `subprocess.run`, `check_output` and `Popen` ps calls in `.py` files and embedded test scripts.
Both readers' `exited` reads a zombie as ended and throws on unknown, and the static
rule refuses a raw `ps` call in `tests/` as it refuses `pgrep` (it found 24 calls in 13 files: 22 now read through
`readPs` or `exited`, two carry a `probe-allow` comment, a stub logging its own group and a failure-evidence capture
of the raw table). Guard to write: none.

**R6. Measure only what the test controls.** A length budget replaces checkout and worktree paths with a fixed
placeholder before counting; a tree digest excludes `.git`; a cost bound measures the process's own CPU time, not
wall time. Would have prevented: BF-MV4TRZX0YARL, BF-MV61L4CHCQKC, BF-MUYXRBWQQJ5P, T-MV9BHCOQA6VR, and the digest
half of BF-MVFC51PRDC2J. Guard today: the fixes themselves, each with its regression. Guard to write: none separate;
R4's rule covers the wall-time half.

**R7. Selection is measured, not declared.** Static import discovery, override maps and reader rules select
local tests; tests/review-inventory.test.mjs checks runtime coverage, and tests/helpers/backlog-read-audit.mjs
rejects unlisted reads of unnamed task files. The two formerly open rows T-MVKXJZQ2138Y and T-MVKYS8COSVC5
are DONE. T-MW1GF6V6T2MA builds the permanent execution/read probe:
`orbit load run --priority side -- orbit test affected --measure --json`. It compares observed pairs with the
current selector without changing its maps. Failed or partial runs are incomplete; shell reads, sanitized child
reads and unexecuted paths remain blind spots. The task records the first measurement and scratch mutation
samples; a cadence requires a later operator decision.

**R8. A stub executable never silently inherits the operator's PATH.** A missing executable must stay missing in
the fixture. On 2026-10-30, the first version of tests/mirror-dispatch.test.mjs prepended its scratch bin and
node's folder to `process.env.PATH`. Its "mirror is not on PATH" case found the operator's real `mirror` and ran
its exec against the hosted provider, OpenRouter, with `fixture-key-not-real`. The provider rejected the key with
401; no model turn ran and nothing was spent. A valid fixture key, or a tool needing no key, could have made a
real call. That fixture now builds PATH from the scratch bin, node's folder and the folders of named system tools
(`git`, `zsh`, `ps`, plus `/usr/bin` and `/bin`), without appending the operator's PATH.

Guard today (T-MVTYS1IBRLHL): tests/static-safety.test.mjs checks every discovered `tests/` file. A source that
creates an executable with `chmodSync(..., 0o755)` or `mode: 0o755` must justify each line reading
`process.env.PATH` or expanding `${PATH}` (also `$PATH`) with a same-line `path-allow: <reason>` comment naming
the tools needed, or construct a hermetic PATH. Executable creation is deliberately a file-wide signal because
fixture helpers often receive the scratch bin path as an argument; the guard does not infer variable names or
trace calls between files. Whole-line comments and PATH assignments that do not read the inherited value are
ignored. Each hit reports `file:line`; the rule's own source samples are exempt from the walk and tested directly.
The rule found 94 inherited lines in 57 files: two simple fixtures now use only their scratch executable folder,
and the other 92 lines carry tool-specific allowances. Existing allowances preserve integration fixtures that
need real system tools; a new missing-tool fixture should use the hermetic form. Guard to write: none.

The `ci-infrastructure` records need no isolation rule: they are verdict-reading rules (a cancelled run is no
verdict, a running base is pending to 35 minutes, the collector reads the cause from the pull request body) and
every one but the two open start-recipe rows (T-MVIBO5UDCNG2, T-MVLWPCI3M22F) is landed.

## Recommendation

1. **Write the five guards before the next fixture plan, as five found-work tasks** (proposed; listed under
   `found` in this unit's end and in the cursor, since the plan grants no mint):
   - F1, R1: `tests/env-isolation.test.mjs`: every child environment in `tests/` is built by a helper; convert or
     allow-list the 25 files that spread `process.env` today. Closes BF-MVKGNJKJHR6O with it (done 2026-10-30,
     T-MVNF9LN4DL0Q: the rule found 148 lines in 60 files; `hermeticEnv` is the helper).
   - F2, R4: `tests/no-clock-coordination.test.mjs`: no literal sleep as coordination, no real elapsed-time
     assertion outside `ORBIT_PERF_CHECK`, including timestamp differences `<expr>.at - <expr>.at < literal`
     (or `<=`) from producer traces and PTY `at:` fields; convert the seven files with literal waits of 500 ms or more. Changes the
     open BF-MVLHWQVF83I6 and T-MVG44YQFNNVZ from investigations into conversions (done 2026-10-30, T-MVNF9LUWJEBU:
     the rule named 30 files, not seven; the two refresh-fixture windows went to T-MVTSY2QFM8L2).
   - F3, R3: `tests/helpers/owned-processes.mjs` and its static rule: every spawning test file tracks and reaps its
     groups before `rmSync`; lift the ops-ui `fx.track` pattern into the helper.
   - F4, R5: `tests/helpers/probe.mjs`: one tri-state process probe under `LC_ALL=C` and an atomic publish helper;
     a static rule against raw `pgrep` in tests (done 2026-10-28, T-MVNF9MAJRL1D; raw `ps` 2026-10-30,
     BF-MVRU3BTRVF7N). Changes BF-MVLIG1Q261YW.
   - F5, R2: a static rule that fixture `git init` and `git clone` set maintenance off and clone without hardlinks
     (done 2026-10-29, T-MVNF9MICCBND).
   - F6, R5 in production: ops/backlog_cli.mjs run-checks treats `kill EPERM` on a timed-out check's process as
     already gone (a reaped or reused pid), as the fixtures learned to; it failed tests/backlog-lint.test.mjs once in
     the nine runs above. A bugfix with its regression.
   Order them by records prevented: F2 (30), F1 (13), F3 (11), F4 (9), F5 (3), then F6. Each guard is a
   docs-and-tests task whose rule fails on the parent commit and passes after the conversions, as the bugfix
   template requires.
2. **Count flakes by the definition above and keep the two columns apart** (proposed): the CI evidence collector
   already reads `flaky retry` and `flaky republication`; the delivery baseline's next capture should report CI
   flakes (same commit, re-run green) and fix rounds on fixture files separately, so the guards can be judged by the
   fall in the second column, which is where the record says the cost is.
3. **Keep local full suites out of units** (observed as current policy, proposed as a standing rule): since
   2026-10-20 a unit runs affected tests and takes the final head's `ci-ok` as suite evidence. Where a task asks for
   a full suite, it runs inside the slot at program priority, once, with the reading recorded as program 2026-10-20-1
   did. The nine runs above cost this unit 104 minutes of wall time at side priority.
4. **One machine setting for the operator** (observed): the main checkout's automatic git maintenance is on and
   `orbit load check` warns about it; `git config maintenance.auto false` and `gc.auto 0` there remove the one
   detached writer the fixtures cannot control.
5. **Which plan units this changes.** batches/p4-fixtures/PLAN.md's ten units are all DONE, as are p4-fixtures-2's,
   p7-fixtures' and p12-fixtures' except the routed T-MVG44YQFNNVZ. The rules change the open rows only:
   BF-MVKGNJKJHR6O (R1), BF-MVLHWQVF83I6 and T-MVG44YQFNNVZ (R4), BF-MVLIG1Q261YW (R5), T-MVKXJZQ2138Y and
   T-MVKYS8COSVC5 (R7). A future fixtures plan should put F1 to F5 first and let each open row close as a conversion
   under its guard.

## Limitations

- The classification is three model sessions' reading of 222 records against one brief; the mechanism of a record
  that names two causes is a judgement, recorded in `classified.jsonl` with a secondary mechanism where it applied.
  The counts above are of primary mechanisms.
- The nine measured suites ran at side priority (`nice -n 10`) on one machine during one evening of live sessions;
  the 2026-10-20 program-priority runs are the control for priority, the CI snapshot for an idle machine. No run was
  made with the live sessions stopped: the operator's sessions were not this unit's to stop. Two of the nine runs
  failed the scan on this report's own draft artifacts; their durations stand, their failures do not count.
- The CI minutes count runner time of non-green attempts; GitHub's billing rounds per job and macOS minutes cost
  ten times Ubuntu's, so the figure is runner time, not a bill.
- Agent dollar costs exist only where a record's actuals or a run log state them; Codex units carry tokens, not
  dollars, and no record prices a turn.

## Repository claim checks

Read-only checks pairing the report's claims about current behaviour with their source. Results are from 2026-10-25
at 9c72381; they establish current behaviour, not the measurements, which live in the artifacts beside this file.

```sh
# R1 today: every inherited CHAIN_* variable is dropped before a chain module loads, and the guard test enforces the import order.
grep -qF "if (k.startsWith('CHAIN_')) delete process.env[k]" tests/helpers/no-chain-env.mjs &&
  grep -qF "every test file that loads chain/run.mjs or chain/program*.mjs clears CHAIN_* before it does" tests/chain-env-isolation.test.mjs
# R2 today: fixture repositories disable automatic maintenance before their first commit.
grep -qF '"maintenance.auto", "false"' tests/helpers/project.mjs && grep -qF '"gc.auto", "0"' tests/helpers/project.mjs
# R4 today: the two performance budgets run only in the isolated ORBIT_PERF_CHECK steps.
test "$(grep -c "ORBIT_PERF_CHECK: '1'" .github/workflows/test.yml)" -ge 2
# R3, R4, R5 helpers exist.
test -f tests/helpers/remove-tree.mjs && test -f tests/helpers/reader-clock.mjs && test -f tests/helpers/cancellation-command.mjs &&
  test -f tests/helpers/watcher-ready.mjs && test -f tests/helpers/pgrep-fixture.mjs
# R7 today: an unlisted test reading a task file fails the suite.
grep -qF 'ORBIT_BACKLOG_READ_TEST' tests/helpers/backlog-read-audit.mjs && grep -qF 'backlog-read-audit.mjs' package.json
# The side slot runs its command under nice; the unit brief runs no local full suite; the agent brief names the flake causes.
grep -qF "['nice', '-n', '10', ...command]" ops/load.mjs &&
  grep -qF "Do not run the project's" chain/briefs/BACKLOG-UNIT.md &&
  grep -qF '`flaky retry`' chain/briefs/AGENT.md && grep -qF '`flaky republication`' chain/briefs/AGENT.md
# A branch push cancels its running CI; main and merge groups are never cancelled.
grep -qF "cancel-in-progress: \${{ github.event_name != 'merge_group' && github.ref != 'refs/heads/main' }}" .github/workflows/test.yml
# The flake definition is the delivery baseline's.
grep -qF 're-run on the same commit with no change' docs/research/delivery-baseline.md
# The CI timing snapshot this report compares against.
grep -qF 39425672285 tests/fixtures/ci-timings.json
# The artifacts: 222 classified records, 109 included; the nine measured suites.
test "$(wc -l < docs/research/test-reliability/classified.jsonl | tr -d ' ')" = 222 &&
  test "$(grep -c '"include":true' docs/research/test-reliability/classified.jsonl)" = 109 &&
  test "$(node -e 'console.log(JSON.parse(require("fs").readFileSync("docs/research/test-reliability/suite-timings.json","utf8")).runs.length)')" = 9
```

| Claim | Check | Result |
|---|---|---|
| CHAIN_* is cleared before chain imports and a guard enforces it | the no-chain-env and chain-env-isolation greps | holds |
| Fixture git has maintenance off | the project.mjs greps | holds |
| Performance budgets are isolated | the workflow count | holds |
| The clock, teardown and probe helpers exist | the `test -f` line | holds |
| An unlisted task read fails the suite | the read-audit greps | holds |
| Side priority is niced; units run no local full suite; the collector's causes are named | the load.mjs and brief greps | holds |
| Only branch runs are cancelled | the workflow grep | holds |
| The flake definition matches the baseline | the delivery-baseline grep | holds |
| The CI snapshot is the 2026-10-20 run | the ci-timings grep | holds |
| The artifacts carry the stated counts | the artifact line | holds |

## Sources

| Key | Source |
|---|---|
| A1 | docs/research/test-reliability/classified.jsonl: 222 candidates, 109 included, one JSON line each, written 2026-10-25 from the records at 9c72381 |
| A2 | docs/research/test-reliability/ci-cost.json and ci-summary.md: the 1,000-run window of `test.yml`, per-attempt job minutes of every red, cancelled and re-run run, failing tests from job logs |
| A3 | docs/research/test-reliability/suite-timings.json: nine full suites of 2026-10-24, per-file durations, load samples |
| R1 | docs/BATCH.md: "CI concurrency budget", the stop rules, `limits.hang_minutes` |
| R2 | chain/briefs/AGENT.md section 3; chain/briefs/BACKLOG-UNIT.md step 5 |
| R3 | ops/load.mjs: the user-wide heavy slot and side priority's `nice -n 10` |
| R4 | tests/fixtures/ci-timings.json: Ubuntu per-file durations from run 39425672285 (2026-10-20); tests/helpers/ci-shard.mjs |
| R5 | `.orbit/chain/*/log.jsonl` and `.orbit/programs/*/log.jsonl` on the operator's machine: `stop` reasons and `health` events, 2026-10-11 to 2026-10-23 |
| R6 | docs/research/delivery-baseline.md: the flake definition, CI attempts, run durations and flake share for 2026-10-05 to 2026-10-13 |
| R7 | tests/chain-env-isolation.test.mjs, tests/helpers/no-chain-env.mjs, tests/helpers/chain-project.mjs, tests/helpers/project.mjs, tests/helpers/ansi-env.mjs |
| G1 | pull requests #453, #455, #457 to #462 and #465 of program 2026-10-20-1, "Local suites" sections; docs/plans/validation-delivery/fixture-reliability/*-local-suite.txt |
