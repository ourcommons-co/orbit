---
id: BF-MWYU6EFOKCKR
title: Deliver chain.launch child caps to a background Claude session the daemon hosts
type: BF
status: TODO
owner: operator
stream: needs_operator
kind: bugfix
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    text: "A live observation on the checked Claude build is recorded in docs/research/model-routing-probes.md under 'child caps in a daemon-hosted session': for one `claude --bg` session hosted in a process the daemon started before the launch, whether `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` and `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` from the launching shell are in force, and whether a `--settings` environment block puts them in force. The job id and the process start time are named."
    check:
      command: "grep -q 'child caps in a daemon-hosted session' docs/research/model-routing-probes.md"
      expected_exit: 0
  - id: AC2
    covers: regression-test
    text: "If the observation shows the caps are not in force: a background Claude launch through `_agent_launch` carries its `chain.launch` child caps by a route the observation showed to work, and the test 'a background launch carries its child caps without the launching environment' in tests/launch-caps.test.mjs proves the launch's arguments. If the observation shows they are in force, the task records that and this criterion is closed as not needed, with the evidence."
    check:
      command: "grep -rq 'a background launch carries its child caps without the launching environment' tests/"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes; the final pull request's ci-ok run is the evidence."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: lib/launch-caps.mjs }
    - { kind: path, ref: ops/agents.zsh }
    - { kind: doc, ref: docs/CONFIG.md }
  outputs:
    - { kind: doc, ref: docs/research/model-routing-probes.md, ac: [AC1] }
    - { kind: interface, ref: "childCaps in lib/launch-caps.mjs and its use in _agent_launch for a --bg launch", ac: [AC2] }
  effects:
    writes: [lib/launch-caps.mjs, ops/agents.zsh, docs/research/model-routing-probes.md, docs/CONFIG.md, tests/launch-caps.test.mjs]
    changes: [cli-surface]
  capabilities:
    required: [node-tests, shell-zsh]
    tier_hint: standard
  consequence: low
  complexity: ordinary
route: { class: ops, detail: "access: Claude Code 2.1.326 refused the live --bg child-cap probe: Workspace not trusted; requires an interactive terminal trust acceptance. No background job was created. AC1 remains unobserved and AC2 must not be implemented from the process-environment inference." }
---

## What looks wrong

`_agent_launch` applies `chain.launch` child caps to every Claude launch as two environment variables
(lib/launch-caps.mjs, `claude-env`: `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`, `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`). A
background launch (`claude --bg`) can be hosted by Claude Code's daemon in a process it started earlier, which has the
launch's flags and not its environment (BF-MWYTZENQ2U5I has the evidence for the Router's variable). The caps would be
lost the same way, silently: nothing refuses, the session just runs with Claude Code's own limits.

## Evidence so far (2026-11-27)

- Two task sessions started in terminal tabs (pids 2861 and 1488) have `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1` in
  their environment.
- The process hosting background job `e012219f` (pid 19354, started by the daemon at 13:54:11, six hours before the
  job's launch at 19:49:08) has neither variable in the environment `ps` reports.

This is an inference, not an observation of the caps: `ps` shows the environment a process started with, and Claude
Code could apply a launch's variables inside the process. For the Router's variable that was ruled out by the guard's
refusal. For the caps nobody has looked. AC1 is that look, and it comes first: do not build AC2 on the inference.

## Not in scope

Router parents for background sessions (EN-MWYU6DZ9IKXZ).

## Investigation — 2026-11-27

Unconfirmed root-cause hypothesis: `_agent_launch` exports the child caps, but a pre-existing Claude daemon
worker may not apply them to its new session. Native depth and concurrency refusals under shell-only caps
would refute that hypothesis; missing refusals with shell-only caps, followed by the expected refusals with
a settings environment block, would confirm both the defect and a candidate delivery route. The existing
tests in `tests/launch-child-caps.test.mjs` inspect the launcher environment and do not prove daemon enforcement.

The live control on Claude Code 2.1.326 exited 1 before launch: `Workspace not trusted`, requiring an
interactive trust acceptance. No job was created, no cap behaviour was observed, and the settings arm was
not run. See `docs/research/model-routing-probes.md`, “child caps in a daemon-hosted session”. The task is
routed to the operator's ops stream for that access step. No guard override, runtime change or speculative
regression test was made; AC1 and AC2 remain open. AC3 remains pending CI.

Agent decision (2026-11-27, yolo): retain the current launch adapter until the required native observation is available. Why: AC1 explicitly forbids implementing AC2 from process-environment inference. Alternatives: deliver caps through settings now (rejected: that route has not been observed to enforce either cap); mark AC1 complete from the documentation heading (rejected: a text-match check cannot establish runtime enforcement).
