---
id: T-MVQLW4I7WRSL
title: User-scope design-map server serves Orbit's own project history in every repository
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-27
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named test in tests/design-map-setup.test.mjs or tests/design-map-mcp.test.mjs runs `orbit design-map setup --install` from a fixture project whose config names a `projectMap.dir`, then starts the registered user-scope server from a second fixture project with a different `projectMap.dir` (and from one with none), and asserts that a project-history search there answers from that project's own map, or reports no project map, never from the first project's. It fails on the parent commit, where the registration pins `--project-dir` to the project setup ran in, and passes with the fix."
    check:
      command: node --test tests/design-map-setup.test.mjs tests/design-map-mcp.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The final PR head passes ci-ok with run ID, head SHA and result recorded in the PR body.
    check:
      command: npm test
      expected_exit: 0
---

Found during NF-MVPWU8SQ5NVB (2026-10-27). `orbit design-map setup` registers one `design-map` MCP server at
user scope in Claude Code and Codex, so it runs in every repository. Its arguments are fixed at setup time from the
project setup ran in (ops/design_map_setup.mjs, the `expected` registration: `--dir`, `--project-dir` and `--log`).
Run from Orbit's checkout, the registration carries `--project-dir ~/orbit-project-map-live` and Orbit's query
log, so a session in a product repository that searches project history gets Orbit's decisions and incidents, and
its queries land in Orbit's log. NF-MVPWU8SQ5NVB's operator decision is that each project keeps its own history and
never shares Orbit's.

The design map itself is shared on purpose; only the project map and the log are per project.

Root-cause hypothesis to confirm: the registration resolves per-project values once, while the server is meant to
serve whichever project the session is in. The MCP server already falls back to the current project's
`projectMap.dir` when `--project-dir` is absent (ops/design_map_mcp.mjs, the `projectDir` line), so dropping the
pinned `--project-dir` and `--log` from the user registration may be the whole fix; check that the server's
working directory at launch is the session's repository in both clients before relying on it, and that a session
outside any adopted repository still serves the design map alone.

Until this lands, ignore project-history results in sessions outside Orbit's own repository.

Tests that prove it: AC1, with the two fixture projects. Follow templates/kinds/bugfix.md without editing it.

## Cause

Confirmed, in two parts. `orbit design-map setup` resolved the project values (`projectMap.dir`, `designMap.log`) once,
from the project it ran in, and pinned them into the one user-scope registration every repository shares
(ops/design_map_setup.mjs, the `expected` registration). And the server skipped project discovery whenever `--dir`
was given (ops/design_map_mcp.mjs, `mcpMain`: `project=flags['--dir']?null:loadProject()`), so dropping the pinned
flags alone left every session with no project map: measured by running R1 with only the registration change, where
the second project's project search answered "no project map configured".

Evidence: the live servers on this machine run `--project-dir ~/orbit-project-map-live --log ~/orbit-dev/...`
whatever repository their session is in. R1 (tests/design-map-setup.test.mjs) runs setup from one fixture project,
starts the registered server from a second, and on the parent commit its project search returned the first
project's `PH1-S1-FIRST_LEASE`. Launch directory: each Claude Code server's cwd is its session's launch directory
(lsof on the running servers); Codex 0.164 starts a stdio server in the session's directory, with or without `-C`
(a throwaway CODEX_HOME with a cwd-recording server and a dead local model endpoint).

Fix: the registration names only the shared design map, and the server with `--dir` reads the project map and log
from the session's project when it has adopted Orbit, as CLI search already did for its log (`optionalProject`). A
malformed session config warns once and serves the design map alone. A pinned registration from before reads as
stale in `setup --check`, and `orbit design-map setup` replaces it.

## Agent decisions

Agent decision (2026-10-28, yolo): keep `--dir` and make it read the project map and log from the session's project (optionalProject, as CLI search does), and drop `--project-dir` and `--log` from the registration. Why: it follows the existing explicit-dir pattern of CLI search and is a two-place change, undone by reverting it. Alternatives: a new opt-in flag for session discovery (rejected: a second spelling for the behaviour every machine-wide caller needs, leaving MCP `--dir` inconsistent with CLI search); register no `--dir` and discover everything from the session (rejected: an unadopted repository would get no design map, which is shared on purpose); drop only the registration flags (rejected: measured, the `--dir` branch skipped discovery, so sessions lost their project map).
