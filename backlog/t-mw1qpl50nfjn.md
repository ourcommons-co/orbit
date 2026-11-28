---
id: T-MW1QPL50NFJN
title: "Router: log every launch and report it (orbit router report)"
kind: feature
status: DONE
owner: agent
stream: implement
points: 5
depends_on: [T-MW1M6DF4ALAQ]
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-t-mw1m6df4alaq.md", session: 88a0d8bc-70fd-4a1e-bbe5-2e1c22e8d21a }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "Every launch site (BATCH unit, interactive claude/codex, headless dispatch) appends one JSON line to the main checkout's `.orbit/router/launches.jsonl` (0600, dir 0700, self-ignoring, torn-last-line safe, as lib/router/gates.mjs does): time, site, task id, mode and its source (`main` or `worktree:<branch>`), the fixed configuration, the chosen configuration, outcome, reason codes, the admission authority and excepted gates, receipt state, and the shadow recommendation when in shadow, with `disagrees` null when the fixed model is unknown. A project whose config has no `router` key writes nothing. No prompt, diff, brief or file content. A fixed launch's argv and environment stay byte-identical; a failed append is reported on stderr and never stops the launch."
    check: { command: "node --test tests/router-launch-log.test.mjs", expected_exit: 0 }
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The log is size-rotated, never age-pruned: past the rotation size (proposed 64 MiB) the file is renamed with a date suffix and a fresh one started; the reader takes every rotated file in order. An unreadable line is counted and named and only that line is skipped: unlike a gate record, a launch line says nothing about any other line."
    check: { command: "node --test tests/router-launch-log.test.mjs", expected_exit: 0 }
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`orbit router report [--since <days>] [--json]` reads the log and the routing ledger (`orbit backlog ledger --json`) and prints, per harness/model: launches, share, outcomes (routed, kept default, held, refused), receipt states (confirmed, mismatch, unknown), first-pass and rework rates where the ledger has the task, and cost per task where the ledger has usage, else null; totals by site and by outcome; shadow agreement (would differ, would refuse) where shadow lines exist; the problems list (launch-site exit 2, `automatic-unavailable` in automatic mode) newest first. Every missing value is null, never 0. The report caches its rollups at two grains (7 days, all time) under the main checkout's `.orbit/router/` (`report.json`), the log's part keyed on its size and mtime and the ledger's rows (`ledger-rows.json`) on the main checkout's `HEAD`, refreshed in the background at most hourly by one process, so a rebuild with nothing changed reads the cache and `--fresh` walks now; the report states the ledger's age."
    check: { command: "node --test tests/router-report.test.mjs", expected_exit: 0 }
  - id: AC4
    done: true
    covers: behaviour-test
    text: "The report refuses rather than guesses: with no log it prints `no data` (JSON: `launches: null`) and exits 0; with a ledger it cannot read it marks the ledger-derived columns unknown and names why; it never writes anything but its cache."
    check: { command: "node --test tests/router-report.test.mjs", expected_exit: 0 }
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/ROUTER.md ('Launch sites', 'Using the Router') says every site logs to launches.jsonl, what a line holds, the rotation rule, and how `orbit router report` reads it; docs/CONFIG.md's routing-ledger section cross-references the report; the shadow-log rows in the launch-sites table say the launch log carries the recommendation for every site, headless included."
    check: { command: "grep -q 'launches.jsonl' docs/ROUTER.md && grep -q 'orbit router report' docs/ROUTER.md", expected_exit: 0 }
  - id: AC6
    covers: suite-green
    text: "The whole suite passes; final-head ci-ok is the evidence."
    check: { command: "npm test", expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a1ab4b-0a75-7130-8a2a-73fec1b6bfb0, usage: { input: 124762, cache_read: 4187392, output: 34917 }, context_pct: 63.9 }
---

The Router's launch outcomes are visible nowhere: the launch sites compute `no-decision`, `automatic-unavailable`,
held and refused with reason codes (lib/router/launch-site.mjs:29-42) and print them to stderr only (:73, :115).
Shadow evidence is split three ways: interactive launches write the main checkout's `.orbit/router/shadow.jsonl`,
BATCH units write the run folder's `router-shadow.jsonl`, and headless dispatch keeps none (docs/ROUTER.md:265-269).
Launch receipts (`applied`, `mismatch`, `unknown`, lib/router/launch.mjs:60-68) persist only for headless dispatch, in
the durable plan. So "is the Router working?" cannot be answered from any file, and the ROUTER pane
(T-MW1QPL9D683J) and EINSTEIN have nothing to read.

