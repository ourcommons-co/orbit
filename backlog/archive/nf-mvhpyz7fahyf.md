---
id: NF-MVHPYZ7FAHYF
title: Routing ledger export and the model evaluation gate runner over committed actuals and run logs
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 5
depends_on:
  - NF-MVHOH10JWQDR
  - EN-MVHPYYXR8AG7
blocked_reason: null
created: 2026-10-21
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`ops/backlog_cli.mjs ledger [--json] [--since <date>]` prints one row per closed task with an `actuals` block, joining the task's `kind`, `points_mint`, `type` and `origin.by` to its actuals (`harness`, `model`, `reason`, `outcome`, `first_pass`, `ci_attempts`, `refusals`, `cycle_minutes`, `cost_usd`) and to the run log's `unit-end` `usage` and `throttled` when the run folder is present on this machine, with `usage: null` otherwise; it never writes a file and never reads another project. A test over a fixture archive and run folder asserts the join, the null-usage case and that rows are grouped by harness and model in the table."
    check:
      command: node --test tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`ops/backlog_cli.mjs ledger --gate <harness>/<model>` reports the evaluation gate of docs/research/routing-evidence.md over the ledger: the candidate's accepted-unit count, first-pass share, refusal rate, median cycle minutes and median ci_attempts against the incumbent's on the same kinds, with the sample size beside every rate, and the verdict `insufficient` below the note's minimum sample, `pass` or `fail` against its thresholds; it computes, never decides, and writes nothing to the roster. A test fixes a fixture ledger at each verdict."
    check:
      command: node --test tests/backlog-cli.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/CONFIG.md's built-in backlog section describes `ledger` and `--gate`, says the ledger is derived from committed task files and local run logs and is never a file of its own, and names docs/research/routing-evidence.md for the thresholds."
    check:
      command: grep -q 'ledger' docs/CONFIG.md && grep -q 'routing-evidence' docs/CONFIG.md
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
actuals: { run: 2026-10-21-3-routing-0-1, unit: 4, model: "claude-fable-5-1[1m]", harness: claude, pr: 556, cost_usd: 9.75, cycle_minutes: 31, ci_attempts: 2, first_pass: false, outcome: accepted, refusals: 0 }
---

Follow-on from NF-MVHOH10JWQDR (docs/research/routing-evidence.md, "Routing ledger", "Evaluation gate" and
"Recommendation"). The note proposes the ledger as a derived view, not a new store: every field it needs is either
in a closed task's `actuals` block (committed, reviewed, cross-machine) or in the run log under `.orbit/chain/`
(machine-local, gitignored). This task builds the reader that joins them and the gate arithmetic the note specifies,
so that a candidate model's first bounded trial (RS-MVHOIHN9S1WO) has something to be measured against.

Depends on EN-MVHPYYXR8AG7 for `harness`, `reason`, `outcome` and `refusals` on actuals; without them the ledger has
one arm (76 of 77 archived blocks on 2026-10-21 are Codex) and the gate can only say `insufficient`. Thresholds and
the minimum sample are the research note's; change them there first, with the reason, then here.

Out of scope: writing the ledger anywhere (the operator has not decided a location; the note recommends none is
needed while it is derivable), any cross-project aggregation, and any automatic change to a plan's provider.

## Tests that prove it

- tests/backlog-cli.test.mjs: the `ledger` command as a child process on a scratch repository with a fixture archive
  and a fixture `.orbit/chain/<run>/log.jsonl` under a temporary HOME (tests/helpers/ops-fixture.mjs,
  `withoutOrbitEnv`), asserting the table, `--json`, the null-usage row and each `--gate` verdict.

## Agent decisions

Agent decision (2026-10-21, yolo): the ledger lives in a new pure module, ops/backlog_ledger.mjs, which the CLI feeds with the backlog rows, the points at mint from git history and this checkout's run-log reader; `usage` and `throttled` are the unit's own figures (the session-cumulative `unit-end` less the previous one, as `cost_usd` is computed); a row whose actuals lack `harness` reads its model's registry row and is marked `harness_inferred`; `--since` filters on the run id's leading date. Why: the module decides nothing and reads no repository, as backlog_map.mjs does; the delta is the one figure comparable across units; 88 of 91 committed blocks on 2026-10-21 have no harness and the registry's model rows (EN-MVHRENGU7JFE) name it without guessing; the run date is committed and needs no history read. Alternatives: the cumulative `unit-end` figures (rejected: a later unit in a session would carry the earlier ones); leave old rows ungrouped as `?/gpt-6.1-sol` (rejected: the one arm the record has would not show as Codex); `--since` on the close commit's date (rejected: unknown in a shallow clone, so rows would vanish from a dated view).
Agent decision (2026-10-21, yolo): the gate reports the note's stage 2 thresholds (no refusal; first-pass share and the `ci_attempts` median not worse than the incumbent's by one unit in five, read as 0.2; cycle-minutes median within 1.5×) with the minimum sample five accepted units and a `roster_ready` flag at twenty; rates are over the candidate's rows with a known value, each with its n, and the incumbent defaults to the other harness and model with the most rows on the candidate's kinds (`--incumbent` names one). Why: stage 3 is the operator's call on the table, which the per-kind breakdown gives, so one verdict is the note's stage 2; the minimum is accepted units because the trial counts landed work; a largest-sample default is the one the note's incumbent means today and is printed beside the verdict. Alternatives: a `--stage` switch with stage 3 thresholds (rejected: the note names none for stage 3); rates over accepted rows only (rejected: today's record has no `outcome` on 88 of 91 rows, so every rate would be unknown); require `--incumbent` (rejected: the note's comparison is against the incumbent, which the ledger can name).
