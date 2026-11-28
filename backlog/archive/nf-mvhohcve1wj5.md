---
id: NF-MVHOHCVE1WJ5
title: "orbit status [--json]: my PRs, runs and unlanded tasks in one read-only summary"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md", session: f6779000-9521-4d88-9dea-bc81a6fc7271 }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Over a fixture project with a stub `gh` on PATH and fixture run folders, `orbit status --json` prints `{ prs: [{number, title, branch, ci}], runs: [...], stranded: [...] }` and plain `orbit status` a short table; a failing `gh` yields `prs: { unavailable: \"<reason>\" }` and exit 0; the fixture tree digests identically before and after."
    check:
      command: "node --test tests/orbit-status.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "`orbit help` and docs/OPS-MENU.md (beside NOT LANDED) name `orbit status`."
    check:
      command: "grep -q 'orbit status' lib/operator-help.mjs && grep -q 'orbit status' docs/OPS-MENU.md && node --test tests/operator-help.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

"Where are things at" has no single answer today. One read-only command gathers: open pull requests on
the project's repository with their required-check (`ci-ok`) state; live program and BATCH runs
(`orbit chain program status` / `orbit chain run status` sources); unlanded tasks (`ops/stranded_tasks.mjs --json`).
It writes nothing; a source that cannot be read (no `gh`, no network) is reported as unavailable, never as empty.
EN-MVHOHDFNT08E (the operations list) routes "status of my PRs and runs" to it.

Minted from the idea note `~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md` (draft B of eight).

## Decisions

- Agent decision (2026-10-21, yolo): Interpret my PRs as the authenticated GitHub user's open PRs, and include unfinished programs alongside live BATCH runs. Why: it makes personal PR ownership explicit while keeping waiting or interrupted programs visible. Alternatives: all authors' PRs (rejected: obscures the requested personal summary); only programs with live processes (rejected: hides unfinished work needing attention).
- Agent decision (2026-10-21, yolo): Reuse local status projections with non-mutating hold reads and omit program admission observations. Why: the existing admission query extracts temporary backlog files and the default hold reader deletes expired files, violating this command's read-only contract. Alternatives: call the existing status CLIs unchanged (rejected: hidden filesystem writes); duplicate program and run state rules (rejected: would drift from their existing sources).
- Operator decision (2026-10-21): the problem is that agents re-derive Orbit operations (mint a backlog item, land an unlanded task, identify work) from code each time instead of knowing them instantly, and that Claude and Codex lack a shared understanding, so the operator adjusts per provider; this worsens as providers are added.
- Operator decision (2026-10-21): the approach is a combination aligned with the design map's recommendations: hardcoded paths (each Orbit operation a deterministic `orbit <verb>` command) plus an always-loaded verb table that routes requests to them, plus skills as part of the solution, plus a self-referential knowledge corpus. Considered: skills-first (rejected as the sole vehicle: implicit triggering unreliable, behaviour stays model-dependent); corpus only (does not make agents recognise requests); verb table only over today's ops/ paths (drifts, stays fragile per provider).
- Operator decision (2026-10-21): the first operations list holds three operations: mint a task, identify work (ready / blocked / what unblocks most, handed back as a ranked list since dispatch stays the operator's), and status of my PRs and runs. Landing unlanded work is not in the first list. Considered: also land unlanded work (left out by the operator); a longer list (the design map warns selection degrades as the list grows, BAAA-08A-TOOL_COUNT_DEGRADES_SELECTION).
