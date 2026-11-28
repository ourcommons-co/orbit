---
id: EN-MW1D2UJ41PWU
title: briefs-report lists each unit's run directory, agent log, handover and PR so a brief version's trace is one grep away
type: EN
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-04
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-04-the-prompt-is-written-to-tmp-claude-0-home-user.md", session: 21bd9313-c9b0-4970-9a11-ccd8234f42ef }
spec:
  inputs:
    - { kind: path, ref: chain/briefs-report.mjs }
    - { kind: path, ref: ops/einstein_brief.mjs }
    - { kind: doc, ref: docs/research/einstein-method.md }
  outputs:
    - { kind: path, ref: chain/briefs-report.mjs, ac: [AC1] }
    - { kind: path, ref: ops/einstein_brief.mjs, ac: [AC2] }
    - { kind: doc, ref: docs/BATCH.md, ac: [AC3] }
  effects:
    writes:
      - chain/briefs-report.mjs
      - ops/einstein_brief.mjs
      - docs/research/einstein-method.md
      - docs/BATCH.md
      - tests/batch-briefs.test.mjs
      - tests/einstein-brief.test.mjs
      - tests/operator-docs.test.mjs
      - changelog.d/en-mw1d2uj41pwu.md
      - backlog/en-mw1d2uj41pwu.md
      - tests/fixtures/review-coverage-extra/briefs-report-units.json
  consequence: low
  complexity: ordinary
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit chain briefs-report --units` (and `--json`) lists, under each brief-version row, one line per finished unit with its run id, unit number, outcome, PR, run directory, the unit's `handover-<n>.md` and its `agent-<n>-<session>.log`, every path absolute on this machine and resolved from the run's `run.json` and `log.jsonl` (`agent-launched.session_id`); a unit whose file is absent prints `unknown` for it, never a guessed path. The default table is unchanged."
    check:
      command: node --test tests/batch-briefs.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The rendered Einstein brief's chain-evidence signal names `orbit chain briefs-report --units` as the way from a brief version's counts to the unit's handover, agent log and PR, and says those paths are this machine's."
    check:
      command: node --test tests/einstein-brief.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/BATCH.md's briefs-report section documents `--units`, its columns, that the paths are per machine and absolute, that they are never written into a committed file (a task body, PR or research note cites the run id and unit instead), and which `ci_attempts` definition the report's medians use (the unit-end value BATCH records, which the first Einstein run on the dev machine, 2026-11-04, found counts every non-cancelled workflow run on the branch, not the dispatched-row `test`-workflow-through-first-green definition of docs/CONFIG.md)."
    check:
      command: grep -q -- '--units' docs/BATCH.md && grep -q -- '--units' chain/briefs-report.mjs
      expected_exit: 0
  - id: AC4
    done: false
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: gpt-6.1-sol, harness: codex, session: 01a1e3d1-5368-7f50-ab34-bfd3bf87caa7, usage: { input: 64550, cache_read: 729216, output: 5756 }, context_pct: 16.7 }
---

`orbit chain briefs-report` groups finished units by their `{agent, unit, supervisor}` brief-hash triple and gives
unit count, accepted, stops, median `ci_attempts`, median per-unit `cost_usd`, routes and the unit ids
(`chain/briefs-report.mjs:42-73`), labelled "observations, not measured effects". A brief author who sees one
version's median CI attempts at 4 against another's at 2 has no path from that row to the units' handovers and
agent logs; task actuals keep only the run id, never a path (`ops/backlog_cli.mjs:445`), so the join
unit → `<runs>/<run-id>/handover-<n>.md` and `agent-<n>-<session>.log` is rebuilt by hand each time.

Meta-Harness (Lee et al., arXiv 2603.28052, Table 3 and App. A.1) found that its proposer improved only when it
could read raw execution traces, 40% of what it read per iteration, and that LLM-written summaries did not help.
Orbit has the traces (docs/BATCH.md §5, the run folder) and the version identity (the triple, computed at launch,
`chain/launch-agent.sh:147-161`); what is missing is the one join. This is the smallest change that puts a brief
version's trace one grep away on the machine that ran it. Observed on the dev machine on 2026-11-04: 53 finished
units in four version rows, 28 under `unknown` hashes from before hashing, one row with 21 units.

Out of scope, recorded as decisions in DO-MW1D2UR0XMZP: a `run` source class for the project map (runs are per
machine and gitignored, agent logs can hold private material, tests/scan.test.mjs denylists names) and a harness
lens for Einstein, which becomes brief text once this lands (`--lens` already accepts any slug, docs/EINSTEIN.md).

## Decisions carried from the seedling note

- Operator decision (2026-11-04): narrow the Meta-Harness areas to three tasks: per-unit trace paths in briefs-report
  (this task), a falsifier field plus an outcomes join into the next Einstein brief (EN-MW1D2UF82KQW), and a memory
  body citation rule (EN-MW1D2UMZQP9U); E, F and a run source class close as recorded decisions (DO-MW1D2UR0XMZP);
  the harness lens waits for this task.
- Agent decision (2026-11-04, yolo): the report prints the paths and nothing persists them. Why: committed provenance must be portable (project map lesson PH0FC05CCAA609E18839B9) and a run path is one machine's. Alternatives: record the run directory and log path in task actuals (rejected: actuals land in the task file on main, and the path is one machine's); a `run` source class in the project map (rejected: per-machine, gitignored, possibly private logs; closed in DO-MW1D2UR0XMZP).

## Tests that prove it

- tests/batch-briefs.test.mjs: the report over a fixture runs root with two versions, a unit with every file, a
  unit missing its agent log (`unknown`), the JSON shape, and the default table byte-for-byte as before.
- tests/einstein-brief.test.mjs: the brief names the flag.

## Verified spec scope (2026-11-16)

The proposed implementation extends the read-only report join/renderer in chain/briefs-report.mjs and the evidence pointer in ops/einstein_brief.mjs and docs/research/einstein-method.md. bin/orbit already forwards report arguments, so no launcher edit is needed. The write set includes the existing criterion tests, operator-doc assertion, documentation and the new changelog.d/en-mw1d2uj41pwu.md fragment; it excludes run writers and persisted machine paths.

The task file itself is included for criterion marks and closure. Any implementation that needs other writes must
update this characterization from code evidence before using the expanded scope.


## Implementation evidence (2026-11-16)

Agent decision (2026-11-16, yolo): include trace fields in every JSON unit record and use the original matched launch's unit number for continued-session logs. Why: JSON already exposes unit records, and launch-agent.sh opens one log at launch before that session continues across units. Alternatives: require --units for JSON fields (rejected: creates two JSON shapes for the same unit records); construct the log from the outcome unit number (rejected: continued units would point to files the launcher never created).

AC1 and AC2: `node --test tests/batch-briefs.test.mjs tests/einstein-brief.test.mjs` passed (80 tests).
AC3: the documented grep check passed. Proposed closure is conditional on final-head CI; AC4 remains unset locally.
Lesson: none.


## Verified scope expansion (2026-11-16)

Code evidence: tests/review-inventory.test.mjs, "R16: every test module a test imports selects that test", reports the new ops-fixture.mjs and project.mjs imports in batch-briefs.test.mjs as unrouted. Add tests/fixtures/review-coverage-extra/briefs-report-units.json to the write set so changes to either helper select the new command tests. This is coverage attribution required by the existing invariant, with no runtime scope expansion.
