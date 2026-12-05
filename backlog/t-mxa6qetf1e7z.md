---
id: T-MXA6QETF1E7Z
title: Stop seedling split children leaking temporary folders
type: BF
status: TODO
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-12-05
origin: { by: agent, via: drain, drain: en-mx9zg5f7a8du }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A split child whose launch refuses (an unknown MCP server, a replaced policy) or whose tab never opens leaves no `orbit-seedling-*` folder, and its tab removes the folder straight after the agent exits, before the `exited` host step, with `command rm`. The test 'split child refused launch leaves no temporary folder' in tests/seedling-split-launch.test.mjs fails on the code before the fix and passes after it."
    check:
      command: "grep -q 'split child refused launch leaves no temporary folder' tests/seedling-split-launch.test.mjs && node --test tests/seedling-split-launch.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/seedling_split_launch.mjs }
    - { kind: path, ref: ops/agents.zsh }
  outputs:
    - { kind: path, ref: ops/seedling_split_launch.mjs, ac: [AC1] }
    - { kind: path, ref: tests/seedling-split-launch.test.mjs, ac: [AC1] }
  effects:
    writes: [ops/seedling_split_launch.mjs, ops/agents.zsh, tests/seedling-split-launch.test.mjs]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Found while fixing BF-MW3DJISP8OAW (the same defects in the ordinary seedling launch), from reading the code; not run.

`childCommand` in ops/seedling_split_launch.mjs (about lines 317-341) has the three defects BF-MW3DJISP8OAW fixed in
`brainstorm.mjs command`:

- `seedlingTmp()` (about line 328) runs before `checkCodexSeedling` (about line 336), and a throw there reaches the
  catch in `prepareChild` (about line 305), which marks the attempt failed but does not remove the folder.
- The tab command removes it with a bare `rm -rf` after the `exited` host step (about line 339), so a Ctrl-C during
  that step, or an `rm` alias or function in the operator's interactive zsh, keeps it.
- `_wt_seedling_split_launch` (ops/agents.zsh) records `open-failed` when `_agent_tab` fails, and nothing removes the
  child's folder then either.

Fix it the way BF-MW3DJISP8OAW did: remove the folder in the refusal path (`removeSeedlingTmp` in ops/brainstorm.mjs),
put `command rm -rf --` straight after `_seedling_agent_status=$?`, and on `open-failed` remove the folder (the
`open-failed` host verb can do it from the ledger, or the launcher can pass a folder it made, as `_bs_tmp` and
`command --tmp` do). Tests: the split-launch fixture with its own `TMPDIR`, a refusing Codex stand-in and an
`_agent_tab` that fails.
