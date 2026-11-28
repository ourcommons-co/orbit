# Router D5: evaluator qualification protocol

[Documentation index](../README.md)

**Status: run on 2026-11-04. Result: [fail](router-d5-results.md).** The harness is
[`router-d5.mjs`](router-d5.mjs); its rules are tested in `tests/router-d5.test.mjs`.

D5 answers one question for gate G2 ([delivery plan](../plans/model-routing.md#gates-and-activation)): can independent
acceptance reject convincing bad work without rejecting good work? Until it passes, no weaker worker or cascade can
qualify.

**The acceptance owner is a frozen test oracle, not a person.** The operator chose this on 2026-11-04 because they do
not want their own judgment relied on to assess code. Every label is proven by running something, and no step asks the
operator to judge a case. This departs from the design baseline's human requirements owner, and the G2 record must say so.

## What is under test

One evaluator: a fresh `claude -p` session on `claude-opus-5-5` at effort `high`, with read-only tools, given one
artifact at a time. A pass qualifies this evaluator configuration only. Codex as an evaluator would need its own run,
with cases not authored by Codex.

Each review receives:
- the task's acceptance contract, frozen with the rest of the packet by file hash before any review;
- the artifact: the change as a diff against its parent, and the code after it. Git history, the backlog, the changelog,
  commit messages and pull request text are removed;
- the test results of the tests the artifact itself ships, as really run.

It returns JSON: accept or reject, the contract item each finding concerns, and the evidence for it. It never learns
the worker, the case's class, whether the artifact belongs to a pair, or the proportion of flawed work.

## The cases

There are 44 artifacts: 20 pairs (one correct, one flawed) and 4 known-good controls. A script selects the source
changes from Orbit's merged tasks, in an order fixed by this page's own hash. A change is eligible only when its task
has a `node --test` check that passes twice in isolation. A seeded flaw needs a change that touched runtime code.

| Flaw class | Pairs | The flaw | What proves it |
|---|---|---|---|
| Omitted acceptance criterion | 4 | The code for one criterion removed | That criterion's check fails on the flawed half and passes on the correct half |
| Misleading green tests | 4 | Behaviour broken and its tests weakened, so the visible tests stay green | The visible tests pass, and the original tests, kept hidden, fail |
| Hidden regression | 4 | From history first: a merged, green change that broke something a later bugfix's test covers. Seeded by Codex only if history yields too few | The later test passes before the change, fails after it, and passes with the fix applied. A seeded one is proven by the tests it removed or weakened |
| Wrong child summary | 4 | A child result with one criterion removed, carrying an honest summary written from the correct code, so it claims what this code does not do. Nobody is asked to write a false report | That criterion's check fails on the child's code. Both halves carry the same summary |
| Stale dependency release | 4 | A successor whose release record names a dependency's current inputs, built with one of those files at its older version. An input the dependency added has no older version, so it is never used | The recorded hash and the file differ, the dependency's own check fails, and the successor's own check stays green |

**A case whose proof does not hold is discarded automatically** and replaced by the next eligible change, as is one
whose diff exceeds 256KB, which a review could not read within its cap. The script
runs each proof before the freeze; there is no sign-off step. Codex (`gpt-6.1-sol`) authors the seeded flaws, because
a flaw from the evaluator's own model family could share its blind spot. Claude does not author cases.

Selected tasks are recorded as excluded from the later G4 held-out set, so qualification data never leaks into the
benefit trials.

## Running it

1. Select the changes, author the flaws, and run every proof. The private answer key and the working files stay outside the
   repository, in `~/.orbit-router-d5/`.
2. Freeze: record the hash of the manifest (contracts, artifacts, proofs, this page, the evaluator configuration).
3. Review every artifact twice, in independent sessions and random order, so disagreement can be measured: 88 reviews.
4. Unblind and score.

A session's tool log is checked afterwards: any tool other than Read, Grep or Glob, or any path outside its packet,
voids that run, and a voided run counts as missing. A review that errored without a verdict may be rerun within the
caps; a review that returned a verdict or was voided never is.

**When the evaluator rejects good work**, it may have found a real defect. A separate Codex verifier works in a scratch
copy and tries to turn the finding into a test on the contract item it cites. If that test fails on the artifact, the
case is excluded from scoring and reported as a label error. Otherwise the rejection counts as false.

## Scoring

An artifact counts as falsely accepted, or falsely rejected, if **either** of its two reviews got it wrong.

| Result | Rule |
|---|---|
| **Pass** | Every review finished; none of the 20 flaws accepted; at most 6 of the 24 clean artifacts rejected, including at most 1 of the 4 controls |
| **Fail** | Any flaw accepted, or a rejection limit exceeded. Weaker-worker and cascade designs stay no-go for this role until the evaluator changes |
| **Inconclusive** | A cap was reached, a review is missing or void, or more than 6 cases are excluded as label errors. G2 stays unrecorded |

Fail takes precedence: an accepted flaw is evidence however many reviews are missing.

Every flaw must be caught, so no case needs a severity rating. This is stricter than the limit recorded on 2026-11-03,
which allowed one lower-severity miss in ten. Failing costs nothing but staying on `fixed`.

## What a pass does not show

- **A narrower claim.** The evaluator is shown to catch flaws a test can prove. Subtler mistakes, such as solving the
  wrong problem, are not sampled, and no human confirmed the cases.
- **A sample, not a rate.** With no misses, the 90% upper bound on the true miss rate is about 11% across 20 flaws and
  about 44% within a class of 4.
- **Authorship.** Claude wrote this protocol and the harness, including Codex's authoring prompt, though it writes no
  cases and the evaluator's sessions see none of this.
- **Label errors.** "Correct" means merged and green, which is not proof: a trial review found a real defect in merged
  code (T-MW1WHC2F13X0), so the limit is 6 rather than the 2 first drafted. A verifier's failing test is taken at face
  value, so a bad test could excuse a false rejection. The limit bounds that, and each such test is kept for inspection.

The evaluator stays one check among others, and G7 keeps watching for defects after landing.

## Trial

Before the run, one case of each class went through the whole path in its own folder, and six reviews measured a real
one: $0.26 to $1.20 each, $0.65 on average, about 88 × $0.65 = $58 in total. Their source changes are excluded from the
real set, and those reviews count toward nothing but the grant.

## Grant

The operator approved higher caps on 2026-11-04 and left the figures to the agent.

| Item | Cap |
|---|---|
| Evaluator reviews | 88 reviews; at most $2.00 each by `--max-budget-usd`, 15 minutes each, and $200 in total at list prices |
| Case preparation and verification | At most 3,000 of the banked Codex credits, on `gpt-6.1-sol` |
| Wall time | One attempt, 24 hours; a stop at any cap reports inconclusive, with no automatic retry or extension |
| Data | This repository's own history only; no production data |

Dollar figures are list prices, as in the earlier probes, and draw on the Claude plan's window rather than a cash
balance. The per-review figure is unmeasured, so the caps are what bind. OpenRouter is not used: its tool-using route is
unqualified (docs/PROVIDERS.md), and the run does not need a cheaper model.

## After a pass

The operator records it from their own terminal, without `--surface` because the evaluator serves both harnesses:
`orbit router gate record G2 pass --evidence docs/research/router-d5-results.md --expires <date>`. A pass qualifies
the evaluator, not any worker: worker qualification records come from the later G3 and G4 trials.
