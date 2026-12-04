# Pull request pipeline

[Documentation index](../README.md)

**Initiative tracker: [EN-MWBIJKL3KCMK](../../backlog/en-mwbijkl3kcmk.md).** Use this page as the stable reference
for the initiative. The evidence is [the pull request pipeline audit](../research/pr-pipeline-audit-2026-11.md);
each task's file holds its own criteria, tests and decisions.

## Outcome

A pull request that passes its checks lands without a second wait and without a run it did not need:

- A pull request body is never the reason a run is red, and a corrected body needs no new commit.
- Task files land in minutes on the checks they need. A lone pull request lands at once. Pull requests share a run
  only when a queue has formed, and the lander never tests a batch it cannot land.
- No hosted macOS minute is spent on landing. macOS evidence comes from the scheduled full run that already gates a
  version, on an owned runner once the operator provides one.
- A hold, a stop and a spending pause each say what they are waiting for, on the pull requests they keep waiting.
- The numbers in the audit come from one command, so each change here is judged before and after.

## What the operator approved, and where each part lives

The operator approved every option the audit set out (2026-11-11; the words are quoted in the tracker), asked for the
concrete improvements first, and for investigation to start where information was missing.

| Approved | Evidence now | Tasks |
|---|---|---|
| Fix the pull request body check | Logs read: 29 of 30 sampled fast failures are this check; four of the seven failing shapes are harmless | BF-MWBIW8OHJFBQ, T-MW2ALAIIIM2N, EN-MWBGD0IN4P79 |
| macOS off hosted runners | The landing subset is $157 of $298 a month and failed in none of 77 jobs | CH-MWBIV9JIE0RZ (schedule only), CH-MWBIV9V2KUIT, CH-MWBIVADHBFA5 (owned runner) |
| Fix the lander's wasted runs | Four of nine batch runs landed nothing; three pull requests could not land at all | T-MWB6SYI2NK2T, T-MWBJ84XK43LQ, T-MWBJ865HC7E2, T-MWBJ86O7B52P, BF-MWBGD10V1483 |
| Split landing by the kind of change | Task files: 18% of pull requests, 6% fail, none broke `main`. Tests and documentation fail as often as runtime changes | T-MWBJ858KUJXC builds the task-file path; the rest is a question for T-MW3D1IG4VN7T |
| Batch only when there is a queue | 0.8 pull requests an hour against a 27-minute run; a replay puts landing at once at 33 minutes from the pin against 43 | T-MWBJ85R4J7EA, T-MWBJSKG0V1O2 |
| A cheaper required check | 30 red runs on `main` in 16 days, none diagnosed, so the miss rate of a smaller check is not known | T-MW3D1IG4VN7T decides; nothing is built before it |
| Evaluate a third-party batching queue | Read, not installed: GitHub's queue never combines builds; two vendors batch; none lands the tested commit | Recorded in T-MW01MNX6XX1B; none is trialled unless the fixed lander falls short |
| Fewer, larger pull requests | Grouping minted tasks saves about $2 in 16 days | Nothing built; T-MWBJ858KUJXC removes their wait |

The initiative that came before this one, [EN-MW4MLMBRI25Z](../../backlog/en-mw4mlmbri25z.md), is done: changelog
fragments, the catch-up rule, the pre-screen as `ci-ok`, macOS off pull requests, reuse by exact commit on `main`,
and versions gated on a green full macOS run. This plan starts from there.

## Before anything lands

Operator decision (2026-12-04): keep `landing.authority: agents` auto-merge without a GitHub Merge Queue.
Catch-up merges fell 45 -> 5 after #1155, and 6-worker drains land cleanly without pinned-PR stalls.
T-MWBO8P55M6AP and T-MW01MNX6XX1B close WONTFIX; returning to the lander and trialling a queue are declined.
The November sequence below records the original plan, superseded by this decision where it calls for a return.

When this plan was written the setting was `landing.authority: lander`, the rule-bypass guard refused `gh pr merge`
under it, and the lander had been stopped since 2026-11-11 00:01 UTC, so no agent could land anything. The operator
had two ways out: start the lander with its known faults, or set `landing.authority` to `agents` until the lander is
fixed.

**The operator chose the second on 2026-11-11.** `.orbit/config.json` sets `landing.authority: agents`, and each agent
merges its own pull request once `ci-ok` passes, as before 2026-11-10. What follows from that:

- A session reads the setting from the main checkout, so the rule changes for sessions started after that checkout
  has pulled the merge. The pull request that changed the setting was itself merged by hand.
- The lander's tasks (step 4 below) are built and tested while the lander is off. Nothing they change runs on this
  repository until the setting returns.
- BATCH runs under the standing grant (`batches/STANDING-GRANT.md`) still select the `lander` handoff, which now
  hands off to nothing. The grant is the operator's text and is unchanged; start no such run until the setting
  returns or the grant is changed.
- **Returning to the lander was declined on 2026-12-04 (T-MWBO8P55M6AP).** The setting stays `agents`.

## Order of work

Concrete fixes first, each in the order its chain needs. Chains are independent of each other and can run side by
side; the lander's chain is a series.

1. **Unblock.** T-MWB6SYI2NK2T (the lander reads the newest check), BF-MWBIW8OHJFBQ (the body check accepts the
   harmless shapes and names the fault), CH-MWBIV9JIE0RZ (macOS off landing). These three remove the largest
   measured losses and nothing waits on a decision.
2. **Measure and investigate, started at once.** NF-MWBGD08LSJCB (`orbit pr audit`) and T-MW3D1IG4VN7T (the replay of
   red runs on `main`). Neither blocks a fix; both decide later steps.
