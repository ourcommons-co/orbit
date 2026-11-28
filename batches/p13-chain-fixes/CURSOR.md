# Cursor: p13-chain-fixes

Run 2026-10-27-1-chain-fixes-0-1 (program 2026-10-27-1, stage chain-fixes). Last unit done: 8.

## Unit 1: t-mvkkonfktt2k

- T-MVKKONFKTT2K: closed through PR #809 (merged). chain/run.mjs `boundary` (with a pct) stops `unit-cap` only
  when the plan has a unit left; `decide`'s `launch` skips the cap for a unit past the plan unless the run is a
  smoke run. `limitStop`'s parameter is `uncapped` (was `recovering`; same positional boolean).

## Unit 2: t-mvkwcne3kloq

- T-MVKWCNE3KLOQ: closed through PR #810 (merged). chain/run.mjs `decide`: `loggedEnding(unit)` reads the dead
  agent's log for a usage limit, then a Codex capacity refusal, on the queue-ejection branch and the crash path.

## Unit 3: t-mvmhttqi4rg8

- T-MVMHTTQI4RG8: closed through PR #811 (merged). A unit whose every task drops at refresh logs `unit-dropped`
  (`unit`, `plan_unit`, `tasks`, `reason`) instead of `unit-start` and `unit-end`; chain/run.mjs refuses
  `unit-start` with empty `tasks`. `boundary` steps over a dropped unit, `decide` recovers the unit after it, and a
  drop counts toward no unit cap. chain/program-runtime.mjs `reconcileRuns` mirrors it once as the program's
  `unit-skipped`. ops/batch_claims.mjs releases a dropped unit's tasks. chain/briefs/AGENT.md section 2 step 3
  tells the agent so.

## Unit 4: t-mvmhtthm2jnq

- T-MVMHTTHM2JNQ: closed in the unit's PR, conditional on its final head's green `ci-ok`. `pidAlive`
  (chain/run.mjs) takes an optional fourth `start` bound, `{ before, after }` around `launchedAt`; its default is
  the agent's (any time before, at most 2 s after), unchanged. chain/program-model.mjs exports `BOUNDARY_START`
  (2 s before to ten minutes after) and `boundaryAlive(isAlive, pid, since)`, which the status's `boundary_alive`,
  the boundary call's lease, launch-reservation and resume checks and the budget's boundary reservation now use.
  An injected `isAlive` receives the bound as its fourth argument; one that ignores it behaves as before.
- Tests: tests/program.test.mjs 'T-MVMHTTHM2JNQ: boundary_alive tolerates the launch latency between lease and
  process start' and '... the boundary call keeps a lease whose session started after the launch latency'.
  tests/program-state.test.mjs's report test now stands a child started after its lease in for the boundary.

## Unit 5: t-mvndefowdirf

- T-MVNDEFOWDIRF: closed in the unit's PR, conditional on its final head's green `ci-ok`. chain/program-runtime.mjs
  `wakeProgram`: a failed fired wake retries after min(15 s · 2^(n−1), 15 min) for the nth failure in a row; the
  eighth arms nothing and logs one program `held` (`route`) quoting the error, its health line's response `route`.
  `program.json.wake_failures` (`count`, `held_id`) carries the count; a successful fired wake or any operator
  `program wake` resets it. docs/PROGRAM.md section 8 says so; docs/PROVIDERS.md's program-runtime line pin moved.
- Tests: tests/program-boundary.test.mjs 'T-MVNDEFOWDIRF: a repeatedly failing waiter wake backs off and holds' and
  '... a successful fired wake and an operator wake each reset the wake backoff'.

## Unit 6: bf-mvndhdigbev5

- BF-MVNDHDIGBEV5: closed in the unit's PR, conditional on its final head's green `ci-ok`. plugin/lib/config.mjs
  `loadProject` warns, once per message on stderr (`warn` option), on top-level keys this Orbit does not know
  (`unknownKeys`, exported) and loads when they are the only problems; anything else still throws with the full list.
  `validate` and `orbit config check` are unchanged. ops/agents.zsh `_orbit_load` now evals stdout only: stderr was
  evaluated with the exports. The known-keys set is the module's `KNOWN_KEYS` (the tests/operator-docs.test.mjs pin follows).
- Minted T-MVQXB6W2QU0J (program mint slot 1): `autonomy()` still reads yolo as off on any `validate` problem.

## Unit 7: t-mvqbs29nwsaf

- T-MVQBS29NWSAF: closed in the unit's PR, conditional on its final head's green `ci-ok`. ops/batch_claims.mjs
  `readBatchRuns`: only ENOENT on the runs root is no runs; any other listing failure (a file in its place, EACCES)
  is named in `errors` under the resolved root path as `runs root unreadable: <cause>`. REFRESH, BACKLOG's guard,
  `recordOutsideDispatch` and memory swap already refuse on it; `launch.lock`'s exclusion and program start's own
  direct read (chain/program-claims.mjs, comment only) are unchanged. docs/OPS-MENU.md says so.
- Tests: tests/ops-backlog.test.mjs 'T-MVQBS29NWSAF: batch claims report runs-root read failures',
  tests/backlog-refresh.test.mjs 'T-MVQBS29NWSAF: REFRESH refuses unreadable batch roots'.

## Unit 8: bf-mvlhwqvf83i6

