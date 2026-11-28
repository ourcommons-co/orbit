---
id: T-MW30UAH95DFY
title: "Severity tiers: classify a change as High, Medium or Routine from its diff and the task graph"
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - T-MW30UA5A22JX
unblock: { kind: build, effort: easy }
blocked_reason: null
created: 2026-11-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-05-when-should-a-parent-agent-hand-work-to-a-child.md", session: 1bad4e94-a63b-40ff-ac24-59cfbb7a4792 }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit router severity <base> <head> --json` over a scratch repository prints the tier with every reason, and the highest tier wins: a configured High path, a deleted test file, or a changed acceptance-check command in a task file is High; a configured Medium path, a new package, a migration or a task with 3+ direct dependents is Medium; anything else is Routine. The same input gives the same answer for any model or harness."
    check: { command: "node --test tests/severity-tiers.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "Without configured lists a project gets only the built-in change types, and says so. A base or head that cannot be read, or a backlog graph that cannot be read, reports tier 'unknown' with the reason and never Routine. A task with 3+ depends_on is reported as logged and does not raise the tier."
    check: { command: "node --test tests/severity-tiers.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "This repository's own .orbit/config.json lists its High paths (guards, hooks, CI, Router authority) and Medium paths (install, update and lifecycle), and Router eligibility does not read the tier: lib/router/eligibility.mjs and lib/router/controller.mjs have no reference to it."
    check: { command: "node --test tests/severity-tiers.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md documents the config key and docs/ROUTER.md documents the command and that severity is separate from characterization."
    check: { command: "grep -q 'orbit router severity' docs/ROUTER.md && grep -qi 'severity' docs/CONFIG.md", expected_exit: 0 }
  - id: AC5
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 18.072386, session: 90d5f679-1deb-40a5-b2f5-aaf559924945, usage: { input: 170, cache_creation: 348069, cache_read: 8689273, output: 100611 }, context_pct: 5.8 }
---

Decide deterministically which changes get an independent seat. The tier reads what happened in the diff and the task
graph, never a working agent's own rating and never which model did the work. It is a review signal: Router
characterization (docs/ROUTER.md) and worker eligibility stay as they are.

Scope:

- A pure module plus the command under `ops/router.mjs`. Lists live in project config, and Orbit ships none by default
  (Orbit stays general; tests/scan.test.mjs).
- A backlog-only path is not harmless (PH750DCBB0E9DC8704C10C-S1-BACKLOG_PATH_NOT_HARMLESS): compare `check` commands in
  changed task files.
- Dependents come from `unblockers` (ops/backlog_cli.mjs). Read the graph from the base, so a change cannot lower its own tier.
- "Defaults and contracts adopters depend on" is by configured path.
- Sizing from the last 300 merges: about 14% of 224 code merges touched a candidate path, and package files none. That
  count excluded backlog/, so it undercounts. Three open tasks had 3+ direct dependents.

Operator decision (2026-11-05): use three severity tiers in place of the flat signal list. High, control surfaces: guards, hooks, CI and gates, Router authority, acceptance checks changed in a task file, a test deleted. Medium, hard to undo or wide reach: migrations, install and update paths, defaults and contracts adopters depend on, a new package, a task with 3+ dependents. Routine: everything else, any model, CI and contract checks only. High and Medium get the hidden seat, and High is first to hold if outcomes support it. A task with 3+ `depends_on` is logged only. Considered: keeping `depends_on` as a Medium seat, two tiers only.

Operator decision (2026-11-05): keep type of work as the only signal. A new model gets no seat of its own for being new. Considered: an expiring seat for a harness-and-model pair's first units (the agent's recommendation, from CR-02-NEVER_ZERO_SUPERVISION), and showing a new model's outcomes separately with no seat.

Operator decision (2026-11-05): after Socrates, build the High and Medium tiers together. Considered: High first with Medium parked (Socrates' suggestion and the agent's recommendation), guidance first only.

Agent decision (2026-11-10, yolo): the lists are the config key `router.severity`, two lists of repository-relative path patterns named `high` and `medium`. Why: it sits with the Router keys a project already sets and keeps Orbit free of any project's paths. Alternatives: a top-level `severity` key (rejected: a second home for a Router review setting and one more top-level key for adopters to learn); lists hard-coded in Orbit (rejected: Orbit ships none and names no project's paths).

