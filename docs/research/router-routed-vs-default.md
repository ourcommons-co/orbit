# Routed versus default launches

[Documentation index](../README.md) · [Router reference](../ROUTER.md#launch-telemetry-and-report)

Review for RS-MWK1WPZ9N7WA, read on **2026-11-21**. Routing is being used, but
the available measurements do not establish a cost or check-quality advantage.
This comparison **gates nothing**: no task consumes its findings as a prerequisite
and no mode waits for them. The initiative's existing lane-order dependencies are
scheduling only, including BF-MWQ40OX17C2N running after this task; they require no
particular result and introduce no observation period. This is separate from the
earlier M1 activation check in [the remediation plan](../plans/router-remediation.md).

## Inputs and window

The committed [measurement record](router-routed-vs-default.json) contains a
projection of the report, its selected launch rows, and the joined ledger rows.
Only fields used by this comparison are retained; private paths, account state,
Morse conversations and transcripts are excluded.

Commands, run from the task worktree against its main checkout's shared telemetry:

```sh
orbit router report --since 7 --fresh --json
orbit router report --since 8 --json
```

The first command refreshes ledger evidence. The second selects an eight-day
model-metric window so that even the first and last observed launches span more
than seven days. The exact UTC bounds and ledger read time are recorded below and
in the JSON. These commands inspect existing history; there is nothing to wait for.

- Window: **2026-11-13T10:07:12.560Z through 2026-11-21T10:07:12.560Z**, eight days.
- Observed launch endpoints: **2026-11-13T10:44:42.425Z through 2026-11-21T10:01:28.414Z**
  (7.970 elapsed days).
- Ledger as of **2026-11-21T10:02:13.027Z**; report ledger status **read**.
- Research checkout: `83f0f7927f45d1ba608f51f229317e87cace1800`; ledger main HEAD:
  `83f0f7927f45d1ba608f51f229317e87cace1800`.

Inputs are the main checkout's `.orbit/router/launches.jsonl` and
`.orbit/router/ledger-rows.json`. The latter records the backlog CLI's
`ledger --json` output, source `cli`, keyed to the main checkout's HEAD.
The JSON records that HEAD separately from the research checkout revision.
There are no unreadable launch lines. The report only writes disposable caches.
Automatic-mode launches already exist from 2026-11-09T22:38:51.090Z.

`lib/router/report.mjs` defines the scope of the measurements:

- `models` uses `--since`; `launches` always supplies separate seven-day and
  all-time totals, and `episodes` is all-time. Therefore the eight-day counts below
  use `launchTotals` on the selected launch rows; episode records are joined by
  launch ID before comparing cohorts. All-time completions are not used as a
  denominator for the eight-day sample.
- Routed means launch `outcome: routed`, including selection of a capable default
  profile. Default means `outcome: kept-default`, including manual choices and
  `no-decision`. The single refused record is neither cohort.
- Cost and first-pass measurements are joined once per task, not once per launch.
  The model table also requires the ledger model to match the executed model,
  folding context suffixes. A model average is not a routed-versus-default average.
- A missing cost, first-pass value or acceptance observation remains null. A
  successful process exit is not independent acceptance of a completed task.

## Comparison

| Measurement | Routed | Default (kept-default) |
|---|---:|---:|
| Launches | 39 | 49 |
| Share of all 89 records | 43.82% | 55.06% |
| Distinct task IDs | 31 | 24 |
| Joined ledger tasks | 29 | 22 |
| Landed tasks (completion proxy) | 29 | 22 |
| Known-cost landed tasks | 19 | 7 |
| Known-cost sum (USD) | 88.418122 | 36.636615 |
| Cost per known-cost landed task (USD) | 4.653585 | 5.233802 |
| Cost per independently accepted completed task | unknown | unknown |
| First-pass check rate (measured n) | unknown (0) | unknown (0) |
| Explicit Router recovery attempts | 0 | 0 |
| Process exits: success / failure / unknown | 35 / 3 / 1 | 13 / 1 / 35 |

One refused record is excluded from the cohorts. Among the 88 records in
the two cohorts, the routed share is **39/88 = 44.32%**.

"Landed" is a limited completion proxy: the ledger links a merged PR through
`outcome_source: landed`. Its independent objective acceptance is still unknown.
The cost mean uses only landed tasks with a finite `cost_usd`; it excludes missing
costs rather than treating them as zero. These task/session dollar estimates are
not a paid invoice, and they need not isolate only work inside this launch window.
The requested cost per independently accepted completed task is **unknown on both
sides**: neither cohort has an accepted objective-outcome observation. Even the
landed-task estimates have unequal coverage, so their difference is not a savings
estimate. Paid cost per completed task is also unknown.

First-pass check rate is **unknown on both sides**, with zero measured booleans.
`ops/backlog_ledger.mjs` copies `actuals.first_pass` when present; its `ciRounds`
can derive a rate only from complete PR workflow histories. This report's ledger
read did not collect those histories. Exit success, an eventual merge, and absence
of a recorded CI attempt do not supply first-pass evidence. Failed CI runs per
task and rework rates are likewise unknown, not zero.

Recovery attempts mean explicit non-null `recovery` links in the report's episode
records. None is recorded in either cohort. Repeated launches and CI fix rounds
are not automatically Router recoveries. Historical absence of a link cannot
establish that no manual repair occurred. There are no `site: child` launch rows
in this window; that does not measure unlogged native children per parent.

## Interpretation and limits

Routed profiles: `opus-high` 19, `astra-high` 8, `sol-medium` 4, `sol-high` 3, `fable-medium` 5.
Every routed record carries `automatic-by-exception`. Recorded receipts are
11 confirmed, 0 mismatches and 78 unknown across the whole sample.

Default reasons: `unexplained` 10, `manual-unrouted` 24, `no-decision` 11, `build-unqualified` 3, `operator-model` 1.
The routed cohort has 31 headless and 8 unattended launches. The default cohort
has 34 interactive, 13 headless and 2 unattended launches. A comparison restricted
to unattended/headless records is 39/54 routed (72.22%); it still has
no first-pass evidence and cannot remove selection bias.

The cohorts are observational and differ in task mix, launch site, model and
telemetry coverage. Some tasks launched repeatedly; task costs are counted once.
Several rows have unknown receipts or no ending observation, including this
research task itself. A recorded route is not necessarily a cheaper model, and
an unconfirmed receipt does not prove what ran.

The defensible result is increased use of automatic selection with insufficient
evidence to rank routed and default work on cost or first-pass quality. The
2026-11-16 remediation-plan snapshot (4 routed of 50 automatic launches) is a
different cumulative window, so it is context rather than a controlled baseline.
No policy, mode, qualification or activation changes follow from this note.
Independent acceptance, complete CI histories, comparable task classes and fuller
cost coverage would be needed for a stronger comparison; they are not prerequisites
for other work. The substance is reviewed in the PR; grepping for this page's
claims establishes their presence, while the documentation tests replay its
counts against the frozen inputs and the shipped reporting functions.
