---
id: T-MWUMTJY8F9ZV
title: Let a routed Claude launch load a resolvable, non-forking skill
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-24
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "With an active strict assignment the guard, run as the hook subprocess, stays silent on a Skill call whose name resolves to a readable, non-forking project, user or plugin skill file (a symlinked skill folder and a linked worktree's main-checkout fallback included), where it denied every Skill call before."
    check: { command: "node --test tests/router-skill-guard.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    text: "It denies, naming the skill and the reason: a skill that forks (including frontmatter Claude repairs before it parses, unless it is plain `key: value` lines that set nothing), an unreadable or unresolvable one, a name any of whose other files fails, an unqualified or shadowed plugin name, a skill that sets model, effort or hooks, one that runs shell commands on load, and one changed since the launch. Workflow and SendMessage, and every call under a revoked or missing assignment, stay denied; an Agent call still meets the existing Agent rules."
    check: { command: "node --test tests/router-skill-guard.test.mjs tests/router-delegation-guard.test.mjs tests/router-child-guard.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    text: "On the installed Claude build, a launch with the shipped adapter loads a project skill's text, loads the user's file where a user and a project skill share a name, loads a plugin skill, and refuses a forking skill with no child request reaching the provider."
    check: { command: "node --test tests/router-skill-native.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    text: "A drain's report.json lists each attempt's refused skill calls (skill, reason, count) and REPORT.md shows them under the attempt and in one section; a run whose event log cannot be read says so."
    check: { command: "node --test tests/drain-skill-refusals.test.mjs", expected_exit: 0 }
  - id: AC5
    done: true
    text: "docs/ROUTER.md says which skills load, how names resolve, and how model, effort, tools, hooks and load-time shell commands are each treated; docs/DRAIN.md names the report's refused skill calls."
    check: { command: "grep -q 'skill-forks' docs/ROUTER.md && grep -q 'refused_skills' docs/DRAIN.md", expected_exit: 0 }
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: lib/router/delegation-guard.mjs }
    - { kind: path, ref: lib/router/launch.mjs }
    - { kind: path, ref: ops/drain.mjs }
  outputs:
    - { kind: path, ref: lib/router/skill-resolution.mjs, ac: [AC1, AC2, AC3] }
    - { kind: interface, ref: "orbit drain report refused_skills", ac: [AC4] }
    - { kind: path, ref: docs/ROUTER.md, ac: [AC5] }
  effects:
    writes: [lib/router/skill-resolution.mjs, lib/router/skill-refusals.mjs, lib/router/delegation-guard.mjs, ops/drain.mjs, docs/ROUTER.md, docs/DRAIN.md, docs/PROVIDERS.md, docs/REVIEW.md, changelog.d/t-mwumtjy8f9zv.md, tests/router-skill-guard.test.mjs, tests/router-skill-native.test.mjs, tests/drain-skill-refusals.test.mjs, tests/router-delegation-guard.test.mjs, tests/router-child-guard.test.mjs, tests/fixtures/drain/agent-stub.mjs, tests/fixtures/review-coverage.json, tests/fixtures/review-coverage-extra/router-skills.json]
    changes: [plugin-hook, run-log]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: high
  complexity: consequential
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 9.589204, session: 4f528a53-0351-4a8a-9611-bbf6abbc07f7, usage: { input: 126, cache_creation: 533565, cache_read: 13569599, output: 130313 }, context_pct: 18.8 }
---

`guardDecision` in lib/router/delegation-guard.mjs denies every tool but Agent and Task, so a strict routed Claude launch
cannot load any skill ("Skill is not a qualified delegation route"). The operator reported six of seven routed adopter
lanes refused on 2026-11-23 and 2026-11-24, one skill twice; those runs are on another machine and were not read here.

Only a skill that forks (`context: fork`) starts an agent. Any other skill puts text in the turn the assignment already
covers, and an agent that text asks for is an Agent call, which the guard still decides.

Root-cause hypothesis: the deny is by tool name alone and never looks at the skill. Confirmed by reading the guard and by
the existing T32 case, which asserts it.

Out of scope: passthrough launches (unchanged), legacy commands, bundled and synced skills (they have no project, user or
plugin skill file, so they stay denied), gate records and requalification.

## Agent decisions

Agent decision (2026-11-24, yolo): require every file that could answer a name to pass, instead of predicting the one Claude loads. Why: the order was observed but Claude tells a hook no path, and it can change by build. Alternatives: copy Claude's order and check the winner (rejected: one wrong rank allows a fork); stop and report (rejected: the sources can be listed and the native tests check them).
Agent decision (2026-11-24, yolo): stay silent on a skill that passes. Why: Claude's own permission rules still decide. Alternatives: answer allow (rejected: pre-approves `allowed-tools` skills Claude would refuse); ask (rejected: no one answers in a headless lane).
Agent decision (2026-11-24, yolo): deny a skill that sets model, effort or hooks, or runs a command on load; let its tool lists through. Why: those escape the assignment or the guard, tool lists skip no hook. Alternatives: deny any key but name and description (rejected: denies common skills); let all through (rejected: effort was seen to change later requests).
Agent decision (2026-11-24, yolo): keep legacy commands denied. Why: the request names project, user and plugin skill files. Alternatives: allow them (rejected: outside the request); mint it (rejected: moving a command to a skill folder already works).
Agent decision (2026-11-25, yolo): after the independent review, deny lone carriage returns, shared files and swapped folders, and read frontmatter that is not valid YAML line by line. Why: the first three let a fork through on the installed build, and the last denied common skills. Alternatives: deny all invalid YAML (rejected: an unquoted colon in a description is common); snapshot every skill at launch (rejected: three launch writers change, and the one case left is the operator's whole skills folder removed mid-run, documented).

## What the installed build does (Claude Code 2.1.311, observed 2026-11-24)

Read in the binary and then checked by running it against a loopback Messages server with a scratch home:

- A bare name goes to the first of: managed, user, project (the session's folder up to the git root; a linked worktree
  without `.claude/skills` uses the main checkout's), legacy commands, workflows, bundled. A user skill beats a project one.
- `disable-model-invocation`, `skillOverrides` and `paths` hand the name on to a later file.
- Frontmatter that is not valid YAML is repaired: `context: fork` still forks.
- `plugin:skill` is the folder's name. A project command `plugin/skill.md`, a project skill folder of that literal name and
  the plugin's own command each win over the plugin's skill. A directory marketplace loads from its source, not from the
  installed record's path.
- `effort` changes the following requests, `hooks` registers hooks, and a `!` command runs on load, with no PreToolUse hook;
  arguments can complete one (`!$ARGUMENTS`).

So the fix does not rest on the order: every file that could answer to the name must pass, and the names whose files it
cannot list stay denied.
