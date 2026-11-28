# Does a change matter to another agent, and can Jev tell?

[Documentation index](../README.md)

Slice 0a of the [Morse alignment design](../superpowers/specs/2026-11-24-morse-alignment-design.md), by the
[plan](../superpowers/plans/2026-11-24-morse-alignment-checks.md), Tasks 2 to 6. **Status: run 2026-11-24 to the
registered rules. Verdict: fail. Jev cannot tell from titles and file names which changes matter.**

## Result

**How often it matters.** The reviewers agreed on 86.5% of 208 pairs, with one unknown. **26 are real impacts** (12 held out,
the gate's exact minimum): 23 share code or tests in the final diffs (19 by the file rule, on
what was known then), 2 are edits to the agent's own task, 1 shares only documentation. No pair
with nothing in common was one (0 of 60). Weighted, that is **4.3% of pairs, about 28 in seven weeks**,
but the count is loose upwards: every code and plan pair was labelled (25 impacts), while 0 of 60 and 1 of 40 in the two sampled groups
are still consistent with up to 27 and 12 more (Wilson 95%). So **at least 25, plausibly up to about 60**. The reviewers differ too: A called 37 impacts, B 28;
the third settled the 28 disputes as 22 none and 6 impact. In 24 of the 26 the
agent's branch later merged something or a drain notice named one of the landing's files, so the agent could learn of it then, later than it happened. That rule is loose: a later merge is not proof it held the change. How
much that delay cost is not measured.

**Whether a judge can tell**, held-out half (108 pairs, 12 impacts), each threshold fitted on the other half as registered:

| | Told | Impacts found | Weighted recall | Weighted precision | Bar |
|---|---|---|---|---|---|
| Jev | 100 of 108 | 12 | 1.00 (Wilson from 0.758) | **0.050** | precision 0.75 |
| Haiku | 72 of 108 | 12 | 1.00 | 0.105 | |
| File rule, no model | 38 of 108 | 10 | 0.71 | 0.263 | |

Jev meets the recall bar only by interrupting almost everyone. Verdict **fail**, on precision. It found more impacts than the file rule
and cost less than Haiku (USD 0.008 against 0.214 for the sample), as the comparisons ask, and neither rescues it. No registered rule was
changed, and the held-out half was opened once ([result.json](morse-impact/result.json)).

**Looked at afterwards, decides nothing.** The threshold is not the whole story: no threshold gives Jev even 0.60
precision at useful recall. Over all labelled pairs its ranking is better than chance (AUC 0.76; Haiku 0.82), but among pairs that share code
it is weak (0.64; Haiku 0.70). Two models failing alike on the same text, while reviewers with the diffs agree with each other, points to the
**input** more than to Jev: a title, a first paragraph and file names do not say what changed. That is a hypothesis; judges given diffs
were not tested, and the reviewers also had hindsight.

**Announced changes, exploratory** ([announced.json](morse-impact/announced.json)). The history holds no plan change, so a
Codex turn wrote two announcements for each of 12 works: one that should alter the work and one near miss. The settled labels match all 24 as written (4 went to the third; reviewer B is the model that wrote them). Jev ranked every one correctly (AUC 1.00); at 0.5 it found 12 of 12 with 4 false tells of 12.
**This is easier than life**: 11 of 12 near misses say outright that something "remains unchanged", and the writer knew the work.
It does suggest that a sentence saying what changed is something Jev can judge, where a merge title is not.

## What this supports

- The design's judge of landings by title and file names does not go ahead. The design says a miss goes to the operator.
- The board (slice 1) does not depend on this.
- For landings, the rule "shares code or tests" needs no model and finds 10 of 12, at about one useful notice in four. The drain's notice
  already does this for its own runs.
- Worth testing next, if anything: Jev on what the sender **says** changed (`orbit morse tell`), with harder near misses. This
  sample's held-out half is spent, so any new claim needs new pairs.

Spent: 163 reviewer and writer turns of the 260 cap (39 of them smoke and pilot), 208 Haiku turns, 233 Jev requests.

## How it was registered

