---
id: BF-MVHDYJN6V8F4
title: "tests/ops-ui.test.mjs: ops re-sources agents.zsh each loop, undoing zshFixture's stubs, so the real claude agents --json runs in tests"
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A zshFixture test that calls ops (the result-line test's fresh ops, the shared-style picker test) runs none of the stubbed helpers' real bodies: with a fake claude on PATH that logs its argv, no `claude agents --json` call is logged during ops. The test fails on the code before the fix."
    check:
      command: node --test tests/ops-ui.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-2-affected-loop-0-1, unit: 6, model: "claude-opus-5-5[1m]", pr: 539, cost_usd: 2.17, cycle_minutes: 18, ci_attempts: 1, first_pass: true }
---

Found by BF-MVHBIAXJUL0X (2026-10-21). A process listing taken at the teardown of `result line: after an
action the reopened header carries its line; a fresh ops has none (delayed action)` showed a real
`claude agents --json` (ops/agents.zsh `_bg_sessions`) and `ops/agent_holds.mjs <fixture>/main` running under the
fixture's zsh. zshFixture's `run` stubs `_agent_roots`, `_bg_sessions`, `_agent_jobs`, `_wt_signal` and
`_ops_merged_refresh` after it sources ops/agents.zsh. But `ops` (ops/ops_menu.zsh) runs
`source "$OPS_DIR/agents.zsh"` at the top of every loop, to pick up edits without a new shell, and that
redefines every stub. So on a machine with Claude Code installed, the tests call the operator's real `claude`
CLI and scan for agent holds. On CI there is no `claude`, so the call fails quietly. The fixture's isolation
is weaker than it reads.

**Fix shape (the implementer chooses).** Put a fake `claude` on the fixture's PATH, as it already does for fzf
and gh. Or have the stubs survive a re-source, for example with a fixture hook that ops/agents.zsh runs after it
loads (an env-named file to source). Or let `ops` skip the re-source under a test variable. Prefer the fake
binary: it changes no product code.

## Tests that prove it

- A zshFixture test that runs `ops` with a logging fake `claude` on PATH asserts no `agents --json` call.
- A failure mode: with the fake `claude` exiting non-zero, `ops` still opens its menu (the fake fzf records it).

## Agent decisions

- Agent decision (2026-10-21, yolo): a fixture hook, not an ops skip. ops/agents.zsh sources `$OPS_TEST_STUBS` as its last step, and zshFixture writes its five stubs there instead of defining them after the source. The fake logging `claude` now on the fixture's PATH is only the detector: plan p10-affected-loop's unit 6 overrides this task's "prefer the fake binary". Why: ops's loop re-sources agents.zsh, and so do the menu's builders, fzf previews and bindings, in fresh shells that inherit the environment, so only a hook in agents.zsh itself keeps the stubs on every path. With the variable unset, the hook does nothing. Alternatives: a test variable under which ops/ops_menu.zsh skips its re-source (rejected: covers only ops's loop, not the builders' and bindings' own `source agents.zsh`); the fake `claude` alone (rejected: the plan rules it out as the fix, and `_agent_roots` and `_agent_jobs` would still run their real bodies).
- Agent decision (2026-10-21, yolo): a dedicated deterministic test (`zshFixture stubs: ...`) beside the new assertions in the two named tests. Why: `_bg_sessions` runs only in `_wt_probe`'s background probes, so the named tests catch the bug only when a builder wins the race (the result-line test failed one of four runs before the fix); calling `_bg_sessions` in the shell `ops` returned to catches the re-source every time. Alternatives: rely on the named tests alone (rejected: nondeterministic); make the fake fzf wait for the builders (rejected: ties the test to the builders' timing).
