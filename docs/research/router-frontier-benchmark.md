# Frontier Router benchmark

Which profile finishes the same historical task on its first attempt, within the declared write scope, and at what cost? The unit of comparison is one **task × profile**. A ladder needs paired observations for each tier before a profile moves within it. This page records the baseline, the protocol for collecting them, and what governs `orbit-best-guess-v2` ([below](#orbit-best-guess-v2)). The executable manifest example and field definitions are in the [Router guide](../ROUTER.md#historical-profile-benchmark).

## Baseline evidence

| Source | Observation | What it contributes |
|---|---|---|
| Terminal-Bench 4.1, read 2026-12-02 | Carbon at high with Antigravity resolved 64.5% ± 3.2% of tasks. Neon at xhigh resolved 61.2% ± 2.8%. The Opus 5.5 and Sonnet 5.5 entries use max effort. | A reason to test both Gemini profiles and to retain the native effort and harness in every comparison. The published intervals overlap. [Terminal-Bench leaderboard](https://www.tbench.ai/) |
| Artificial Analysis Coding Agent Index v2.1 | The index equally weights repository implementation, terminal work and repository Q&A across three benchmarks. Terminal-Bench 4.1 is one component. | A prior for sampling different kinds of work. Counting the index and Terminal-Bench as independent replications would double-count terminal evidence. [Index methodology](https://artificialanalysis.ai/methodology/coding-agents-benchmarking/) |
| Orbit ledger, 2026-11-13 through 2026-11-21 | 39 routed launches and 49 kept-default. Both cohorts had zero measured first-pass outcomes. Among landed tasks, 19/29 routed and 7/22 default had known cost. Their known-cost means were $4.65 and $5.23. | Task mix and cost coverage differ. Neither cohort measures cost per independently accepted task. [Ledger comparison and measurement record](router-routed-vs-default.md#comparison) |
| Frontier replay | Fixture providers exercise the runner. Live paired first-pass rates and downstream-project outcomes remain unmeasured here. | Fill this gap with scored trials before changing a ladder. |

## Sampling before looking at results

1. Freeze a manifest of completed tasks from Orbit and at least one adopted downstream project. Record project, pre-implementation commit, contemporaneous brief, write scope, AC commands and suite command. Keep the manifest, harness revision, runner image or toolchain versions, and dependency lockfiles with the results.
2. Within each project, sample **extraction** read-only work, **small** bounded fixes, **ordinary** bounded implementation or repair work, **complex** work requiring several components to agree, and **consequential** work whose failure affects authority, data integrity or other high-impact behaviour. Classify consequence before complexity. Pick the strata using the historical brief and consequences, before inspecting which profile solved the task. Report the task count in each project/tier cell.
3. Choose tasks that can be completed locally. Test the verifier on both the untouched base and the historical accepted patch. At least one AC should fail on the base and pass on the patch. Use an evaluator-owned assertion or fixture for the requested behaviour. A passing regression suite alone can reward an empty patch.
4. Give every candidate the same tasks, dependency setup, brief, tools available on the machine, and time limit. Keep the provider's native harness and effort with the result. Use a disposable runner account or VM with provider-only logins and no repository publishing credentials, hosting connectors or access to solution history. Keep the reference patch outside the worker.
5. Predeclare the number of independent repetitions. Each invocation runs the full rectangular matrix once. For repeats, rotate profile order across manifests to distribute warm-cache, quota and time-of-day effects. Retain all attempts, including provider failures. Label infrastructure interruptions and any replacement matrix explicitly.

## Reading the comparisons

Pair rows by project, task, base and brief digest within a repetition. Compare each challenger to the current tier leader on the **same tasks**. Report both passed, challenger only, incumbent only and neither. Give counts beside percentages. With repeated runs, estimate uncertainty by resampling tasks within project/tier and keeping all of a task's arms and repetitions together. A pooled percentage can hide a reversal in a downstream project.

Rank first on first-pass completion. Inspect individual failed ACs, suite failures, scope violations and denials, especially on consequential tasks. Compare median model wall time and measured token buckets on the paired rows. For cost per accepted task, sum all measured attempts' estimated cost, including failures, and divide by the first-pass count **only on a cohort with complete, comparable cost coverage**. Report unknown when the denominator is zero or prices are missing. Report agent confidence separately and compare it with observed success over many trials.

A ladder proposal should name the tasks, builds, repetition count, paired wins and losses, missing receipts and cost coverage that support moving a profile in that tier. A small or mixed result leaves the order unresolved. Public rankings and the fixture suite supply no local first-pass measurements.

## orbit-best-guess-v2

Recorded 2026-12-02 for [EN-MX5EMS5HMMFF](../../backlog/en-mx5ems5hmmff.md). The v2 ladders are in
[Preference order and trust](../ROUTER.md#preference-order-and-trust); this section is the evidence and the reasoning.

### Paired trials: none yet

No paired `ops/router_benchmark.mjs` trial has run, so this record holds **0 paired rows** in every project/tier cell
and no first-pass, CI-round, scope, hook, cost or latency comparison between profiles on the same task. The session
that wrote v2 was a headless dispatch on the operator's own machine and could not run the matrix as the protocol above
requires:

- Claude arms need `CLAUDE_CODE_OAUTH_TOKEN` for the trial's fresh HOME (`prepareProfile` refuses without it), a
  credential only the operator can supply.
- The protocol needs a disposable runner holding only provider logins. The dispatch machine holds the operator's
  publishing credentials and the subscriptions live drains draw on: hour-long trials there would contend with them.
- The adopted downstream project on the dispatch machine records no Router launch (it has no `router` key), so it
  has no history to replay as routed work either.

The paired run stays with the task until the operator provides the runner and the Claude credential.

### Observational evidence: the launch ledger

The only local outcomes are Orbit's own launch ledger: window A from the dev copy's archived ledger
(2026-11-05 to 2026-11-27, 173 policy rows) and window B from the current one (2026-11-30 to 2026-12-02, 196 policy
rows). Routed headless and unattended launches by class and executed profile:

| Window | Class | Profile | Launches | Ended, exit 0 | Tasks | Launched once | Tasks DONE now | Median minutes | Known est. USD (n) |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| A | ordinary | `sol-medium` | 47 | 47/47 | 47 | 47 | 46 | 26 | unknown (0) |
| A | ordinary | `fable-medium` | 8 | 8/8 | 8 | 8 | 7 | 38 | 55.19 (8) |
| A | complex | `opus-high` | 3 | 3/3 | 3 | 3 | 1 | 50 | 22.12 (3) |
| A | consequential | `astra-high` | 39 | 39/39 | 39 | 39 | 39 | 32 | unknown (0) |
| A | consequential | `opus-high` | 15 | 14/15 | 15 | 15 | 15 | 48 | 86.14 (15) |
| B | ordinary | `sol-medium` | 71 | 71/71 | 56 | 42 | 52 | 14 | unknown (0) |
| B | complex | `sol-high` | 16 | 16/16 | 12 | 8 | 12 | 22 | unknown (0) |
| B | consequential | `astra-high` | 22 | 22/22 | 17 | 12 | 17 | 46 | unknown (0) |
| B | consequential | `opus-high` | 8 | 5/5 | 8 | 8 | 5 | 48 | 47.32 (5) |

Unattended read-only sessions (37 in A, 5 in B, all `astra-high` or `opus-high`, median 1 to 2 minutes), unresolved
classes and retired DeepSeek rows are left out. How to read the table:

- **Not paired.** Each profile ran different tasks. All but 5 of the 289 routed launches ran on the harness the
  launch named (`--provider codex` or `claude`), so the launch, not the ladder, chose between Codex and Claude. A row
  says a profile works in its class; it ranks nothing against another row.
- **Tasks DONE now** is the task's status on 2026-12-02, not a first pass: it includes later repairs and other
  agents. *Launched once* is the nearest first-pass proxy the ledger holds; it counts relaunches, not CI rounds.
- **Cost coverage is incomplete.** Claude launches carry estimates (USD 5.74 a launch for `opus-high` in A, 6.90 for
  `fable-medium`); Codex subscription launches carry none. Cost per accepted task is unknown for every cohort, as the
  protocol requires when coverage differs.
- **Scope and hook cleanliness** are not in the ledger; only the paired runner measures them.

What the ledger does show:

| Observation | Count | What v2 does |
|---|---|---|
| A launch pinned to Claude held `small` work with `capable-profile-unavailable` (BF-MX56I5VH9U25, 2026-12-01): v1's `small` ladder held no Claude profile. | 1 | Adds `sonnet-medium` to `small`, after every v1 entry, so each class holds an eligible Claude profile. |
| A Gemini leader was chosen and the launch ran fixed with `antigravity-build-unqualified` (`neon-sub-xhigh` on complex, `hydrogen-sub-xhigh` on ordinary). | 13 (B) | Keeps the Gemini leaders: no Gemini launch ran, so no local outcome ranks them. Falling to the next ladder entry is [found work](#found-work). |
| A recovery launch. | 0 | Keeps every `RECOVERY` ladder. |
| A low-consequence headless launch recorded `reversibility: unknown`; 6 `small` tasks were demoted to `ordinary` by it. | 122 of 127 before BF-MX4KRPE43MX2 merged (2026-12-01 13:33Z); 4 of 22 after, all within 25 minutes of the merge; 0 of 18 since | No characterization change: decision 1A already fixed it. |
| A `small` task declared `high` consequence routed as consequential (T-MX5MVL4123LA). | 1 | No change: the consequence floor is intended. |

### Characterization and eligibility audit

`lib/router/characterization.mjs` and `lib/router/eligibility.mjs` were checked against every characterized launch
above. The one systematic mismatch, reversibility on yolo launches, is fixed by BF-MX4KRPE43MX2, and the remaining
classifications match their declared facts. v2 changes eligibility only where the policy name is read:
`characterize()` takes the work facts' low-consequence route under v2 as under v1. Neither file moves a tier boundary.

### Placing the five EN-MX4KRPJM16HU profiles

Without paired rows, each goes behind the v1 entries of its class, so it is reached only when everything ahead is
ineligible, not ready or left out of the activation:

| Profile | Classes | Why there |
|---|---|---|
| `sonnet-medium` | `small` (last), `ordinary` (last) | The Claude fallback for pinned launches; ahead of nothing v1 ranked. |
| `sonnet-high` | `complex` (last), `consequential` (last) | Trusted for high consequence; a Claude fallback behind `opus-high`. |
| `carbon-sub-high`, `carbon-high` | `complex`, after `neon-sub-high` and `neon-high` | Terminal-Bench 4.1: Carbon high 64.5% ± 3.2%, Neon xhigh 61.2% ± 2.8%. The intervals overlap, so Neon keeps its place. |
| `astra-62-high` | `complex` and `consequential`, after `astra-high` | Trusted for high consequence; the newer Astra has no local outcome yet. |

### The paired run that would move a leader

For each class the run should answer one question, the challenger against the current leader on the same tasks:

| Class | Leader | Challengers |
|---|---|---|
| `ordinary` | `hydrogen-sub-xhigh` | `sol-medium` (the ledger's workhorse), `carbon-sub-medium` |
| `complex` | `neon-sub-xhigh` | `opus-high`, `carbon-sub-high`, `sol-high`, `astra-62-high` |
| `consequential` | `opus-high` | `astra-high`, `astra-62-high`, `neon-sub-xhigh`, `sonnet-high` |
| `small` | `hydrogen-sub-low` | `sol-low`, `sonnet-medium` |
| `extraction` | `fable-low` | `sol-low` |

Sample at least two tasks per class from Orbit and two from an adopted downstream project, chosen from their briefs
before any arm runs, as "Sampling before looking at results" says. Move a profile only on more paired wins than
losses in both projects; otherwise the order stays.

The runner now accepts all five tiers and the subscription small profiles plus both extraction profiles.
Extraction arms are read-only and every observed changed path is a scope violation; run them in a separate
manifest from Antigravity arms. Paid `hydrogen-low` and Mirror `beam-low` remain outside the benchmark allowlist.

### Found work

- A Gemini choice whose Antigravity build is unqualified runs the fixed configuration rather than the next eligible
  profile of its ladder (13 launches in window B).