The rest of this page was committed before any label, except the status line and the sections above. The commits show the
order (registration, labels, answers, scorer, result). Every reviewer turn is in [turns.jsonl](morse-impact/turns.jsonl), in order, the 39 smoke and pilot
turns first; it records durations but not clock times, so the order of the first sample turn and the registration rests on the commits and the operator's session.

## What is measured

One pair is a change that reached `main` and an agent working then (a headless run, or a task branch made in a tab). Each
side is rebuilt as it was known at that moment ([pairs.mjs](../../experiments/jev/impact/pairs.mjs)). 653 pairs since
1 October 2026, 3 left out because a task could not be read, 208 sampled: every pair sharing code or tests (106), both edits
to a live task by someone else, and 100 of the rest. Frozen in [pairs.json](morse-impact/pairs.json).

| Frozen | SHA-256 |
|---|---|
| `docs/research/morse-impact/pairs.json` | `06b14f6a3c44fa88fdfd2485452102679d0e9c0dc9cd5bb457b024256711cb6d` |
| the question (`IMPACT_QUESTION_SHA256`) | `e8308d1c4d2ae3db2089e766be70889c5dbdbf2d3e4712a3e90d7beede6abd51` |
| the reviewers' rubric | `021cfc8486c86c226a08d96331e60167db111c0e22487388e1877ff7b458a433` |
| `experiments/jev/impact/label.mjs` | `33b2bd0daf53a232fba206ab17144fcd259d0e7d9dba1abda9e7c42f944b5f5f` |

**Limits known now.** Uncommitted edits cannot be rebuilt, which is against Jev. A tab branch is dated from its first
commit. Plan steps never changed in the history, so `plan` pairs are two task edits only. The halves are split by time
(29 October 2026), so the fitting half is mostly tab branches and the held-out half mostly headless runs.

**Not in the sample: the smoke and pilot.** 39 reviewer turns on one spare pair and 26 code-sharing pairs whose receiver is
a branch with no task. The first rubric let one reviewer call any shared file an impact (6 of 12 agreed). The rubric was
tightened to require a named dependency (11 of 14, 4 unknown), and the evidence, cut too short for large branches, was
lengthened from 12,000 to 24,000 characters (12 of 14 on the same 14, none unknown; three verdicts changed). I read
the disputed pairs' diffs before the rubric change. Those turns count toward the 260-turn cap.

## Registered rules, prevalence

Reviewer A is `claude-sonnet-5-5`, B is `gpt-6.1-sol` through Codex, the third is `claude-opus-5-5`. Four pairs a turn, from
four receivers, in hash order. Reviewers see no stratum, half, `told`, other verdict or score.

- Labels settle by agreement, else the third reviewer. `unknown` is counted and left out, never read as `none`.
- **Labelability**: over 20% unknown, or the two reviewers agreeing on under 80%, stops the study: the question cannot be labelled.
- **Go** to the judge only with at least 24 settled impacts in the sample, at least 12 of them in the held-out half.
- Below that, stop: the verdict is **too-few**. Report the impacts found, the projected share of all pairs (weighted),
  and how many the agent had not already been told of.

## Registered rules, the judge

- **Threshold**: the highest at which weighted recall on the fitting half is at least 0.95. Fitted for Jev and Haiku alike.
- **Held-out half**: opened once, with `--open`, which refuses if the result file exists.
- **Bars**: weighted recall at least 0.90; weighted precision at least 0.75; and **both** lower ends of recall at least
  0.75: Wilson 95% on unweighted counts, and a bootstrap of weighted recall that resamples receivers (2,000, seed 20261124).
- **Against the file rule** (at-event paths, code or tests in common): a free rule always wins on cost, so Jev must find
  strictly more held-out impacts while meeting the precision bar. **Against Haiku**: lower spend per correct verdict (near
  certain, and said so), and recall at most 0.05 below.
- **pass**: every bar and both comparisons. **too-few**: every point bar and comparison met and only a lower end missed, a
  run stopped after its resume, or over 5% unanswered. **fail**: anything else. Reported apart: by provider, source and `told`.
- A Jev stop gets one resume after a pause, skipping pairs already scored; a second stop is inconclusive.

Design map: not applicable; this reports a measurement.
