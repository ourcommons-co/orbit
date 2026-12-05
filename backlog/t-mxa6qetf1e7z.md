---
id: T-MXA6QETF1E7Z
title: Stop seedling split children leaking temporary folders
type: BF
status: DONE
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
    done: true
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
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 1.395121, session: d1b8d208-a700-4fd8-9487-223a735d6a67, usage: { input: 38, cache_creation: 94545, cache_read: 1552747, output: 16403 }, context_pct: 10.8 }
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

## Cause

Hypothesis (stated before the fix): the folder leaks because `childCommand` made it (`seedlingTmp()`) before the
Codex preflight and nothing on the refusal or open-failed paths knew it existed, while the tab's `rm -rf` ran last,
bare, after the `exited` host step. Confirmed if a refused Codex child leaves an `orbit-seedling-*` folder under the
launch's `TMPDIR`; refuted if none is left.

Reproduction, on the parent commit 4fa5851: `node --test --test-name-pattern='split child refused launch'
tests/seedling-split-launch.test.mjs` failed with `a launch refused by policy leaves no temporary folder`, actual
`[ 'orbit-seedling-Wa5Po8' ]`. Run separately on the parent commit, the open-failed part (a failing `osascript`
stand-in) and the tab part (an `rm` function in the tab's zsh, and the order of the tab command) each failed too.

Localised: ops/seedling_split_launch.mjs `childCommand` made the folder (old line 328) before `checkCodexSeedling`
(old line 336); `claimChild`'s catch (old line 305) marked the attempt failed without removing it; the folder lived
only in that process, so `recordOpen` (`open-failed`) could not remove it; and the tab command appended
`; rm -rf -- <tmp>` after the `exited` host step (old line 339).

Fix: `claimChild` makes a Codex child's folder at the claim and records it as `attempt.tmp` in the ledger, removing it
if the claim cannot be saved; its catch removes it (`removeSeedlingTmp`) before marking the child failed; `recordOpen`
removes it on `open-failed`, only when it is a private `orbit-seedling-*` folder of this user's (`givenSeedlingTmp`);
and the tab command runs `command rm -rf -- <tmp>` straight after `_seedling_agent_status=$?`, before the `exited`
host step. The regression test 'split child refused launch leaves no temporary folder' covers a replaced policy, an
unknown MCP server, a failing tab opener and a tab with an `rm` function, and passes after the fix.

Agent decision (2026-12-05, yolo): remove the folder on `open-failed` from the ledger (`attempt.tmp`, made at the claim). Why: the claim already writes the attempt ahead of the tab, so the host verb has the folder with no change to the `claim` output protocol or the zsh loop. Alternatives: the launcher makes the folder and passes it, as `_bs_tmp` does (rejected: the shell learns the provider only from `claim`'s output, so it would make a folder for every child or change the claim protocol); remove nothing on open-failed since a tab may exist (rejected: the criterion asks for no folder, and a tab that did open only loses scratch space, which its own tail removes anyway).

Siblings (found work, not minted): an attempt left `unknown` by a host crash before its tab (TAB_CRASH=before) keeps
its Codex folder; `release` confirms no live session carries its launch id and could remove `attempt.tmp` then.
