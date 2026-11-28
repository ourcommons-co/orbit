---
id: BF-MVSY10WTO40E
title: Cut file-event volume from worktree installs and clean-ups, and ship machine hygiene through orbit update
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 8
depends_on: []
blocked_reason: null
created: 2026-10-29
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit wt footprint [<worktree>...]` (ops/worktree_footprint.mjs through the zsh `wt` function) prints, per worktree and in total, the number of files under its node_modules, with `--json`; a test runs it over a fixture worktree holding a known file count and asserts the number and exit code, and this task's Measurements section records the baseline the implementer measured with it."
    check:
      command: "node --test tests/worktree-footprint.test.mjs && grep -Eq 'baseline install files: [0-9]' backlog/bf-mvsy10wto40e.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`wt clean` no longer detaches a bare `nohup rm -rf \"$trash\"`: a sweeper (`_wt_sweep_trash`) deletes the trashed worktrees one at a time under `nice -n 19`, under `taskpolicy -b` on macOS (`ionice -c3` on Linux when present), and appends a line per worktree to ~/.cache/wt-trash/sweep.log; the real `orbit wt clean` test asserts the sweep log, an emptied trash and the recorded `nice`/`taskpolicy` invocation through PATH shims."
    check:
      command: "! grep -q 'nohup rm -rf \"\\$trash\"' ops/agents.zsh && grep -q '_wt_sweep_trash' ops/agents.zsh && node --test --test-name-pattern='orbit wt clean' tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "Reuse is pinned, not added: a test dispatches the same task twice headless and asserts the second run continues the first worktree (no second `git worktree add`, no second install), and the `orbit wt clean` test gains a worktree locked by a live Orbit session that clean keeps with its reason, beside the unmerged and dirty ones it already keeps."
    check:
      command: "grep -q 'continues its existing worktree' tests/dispatch-headless.test.mjs && node --test tests/dispatch-headless.test.mjs && grep -q 'locked worktree' tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: [behaviour-test, docs-updated]
    text: "Every `commands.newWorktree` run (`_orbit_new_worktree`: wt, dispatch, mint, brainstorm) receives ORBIT_WORKTREE_INSTALL=lean and ORBIT_WORKTREE_PURPOSE=<wt|dispatch|mint|brainstorm> in its environment; a test's fixture new-worktree.sh records its environment and the test asserts both values for a `wt` cut and a headless dispatch; docs/CONFIG.md's commands.newWorktree row documents the contract and that Orbit never symlinks node_modules."
    check:
      command: "grep -q 'ORBIT_WORKTREE_INSTALL' ops/agents.zsh && grep -q 'ORBIT_WORKTREE_INSTALL' docs/CONFIG.md && grep -q 'ORBIT_WORKTREE_PURPOSE' tests/ops-worktrees.test.mjs && node --test --test-name-pattern='newWorktree contract' tests/ops-worktrees.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: behaviour-test
    text: "lib/hygiene.mjs exports hygieneStep, run by adoptAll (so by `orbit adopt`, `orbit adopt --all`, `orbit update` and install.sh) for each registered project: on macOS `tmutil addexclusion` and a `.metadata_never_index` file for the project's paths.worktrees folder, its <main>/.claude/worktrees and ~/.cache/wt-trash; on every platform `maintenance.auto false` and `gc.auto 0` in the main checkout's git config; then the manual checklist. Each action is one report line (ok, set, would under --check, FAIL), a second run reports every line ok, `--no-hygiene` skips the step with one line saying so, and the checklist leaves the exit code 0. Tests run hygieneStep with an injected runner and temporary HOME on darwin and linux."
    check:
      command: "node --test tests/machine-hygiene.test.mjs && grep -q 'no-hygiene' bin/orbit && grep -q 'no-hygiene' install.sh"
      expected_exit: 0
  - id: AC6
    done: true
    covers: behaviour-test
    text: "`orbit load check` gains the advisory warning `fseventsd-wedged` when a `ps` sample shows fseventsd at or above 50% CPU or 1 GiB resident; its detail names the thresholds, the readings, that killall and launchctl kickstart fail under System Integrity Protection, and that a reboot is the remedy. Like git-maintenance it raises the level to warn and never refuses; a test injects ps output above and below the thresholds and asserts the JSON and text."
    check:
      command: "grep -q 'fseventsd-wedged' ops/load.mjs && node --test --test-name-pattern='fseventsd' tests/ops-load.test.mjs"
      expected_exit: 0
  - id: AC7
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's WORKTREES section explains the symptom (fseventsd pinned at high CPU and memory for days, load check refusing every lane), the cause (full installs in each new worktree and background removal of their node_modules, each event consumed by fseventsd, Spotlight and Time Machine) and the remedy (the throttled sweep, worktree reuse, the newWorktree hint, the hygiene step and its manual checklist); its LOAD section documents `fseventsd-wedged`; the 'How it loads and updates' section says `orbit update` runs the hygiene step and how `--no-hygiene` skips it."
    check:
      command: "grep -q 'fseventsd-wedged' docs/OPS-MENU.md && grep -q 'no-hygiene' docs/OPS-MENU.md && grep -q '_wt_sweep_trash' docs/OPS-MENU.md"
      expected_exit: 0
  - id: AC8
    done: true
    covers: docs-updated
    text: "CHANGELOG.md exists at the repository root (Keep a Changelog layout) with this change as its first entry, one line saying the next `orbit update` applies the machine hygiene step and how to skip it; AGENTS.md's 'Making a change' says an adopter-visible change adds a CHANGELOG.md line."
    check:
      command: "grep -q 'hygiene' CHANGELOG.md && grep -q 'CHANGELOG.md' AGENTS.md"
      expected_exit: 0
  - id: AC9
    covers: suite-green
    text: The whole suite passes (the PR head's ci-ok run is the evidence, named in the PR body).
    check:
      command: npm test
      expected_exit: 0
---

**What is wrong.** On 2026-10-29 an operator's 16 GB, 8-core laptop running an adopted project through Orbit had
macOS fseventsd (pid 95) at 100 to 166% CPU with 2.9 to 3.2 GB resident for 19 days, since its last reboot.
`orbit load check` refused every lane (memory pressure warn, 0 idle cores). `watchman watch-list` was empty, so
watchman was not the cause. `sudo killall fseventsd` and `sudo launchctl kickstart -k system/com.apple.fseventsd`
both fail under System Integrity Protection ("150: Operation not permitted"); only a reboot clears it.

**Why.** The event sources are Orbit's worktree model. Every dispatch or new worktree runs the project's full
package install (hundreds of thousands of file creates per worktree; that project's main checkout tree already holds
about 3.3M files), and `wt clean` frees each removed worktree's node_modules with a detached, unthrottled
`nohup rm -rf` (ops/agents.zsh, the last line of `_wt_clean`; `rm` sat at 30 to 40% CPU during the spike). Spotlight
(mds) and Time Machine on that laptop still index the worktree folders, so every event is consumed several times.
The project's rule stands: never symlink node_modules into a worktree; its package manager's content-addressable
store is already shared.

**What done looks like.** The win is measured before and after (AC1); Orbit's own paths make fewer and gentler
events (AC2 to AC4); `orbit update` applies the machine hygiene a laptop needs and prints the checklist for what it
cannot do (AC5); `orbit load check` names a wedged fseventsd and its remedy (AC6); the docs and a changelog say so
(AC7, AC8). Additive only. Nothing in this task changes an adopted project's files: the project-side
new-worktree script change and its own gotcha note are tracked in that project.

## Operator decisions (2026-10-29)

- Operator decision (2026-10-29): the changelog entry goes in a new CHANGELOG.md at the repository root (Keep a
  Changelog layout), with a sentence in AGENTS.md that adopter-visible changes add a line. Alternatives: a dated
  note in docs/OPS-MENU.md; no changelog, the update step's own report lines as the notice.
- Operator decision (2026-10-29): the newWorktree contract is environment variables on every run
  (ORBIT_WORKTREE_INSTALL=lean, ORBIT_WORKTREE_PURPOSE), documented in docs/CONFIG.md, no new config key.
  Alternatives: a config key forwarded as a flag; the hint on headless dispatch only.
- Operator decision (2026-10-29): item 2(b) pins the existing reuse with tests only; no program-aware keep rule.
  Dispatch already continues an existing worktree (`_task_cut_mark`, `_task_existing`, `wt`'s `_wt_find`), and
  `wt clean` keeps anything unmerged, dirty, locked or held and runs for programs only at a run's end
  (chain/briefs/SUPERVISOR.md section 3; docs/PROGRAM.md "the playbook never removes a worktree").
- Operator decision (2026-10-29): the full suite's evidence is the PR head's ci-ok run, as AGENTS.md says;
  `orbit test affected` runs locally; a side-priority local full run (`orbit load run --priority side -- npm test`)
  is allowed when `orbit load check` permits, never required.

## Agent decisions (minting, 2026-10-29)

- Measurement is a command, `orbit wt footprint`, not a one-off script: it stays usable for the after-measurement
  and for any later regression. Alternatives: a test fixture only (proves nothing about a real worktree); a
  shell one-liner in the docs (not checkable).
- The sweep keeps the existing rename-into-~/.cache/wt-trash (already atomic and off the worktrees folders) and
  changes only how the bytes go: still detached, but `nice -n 19`, `taskpolicy -b` on macOS (`ionice -c3` on Linux
  when present), one trashed worktree at a time, logged. Alternatives: deleting synchronously in the foreground
  (blocks the Ops tab for minutes); chunked `find -delete` with sleeps (more moving parts for the same effect as
  background I/O policy); leaving the trash to a scheduled job (new state to recover).
- fseventsd thresholds: 50% CPU or 1 GiB resident from one `ps -axo pid=,pcpu=,rss=,comm=` sample (the observed
  wedge sat at 100 to 166% and 2.9 GB; a healthy fseventsd idles near 0% and tens of MB). The warning is advisory,
  shaped like `gitMaintenanceWarning` (ops/load.mjs), and covers fseventsd only. Alternatives: also warning on
  mds_stores (its remedy differs: exclusions, not a reboot); a sustained-sample threshold (needs history the check
  does not keep).
- The hygiene step runs per registered project inside `adoptAll` (lib/adopt.mjs), so one code path serves adopt,
  update and install.sh; `--check` previews each action as `would`; on non-macOS the tmutil and
  `.metadata_never_index` actions report ok with "not macOS". The skip is the flag `--no-hygiene`, parsed by
  bin/orbit's `lifecycle()` and install.sh. Alternatives: a separate `orbit hygiene` command the operator must
  remember (the point is that update applies it); an environment variable only (invisible in a transcript).
- The checklist (Spotlight Privacy pane exclusions for the same folders; reboot if fseventsd is already wedged) is
  printed by the step with a status that leaves the exit code 0: Orbit cannot verify Spotlight privacy exclusions
  (they live in the volume's root-owned configuration), so a permanent `manual` line would make every
  `orbit update` exit 3. Alternatives: `manual` once with a stamp file (more state); omitting the checklist.
- `.metadata_never_index` is best effort and the step says so: recent macOS versions honour it only at volume
  roots, which is why the checklist repeats the Spotlight exclusion. The Time Machine exclusion (`tmutil
  addexclusion`, sticky, per path) is the reliable half.

## Agent decisions (implementation, 2026-10-29)

- Agent decision (2026-10-29, yolo): headless dispatch runs `npm ci` only when npm's install record (`node_modules/.package-lock.json`) is missing or older than `package-lock.json`. Why: AC3's "no second install" and `npm ci` deletes and rewrites node_modules, the very event volume this task cuts. Alternatives: `npm ci` on every dispatch (rejected: a full reinstall each time a task is continued); skip whenever a worktree is continued (rejected: misses a lockfile that moved since the install).
- Agent decision (2026-10-29, yolo): `ORBIT_WORKTREE_PURPOSE` also takes `resume` (NOT LANDED/WORKTREES resume) and `program` (program planning), the two other `_orbit_new_worktree` callers; a script treats an unknown value as `wt`. Why: every run gets the variables (AC4) and the value says who cut it. Alternatives: map them onto `dispatch` and `wt` (rejected: hides who cut it); no variables for those callers (rejected: AC4 says every run).
- Agent decision (2026-10-29, yolo): `_orbit_new_worktree` takes the purpose as its first argument, and mint and brainstorm pass theirs through `_orbit_worktree_env` to the commands that cut their own worktrees. Why: neither calls `_orbit_new_worktree`; a project mint command that calls its new-worktree script inherits the hint. Alternatives: an exported shell variable set by each caller (rejected: leaks into later commands and tabs); a config key (rejected: the operator chose environment variables and no new config key).
- Agent decision (2026-10-29, yolo): on macOS the hygiene step makes a missing folder before excluding it, and writes `.metadata_never_index` only where git would not see it (`git check-ignore`). Why: the first dispatch's install should land in an excluded folder, and the step must never leave a file in a project's checkout. Alternatives: skip missing folders (rejected: the first worktrees land unexcluded); always write the marker (rejected: an untracked file in a project whose .gitignore misses .claude/worktrees).
- Agent decision (2026-10-29, yolo): the checklist is one `note` line, macOS only, and `report()` treats any status other than FAIL, manual and would as advice. Why: exit 0 every run without new state. Alternatives: `ok` (rejected: reads as done); `warn` (rejected: reads as a problem on every update).
- Agent decision (2026-10-29, yolo): the 'locked worktree' in the real `orbit wt clean` test is locked by an Orbit launch reservation (`orbit:launch=<now>`), kept as `locked (launching)`. Why: it is the Orbit session lock the real command keeps without the live-agent probes, which a child-process test cannot stub. Alternatives: a foreign lock (rejected: not an Orbit session); `orbit:session=<id>@<pid>` (rejected: wt clean releases it and keeps the worktree only through the live-agent probes).

## Where the work goes

- ops/agents.zsh: `_wt_clean` (its last line, the detached rm) and a new `_wt_sweep_trash`; `_orbit_new_worktree`
  exports the two variables, with the purpose passed by its callers (`wt`, `_bg_wt` for dispatch, `_wt_mint`,
  `_wt_brainstorm`); `wt footprint` routes to ops/worktree_footprint.mjs.
- lib/hygiene.mjs (new), wired into `adoptAll` in lib/adopt.mjs; the `--no-hygiene` flag in bin/orbit
  `lifecycle()` and install.sh; `report()` unchanged.
- ops/load.mjs: `fseventsdWarning`, applied beside `gitMaintenanceWarning` in `main()`; lib/operator-help.mjs's
  load text names it.
- docs/OPS-MENU.md (WORKTREES, LOAD, How it loads and updates), docs/CONFIG.md (commands.newWorktree row),
  CHANGELOG.md (new), AGENTS.md (one sentence).

## Measurements

Fill in before opening the PR, measured with `orbit wt footprint` on the laptop above, by absolute path (never cd
into or run git against another session's worktree):

- baseline install files: 199021 (one fresh worktree's node_modules after the project's full install)
- baseline clean files: 211860 (removed by one `wt clean` of that worktree)
- after: the same two counts once the project's new-worktree script honours ORBIT_WORKTREE_INSTALL=lean (if that
  project-side change has not landed yet, record the baseline and say so; the Orbit-side win is the throttled sweep
  and the hygiene exclusions, which change who consumes the events, not their count)

Measured 2026-10-29 with this branch's `node ops/worktree_footprint.mjs --json <path>...` (what `orbit wt footprint`
runs), under `nice -n 19`, by absolute path on two dispatch worktrees of the adopted project on the laptop above
(each cut by its newWorktree command with the full install): 199021 and 199019 files under node_modules, 211860 and
211836 files in all. After: not measured yet. The project's new-worktree script does not honour
ORBIT_WORKTREE_INSTALL=lean yet (that change is tracked in the project), so the counts stand at the baseline; the
Orbit-side change moves who consumes the events (the gentle sweep, the Time Machine and Spotlight exclusions), not
their count. Orbit's own headless dispatch no longer runs a second `npm ci` over a current install.

## Tests that prove it

- tests/worktree-footprint.test.mjs (new): `orbit wt footprint` over a fixture worktree with a node_modules of a
  known file count, text and `--json`, and a missing path reported with exit 1 (ops-fixture.mjs, `withoutOrbitEnv`).
- tests/ops-worktrees.test.mjs: the real `orbit wt clean` case (line 695) gains the sweep assertions: PATH shims for
  `nice` and `taskpolicy` that record their arguments and exec the rest, a wait for ~/.cache/wt-trash to empty, the
  sweep log's line, and a locked worktree kept with its reason; a new 'newWorktree contract' case whose fixture
  new-worktree.sh dumps its environment and asserts ORBIT_WORKTREE_INSTALL=lean and ORBIT_WORKTREE_PURPOSE=wt.
- tests/dispatch-headless.test.mjs: 'continues its existing worktree': the same task dispatched twice ends in one
  worktree, with the fixture new-worktree.sh counting its invocations and asserting ORBIT_WORKTREE_PURPOSE=dispatch.
- tests/machine-hygiene.test.mjs (new): hygieneStep with an injected runner recording tmutil and git calls, a
  temporary HOME and a fixture project; darwin: set then ok, `--check` would, `--no-hygiene` one skip line, the
  checklist text verbatim and exit code 0 from `report()`; linux: tmutil and `.metadata_never_index` ok "not macOS",
  git config still set; a failing tmutil is a FAIL line that names the folder, never a thrown error.
- tests/adopt.test.mjs: the fresh-repository adoption case's second run still changes nothing with the step in
  place; `update --check` lists the hygiene actions as would.
- tests/ops-load.test.mjs: 'fseventsd' cases with injected ps output above and below the thresholds, JSON and text,
  and the warning absent on a reading without fseventsd (Linux).
- tests/operator-docs.test.mjs or the existing docs pins: the new help text and docs lines.

## Evidence to report in the PR

The PR number, the baseline and post-change counts from Measurements, the exact manual checklist the update step
prints, the ci-ok run id, head SHA and result, and each decision above carried into the PR body.

Related, not a dependency: BF-MVRNPP1RHPUT (a macOS failure of `_wt_clean --preview` in the brainstorm clean-up
test) touches the same function; land whichever is ready first and rebase the other.
