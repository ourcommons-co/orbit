---
id: NF-MVHOG0NZN26J
title: "orbit backlog <verb>: one entry point to the project's backlog CLI"
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-21
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md", session: f6779000-9521-4d88-9dea-bc81a6fc7271 }
unblock: { kind: build, effort: easy }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "In a scratch adopted project with a temporary HOME, `orbit backlog new \"<t>\"`, `orbit backlog ready <id> --json`, `orbit backlog blockers --json`, `orbit backlog unblockers --json`, `orbit backlog show <id>` and `orbit backlog lint` behave as the configured CLI does (same stdout and exit code), from the project root and from a subfolder; a project with a custom `backlog.cli` gets that CLI; outside an adopted project it exits 2 naming `.orbit/config.json`."
    check:
      command: "node --test tests/orbit-backlog.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "`orbit help` lists `orbit backlog` (lib/operator-help.mjs) and docs/CONFIG.md's built-in backlog section names it."
    check:
      command: "grep -q 'orbit backlog' lib/operator-help.mjs && grep -q 'orbit backlog' docs/CONFIG.md && node --test tests/operator-help.test.mjs"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes, and bin/orbit (bash) passes `shellcheck -S warning`."
    check:
      command: "npm test && shellcheck -S warning bin/orbit"
      expected_exit: 0
---

Agents re-derive how to reach the backlog because the CLI sits behind `orbit config get backlog.cli` and an
`ops/` path. Add `orbit backlog <verb> [args]` to bin/orbit, running the project's configured backlog CLI (the
built-in `ops/backlog_cli.mjs` by default) from any directory inside an adopted project, passing args and exit code
through. NF-MVHOHD043ECX (the `orbit-mint` skill) and EN-MVHOHDFNT08E (the operations list) call it.

Minted from the idea note `~/orbit-dev-ideas/2026-10-21-is-it-worthwhile-creating-a-referrable-knowledge.md` (draft A of eight).

## Decisions

- Operator decision (2026-10-21): the problem is that agents re-derive Orbit operations (mint a backlog item, land an unlanded task, identify work) from code each time instead of knowing them instantly, and that Claude and Codex lack a shared understanding, so the operator adjusts per provider; this worsens as providers are added.
- Operator decision (2026-10-21): the approach is a combination aligned with the design map's recommendations: hardcoded paths (each Orbit operation a deterministic `orbit <verb>` command) plus an always-loaded verb table that routes requests to them, plus skills as part of the solution, plus a self-referential knowledge corpus. Considered: skills-first (rejected as the sole vehicle: implicit triggering unreliable, behaviour stays model-dependent); corpus only (does not make agents recognise requests); verb table only over today's ops/ paths (drifts, stays fragile per provider).
- Operator decision (2026-10-21): the first operations list holds three operations: mint a task, identify work (ready / blocked / what unblocks most, handed back as a ranked list since dispatch stays the operator's), and status of my PRs and runs. Landing unlanded work is not in the first list. Considered: also land unlanded work (left out by the operator); a longer list (the design map warns selection degrades as the list grows, BAAA-08A-TOOL_COUNT_DEGRADES_SELECTION).

Agent decision (2026-10-21, yolo): AC1 names `orbit backlog ready <id> --json` where draft A wrote `ready --json`. Why: the built-in CLI's `ready` takes a task id (ops/backlog_cli.mjs usage line), so the draft's form would only exercise a usage error. Alternatives: keep `ready --json` as drafted (rejected: the check would test a usage error, not readiness); drop `ready` from AC1 (rejected: identify work routes through `ready`, so the wrapper must pass its id through).

Agent decision (2026-10-21, yolo): resolve backlog.cli from the current checkout's config and exec it from that checkout's root; only family-level help is intercepted. Why: backlog edits must stay in the dispatched worktree and verb arguments must reach custom CLIs unchanged. Alternatives: resolve from the main checkout (rejected: ignores worktree-local config); retain the global help scan after the verb (rejected: consumes custom CLI arguments and literal titles).
