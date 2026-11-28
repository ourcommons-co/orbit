---
id: EN-MWKS7DUFWA71
title: Keep a custom backlog CLI's answers in the Ops menu's BACKLOG pane while what they were read from is unchanged
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-17
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "With stamps, loadLedger and gatherMarks run a custom CLI once and keep its answers while the worktree's commit, the branches and the worktree's backlog folder are unchanged and the answer is under 60 seconds old; an authoritative read and a read without stamps always run the CLI; a failure is never kept; and only _backlog_pane passes --reuse. tests/ops-backlog.test.mjs drives the exports over a git fixture with a logging CLI."
    check:
      command: "node --test --test-name-pattern='^reuse: ' tests/ops-backlog.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md says which pane keeps answers, what makes it ask again, what it shows and that dispatch never reads a kept answer; the changelog fragment says what the next update changes."
    check:
      command: "grep -q 'backlog-queries' docs/CONFIG.md && grep -q 'unchanged since' docs/CONFIG.md && test -f changelog.d/en-mwks7dufwa71.md"
      expected_exit: 0
  - id: AC3
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
spec:
  outputs:
    - { kind: path, ref: "ops/backlog_view.mjs", ac: [AC1] }
    - { kind: doc, ref: "docs/CONFIG.md", ac: [AC2] }
  effects:
    writes: [lib/backlog-index.mjs, ops/backlog_view.mjs, ops/backlog.zsh, tests/ops-backlog.test.mjs, docs/CONFIG.md, changelog.d/en-mwks7dufwa71.md]
  consequence: low
  complexity: ordinary
actuals: { model: claude-fable-5-2, harness: claude, cost_usd: 67.803746, session: 3b86543e-8440-4c09-9107-d48f1292bea6, usage: { input: 356, cache_creation: 390241, cache_read: 51369366, output: 172520 }, context_pct: 42.8 }
---

Route 1 of docs/research/machine-throttle.md, which the operator asked to have implemented (2026-11-18: "Land it - implement it"). It is the largest measured cost: 64% of a core and 65 process starts a minute on the machine measured.

A project with a custom backlog adapter is refused the observer's index, so the Ops menu's BACKLOG pane reads its backlog by running the CLI: four queries for the ledger and one for every worktree that holds a task or a branch, on every 10-second collection, each over a CPU second and about 220 MB.

The change: the menu's background collection (`_backlog_pane`, and only it) passes `--reuse`. Each answer is kept under `~/.cache/orbit/backlog-queries/` with a stamp of what it was read from: the worktree's commit, every local and origin branch, and the size and time of each file in the worktree's `backlog.dir`. A query runs again when its stamp changes or the answer is 60 seconds old. A kept answer 15 seconds old or more shows its age in the pane.

Freshness: this pane is a convenience display. The dispatch guard is authoritative and never reads a kept answer, dispatch's own live scan does not pass `--reuse`, and nor do the BACKLOG view or ctrl-r. A write to a task file or a commit shows on the next collection, as before; only a CLI that changes its answer without touching anything stamped can show up to 60 seconds late, and only in that pane.

Measured against an adopting project's main checkout: the ledger read costs 0.33 CPU seconds when kept, against 4.4 CPU seconds for the four queries.

Agent decision (2026-11-18, yolo): the 60-second ceiling is a constant, not the `backlog.queryMaxAgeSeconds` key the note proposed. Why: no adopter has asked for another value, and a config key needs schema, validation and docs for a number nobody has yet wanted to change. Alternatives: add the key now (rejected: unused surface); no ceiling at all (rejected: an adapter may read what Orbit cannot stamp).

Agent decision (2026-11-18, yolo): reuse is opt-in per call (`--reuse`), passed only by the menu's pane. Why: `_backlog_live` strips `--fresh-holds` before calling the view, so the view cannot tell a dispatch scan from a menu scan; defaulting to fresh makes every path that does not ask an action-safe one. Alternatives: reuse by default with a `--fresh` flag (rejected: a caller that forgets the flag would gate on a kept answer); key on the cache folder (rejected: fragile).
