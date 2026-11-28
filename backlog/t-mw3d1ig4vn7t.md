---
id: T-MW3D1IG4VN7T
title: Explore how to cut Orbit's CI drastically while the product repository keeps its cadence, and put the options to the operator
type: RS
status: DONE
owner: agent
stream: implement
kind: docs
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-05-in-four-days-i-used-nearly-all-github-acitons.md", session: a8200568-b594-457a-be82-eaf71eab9a0a }
acceptance_criteria:
  - id: AC1
    done: true
    covers: docs-accurate
    text: "Review item: docs/research/orbit-ci-reduction.md exists with the sections '## Measured baseline', '## Options', '## Comparison', '## Risks to the product', '## Recommendation' and '## Claim checks', and it is linked from docs/README.md; its substance is reviewed in the pull request, not proven by the check."
    check:
      command: "f=docs/research/orbit-ci-reduction.md; test -f $f && for s in 'Measured baseline' 'Options' 'Comparison' 'Risks to the product' 'Recommendation' 'Claim checks'; do grep -q \"^## $s\" $f || exit 1; done; grep -q 'research/orbit-ci-reduction.md' docs/README.md"
      expected_exit: 0
  - id: AC2
    done: true
    covers: docs-accurate
    text: "'## Measured baseline' replaces this task's estimates with reproducible measurements for the current billing month, with the queries used: gross and net by repository and by runner from the organization billing usage API; Orbit's full runs, runner minutes and cost per landed pull request; verified-reuse rate on main; catch-up runs and their causes; the product repository's landings per day and Actions cost, so its share of the ceiling is known. It gives the money left for Orbit once the product repository's cadence is paid for. Numbers for the product repository are aggregates only and do not name it."
    check:
      command: "f=docs/research/orbit-ci-reduction.md; grep -q 'settings/billing/usage' $f && grep -q 'per landed' $f && grep -qi 'left for Orbit' $f"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-accurate
    text: "'## Options' has one subsection per option, each with how it works, what it costs Orbit per month from the measured baseline, its evidence with sources, and why it might be wrong. It covers at least the options named in this task's body under these headings: 'Budget split', 'Required check reduced', 'Change lanes', 'Test selection', 'macOS placement', 'Test pruning', 'Fewer or batched landings', 'Compute elsewhere', 'Release gate' and 'Forge', and at least one option under '### Other' that this task does not name, or a statement of what was searched and why nothing further qualified."
    check:
      command: "f=docs/research/orbit-ci-reduction.md; for s in 'Budget split' 'Required check reduced' 'Change lanes' 'Test selection' 'macOS placement' 'Test pruning' 'Fewer or batched landings' 'Compute elsewhere' 'Release gate' 'Forge' 'Other'; do grep -q \"^### $s\" $f || exit 1; done"
      expected_exit: 0
  - id: AC4
    done: true
    covers: docs-accurate
    text: "'## Comparison' is one table of every option and every combination the report recommends considering, with these columns: 'Orbit per month', 'Product cadence', 'Time to find a break', 'Gates changed', 'Effort' and 'Reversal'. Effort is relative, never a duration. An estimate is marked as an estimate."
    check:
      command: "f=docs/research/orbit-ci-reduction.md; for c in 'Orbit per month' 'Product cadence' 'Time to find a break' 'Gates changed' 'Effort' 'Reversal'; do grep -q \"$c\" $f || exit 1; done"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-accurate
    text: "docs/research/orbit-ci-reduction.json holds the replay behind the report: each red full-suite run in a stated recent window, with its failing files and platforms, whether it was a flake or a real defect, and whether each candidate reduced check (required check reduced, change lanes, test selection, macOS placement) would still have caught it. The report states the miss rate per candidate. Selection is replayed both with today's coverage map and with recorded coverage, since the map has known misses."
    check:
      command: "node -e \"const j=JSON.parse(require('fs').readFileSync('docs/research/orbit-ci-reduction.json','utf8')); process.exit(Array.isArray(j.replay) && j.replay.length > 0 ? 0 : 1)\" && grep -qi 'miss rate' docs/research/orbit-ci-reduction.md"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-accurate
    text: "'## Risks to the product' traces how a break in Orbit reaches the product repository's agents (`orbit update`, the installed copy, the plugin, BATCH's green-base gate) and what each option does to that path, and says what a failure of Orbit's own CI budget does to the product repository under each budget setup. It covers T-MW1RBMCMXLC3 as a way to keep unverified Orbit code off machines."
    check:
      command: "f=docs/research/orbit-ci-reduction.md; grep -q 'orbit update' $f && grep -q 'T-MW1RBMCMXLC3' $f && grep -qi 'green-base' $f"
      expected_exit: 0
  - id: AC7
    done: true
    covers: docs-accurate
    text: "This task chooses nothing. It changes no workflow, budget, runner or repository setting, and no gate. '## Recommendation' ranks the options, says what evidence would change the ranking, and ends with the decision put to the operator, with concrete choices. Follow-up tasks are minted only after the operator chooses. This check passes before the work starts, by design: it guards against the change, and does not prove the report."
    check:
      command: "! git diff --name-only origin/main...HEAD | grep -q '^\\.github/'"
      expected_exit: 0
  - id: AC8
    covers: suite-green
    text: The whole suite passes, tests/scan.test.mjs (nothing project-specific) and tests/operator-docs.test.mjs included.
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 14.757236, session: 3603c914-fe92-401d-a08f-edceab543656, usage: { input: 2062, cache_creation: 285113, cache_read: 14174422, output: 109815 }, context_pct: 31.6 }
---