Agent decision (2026-11-10, yolo): the change is the diff from the merge base of the two commits to the head, the backlog graph is the base's, and the lists are the base's joined with the head's. Why: a change cannot lower its own tier, and a base that moved on is not read as the head undoing it. Alternatives: the head's config alone (rejected: a change could take its own path off a list); a two-dot diff from base to head (rejected: what landed on the base after the fork would show as the head deleting it, tests included).

Agent decision (2026-11-10, yolo): the tier order is High, then unknown, then Medium, then Routine. Why: nothing an unread input holds could lower High, but it could hide a High behind a Medium. Alternatives: unknown wins over everything (rejected: it would hide a control-surface change that is already proven); unknown only when no reason was found (rejected: it would report Medium for a change whose unread part may be High).

Agent decision (2026-11-10, yolo): a new package is a dependency name a `package.json` did not have, or a newly added `package.json`, and other ecosystems go on the Medium list. Why: it is the one manifest Orbit can read exactly, and a configured path covers the rest per project. Alternatives: any touch of a manifest or lockfile (rejected: a version bump or a lockfile refresh would be Medium); parsing every ecosystem's manifest (rejected: an open-ended set of formats to keep right inside a general tool).

Agent decision (2026-11-10, yolo): the change's tasks are the task files it changes plus each `--task <id>`, and the graph is read whenever the base config names a backlog folder. Why: AC2 makes an unreadable graph unknown, and a dispatched task's pull request changes its own task file. Alternatives: require `--task` on every call (rejected: the caller would have to supply what the diff already says); read the graph only when a task is in scope (rejected: an unreadable backlog would pass as Routine for a change that touches no task file, against AC2).

Agent decision (2026-11-10, yolo): acceptance checks are compared by task id and criterion id over the whole `check`, where changed or removed is High and added is not, and deleting a task file that has a check is High. Why: it flags the edits that change what passes and leaves status marks alone. Alternatives: any front-matter change in a task file (rejected: every status change and criterion mark would be High, so every task's pull request); comparing `check.command` alone (rejected: flipping `expected_exit` changes what passes just as much).

Agent decision (2026-11-10, yolo): a test file and a migration are recognised by folder and file-name convention, and a test renamed to a path that is no test file counts as deleted. Why: the built-in signals must work for a project with no lists, in any language. Alternatives: a configured test pattern per project (rejected: a project without lists would lose the built-in signal AC2 promises); Orbit's own `tests/*.test.mjs` shape only (rejected: adopters' tests are named otherwise).

Agent decision (2026-11-10, yolo): the command exits 0 whenever it prints an answer, unknown included, exits 2 on a usage error or outside a repository, and answers inside agent sessions. Why: it writes nothing, and the seat that will call it runs unattended. Alternatives: a nonzero exit for unknown (rejected: a caller could not tell an answer from a failed run by its exit); refusing inside an agent session as gate and grant do (rejected: those record an operator's statement and this records nothing).

Agent decision (2026-11-10, yolo): Orbit's own High list is the git hooks, the plugin hooks with the rule and installed-copy guards, Claude settings, the workflows, test selection, the lander, the gates, the Router and this config file, and its Medium list is install, bootstrap, the `orbit` entry, adopt, update, versions, freeze, maintain and the config reader. Why: these are the groups AC3 names, kept to the files that hold them. Alternatives: all of `plugin/lib` and `ops` as High (rejected: most merges would be High and the tier would say nothing); adding the review-coverage map as a CI path (rejected: every change that adds a runtime file edits it).

Tests that prove it: tests/severity-tiers.test.mjs runs the command as a child process over scratch git repositories and a
temporary HOME, one named case per signal, plus the unreadable-input cases.
