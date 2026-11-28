# Cutting Orbit's CI while the product repository keeps its cadence

[Documentation index](../README.md)

Investigated 2026-11-11 against `94c44c38`. The question: how can Orbit spend far less on GitHub Actions while the
product repository that has adopted it keeps landing at its own pace, and which of the ways is worth its risk? This
report measures the current month, replays every red run on `main` against each candidate reduced check, costs ten
options from that baseline, and ends with the decision put to the operator. **No path is chosen here, and no
workflow, budget, runner, variable or repository setting was changed.** Every read is a `gh api` call or a git
command listed under "Queries used"; the replay is in the [JSON record](orbit-ci-reduction.json).

The short answer. Orbit's spend is $1.15 per landed pull request in the regime that began on 2026-11-06, about $21 a
day and about $640 a month at that pace. The $500 ceiling leaves Orbit between $87 and $172 a month once the product
repository's cadence is paid for, so the cut has to be at least three quarters. The replay of 35 red runs found no
case where a merge's own change broke a test the pre-screen had not run: the reds were 21 flakes, 8 interactions
between pull requests that were each green alone, 1 macOS-only defect, 3 environment failures and 2 cancellations.
That is the evidence that `main` can run less than the full suite per merge once a floor runs on the current base
and the scheduled full run keeps gating versions. The options that change no gate take Orbit to about $270 a month;
the gate change takes it to about $175, which fits the ceiling at the October product pace and not at November's;
only compute elsewhere fits at both.

## Measured baseline

### The bill, 2026-11-01 to 2026-11-11 03:51 UTC

From `GET /enterprises/{slug}/settings/billing/usage?year=2026&month=11` and the same path under
`/organizations/{org}/settings/billing/usage`, read 2026-11-11. The product repository is one repository; its
numbers are aggregates and it is not named. Rates are $0.006 a Linux minute and $0.062 a macOS 3-core minute.

| Repository / SKU | Runner minutes | Gross | Discount (included usage) | Net |
|---|---:|---:|---:|---:|
| Orbit / macOS 3-core | 3,986 | $247.13 | $153.88 | $93.25 |
| Orbit / Linux | 21,436 | $128.62 | $56.25 | $72.36 |
| Product repository / Linux | 23,705 | $142.23 | $89.86 | $52.37 |
| The lander's acceptance scratch repository | 125 | $1.03 | $0.00 | $1.03 |
| All Actions, enterprise scope | | **$519.10** | **$300.00** | **$219.09** |