3. **The body check, finished.** T-MW2ALAIIIM2N (a corrected body needs no new commit), then EN-MWBGD0IN4P79 (the
   guard and the brief check the body before it is published). BF-MWBGD10V1483 tells a session when its hand-off
   reaches a lander that is not running.
4. **The lander, in series**, since each task rewrites `ops/land.mjs` and `ops/land_path.mjs`:
   T-MWBJ84XK43LQ (settle before taking a pull request; watch heads and base during the run), T-MWBJ858KUJXC (task
   files batch at once and run the backlog checks), T-MWBJ85R4J7EA (a lone pull request lands at once; a queue
   batches with no fill wait), T-MWBJSKG0V1O2 (the review inventory stops forcing a batch of one), T-MWBJ865HC7E2
   (a failure before the tests is retried, a hold says what it needs and can be released), T-MWBJ86O7B52P (a stop
   drains the batch under test; a spending pause logs what it read and tells the pull requests it holds). The proposed
   return to the lander, T-MWBO8P55M6AP, was declined on 2026-12-04; landing stays with agents.
5. **The owned runner, made safe to switch on.** CH-MWBIV9V2KUIT, then the operator's CH-MWBIVADHBFA5.
6. **The long tail.** T-MWAJ5WWUXXIW (a version when the schedule is late), T-MW5LI08KRDUP (the timing snapshot),
   T-MW1G3UHXXI25 then EN-MW1S8FDF8MPS (recovery reruns apart from repair rounds).

## What is investigated, and what each answer decides

| Question | Where | Decides |
|---|---|---|
| Which of the red runs on `main` would the pre-screen have missed? | T-MW3D1IG4VN7T | Whether `main` can run less than the full suite per landing (the cheaper required check), and whether `landing.direct: when-idle` stays on |
| Does a lane for tests and documentation save a run, given that it saves one only if `main` skips the full run too? | T-MW3D1IG4VN7T | Whether to build that lane |
| Should a spending pause stop shared runs while each pull request's own check goes on? | T-MW3D1IG4VN7T | The governor's rule after T-MWBJ86O7B52P |
| Do hand-backs that name the review inventory stay near one in five days once it is no longer a barrier? | The lander's batch records, read by `orbit pr audit` | Whether to split the inventory into one file per area |
| After its fixes, does the lander beat agents merging on time and on runs? | `orbit pr audit`, before and after | Whether to trial a queue: GitHub's for latency alone, then a vendor's (T-MW01MNX6XX1B) |
| Is there a Mac to register, and does it pass the runner check? | CH-MWBIVADHBFA5 | Whether the last $141 a month of hosted macOS goes |

Measured already for this plan, in the audit's follow-up section: the body check's failing shapes, the cost and
catch of hosted macOS, the lander's nine runs and four replayed policies, pull requests by class, the review
inventory's conflict rate, and the batching queues.

## What this changes in the target architecture

[Section 4 of the target architecture](target-architecture.md) set one requirement for landing: the commit on `main`
is the commit that was tested, by fast-forward. This plan keeps it for every batch, the task-file batch included, and
gives it up in one case.

- **A lone pull request landed at once** (T-MWBJ85R4J7EA) is merged on its own check and tested on `main` after it
  lands. The trade is bounded: one unjudged landing at a time, the red-base rule pauses landing on a red run, and a
  version is still tagged only from a green full run. It is one setting, `landing.direct`, whose default is `never`;
  the task switches it on for Orbit, and the operator can leave it off.
- **The Darwin subset on every landing tree** (the section's item 3) is replaced by the scheduled full run alone.
- **The owned Mac** (item 8, deferred there) is staged here, behind a restriction that it runs only code already on
  `main`.
- **Affected tests on `main` with a scheduled full run** (item 9, the fallback if the lander is not landing by month
  end) stays the fallback, and T-MW3D1IG4VN7T supplies the miss rate it needs.
- **The documentation lane** (item 10) is not built: the measured class does not behave like a cheap one.
- **Barrier files** shrink to `CHANGELOG.md`.

## What only the operator can do

- Revisit the decision to keep `landing.authority: agents` (above; T-MWBO8P55M6AP records the declined return).
- Dispatch. A session that manages others hands over a ranked list; `orbit drain EN-MWBIJKL3KCMK` launches agents
  and runs only when the operator asks.
- Provide and register a Mac, and set the `CI_MACOS_RUNNER` variable (CH-MWBIVADHBFA5).
- Any ruleset, budget, repository variable or third-party app.
- Leave `landing.direct` at `never` for Orbit, if the trade above is not wanted.

## Delivery map

Membership lives in the backlog, not here: the tracker's `depends_on` names the member tasks, and each member's own
file holds its state and acceptance evidence. Render the map on demand, with each member's current status, points
and prerequisites:

```bash
ops/backlog_cli.mjs delivery-map EN-MWBIJKL3KCMK        # the members of the initiative tracker, live
orbit drain EN-MWBIJKL3KCMK --check                     # what a drain would launch; writes nothing
```

[EN-MWBIJKL3KCMK](../../backlog/en-mwbijkl3kcmk.md) is the one file to edit when a member is added; closing a member
edits only that member's file (backlog/README.md, "delivery-map"). This page holds no status snapshot.

## How it is judged

By the audit's own measures, taken again with `orbit pr audit` once it exists: open to merge and pin to landed at
the median and the 90th percentile, failed runs by failing job, close-and-reopen cycles, batch runs per landed pull
request, hand-backs by file, and hosted macOS minutes. The baseline is the audit: 34 minutes open to merge in the
week of 2026-11-09, 26% of pull requests failing the body check, nine batch runs for nine landings, and about $298 a
month of hosted macOS.
