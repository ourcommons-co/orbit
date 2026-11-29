---
id: BF-MW3DJJ51O5FS
title: "Fix the review findings on #1125, which merged with them open: the design map server a seedling reaches"
type: BF
status: WONTFIX
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: regression-test
    text: "A registered Codex `design-map` table's `env` or `cwd` does not reach a seedling's server: the launch refuses, or the inventory check compares them, and a test covers `NODE_OPTIONS` in `env`. The docs' claim that a registered entry does not reach the seedling is true. The launch's entry sets `enabled=true`, as ops/socrates.mjs's does. Two tests in tests/ops-brainstorm.test.mjs prove it: 'registered design-map env does not reach a seedling: the inventory check refuses NODE_OPTIONS in env and any cwd' and 'registered design-map env does not reach a seedling: the launch refuses a registration merged under -c, and its entry sets enabled=true'."
    check:
      command: "[ \"$(grep -c 'registered design-map env does not reach a seedling' tests/ops-brainstorm.test.mjs)\" -ge 2 ] && node --test --test-name-pattern='registered design-map env does not reach a seedling' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC2
    covers: regression-test
    text: "The reranker's key variable (the rerank backend's `keyEnv`, `TYPESAFE_API_KEY` by default) is named for the Codex server only when `designMap.rerank.jev` is on. A UI-scoped brief tells the agent to use the server's tools first, not the CLI search. The server is added, and the brief says its reranker and log are there, only when that is true; for a project's own `design-map` definition the launch says it ranks without the reranker. Tests named 'design-map reranker key only with jev on: ...' (two, in tests/ops-brainstorm.test.mjs) and 'design map brief claims only what the launch provides: ...' (two, in tests/brainstorm-brief.test.mjs) prove it."
    check:
      command: "[ \"$(grep -c 'design-map reranker key only with jev on' tests/ops-brainstorm.test.mjs)\" -ge 2 ] && [ \"$(grep -c 'design map brief claims only what the launch provides' tests/brainstorm-brief.test.mjs)\" -ge 2 ] && node --test tests/brainstorm-brief.test.mjs && node --test --test-name-pattern='design-map reranker key only with jev on' tests/ops-brainstorm.test.mjs"
      expected_exit: 0
      timeout_s: 600
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/brainstorm.mjs }
    - { kind: path, ref: ops/brainstorm_brief.mjs }
    - { kind: path, ref: lib/ui-design.mjs }
    - { kind: path, ref: ops/design_map_setup.mjs }
    - { kind: doc, ref: docs/research/seedling-sandbox.md }
  outputs:
    - { kind: path, ref: ops/brainstorm.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: tests/ops-brainstorm.test.mjs, ac: [AC1, AC2] }
    - { kind: path, ref: ops/brainstorm_brief.mjs, ac: [AC2] }
    - { kind: path, ref: tests/brainstorm-brief.test.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/OPS-MENU.md, ac: [AC1] }
  effects:
    writes: [ops/brainstorm.mjs, ops/brainstorm_brief.mjs, lib/ui-design.mjs, tests/ops-brainstorm.test.mjs, tests/brainstorm-brief.test.mjs, tests/ui-design-flow.test.mjs, docs/OPS-MENU.md, docs/research/seedling-sandbox.md, changelog.d/bf-mw3djj51o5fs.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
---

Work in a new branch from `origin/main` and a new pull request. The earlier instruction, to push to #1125's own
branch (`feat/en-mw2wv7lzxpg6-give-seedlings-the-design-map-as-a-host`) and open no other pull request, can no longer be followed: #1125 merged on 2026-11-05 (merge commit
7a8930ad) with these findings open, and its branch is gone from origin. Closing this task goes in the new pull request.

**Landing.** The operator reviews this task's pull request personally: the task says so below, and a general
merge approval does not waive it. The worker opens the pull request, gets its checks green, and then routes this
task to the operator (`route BF-MW3DJJ51O5FS ops --detail "access: the operator reviews this change to what a seedling can reach personally; pull request
#<n> is green"`) instead of queueing the merge.

## Review note (2026-11-27, checked at 086665a8)

#1138 fixed the setup side only (ops/design_map_setup.mjs names the key only when Jev is on). Each finding below was
checked against the code today:

- **env and cwd: still present.** `same()` in `brainstormServers` (ops/brainstorm.mjs line 642) compares only command
  and args, the launch's own entry (460-468) sets no `enabled=true`, and `reviewerServers` (about 683) has the same
  gap.