- BF-MVLHWQVF83I6: closed in the unit's PR, conditional on its final head's green `ci-ok`. tests/run.test.mjs only:
  the CLI-version fixture is `cliVersionLaunch(t, provider, mode, { startup })`, and its fake CLI is POSIX sh that
  records its call (arguments ending in `\037`) as its first command, then holds `startup` seconds, then answers
  from a prepared output file; no Node start stands before the record. chain/launch-agent.sh's two-second probe is
  unchanged. Cause confirmed at 02aa32d4 (both providers' regression failed with ENOENT on version-calls).
- Tests: tests/run.test.mjs 'launcher: <provider> CLI version probe outlasted by a slow CLI start records its one
  call and omits the version'.

## For the next units

- Tooling change: units 1 to 6 change the engine (unit 6: config loading and the Ops shell layer), and unit 3 changes section 2 of the agent brief. Agents launched on
  the refreshed base read the new brief, but `orbit` runs the installed copy's engine until the operator's next
  `orbit update`. If a unit empties at refresh before then, the installed `run log` accepts `unit-start` with
  `tasks: []`; the brief's fallback then ends the unit as before (`unit-end`, `pr: null`) and a boundary skips it.
  Never log `unit-dropped` on that engine: it would keep the unit open, and the program would restart the lane there.
  Task ids, file formats and the briefs' other commands are unchanged.
- tests/program-pm-practice.test.mjs pins chain/run.mjs lines by regex and `orbit test affected` does not list it
  for chain/run.mjs: run it by hand after any chain/run.mjs change.
- A test that stands a live pid in for a boundary session must start that process after the lease's `since`:
  since unit 4, a pid whose process started over 2 s before the lease reads dead.
- Unit 7 changes ops/batch_claims.mjs, which BACKLOG and REFRESH read: an installed copy before the operator's
  `orbit update` still reads an unlistable runs root as empty.
- Unit 8 changes a test fixture only: nothing waits on `orbit update`.
- Left: none; unit 8 was the plan's last. Dropped: none.
- Found: tests/program-pm-practice.test.mjs pins chain/run.mjs and chain/start.mjs code by regex, but the coverage maps name it only for docs/research/program-pm-practice.md, so `orbit test affected` skips it when either file changes (PR #809's first CI run failed on it).
- Found: chain/briefs/AGENT.md section 2 step 3 keeps a fallback for an installed engine that predates `unit-dropped` (an accepted empty `unit-start` ends the unit the old way); once every machine's installed copy has T-MVMHTTQI4RG8's engine, that sentence and its pin in tests/batch-briefs.test.mjs can go.
- Found: a backlog check command can name a test file that does not exist and still pass: `node --test` (Node 26) skips a missing path when another argument matches and exits 0, so T-MVKWCNE3KLOQ AC2's tests/usage-limit.test.mjs (never in git history) ran nothing, and backlog lint does not flag it.
- Found: A re-run of the test workflow (`gh run rerun`) keeps the run's original pull_request event payload, so after correcting a PR body's design-map record the scope job still lints the old body; the brief and docs/DESIGN-MAP.md do not say so (PR #811 needed a close and reopen to republish the same head).
- Found: in a worktree-isolated Claude session the plugin's isolation guard refuses chain/briefs/BACKLOG-UNIT.md step 2's literal `node "$ORBIT_HOME/ops/task_brief.mjs" <id> --design-map "$PWD"` and `node --test $(orbit test affected)` (a computed operand to node), so the agent must type the paths out; neither brief says so (unit 4 lost two turns to it).
- Found: BF-MVNDHDIGBEV5 asked for a plan-time rule that a unit adding a config key says so in its pull request's first paragraph; not minted, since the runtime now reads past an unknown top-level key with an update warning, so whether the rule is still worth having is the operator's call.
- Found: ops/agent_holds.mjs `liveChains` lists `<main>/.orbit/chain` through `listDir` (line 222), which catches every readdirSync failure as no runs, and skips an unreadable run log: the pattern T-MVQBS29NWSAF removed from batch_claims.mjs, though there it only loses the nesting of unit agents under their supervisor in the agents view (holds are unaffected).
- Found: tests/backlog-refresh.test.mjs `project(t)` keeps the caller's CHAIN_RUN_ID, CHAIN_UNIT and CHAIN_SESSION_ID (withoutOrbitEnv strips only ORBIT_*), so inside a batch agent a fixture `backlog done` looks the agent's run up under the fixture's CHAIN_RUNS_DIR (unit 7's parent-commit `--pick` case failed on `lstat <fixture runs>/2026-10-27-1-chain-fixes-0-1`); tests/helpers/backlog-fixture.mjs:19 already strips CHAIN_* for this reason.
- Found: tests/aristotle-speech.test.mjs:43 fakes the backlog CLI as a `#!/usr/bin/env node` script that must start and print within ops/aristotle_listening.mjs:14's 2 s deadline, or `taskTitles` returns {} and the 'Make tea' assertion fails: the assumption BF-MVLHWQVF83I6 removed from the CLI-version fixture (a sh fake would hold).
- Found: in a worktree-isolated Claude session the plugin's isolation guard refuses `shellcheck -s sh <file>` (it reads the `sh` operand as a shell that might run git); `shellcheck -S warning <file>` reads the dialect from the shebang and passes, so drop `-s sh`.