One raw line per launch from every site, in one place, plus one read-only report that both the pane and EINSTEIN
read (design map BAAA-10B-AGENT_TELEMETRY_IN_CORE_PLATFORM: telemetry goes where the rest of operations data goes;
PH4E0755B2BCEB3CCBD8C2-S1-ACTIVITY_LOG_KEEPS_RAW_LINES: raw records in the log, decoration in the view;
PHEE4B25B9FAAFC0DED841-S1-LOCAL_LAUNCH_HARNESS_SKEW: count launches per harness before judging coverage).

Decisions from the seedling note (~/orbit-dev-ideas/2026-11-04-t-mw1m6df4alaq.md), verbatim:

Operator decision (2026-11-04): the pane's first job, in priority order: (1) show whether the Router is in automatic
mode or not, and whether it is actually working; (2) surface every failure to route correctly; (3) show which models
are currently available to be routed to, with enable/disable one by one; (4) later, diagnostic data (which models are
under- or over-routed, which are not up to scratch, token efficiency), with the metrics derived later.

Operator decision (2026-11-04): the launch log keeps every raw line forever. Per launch: time, site, task id, mode and
its source (`main` or `worktree:<branch>`), the fixed configuration, the chosen configuration, outcome and reason
codes, receipt state, and the shadow recommendation when in shadow. No prompts, diffs or briefs (they add bytes, not
signal). Size-rotated, not age-pruned: past ~64 MB the file is renamed by date and a fresh one started; the report reads
all of them. Rollups are cached at two grains, last 7 days (the pane) and all time (E3/E4, EINSTEIN), rebuilt only
when the log or the ledger changes.

Operator decision (2026-11-04): no predictor task is minted. The plan already defers that choice to the G4
experiments; the launch log and shadow data are inputs to E3/E4. Privacy is not a concern for the log; product
optimisation is the goal.

The report's column sources are in the note's "Pane mock (locked)": `status` from eligibility, share from the log,
first-pass and rework from the ledger joined by task (`first_pass`, `ci_attempts`, ops/backlog_ledger.mjs), cost per
task from the ledger's usage where TOKENS records spend for that provider (Codex and Mirror need T-MVX0S2Z3WX97).
The ledger walks every closed task (docs/ROUTER.md:110), which is why the rollup is cached on mtimes and never run
from an Ops redraw (PHD341D3D934BBCCAB3C99-S1-OPS_PANE_NO_OVERHEAD). The report's JSON shape is **proposed** here;
the plan docs/plans/router-ops-pane.md ('Telemetry') fixes it before this task dispatches.

Tests that prove it: the append through each site's real entry point (the launch-site CLI, tests/helpers/router-site.mjs
and tests/helpers/provider-launch.mjs) on a fixture main checkout with a temporary HOME, asserting the line written and
that a fixed launch's argv is unchanged; rotation over a fixture past the size; a torn last line and an unreadable
middle line; `orbit router report` as a child process over a fixture log and a stub ledger, asserting JSON, nulls for
missing data, the cache hit on a second run, and exit codes; a ledger subprocess that fails.

Amendment (2026-11-05): [docs/plans/router-ops-pane.md](../docs/plans/router-ops-pane.md) ('Telemetry') fixes the log's line, the report's shape and
every name this task marks **proposed**, and the acceptance criteria above now say so where the plan changes them. Why each changed:
the ledger is derived, never a file, and a walk took 92 seconds on this repository, so it cannot key on mtimes or run per report; a
launch line does not void its neighbours, whatever the gate store's rule; `launchReceipt`'s word is `confirmed` (the pane shows it as
`applied`); and the 2026-11-05 amendment requires `operator-exception` and excepted gates in the log (R22, S11's AC3). `launch-site.mjs`
needs `--site` and `--task`, an operator's own `-m` needs `--own-model`, and headless logs from `launch`, since `modeRoute` runs only with
a decision file. Reading the last byte replaces gates.mjs's whole-file read to find a torn line. Also in scope: `no-decision` prints only
for a launch carrying a task; one clause in ops/einstein_brief.mjs naming `report.json` and the raw log; `"router": { "mode": "fixed" }` in
Orbit's own config; and a CHANGELOG line (leaving `router` unset opts out). The `receipt` stays `unknown` until EN-MW33DCECIYFS.


## Agent decisions

Agent decision (2026-11-05, yolo): use seven days by default and `--since 0` for all-time model metrics, with both grains retained in the report cache. Why: the pane needs seven days and EINSTEIN needs all time without another ledger walk. Alternatives: a separate `--all` flag (rejected: duplicates the window selector); accepting `all` as days (rejected: weakens numeric argument validation).

Agent decision (2026-11-05, yolo): a BATCH line names the first scoped task, or null for pool units, and study launches log their frozen model as an explicit choice. Why: the fixed telemetry contract has one task field and one line per launch, while studies must retain their model. Alternatives: emit one line per scoped task (rejected: inflates launch denominators); skip pool and study units (rejected: loses harness coverage).

Lesson: none. Rotation ordering and unknown-data handling are covered by tests and documentation.