Find the best way to spend far less on Orbit's own CI while the product repository keeps its landing cadence, and put
the options to the operator with evidence. No path is chosen here.

Operator decision (2026-11-05): drastically reduce the CI done in Orbit and keep the landing cadence up for the product repository, a real product. The task must properly explore other options before a path is committed, so the earlier choices (GitHub-hosted with optimisations, a full run on main twice a day) stand as candidates and are not settled. Considered: the ceiling of $500 a month across the organization still stands.

## Why

In the first 4.3 days of November the organization used $268.88 gross of Actions, about 90% of a $300 allowance, with a
$200 budget after it (Orbit's billing cache, read 2026-11-05 07:14 UTC). In October the product repository's usage was
$327.97 gross and Orbit's $975.02 (docs/research/actions-cost-2026-10.md). So after the product's share, little is left for
Orbit, possibly about $182 a month. A hard stop at organization scope stops both repositories, which is the worst outcome
for the product.

## What is already known

Calculated in the idea note named in `origin`, from October's run costs; treat these as hypotheses to measure.

- A full run costs about $1.01: 42 Linux minutes and 12 macOS minutes at $0.006 and $0.062. Suite has grown about 21% since.
- About 1.8 full runs per landing. Hosted macOS once per landing alone costs about $580 a month at 26 landings a day.
- 120 pull requests merged 2026-11-01 to 05: 37 backlog only, 16 docs, 17 tests and docs, 50 runtime code.
- 31 catch-up merges in the same days, most sharing `CHANGELOG.md`, `docs/REVIEW.md` or `tests/fixtures/review-coverage.json`, and 7
  sharing no file. `chain/briefs/AGENT.md` tells an agent to catch up when merely behind; AGENTS.md says no up-to-date
  branch is required.
- Earlier decisions to re-examine, naming what changed: main-only and nightly macOS rejected, and the suite moved off local
  machines (docs/research/actions-cost-2026-10.md, EN-MV9GSKJYWB8L). They were made for a gate that every Orbit change
  must pass. If Orbit's CI matters less than the product's, the balance may differ.

## Options to explore, at least

- **Budget split**: a repository-scoped budget with "stop usage" for Orbit, so Orbit cannot spend the product's money. GitHub
  supports this (https://docs.github.com/en/billing/how-tos/set-up-budgets) and warns that overlapping budgets all apply, and that a
  budget counts usage only from its creation. Establish how included usage is shared between repositories, and whether it can be reserved.
- **Required check reduced**: `ci-ok` becomes lint, scan and a fast subset; the full suite runs on a schedule or on demand.
- **Change lanes**: docs-only and tests-only changes run what they can affect, as backlog-only changes do now.
- **Test selection**: from the coverage map, or recorded coverage. Prior art: Stripe
  (https://stripe.dev/blog/selective-test-execution-at-stripe-fast-ci-for-a-50m-line-ruby-monorepo), Datadog
  (https://docs.datadoghq.com/tests/test_impact_analysis/). Check the map's misses in the project map first.
- **macOS placement**: on main only, nightly, by path, a test subset, or off entirely with the `MACOS_ON_PR` rollback.
- **Test pruning**: the suite has 263 test files. Which earn their cost? Delete, merge or move slow process-level tests to a schedule,
  keeping the guards that enforce policy (docs/research/test-efficiency.md).
- **Fewer or batched landings**: combine several tasks into one pull request, batching queues (https://mergify.com/learn/merge-queue/batching,
  https://docs.trunk.io/merge-queue/concepts/batching; vendors), fewer drains. GitHub's own queue does not combine builds
  (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue).
- **Compute elsewhere**: a rented or owned Mac through `CI_MACOS_RUNNER`, cheap Linux runners, a machine that runs Orbit's suite away from
  Actions. The idea note holds prices and their limits. `test.yml` needs AppArmor and bubblewrap; no vendor documents them.
- **Release gate**: `orbit update` moves machines only to a version that passed a full run (T-MW1RBMCMXLC3), so reduced CI on each merge does
  not put unverified Orbit code under the product's agents. This may be what makes a drastic cut safe.
- **Forge**: Entire and other forges were checked in the idea note and do not lower compute cost. Confirm rather than repeat, and say what it
  means for T-MVX1DOVHF083.

## How to work

Use the design map's CI, test selection and presubmit entries, and the sources above as a start, not the limit. Prefer first-hand
measured accounts and flag vendor sources. Read budgets and usage only: this task must not change any setting. Keep Orbit general: the report
names no project, and speaks of the product repository.

Related: T-MW3D1HUOOO2T (the meter), T-MW2AL9ESA57W (later-page budgets), T-MW2ALAY8L8FG (macOS runner capacity), T-MW01MNX6XX1B (merge queue
trial), T-MVX1DOVHF083 (Entire), CH-MV9F0FMXJBYP (self-hosted Linux), T-MW1G3UHXXI25 (`ci_attempts`), T-MW1RBMCMXLC3 (versions).

## Audit evidence (2026-11-11)

From docs/research/pr-pipeline-audit-2026-11.md, for '## Measured baseline' and the options named:

- **Runs that bought nothing.** For pull requests opened since 2026-10-26, 234 of 840 pull-request runs failed, 162 of
  them in under three minutes on the pull request body's design-map record, and 96 were followed by a green run on
  the same commit. Each one cleared by a new push bought a second whole run. EN-MWBGD0IN4P79 and T-MW2ALAIIIM2N
  remove that cause, at no cost to any gate.
- **Fewer or batched landings.** The lander's one live day, 2026-11-10: 9 pull requests landed in 5 batches (sizes
  1, 2, 2, 1, 3), but it started 9 batch runs, 4 of which landed nothing, so it saved no run that day. Each batch run
  took 25 to 29 minutes. The governor paused it from 12:10 to 22:05 UTC at 96% to 99% of budget, and it started the
  day at 86%.
- **macOS placement, compute elsewhere.** `vars.CI_MACOS_RUNNER` is still unset on 2026-11-11 (the repository has no
  Actions variables), so every macOS job is hosted.
- **Catch-up runs.** 19% of pull requests merged `main` in over 2026-10-26 to 2026-11-09, 28% in the week of
  2026-11-02.

## What the replay must answer (2026-11-11)

Operator decision (2026-11-11): "Yes to the first two, and yes to all of the other options. Create a plan to do them all- land the concrete improvements first, and start investigating where you need more information". Two of the other options were a cheaper required check (a fast subset on the pull request, the full suite on a schedule) and landing split by change type.

Both are approved and neither has the evidence to build yet. EN-MWBIJKL3KCMK builds what does (macOS off landing,
the backlog-only batch, landing at once when idle). These are the questions left for '## Measured baseline' and the
replay, with what is known:

1. **How often does a merge that passed the pre-screen break `main`?** 30 push runs on `main` were red in the 16
   days to 2026-11-10, 23 of them on runtime merges; none was diagnosed as flake, interaction or a miss of the
   selection. Replay `orbit test affected` on each and say which the pre-screen would have caught. This is the miss
   rate that decides both the cheaper gate on `main` and whether T-MWBJ85R4J7EA's setting stays on.
   docs/plans/target-architecture.md, section 4, quotes an earlier estimate of about 2% real misses for the
   selection; these runs are the first chance to check it against what happened.
2. **Does a lane for tests and documentation save anything?** Over 495 pull requests merged 2026-10-26 to
   2026-11-10: 108 changed only tests and docs (with or without task files), and behaved like runtime ones (57% had
   a failed run, 45% were reopened); one broke `main` for real (#915, a repository-wide scanner rule against tests
   that landed beside it). A lane saves a full run per pull request only if `main` skips the full run too: 133 pull
   requests in the window, 11 of 78 since 2026-11-07, about $2 a day. If built, it must leave out scanner and floor
   files or run the floor on the current base.
3. **What does a full run cost now, and after macOS leaves landing?** Estimated from job minutes: about 69 Linux and
   5 macOS runner-minutes, $0.72; a backlog-only pull request about $0.07; a runtime one $0.82 to $0.90 with its
   pre-screen. CH-MWBIV9JIE0RZ removes the macOS part ($0.31 a landing).
4. **Should the spending pause stop the lander at all?** On 2026-11-10 it held shared runs for 9 hours 55 minutes
   while each pull request's own check went on spending, and the pull requests it held were merged by hand with a
   full run each. T-MWBJ86O7B52P makes the pause say what it read; whether it should pause the cheapest spender is
   a question for the options report.
5. **Fewer, larger pull requests.** 32 of the 89 backlog-only pull requests were a single minted task; grouping those
   opened within an hour would have made 89 into 55 and saved about $2 in 16 days. The found-work rule already puts
   a mint in its finder's pull request. T-MWBJ858KUJXC removes the wait; no further task is proposed.

The evidence regime these counts come from (pre-screen on pull requests, exact-SHA reuse on `main`) is four days
old, so each rate above is a first reading.

## Agent decisions

Agent decision (2026-11-11, yolo): each red run's verdict (flake, interaction, real, environment, cancelled) is read from the job logs' error text and the commit that cleared it, recorded per run in docs/research/orbit-ci-reduction.json, rather than rerunning the failing files on their historical trees. Why: 35 hosted reruns would cost about $25 and would not change which check would have run the file. Alternatives: rerun each failing file on its merge commit (rejected: cost, and a rerun does not settle a flake); count every red as a real break (rejected: it overstates the miss rate sixfold).
Agent decision (2026-11-11, yolo): recorded coverage was taken for the failing test files only, locally under NODE_V8_COVERAGE, not for the whole suite. Why: the replay asks whether each failing test loads a changed file, which needs only those files; an instrumented full run is a side run a unit agent does not make. Alternatives: a full-suite coverage index (rejected: an hour of local compute against the brief's rule); no recorded coverage (rejected: AC5 requires it).