- **The allowance is $300 of usage a month, shared across the enterprise, and it ran out on 2026-11-05.** The
  discount rows stop that day for both repositories. Orbit consumed $210.13 of the $300 (70%), the product
  repository $89.86. GitHub's billing pages say nothing about splitting included usage between repositories or
  reserving it for one ([set-up-budgets](https://docs.github.com/en/billing/how-tos/set-up-budgets),
  [budgets-and-alerts](https://docs.github.com/en/billing/concepts/budgets-and-alerts), read 2026-11-11): included
  usage is drawn first by whoever runs first, and budgets count only the metered usage after it.
- **Included usage applies to macOS in dollars, not minutes.** The macOS rows carry a discount, so the allowance is
  a dollar value and a macOS minute draws ten times what a Linux minute does. This is measured, not from a page.
- **Two stop budgets overlap today, and no repository budget exists.** `GET /enterprises/{slug}/settings/billing/budgets`
  lists an Actions budget of $250 at enterprise scope with "stop usage" on; `GET /organizations/{org}/settings/billing/budgets`
  lists an Actions budget of $200 at organization scope with "stop usage" on, and three $10 budgets for Codespaces,
  Packages and LFS. Net Actions usage is $219.09, above the organization budget, and nothing is blocked, which fits
  GitHub's rule that a budget counts usage only from its creation. Which budget blocks first cannot be read from the
  API, since it does not expose creation dates. GitHub advises against overlapping budgets for this reason.
- Orbit's billing cache (`~/.cache/orbit/tokens-gh-billing.json`, 2026-11-11 00:50 UTC) reads the enterprise scope:
  gross $518.35, net $218.35, budget $250, `blocked: false`, `repo_budgets: []`.

### The product repository's cadence and share

| Window | Merged pull requests | A day | Actions gross | Gross per landing | Runs |
|---|---:|---:|---:|---:|---|
| October 2026 | 685 | 22.1 | $327.97 | $0.48 | from [the October investigation](actions-cost-2026-10.md) |
| 2026-11-01 to 11-10 | 161 | 16.1 | $137.70 | $0.86 | 326 pull-request, 166 merge-group, 151 push and 36 scheduled runs to 11-11 |

Its cost per landing rose from October, so its monthly rate is somewhere between the two:

| The product repository at | Its month, gross | **Left for Orbit** under the $500 ceiling |
|---|---:|---:|
| the October pace | $328 | $172 |
| the November pace (10 days scaled to 30) | $413 (estimate) | $87 |

Both figures are gross, as the ceiling is: the operator set $500 as the $300 allowance plus a $200 budget. Nothing in
Orbit's control changes the product's share. A hard stop at enterprise or organization scope stops it too.

### Orbit's runs in the current regime

The regime is four days old: since 2026-11-06 a pull request runs the pre-screen (affected tests plus a
ten-file floor on one Ubuntu runner, `PRESCREEN_FLOOR` in `ops/test_affected.mjs`, under a 20-minute budget,
`PRESCREEN_BUDGET_MS`), a push to `main` runs three Ubuntu shards and the Darwin subset (17 files,
`tests/fixtures/darwin-tests.json`), and the full macOS suite twice a day on the schedule (`cron` lines in
`.github/workflows/test.yml`). All figures below are from the `test` workflow's runs and their job lists, rounded up
to the minute per job as GitHub bills; the five whole days 2026-11-06 to 11-10 sum to $106.54 against $106.73 billed.

| Run path | Runs | Linux minutes, median | macOS minutes, median | Cost, median |
|---|---:|---:|---:|---:|
| Push to `main`, full matrix, green | 59 | 68 | 5 | $0.72 |
| Push to `main`, full matrix, red | 11 | 62 | 5 | $0.68 |
| Push to `main`, backlog only | 13 | 5 | 0 | $0.03 |
| Push to `main`, verified reuse | 4 | 2 | 0 | $0.01 |
| Pull request, pre-screen, green | 66 | 12 | 0 | $0.07 |
| Pull request, fell open to the full Linux matrix | 43 | 64 | 0 | $0.38 |
| Pull request, backlog only | 20 | 6 | 0 | $0.04 |
| Pull request, failed in `scope` (body lint) | 26 | 2 | 0 | $0.01 |
| Scheduled full macOS run | 7 | 2 | 19 | $1.19 |
| Requested full macOS run (`workflow_dispatch`) | 12 | 2 | 20 | $1.25 |
| `land/**` batch run | 9 | 69 | 5 | $0.72 |

| 2026-11-06 to 11-10 | Runs | Cost | A day | A month at this pace (estimate) |
|---|---:|---:|---:|---:|
| Pushes to `main` | 87 | $49.18 | $9.84 | $295 |
| Pull requests | 164 | $29.86 | $5.97 | $179, of which $44 was macOS on pull requests in the morning of 11-06, since removed |
| Requested full macOS runs | 11 | $13.52 | $2.70 | $81 |
| Scheduled full macOS runs | 9 | $7.86 | $1.57 | $47 |
| `land/**` batches | 9 | $6.12 | $1.22 | $37 |
| **All** | 280 | **$106.54** | **$21.31** | **$640** |

- **Cost per landed pull request: $1.15** in those five days ($106.73 gross over 93 merged); $1.52 over
  2026-11-01 to 11-10 ($365.34 over 241), when macOS still ran on pull requests. The steady state after the 11-06
  changes is about $20 a day, $600 a month (estimate).
- **Full runs per landing.** 89 pushes to `main` since 2026-11-06 12:00 UTC for about 100 landings: 72 ran the full
  matrix, 13 the backlog checks, 4 reused a pull request's run. **Verified reuse on `main` is 4 of 76 (5%)**, down
  from 32% in late October: exact-commit reuse needs the landed commit to be the tested one, which a merge commit
  never is. 162 pull-request runs for the same landings, 1.6 per landing; 17 were cancelled by a later push.
- **The pre-screen fell open 37% of the time.** Of 115 non-backlog pull-request runs that reached a Linux job, 43
  ran the full three-shard matrix instead of the one-runner pre-screen, at $0.38 against $0.07. The `scope` logs
  give the reason: 38 selections predicted over the 20-minute budget (73 to 123 files selected), 5 changed
  `test.yml`, 2 named an unmapped runtime file. The map routes broadly, so half the suite is "affected" by a typical
  runtime change.
- **Catch-up merges.** Over 501 landings 2026-10-26 to 11-11, 90 (18%) carried at least one merge of `main` into the
  branch, 132 merges in all. Replaying each with `git merge-tree --write-tree`: **19 were real conflicts (14%)**,
  113 merged clean, and 23 shared no changed file with `main` at all. The shared files were `CHANGELOG.md` (53,
  none since fragments), `docs/REVIEW.md` (32), the coverage map (31) and `docs/OPS-MENU.md` (27). Since the
  brief's rule changed on 2026-11-06 ("merge the base only on a conflict", `1b48bfcf`), 100 landings carried 27
  catch-ups, 5 of them conflicts. The rule-bypass guard refuses a merge for being behind only when the ruleset
  requires an up-to-date branch, which Orbit's does not (`plugin/lib/rule-guard.mjs`). Each catch-up now costs a
  pull-request run of $0.07 to $0.38, not the $1 full run it cost in October.
- **Landings by what they change** (first-parent merges to `main`, 2026-11-01 to 11-11, 247): runtime 158 (64%),
  task files only 59 (24%), docs only 24 (10%), tests and docs 6 (2%). Since 11-06 12:00 UTC: 72, 18, 6 and 4 of 100.
- **The suite**: 321 test files; the timing snapshot of 2026-11-06 (275 files) sums to 54.9 serial Linux minutes,
  of which the floor is 4.1 (`scan.test.mjs` 147 s, `backlog-cli.test.mjs` 61 s) and the 20 longest files are 52%.
- **Versions**: 19 tagged in the window, from 105 runs of the version workflow; it tags a version only after a
  scheduled or requested full run passed on `main` and the commit's own push run passed `ci-ok`.
- **Reds on `main`**: 29 of 453 pushes to `main` ended red or cancelled, 2 of 9 `land/**` batches, 1 of 9 scheduled
  and 3 of 12 requested full runs. A push to `main` is never cancelled by a later push (the concurrency group is the
  commit); the three cancellations were a hang, a stop and one unexplained.

### The replay: what the red runs were, and what each candidate would have caught

Every red run of the `test` workflow that was not a pull-request run, 2026-10-27 to 2026-11-10: 35 runs. For each,
the failing files were read from the job logs (`CI_TIMING` lines and `not ok` locations), the merge was diffed
against its first parent, and the verdict was taken from the error text and the commit that cleared it. Selection
was replayed three ways: `selectAffected` with the coverage maps as they were at the merge, with the maps on `main`
today, and with **recorded coverage**: each failing test file run locally under `NODE_V8_COVERAGE`, which follows
every Node child process, to list the repository files it loads, then asking whether the merge changed any of them.
Recorded coverage does not see zsh or shell scripts, and one file (`ops-ui.test.mjs`) hung under instrumentation
and was recorded only in part. The full record is [orbit-ci-reduction.json](orbit-ci-reduction.json).

Replay totals: 35 red runs; 21 flake; 8 interaction; 1 real; 3 environment; 2 cancelled; 0 with the failing test in the merge's own diff.

| Verdict | Runs | What it was |
|---|---:|---|
| Flake | 21 | Teardown races (`ENOTEMPTY` while a fixture monitor still wrote: 8), launch-spacing timing (4), readiness waits on macOS (3), a lock held 111 ms against a 100 ms rule, a 240 s timeout, fixture contention (2), and two with no fix that passed on the next tip. 14 were cleared by a later fix to the test, not to Orbit. |
| Interaction | 8 | Two pull requests each green alone broke a check together: a scanner rule against a test that landed beside it (`static-safety` R2 at #915, `no-clock-coordination` R4 at #928), a docs line pin that moved when another pull request changed `ops/agents.zsh` (#1147, and the lander's batch of 2026-11-10), the fence test expecting `pack_revision` after a neighbour landed (#1180, #1181, #1182: three consecutive reds, one break), and a process-start budget exceeded on both platforms (#788). |
| Real | 1 | A macOS-only behaviour defect (seedling consent hangup, #983), fixed in code the next day. |
| Environment | 3 | The 360-minute macOS hang, the account halt of 2026-10-30, and every shard dying in setup when the hosted image moved to Ubuntu 26.04. |
| Cancelled | 2 | No verdict. |

**Miss rate per candidate**, counted over the 9 runs that were a real break or an interaction (the flakes would not
have been run by a smaller check, which is not a miss). A miss is a break the candidate check leaves for the next
full run to find.

Real or interaction: 9 runs; the pre-screen with today's map caught 5 and missed 4; recorded coverage caught 3; 4 failed only in the floor; 1 failed on macOS alone.

| Candidate | Would have caught | Missed | Miss rate | What the misses were |
|---|---:|---:|---:|---|
| **Required check reduced**: the pre-screen on the pull request, no full run per merge on `main`, the full suite on the schedule | 5 of 9 | 4 | 44% of breaks, 4 of 453 pushes (0.9%) | The fence interaction (one break, three runs) and the macOS-only defect. The 4 floor failures count as caught only if the floor runs on the current base at landing, since each pull request's own pre-screen ran on an older base. |
| **Change lanes** (docs and tests skip the full run on `main` too) | 2 of 2 lane merges were flakes | 0 | no break in the window; 1 in the audit's longer window (#915, a scanner) | The lane never saw a real break. Its saving is 10% of landings. |
| **Test selection with today's map**, on `main` per merge, with the floor | 5 of 9 | 4 | 44% | As above; 3 of 35 red runs fell open to the full matrix anyway (95 and 14 changed files, one unmapped file). |
| **Test selection with recorded coverage** | 3 of 9 | 6 | 67% | Worse than the map: the two scanner breaks and the docs line pin read files by path and grep them, which coverage never sees, and the colliding file of an interaction is on `main`, not in the diff. Recorded coverage improves the map only for a change's own loaded modules. |
| **macOS placement**: Darwin subset on landing, full suite on the schedule | 10 macOS-only reds: 9 flakes | 1 | 1 real macOS-only defect in 16 days, outside the subset | Found by the next scheduled run, within 12 hours, and the version gate keeps it off machines. The subset itself caught nothing in 77 jobs ([the audit](pr-pipeline-audit-2026-11.md)). |

What this says: the earlier estimate of "about 2% real misses" for selection (docs/plans/target-architecture.md,
section 4) was about a change's own tests, and on these 16 days that rate is 0 of 35. The risk of a smaller check on
`main` is a different one: **mid-air collisions**, which no check on the pull request can see, and which a floor on
the current base catches when the collision is a repository-wide rule (4 of 5 breaks here) and the schedule catches
otherwise (the fence, within 12 hours). The design map records the same mechanism (SEAG-23-MID_AIR_COLLISIONS) and the
same remedy (SEAG-23-OPTIMISTIC_SUBMIT_BUILD_COP: a fast subset before submit, the rest after, rollback preferred).
The project map holds eight earlier selection misses (PH024775CF34CF97B35708-S1, PHBEEC2193C568859F50C4-S1,
PH2457199DE4D1DDCE7927-S1, PHC74C2B97C448CBE6B12A-S1, PH717504EDB9925231B94D-S1, PHF52D804AD94CAD6A117B-S1,
PH9F01B7B59B67C088FCFE-S1, PH0F272F9C5D65F9941ABE-S1), all of a docs test or a guard that reads a file by path or
greps runtime files; each was fixed with a map row or a selection rule, and the floor now carries the scanners.

### Queries used

```sh
repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner); owner=${repo%/*}
gh api "organizations/$owner/settings/billing/usage?year=2026&month=11"      # by repository and SKU, gross/discount/net
gh api "organizations/$owner/settings/billing/budgets"                        # scope, amount, stop setting
gh api "enterprises/<slug>/settings/billing/usage?year=2026&month=11"         # the slug is in ~/.cache/orbit/tokens-gh-billing.json
gh api "enterprises/<slug>/settings/billing/budgets"
gh api --paginate --slurp "repos/$repo/actions/runs?per_page=100&created=2026-11-06..2026-11-11"   # under 1,000 a window
gh api "repos/$repo/actions/runs/<id>/jobs?filter=latest&per_page=100"       # one call per run; minutes = ceil((completed - started) / 60 s) per job with steps
gh api --allow-escape-sequences "repos/$repo/actions/jobs/<job>/logs"        # failing files: CI_TIMING {"success":false}; fall-open reasons: "test affected:" lines of scope
gh api "search/issues?q=repo:<owner/name>+is:pr+is:merged+merged:2026-11-01..2026-11-10&per_page=1" --jq .total_count   # landings, either repository
gh api "repos/<owner/product>/actions/runs?created=2026-11-01..2026-11-11&event=merge_group&per_page=1" --jq .total_count
git log origin/main --first-parent --since=2026-10-26 --format='%H %P|%cI|%s'   # landings; a two-parent commit in p1..p2 is a catch-up
git merge-tree --write-tree --quiet <branch side> <main side>                   # exit 1 means the catch-up resolved a real conflict
NODE_V8_COVERAGE=<dir> node --test tests/<failing>.test.mjs                     # recorded coverage: file:// URLs under the repository, tests/ excluded
```

The runs, jobs and logs were cached outside the repository. The replay script's logic is described above; its
outputs, with the verdicts and the three selections per run, are the JSON record.

## Options

Each option: how it works, what it costs Orbit a month from the baseline (gross, at the current regime's 18.6
landings a day and $600 a month steady state; every figure here is an estimate from the measured per-path costs
unless it says measured), its evidence, and why it might be wrong. "Today" is the regime of 2026-11-06.

### Budget split

**How it works.** A repository-scoped Actions budget on Orbit with "stop usage" on, so Orbit's workflows stop at its
amount while the product repository's go on; the enterprise and organization budgets raised or set to alert only,
so that neither stops both. GitHub documents repository scope and the stop setting
([set-up-budgets](https://docs.github.com/en/billing/how-tos/set-up-budgets)); the same page says usage counts
toward every applicable budget and any exhausted stop budget blocks, and advises against overlapping them.

**Cost to Orbit a month.** No change to spend: $600. It caps the damage instead. Orbit's cap would be $87 to $172
(what is left of $500 after the product), which at $1.15 a landing is 75 to 150 landings a month, 2.5 to 5 a day,
against 18.6 today. So the split alone does not fit Orbit's cadence; it protects the product's.

**Evidence.** Measured: no repository budget exists, two stop budgets overlap, and the allowance ran out on 11-05 with
Orbit having drawn 70% of it. The allowance cannot be reserved for the product: the pages say nothing of the kind,
and included usage was drawn by both repositories in creation order of usage.

**Why it might be wrong.** A budget counts only usage after its creation, so a mid-month budget starts from zero.
`billingReading` in `ops/tokens.mjs` reads repository budgets (`repo_budgets`), so the TOKENS pane and the drain's
hold would see the cap; the lander's governor reads the enterprise scope. Orbit's agents stopped by the cap still
hold the product's merge queue nothing, but a stopped Orbit means no `orbit update` of a fix for the product's
agents until the next month or a budget change.

### Required check reduced

**How it works.** `ci-ok` on a pull request stays the pre-screen. The push to `main` no longer runs the full matrix
per merge; it runs the pre-screen's selection and floor on the landed tree (so a collision with a repository-wide
rule is caught on the current base), and the full suite, both platforms, runs on the schedule twice a day and on
request, as the macOS suite does now. The version gate (`version.yml`) is unchanged: a version is tagged only after a
green scheduled or requested full run. The base verdict (`chain/base-verdict.mjs`) and the green-base gate read the
last green full run instead of the last push run.

**Cost to Orbit a month.** Pushes to `main` fall from $295 to $32 to $65 (a selection run at $0.07, or $0.38 when
it falls open, on 15 runtime landings a day), and the schedule gains the Linux suite, 2 × 3 shards × 22 minutes ×
$0.006 × 30, about $25. The Darwin subset leaves landing with it, since the selection run is Linux only. About
$360 to $390 on its own; with the no-gate cuts, about $175 (combination B below).

**Evidence.** The replay: 0 of 35 reds were a selection miss of the merge's own change; 5 of 9 real breaks fail in
the floor or a selected file; the fence interaction (1 break, 3 runs) and the macOS-only defect (1) would wait for
the schedule, at most 12 hours. The audit's open question (section "What is still not known") is answered by that
table. Prior art: SEAG-23-PRESUBMIT_FAST_RELIABLE_ONLY and SEAG-23-OPTIMISTIC_SUBMIT_BUILD_COP (design map, the
Software Engineering at Google chapter: considered opinion, not Orbit's data); Stripe runs about 5% of its suite per
build on recorded coverage, with the failing tests always rerun and no main-branch full run named
([Stripe](https://stripe.dev/blog/selective-test-execution-at-stripe-fast-ci-for-a-50m-line-ruby-monorepo), a
first-hand account at a far larger scale).

**Why it might be wrong.** Sixteen days and one break is thin: the 44% miss rate is 4 runs. A red found by the
schedule holds every version for up to 12 hours plus the fix, and BATCH's green-base gate reads a stale verdict until
the next full run; PH58279B542BA7EB551FFC-S1 (project map) ordered an earlier skip on `main` only while the pull
request kept full proof, which this gives up. The 37% fall-open rate means a third of `main` runs would still cost
$0.38. It changes `ci-ok`'s truth table, the proof reader and the gate, the largest build on this list.

### Change lanes

**How it works.** A pull request that changes only docs, task files and tests runs the tests those files route to
(the map already routes docs to the tests that read them) and the floor; the push to `main` for it runs the same,
not the full matrix. Task files already have this lane (the `backlog` job, $0.03). The lane must leave out the
scanner-bearing files and run the floor on the current base, since #915 broke `main` through a repository-wide
scanner from a tests-only change ([the audit](pr-pipeline-audit-2026-11.md)).

**Cost to Orbit a month.** Docs and tests are 10 of 100 landings since 11-06, 12% in November: about 2 full runs a
day saved on `main`, $0.72 each, about $40 a month; the pull request side already runs the pre-screen. Under the
reduced required check the lane saves nothing further.

**Evidence.** Measured: 108 of 495 tests-and-docs pull requests in the audit failed as often as runtime ones (57%);
in this replay the 2 lane merges that went red on `main` were both flakes. The project map holds a convention against
treating docs-only diffs as grounds for skipping (PHDDDD98890621D8C70EA4-S1) and three incidents of a docs test
missed by selection, all since fixed by map rows.

**Why it might be wrong.** $40 a month for a new class boundary that the audit found does not behave like a cheap
class. It is only worth building as part of the reduced required check, where it is the same mechanism.

### Test selection

**How it works.** Two sources. Today's map (`tests/fixtures/review-coverage.json` and the extra maps) is a hand-kept
file-to-test table plus rules in `ops/test_affected.mjs`. Recorded coverage would instrument each test's run
(`NODE_V8_COVERAGE`, as in the replay) to learn which repository files it loads, and select from that; Stripe and
Datadog ([Test Impact Analysis](https://docs.datadoghq.com/tests/test_impact_analysis/), vendor documentation) both
select from recorded coverage and keep a no-skip override and full runs on the default branch.

**Cost to Orbit a month.** Selection is what the pre-screen already does on pull requests. The money is in two
places: putting it on `main` (the option above) and stopping the fall-open. Recorded coverage would select fewer
files than the map (the map routes 73 to 123 files for a typical runtime change, over budget), which is where the
37% fall-open rate comes from: at $0.31 extra per fallen-open run, about $80 a month. Sharding the pre-screen over
two runners or raising the budget gets most of that without recorded coverage.

**Evidence.** Measured: 0 selection misses of a change's own tests in 35 reds; 8 earlier misses in the project map,
all docs tests and guards, fixed by rows and rules. Recorded coverage caught 3 of the 9 real breaks against the
map's 5, because the scanners and docs pins read files by path and interactions are not in the diff. Recorded coverage misses zsh (`ops/*.zsh`, `install.sh`) and
anything a test reads by path rather than loads, which is exactly the class the map's misses were.

**Why it might be wrong.** A coverage index has to be rebuilt as the suite changes and stored somewhere CI can read;
Stripe rebuilds it per build. For a 321-file suite the map plus rules has done the job with a floor for the
repository-wide tests; the cost of recorded coverage is a build, not a saving.

### macOS placement

**How it works.** Five placements: on every pull request (October, rejected), on every push to `main` (the Darwin
subset today, 5 minutes), on the schedule only (CH-MWBIV9JIE0RZ, approved, not yet landed), by path (a crude regex
found 20 of 120 pull requests macOS-sensitive; not validated), or off hosted runners through `CI_MACOS_RUNNER`.
`MACOS_ON_PR` is the rollback for the first.

**Cost to Orbit a month.** The subset on landing is $0.31 × 15.6 landings a day, about $145 (the audit measured
$157 at its pace). The schedule is $47 and requested full runs $81, both measured over 11-06 to 11-10. Schedule-only
saves $145; stopping hand-requested runs in favour of the schedule saves most of the $81 (one or two requests a day
are agents waiting for a version; T-MWAJ5WWUXXIW is the version-when-late fix); an owned Mac removes the rest.

**Evidence.** Measured: the subset failed in 0 of 77 jobs (the audit); in this replay, 10 macOS-only reds were 9
flakes and 1 real defect, and that defect (#983) is outside the subset, so the subset would not have caught it
either. The scheduled run finds it within 12 hours and the version gate keeps it off machines.

**Why it might be wrong.** One real defect in 16 days is the sample. October's rejection of main-only and nightly
macOS was made when a macOS-only failure landing on `main` blocked work through the green-base gate; with versions
tagged only from a green full run (T-MW1RBMCMXLC3, done) the gate's cost moved from "work blocked" to "a version
delayed", which is the change that reopens the question.

### Test pruning

**How it works.** Delete, merge or move to the schedule the tests that cost most and prove least, keeping the guards
that enforce policy. The 20 longest files are 52% of the serial Linux minutes; `scan.test.mjs` alone is 147 s and
runs in the floor of every pre-screen, as shard 1's named step on every push to `main`, and in the backlog job.

**Cost to Orbit a month.** A 25% cut in Linux minutes is worth about $0.10 of a $0.72 full run and $0.02 of a
pre-screen: about $90 a month today, less under the reduced check. Fixing the flaky fixtures is worth more: 21 of 35
reds were flakes, each a red `main` that blocked the green-base gate and bought a rerun or a fix round, about one
full run a day, about $20 to $40 a month and the hours `main` spent red.

**Evidence.** [Test efficiency](test-efficiency.md) cut one fixture family by 22% with real effort; suite growth
outran it (197 files on 10-30, 321 now). The replay names the flaky fixtures: `ENOTEMPTY` teardown races in the
routing and gate tests (8 runs, fixed by awaiting the fixture's monitor), drain launch spacing (4), readiness waits
on macOS (3).

**Why it might be wrong.** Pruning is hygiene with a small ceiling on cost; its value is the flake fixes, which
shorten red time rather than spend. A test moved to the schedule is a test whose break is found 12 hours later.

### Fewer or batched landings

**How it works.** Several pull requests tested on one tree: the lander (`orbit land`, batches of up to 3, a 20-minute
fill wait), a vendor queue that batches and bisects (Mergify, Trunk; vendor pages), or fewer pull requests (one
mint folded into its finder's pull request, which the found-work rule already does). GitHub's own queue does not
combine `merge_group` builds (its page says so, read 2026-11-11), so it removes catch-up rounds, not runs.

**Cost to Orbit a month.** Measured on the lander's one day: 9 batch runs for 9 landings, no saving. At 15 runtime
landings a day in perfect batches of 3, pushes to `main` would fall from $295 to about $100; at the measured
arrival of 0.8 pull requests an hour against a 27-minute run, the replay in the audit puts the saving near zero
and the wait at 20 minutes. Grouping minted tasks saves about $4 a month.

**Evidence.** The audit's replay of 2026-11-10 under four policies; the comparison repository's queue, which halved
catch-ups and saved no run. A batch is a tested tree landed by fast-forward, which is what exact-commit reuse on
`main` needs and the 5% reuse rate shows merge commits never get.

**Why it might be wrong.** Batching pays only when more than one pull request arrives per run; at today's volume it
costs latency for nothing. A batch's middle commits are untested alone, and a red batch needs bisection. The lander's
fixes (EN-MWBIJKL3KCMK) are worth landing for the fast-forward and the catch-up removal, not for runs.

### Compute elsewhere

**How it works.** An owned or rented Mac registered through `CI_MACOS_RUNNER` (unset today; CH-MWBIV9V2KUIT
restricts it to code already on `main`); a self-hosted Linux runner for the shards (CH-MV9F0FMXJBYP, deferred);
or a machine that runs the suite away from Actions and posts a status. The idea note's survey (2026-11-05) priced a
rented Mac at $109 to $171 a month flat, cheap Linux at $68 to $128 (Hetzner, Ubicloud, RunsOn, Namespace; vendor
pages), and found no vendor that documents AppArmor and bubblewrap, which `test.yml`'s shards install.

**Cost to Orbit a month.** Hosted macOS is $9.10 a day today ($145 subset, $47 schedule, $81 requests): an owned
Mac removes about $270 for the price of the machine and its upkeep, $125 after schedule-only. Hosted Linux is about
$12 a day: moving the shards removes about $360 and leaves about $15 of control jobs. Both moved: about $15 plus the
machines; GitHub's postponed $0.002 a minute self-hosted charge would add about $90 if reinstated (changelog of
2025-12-16, "postponing", no new date).

**Evidence.** October's capacity analysis: one Mac slot at 100% could not serve 125 macOS jobs a day; at today's 15
to 20 it serves them at under 50% if always on. No machine has been qualified; `CI_MACOS_RUNNER` is unset. The
rule that a self-hosted runner never runs a pull request's code holds (CH-MWBIV9V2KUIT).

**Why it might be wrong.** An offline runner has no hosted fallback and queues for up to 24 hours; a machine at the
operator's desk is a trust boundary and a single point of failure for every landing. It is the only option that
reaches the ceiling if the product repository stays at its November pace, which is why it is ranked, not dismissed.

### Release gate

**How it works.** Already built (T-MW1RBMCMXLC3, done): `version.yml` tags a version only after a scheduled or
requested full run passed on `main` and the commit's push run passed `ci-ok`; `orbit update` moves a machine only to
an eligible version (checks green, not revoked, not reverted; `lib/versions.mjs`, docs/OPS-MENU.md "Orbit's
versions"). The plugin and the shell layer on every machine, including the product's agents, come from that version.

**Cost to Orbit a month.** None; it costs the two scheduled runs that exist anyway. It is what makes every other
reduction safe for the product: a break that a smaller check lets onto `main` is still not a break any machine runs
until a full run has passed on it.

**Evidence.** Measured: 19 versions in the window, 86 version runs skipped because the run was not a full one or the
tip already had one. The replay's 4 would-be misses would each have been found by the next scheduled run and never
tagged.

**Why it might be wrong.** The gate holds versions, not `main`: the product's own BATCH runs read Orbit from the
installed copy, which is a version, so they are safe; a session in Orbit's dev copy is not. A late or dropped
scheduled run (7 of 9 slots ran in the audit's week, up to 8.5 hours late; T-MWAJ5WWUXXIW) delays a fix as well as a
break. The gate says what the suite covers, nothing more.

### Forge

**How it works.** Entire, GitLab, Forgejo, Gitea, Graphite or Cursor Origin in place of or over GitHub.

**Cost to Orbit a month.** No change: compute is the cost wherever it runs. Entire's pricing page charges for agent
tokens only and lists no CI price (read 2026-11-11); a mirrored repository keeps GitHub as the upstream with its
checks, so the Actions bill stays. GitLab's macOS runners are beta at a cost factor of 6; Graphite is a $40-a-user
layer over GitHub. The idea note of 2026-11-05 reached the same verdict; this confirms rather than repeats it.

**For T-MVX1DOVHF083.** The CI-cost reason for looking at Entire is closed; its other reasons (delay, agent-human
collaboration) stand on their own and are not evidence for this decision.

### Other

Four things this task's body does not name, found in the baseline:

1. **Fix the flaky fixtures.** 21 of 35 reds. Each cost a rerun or fix round and a red `main` that blocked the
   green-base gate. The teardown race (`ENOTEMPTY`: await the fixture's monitor before removing its HOME) is one
   pattern in four test files; three fixes have landed since 11-07. About $20 to $40 a month and most of the hours
   `main` is red. No gate changes.
2. **Stop hand-requested full macOS runs.** 12 `workflow_dispatch` runs in five days, $81 a month, mostly agents
   asking for a version sooner. T-MWAJ5WWUXXIW (a version when the schedule is late) removes the reason.
3. **Shard or re-budget the pre-screen.** 38 of 43 fall-opens were over the 20-minute budget; a second pre-screen
   runner at the same minutes costs the same money and halves the wall time, so the full matrix at $0.38 runs only
   for an unmapped file or a workflow change. About $80 a month. Alternatively raise `PRESCREEN_BUDGET_MS`; the
   pre-screen job's 25-minute bound then has to rise too.
4. **Linux concurrency and runner class.** `tests/helpers/ci-shard.mjs` runs one file at a time on a 2-core runner;
   two at a time measured 1.5 to 1.7 times faster in [gate reachability](gate-reachability.md) and was held back for
   flakiness. Arm64 Linux is $0.005 a minute against $0.006 (GitHub's price list, read 2026-11-11), 17% off every
   Linux minute, unmeasured for speed. Together about $100 a month today; each is a one-line change with a flake
   risk that the fixture fixes above lower.

Searched and set aside: local sign-off (Rails 8.1's `gh-signoff`), rejected in the idea note because the agents share
the signing machine; caching (`actions/cache` for `npm ci`) saves about a minute a job, under $10 a month, and proves
nothing about the tree; a paths filter on the workflow, which would leave the required check pending.

## Comparison

Orbit per month is gross at 18.6 landings a day, an estimate from the measured per-path costs unless marked
measured; the ceiling leaves Orbit $87 (November product pace) to $172 (October pace). Product cadence is the effect
on the product repository's landings. Time to find a break is the worst case for a break the option lets past.
Effort is relative. Reversal is how the option is undone.

| Option or combination | Orbit per month | Product cadence | Time to find a break | Gates changed | Effort | Reversal |
|---|---:|---|---|---|---|---|
| Today (measured, 11-06 to 11-10) | $640 measured; $600 steady state (est.) | none, until a shared budget stops both | about 25 min (the push run) | none | none | n/a |
| Budget split | $600 (est.); Orbit capped at $87 to $172 | protected from Orbit; stopped only by its own share | unchanged | none | low (operator, billing page) | delete the budget |
| Required check reduced (selection + floor on `main`, full suite 2×/day) | $360 to $390 (est.) | none | up to 12 h for a collision outside the floor (1 break in 16 days) | `ci-ok` truth table, proof reader, green-base gate reads the last full run | high | restore the matrix condition in `test.yml`; one revert |
| Change lanes | $560 (est.) | none | up to 12 h for a lane change (0 breaks in 16 days, 1 in 31) | the classifier and `ci-ok` | medium | revert |
| Test selection: recorded coverage | $600 (est.; the saving is the fall-open, $80) | none | unchanged | the selector's source | high | keep the map |
| Test selection: shard or re-budget the pre-screen | $520 (est.) | none | unchanged | none | low | one constant |
| macOS placement: schedule only (CH-MWBIV9JIE0RZ) | $455 (est.) | none | up to 12 h for a Darwin-only defect (1 in 16 days) | the subset condition in `test.yml`, behind a flag | low (built, not landed) | the flag |
| Test pruning and flake fixes | $560 (est.) | none | unchanged | none | medium, ongoing | n/a |
| Fewer or batched landings (the lander, fixed) | $600 at today's arrivals; $400 at perfect batches (est.) | none | unchanged | landing path, `land/**` runs | medium (in progress) | `landing.authority: agents` |
| Compute elsewhere: owned Mac | $330 + the Mac (est.) | none, unless the Mac is down | unchanged | runner label only | medium, plus a machine | unset `CI_MACOS_RUNNER` |
| Compute elsewhere: Mac and Linux | $15 + machines (est.) | none, unless a machine is down | unchanged | runner labels | high | unset the variables |
| Release gate | $600 (no change) | none | n/a: a break never reaches a machine untested | none (built) | done | n/a |
| Forge | $600 (no change) | none | unchanged | everything that uses `gh` | very high | n/a |
| **A: no gate change** (schedule-only macOS, no hand-requested runs, pre-screen sharded, flake fixes, budget split) | **$270 (est.)** | protected | unchanged for Linux; 12 h for Darwin-only | none | low | each piece alone |
| **B: A + required check reduced** | **$175 (est.)** | protected | up to 12 h for a collision outside the floor | `ci-ok`, proof reader, gate | high | restore the matrix |
| **C: B + owned Mac** | **$120 + the Mac (est.)** | protected | as B | as B, plus the runner label | high, plus a machine | unset the variable |
| **D: A + Linux and Mac elsewhere** | **$20 + machines (est.)** | protected | unchanged | runner labels | high, plus machines | unset the variables |

A alone does not reach the ceiling at either product pace. B reaches it at the October pace with no margin, and
not at November's. C and D reach it at either pace and depend on machines the operator provides.

## Risks to the product

**How a break in Orbit reaches the product repository's agents.** A merge lands on Orbit's `main`. The scheduled or
requested full run passes on that tip and `version.yml` tags a version. `orbit update` on each machine moves the
installed copy (`~/orbit`) to the newest eligible version; the shell layer and the `orbit` command read it live, and
`claude plugin update` refreshes the plugin from it, so the next session in the product repository runs that code.
BATCH's green-base gate (`chain/base-verdict.mjs`, read by the unit loop) is the product's own gate on the product's
`main`, and it runs Orbit's code from the installed copy; a broken Orbit can misjudge it or fail to dispatch. The
adopter's config and adapter are the only project-specific parts, so a break in Orbit is a break in every adopter at
once.

What each option does to that path:

| Option | Effect on the path | What keeps unverified code off machines |
|---|---|---|
| Required check reduced | A collision outside the floor sits on `main` for up to 12 hours; no version is tagged from it, so no machine moves to it. A session started in Orbit's dev copy sees it; the product's agents do not. | T-MW1RBMCMXLC3: the version gate reads the full run, not the push run. BATCH's green-base gate in the product repository reads the product's `main`, which is unaffected. |
| Change lanes | As above, for a lane change. | Same. |
| Test selection | Same as the reduced check; recorded coverage changes what is selected, not where a miss waits. | Same. |
| macOS placement | A Darwin-only defect waits for the schedule; the product's agents on macOS are the ones exposed. | Same: no version until the full macOS run passes; `orbit update --rollback` restores the last good checkout. |
| Test pruning | A deleted test's defect is found by nobody. | Keep the policy guards; move slow tests to the schedule rather than delete them. |
| Batched landings | A batch's middle commits were never tested alone; the tip was. | A version is cut on a tip, so only tested tips reach machines. |
| Compute elsewhere | A runner the operator owns runs `main`'s code with the operator's credentials; a pull request's code never (CH-MWBIV9V2KUIT). An offline runner stalls every landing and every version. | The schedule on a hosted runner as the fallback for versions (keep one hosted full run a day). |
| Release gate | The mechanism above. Its weak points: a late schedule delays fixes too (T-MWAJ5WWUXXIW); eligibility proves what the suite covers; a revoked version needs an operator. | Itself. |
| Forge | Rewrites `gh`, the ruleset and auto-merge; nothing for the path. | n/a |

**What a failure of Orbit's own CI budget does to the product, under each budget setup:**

| Budget setup | When Orbit's spend hits the limit |
|---|---|
| Today: $250 enterprise stop and $200 organization stop, no repository budget | Both repositories stop. The product's merge queue and pull-request checks stop too; its agents wait on `ci-ok` forever (seen 2026-10-30). The worst outcome. |
| Repository stop budget on Orbit, enterprise and organization alert only | Orbit's workflows stop; the product keeps landing. No Orbit fix can be verified, tagged or updated onto machines until the budget is raised or the month turns; `orbit update --rollback` still works, since it reads tags already cut. |
| Repository stop budget on Orbit, enterprise stop kept at the ceiling | Orbit stops at its cap; the product stops at the ceiling less Orbit's cap. A second line of defence for the bill, at the price of the product stopping if its own pace grows, as it did from October to November. |
| Repository budgets on both, no shared stop | Each stops alone; the bill is bounded by the sum; the allowance is still drawn first-come. |

Orbit's own tools read the budgets: `billingReading` (`ops/tokens.mjs`) returns `repo_budgets` from the budgets
answer, the TOKENS pane warns at 80% and the drain holds at a spent budget; T-MW2AL9ESA57W (every page of the
budgets answer) is still open, so a budget on a later page is not seen.

## Recommendation

Ranked, with the evidence each rests on and what would change it.

1. **Do A now: the cuts that change no gate.** Land CH-MWBIV9JIE0RZ (macOS subset off landing, approved; $145 a
   month, 0 catches in 77 jobs), fix the four flaky fixtures (21 of 35 reds), shard the pre-screen (38 of 43
   fall-opens were over budget; $80), and route agents' full-run requests through the schedule (T-MWAJ5WWUXXIW;
   $81). The operator sets the budget split: a repository stop budget on Orbit, the enterprise and organization
   budgets alert-only or raised. Expected: about $270 a month, Orbit's cadence unchanged, the product protected.
   This does not yet fit the ceiling at either product pace; it is the part with no risk to any gate.
2. **Then B: selection and the floor on `main`, the full suite twice a day, behind the release gate.** The replay
   supports it: no miss of a change's own tests in 35 reds, and the 4 collisions the floor catches are repository-wide
   rules that a floor on the current base sees. The one break it would leave for the schedule (the fence
   interaction) cost `main` three red runs in a row anyway. Expected: another $95, about $175 a month, which fits
   the ceiling at the October product pace and not at November's. Build it as one change to `test.yml`, the proof reader and
   the green-base gate, with the matrix condition kept as the rollback, and run A for two weeks first so the miss
   rate is measured on a quieter `main`.
3. **Compute elsewhere if the product's pace stays at November's.** An owned Mac first (C, $120 plus the Mac):
   it removes the schedule's macOS and makes a requested run free, behind CH-MWBIV9V2KUIT's restriction. Linux
   elsewhere (D) needs AppArmor and bubblewrap on a machine nobody has qualified; it is the floor of the bill, not a
   first step.
4. **Not now.** Change lanes ($40, same mechanism as B), recorded coverage (a build whose saving is the fall-open
   fix), batching (nothing to batch at 0.8 an hour; land the lander's fixes for the fast-forward, not for runs),
   test pruning as a cost lever (hygiene; the flake fixes are the part that pays), and any forge.

**On the spending pause** (the task's fourth question): the lander's batch runs are the expensive spender and each
pull request's pre-screen the cheap one, so a pause that holds batches while pre-screens run is the right shape; what
was wrong on 2026-11-10 was that it read the enterprise budget, which the product also draws on, and held nine hours
for a limit Orbit alone could not cross. After the budget split it should read Orbit's repository budget, pause
shared runs at 95% of it and say so on the pull requests it holds (T-MWBJ86O7B52P). Nothing should pause the
scheduled full run, which is what tags versions.

**What would change the ranking.** A miss of a change's own tests in the next 30 days of reds moves B behind
compute elsewhere. The product repository holding its November pace ($413) makes A insufficient on its own and
brings C forward. GitHub reinstating the $0.002 self-hosted charge takes about $90 off D's advantage. A second real
Darwin-only defect in a month argues for keeping the subset on landing. The lander landing more than one pull
request per run on a typical day revives batching.

**The decision for the operator**, in four choices:

1. **Protection**: create a repository stop budget on Orbit (at about $90 for what is left of November, then at the
   monthly figure chosen below), and set the $250 enterprise and $200 organization budgets to alert only, or raise
   them. The alternative is to keep a shared stop and accept that Orbit can stop the product.
2. **Orbit's monthly figure**: $270 (A), $175 (B), or $120 plus a Mac (C). B is recommended, with C held ready
   for the product's November pace.
3. **`main`'s gate**: the full matrix per merge (today), or selection and the floor per merge with the full suite
   twice a day (B). If B: build it after two weeks of A, with the matrix condition as the rollback.
4. **macOS**: schedule only (approved; land CH-MWBIV9JIE0RZ now), and whether to provide a Mac for the schedule
   (CH-MWBIVADHBFA5).

Follow-up tasks are minted once the operator chooses; the tasks that already exist for each piece are named above.

## Claim checks

Each claim the report makes about code or configuration, with the command that checks it. The test
`orbit-ci-reduction research pairs its replay totals and gate claims` in `tests/operator-docs.test.mjs` runs the
first seven and reads the replay totals above back from the JSON record.

| Claim | Check |
|---|---|
| The pre-screen's floor is ten files and its budget 20 minutes | `node -e "import('./ops/test_affected.mjs').then(m => console.log(m.PRESCREEN_FLOOR.length, m.PRESCREEN_BUDGET_MS))"` prints `10 1200000` |
| The Darwin subset is 17 files | `node -e "console.log(Object.keys(JSON.parse(require('fs').readFileSync('tests/fixtures/darwin-tests.json'))).length)"` |
| The full macOS suite runs twice a day | `grep -c -- '- cron:' .github/workflows/test.yml` prints `2` |
| A push to `main` is never cancelled by a later push | `grep -n "cancel-in-progress: \${{ github.event_name == 'pull_request' }}" .github/workflows/test.yml` |
| A version is tagged only after a scheduled or requested full run | `grep -n "workflow_run.event == 'schedule'" .github/workflows/version.yml` |
| Landing authority is the agents, not the lander | `node -e "console.log(JSON.parse(require('fs').readFileSync('.orbit/config.json')).landing.authority)"` prints `agents` |
| `CI_MACOS_RUNNER` is unset, so every macOS job is hosted | `gh variable list` lists no `CI_MACOS_RUNNER` (read 2026-11-11: the repository has no Actions variables) |
| No repository-scoped Actions budget exists | `gh api "organizations/$(gh repo view --json owner --jq .owner.login)/settings/billing/budgets" --jq '[.budgets[] \| select(.budget_scope == "repository")] \| length'` prints `0` |
| The rule-bypass guard refuses a behind-base merge only under a strict ruleset | `grep -n 'state === "BEHIND"' plugin/lib/rule-guard.mjs` and the `strict` branch that follows |
| The replay's verdicts and candidate answers are complete | `node -e "const j=JSON.parse(require('fs').readFileSync('docs/research/orbit-ci-reduction.json'));console.log(j.replay.length, j.replay.every(r=>r.verdict&&Object.keys(r.candidates).length===5))"` |
| No workflow, budget, runner or setting changed in this pull request | `git diff --name-only origin/main...HEAD \| grep -c '^\.github/'` prints `0` |

Limits. The current regime is five whole days old, so every per-day figure is a first reading and the monthly
figures are that reading times thirty. The product repository's November rate is ten days scaled. Job minutes are
reconstructed from job start and end times, which matched the bill to 0.2% here but are not the invoice. Verdicts on
the 35 red runs were read from error text and the commits that followed; "flake" means the failure cleared without a
change to Orbit's runtime, which is a judgement, recorded per run in the JSON. Recorded coverage was taken on
today's tree, not the tree at each merge, and does not see shell scripts. The design-map entries cited are
considered opinion from the literature, not measurements of Orbit.
