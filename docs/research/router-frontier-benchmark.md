# Frontier Router benchmark

Which profile finishes the same historical task on its first attempt, within the declared write scope, and at what cost? The unit of comparison is one **task × profile**. The proposed `orbit-best-guess-v2` ladders need paired observations for each tier. This page records the baseline and the protocol for collecting them. The executable manifest example and field definitions are in the [Router guide](../ROUTER.md#historical-profile-benchmark).

## Baseline evidence

| Source | Observation | What it contributes |
|---|---|---|
| Terminal-Bench 4.1, read 2026-12-02 | Carbon at high with Antigravity resolved 64.5% ± 3.2% of tasks. Neon at xhigh resolved 61.2% ± 2.8%. The Opus 5.5 and Sonnet 5.5 entries use max effort. | A reason to test both Gemini profiles and to retain the native effort and harness in every comparison. The published intervals overlap. [Terminal-Bench leaderboard](https://www.tbench.ai/) |
| Artificial Analysis Coding Agent Index v2.1 | The index equally weights repository implementation, terminal work and repository Q&A across three benchmarks. Terminal-Bench 4.1 is one component. | A prior for sampling different kinds of work. Counting the index and Terminal-Bench as independent replications would double-count terminal evidence. [Index methodology](https://artificialanalysis.ai/methodology/coding-agents-benchmarking/) |
| Orbit ledger, 2026-11-13 through 2026-11-21 | 39 routed launches and 49 kept-default. Both cohorts had zero measured first-pass outcomes. Among landed tasks, 19/29 routed and 7/22 default had known cost. Their known-cost means were $4.65 and $5.23. | Task mix and cost coverage differ. Neither cohort measures cost per independently accepted task. [Ledger comparison and measurement record](router-routed-vs-default.md#comparison) |
| Frontier replay | Fixture providers exercise the runner. Live paired first-pass rates and downstream-project outcomes remain unmeasured here. | Fill this gap with scored trials before changing a ladder. |

## Sampling before looking at results

1. Freeze a manifest of completed tasks from Orbit and at least one adopted downstream project. Record project, pre-implementation commit, contemporaneous brief, write scope, AC commands and suite command. Keep the manifest, harness revision, runner image or toolchain versions, and dependency lockfiles with the results.
2. Within each project, sample **ordinary** bounded implementation or repair work, **complex** work requiring several components to agree, and **consequential** work whose failure affects authority, data integrity or other high-impact behaviour. Classify consequence before complexity. Pick the strata using the historical brief and consequences, before inspecting which profile solved the task. Report the task count in each project/tier cell.
3. Choose tasks that can be completed locally. Test the verifier on both the untouched base and the historical accepted patch. At least one AC should fail on the base and pass on the patch. Use an evaluator-owned assertion or fixture for the requested behaviour. A passing regression suite alone can reward an empty patch.
4. Give every candidate the same tasks, dependency setup, brief, tools available on the machine, and time limit. Keep the provider's native harness and effort with the result. Use a disposable runner account or VM with provider-only logins and no repository publishing credentials, hosting connectors or access to solution history. Keep the reference patch outside the worker.
5. Predeclare the number of independent repetitions. Each invocation runs the full rectangular matrix once. For repeats, rotate profile order across manifests to distribute warm-cache, quota and time-of-day effects. Retain all attempts, including provider failures. Label infrastructure interruptions and any replacement matrix explicitly.

## Reading the comparisons

Pair rows by project, task, base and brief digest within a repetition. Compare each challenger to the current tier leader on the **same tasks**. Report both passed, challenger only, incumbent only and neither. Give counts beside percentages. With repeated runs, estimate uncertainty by resampling tasks within project/tier and keeping all of a task's arms and repetitions together. A pooled percentage can hide a reversal in a downstream project.

Rank first on first-pass completion. Inspect individual failed ACs, suite failures, scope violations and denials, especially on consequential tasks. Compare median model wall time and measured token buckets on the paired rows. For cost per accepted task, sum all measured attempts' estimated cost, including failures, and divide by the first-pass count **only on a cohort with complete, comparable cost coverage**. Report unknown when the denominator is zero or prices are missing. Report agent confidence separately and compare it with observed success over many trials.

A ladder proposal should name the tasks, builds, repetition count, paired wins and losses, missing receipts and cost coverage that support moving a profile in that tier. A small or mixed result leaves the order unresolved. Public rankings and the fixture suite supply no local first-pass measurements.
