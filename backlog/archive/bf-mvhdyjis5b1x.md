---
id: BF-MVHDYJIS5B1X
title: "tests/ops-ui.test.mjs: zsh runs a zshFixture test spawns itself, outside fx.run, are not ended at teardown"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A zsh that a zshFixture test spawns with the fixture's env but outside fx.run (the R1 no-terminal test's python setsid run, the stranded-count test's own spawnSync) has its process group ended at the fixture's teardown before the folder is removed: a test that starts such a run with a writer left in the fixture folder passes, and it fails on the code before the fix."
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-2-affected-loop-0-1, unit: 5, model: "claude-opus-5-5[1m]", pr: 538, cost_usd: 2.13, cycle_minutes: 17, ci_attempts: 1, first_pass: true }
---

Found by BF-MVHBIAXJUL0X (2026-10-21). That task made zshFixture's `run` start each zsh in its own session
(`detached: true`) and made the teardown SIGKILL each run's process group before `rmSync`. A background job
can outlive its zsh, reparented to init, and keep writing into the fixture folder, which raced the removal
(ENOTEMPTY on macOS). Two zshFixture tests in tests/ops-ui.test.mjs spawn zsh themselves with `fx.env` and so
bypass that tracking:

- `R1: with no terminal to read, _ops_run skips the tty silently ...` runs zsh under `python3 -c 'os.setsid() ...'`.
  It is already a group leader, but the fixture never learns its pid.
- The stranded-count test (`_ops_cache_put $c __stranded__ ...`, TMPDIR set to `fx.base`) uses a plain `spawnSync('zsh', ...)`.

Neither leaves a writer behind today, as far as the CI history shows. The same race reopens if either one
starts a background job.

**Fix shape (the implementer chooses).** Expose a way to register a pid with the fixture (for example
`fx.track(pid)`, which `run` already does internally), use it at both sites, and add `detached: true` to the
plain one. Or route both through `fx.run` with an option.

## Tests that prove it

- A zshFixture test that spawns its own zsh, outside `run`, and leaves a writer running into the fixture
  folder at teardown passes.
- A failure mode: registering a pid whose group is already gone does not fail the teardown.

## Agent decisions

- Agent decision (2026-10-21, yolo): the stranded-count test runs on landingFixture, not zshFixture, so `fx.track` and the group-ending teardown go on both fixtures through one shared `groupTeardown(t, base)`, and the regression tests run once per fixture. Why: the task names that test as a site to fix, and landingFixture's teardown had no group tracking at all, so tracking on zshFixture alone would leave it bare. Alternatives: move the stranded-count test onto zshFixture (rejected: it needs landingFixture's origin and branches); fix only the R1 site (rejected: drops a site the task names).
- Agent decision (2026-10-21, yolo): `fx.track(pid)` rather than an `fx.run` option. Why: the R1 run must call setsid itself (python's `os.setsid()` fails under `detached: true`, which already makes the child a session leader), so it cannot share run's spawn; track is what run already does inside. Alternatives: an `fx.run({ argv })` option (rejected: spawn shapes differ per site); `detached: true` on the R1 spawn (rejected: setsid would raise EPERM).