- **Key with Jev off: still present** (lines 196-212 use the rerank backend's `keyEnv` whether or not Jev is on). The
  variable is the backend's, `TYPESAFE_API_KEY` by default, not `OPENROUTER_API_KEY` as written below.
  tests/ops-brainstorm.test.mjs (about line 704) asserts the key is named with Jev off: that assertion changes.
- **UI-scoped brief: still present** (lib/ui-design.mjs, about lines 407 and 412).
- **Project's own definition: still present** (ops/brainstorm.mjs line 211; plugin/lib/config.mjs rejects its `env`).
- **No manifest, and the log claim: still present** (ops/brainstorm.mjs line 200; ops/brainstorm_brief.mjs lines 40
  and 123). tests/brainstorm-brief.test.mjs (about line 159) pins the unconditional claim: it changes.
- **Docs:** docs/OPS-MENU.md (about lines 2937-2939) still says a registered entry does not reach the seedling.
- **Smaller ones** stand as written; the function is now `runtimeManifestPath`.

Agent decision (2026-11-27, yolo): for a project's own `design-map` definition, the launch says it ranks without the reranker; config does not start accepting `env`. Why: accepting `env` changes plugin/lib/config.mjs, a config schema on the medium severity list, for a case the criterion already lets the launch simply report. Alternatives: accept `env` in the project's definition (rejected: a schema change inside a security fix); leave it silent (rejected: the criterion requires one or the other).

The checks count their named tests before running them by name: a name pattern that matches no test exits 0, and
tests/ops-brainstorm.test.mjs takes about four minutes whole. Model the tests on the registered-server cases already
in that file (the `fakeBin` fixture with an `mcpList` transport) and on the brief cases in
tests/brainstorm-brief.test.mjs. All checks fail today. Points: 5. Files this task creates:
changelog.d/bf-mw3djj51o5fs.md. `consequence: high` and `complexity: consequential` because it changes what reaches
a host process that holds a key, although no write is on a severity list.

Shared files with other open tasks, none a prerequisite: ops/brainstorm.mjs and tests/ops-brainstorm.test.mjs
(BF-MW3DJISP8OAW, BF-MWXCEF9Z925D, BF-MWRSQZB0K6SP, T-MW3FISJT0JGS, T-MW3FIT16GT1W), the brief and its test
(BF-MWEN652B2DJD, EN-MW1GTT08VOEV), lib/ui-design.mjs (BF-MW3DJJAYOZQ9). Whichever lands later merges
`origin/main` first.

Findings from the review of #1125 (EN-MW2WV7LZXPG6) at head b9fe5293, from reading the code only; no test or real launch was run. The first is the security one.

- **Unchecked env and cwd (ops/brainstorm.mjs, around 471).** Codex merges `-c` over a registered table, and the check compares only command and args. A registered `env={NODE_OPTIONS=...}` or `cwd` reaches a host-side process that holds OPENROUTER_API_KEY. The pull request observed the env merge on 0.166.0. Before it, that name was switched off in a seedling.
- **Key with Jev off.** `codexEnvVars` names the key unconditionally; ops/design_map_mcp.mjs never reads it with Jev off.
- **UI-scoped brief.** lib/ui-design.mjs's mapStep still says to run the CLI search, after the general rule says tools first. AC2's test renders only non-UI briefs.
- **Project definition.** A project's own `design-map` wins, plugin/lib/config.mjs rejects its `env`, so enabling Socrates drops seedlings to BM25 with no fix through config.
- **No manifest.** The server is added and the brief forbids the CLI although the server can then only rank by BM25. The brief's claim about the query log is also false when `designMap.log` is unset.
- **Smaller:** `seedlingServers` runs twice with its own lstat; `runtimeManifest` lacks setup's path normalisation; each tab keeps resident encoder processes with no idle shutdown. Fix what is cheap, and list the rest as found work.

Security change: it bears on what a seedling can read or write. The operator reviews this task's pull request personally, and it is not merged on a green check alone, under a drain's grant or otherwise (docs/research/seedling-sandbox.md).

The findings come from one review pass with no second verification. Each says how far it was tested; check a finding before fixing it, and say in the pull request if one does not hold.

Agent decision (2026-11-05, yolo): hold #1125, #1128 and #1129 and put each review's findings in tasks rather than in the chat or as pull request comments. Why: the operator asked for these reviews while waiting, the findings bear on what a seedling can reach, and a dispatched agent reads the task file. Alternatives: merge them on green and fix later (rejected: each widens what a seedling reaches, and the tasks reserve them for the operator's review); leave the findings in the session (rejected: they would be lost with it).
