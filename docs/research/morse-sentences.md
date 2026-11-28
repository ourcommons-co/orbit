# Can Jev judge a sentence saying what changed?

[Documentation index](../README.md)

Check 0c of the [Morse alignment design](../superpowers/specs/2026-11-24-morse-alignment-design.md), by the
[plan](../superpowers/plans/2026-11-24-morse-sentences-check.md). The [first study](morse-impact.md) found that Jev cannot tell from titles and
file names which landings matter, and its 24 written announcements were too easy to say whether sentences do better.
**Status: run 2026-11-25 to the registered rules. Verdict: pass on the held-out half, and not a stable one.** It permits
`watch` and nothing more.

## Result

The registered verdict, from the half opened once ([result.json](morse-sentences/result.json)):

| Held out, threshold 0.82 fitted on the other half | Jev | Bar | Haiku |
|---|---|---|---|
| Impacts found | 46 of 49 (0.939, Wilson from 0.835) | 0.90, from 0.75 | 47 of 49 |
| False tells on the two hard kinds | 2 of 72 (0.028, Wilson to 0.096) | | 19 of 72 |
| Precision projected at 0.22 | 0.905 (0.734 at the worst end) | 0.75 (0.60) | 0.506 |
| Precision projected at 0.10 | 0.790 | none | 0.288 |
| AUC, true works and wrong works | 0.977 and 0.633 | 0.10 apart | |
| Spend per correct verdict | USD 0.00003 | below Haiku | USD 0.0010 |

Labels: 336 of 376 sentences agreed (10.6% unknown). Of those written as `alters`, 92 of 94 were agreed impacts. Five written as `same-rule` were too.

## Read this before using the verdict

**The two halves disagree, and the verdict is the luckier one.** False tells were 11 of 73 on the fitting half and 2 of 72 on the held-out half (Fisher p 0.017),
at the same threshold. The fitting half projects to 0.642, a fail. Pooled, false tells are **13 of 145 (9.0%, Wilson 5.3 to 14.7%)**, recall 92 of 97, and projected
precision is **0.749: a hair under the 0.75 bar**, and 0.54 at a share of 0.10. Over reshuffled halves about **a quarter to a third** pass (29 to 34% meet the
recall and precision bars; 25% once too-few counts as not passing). Quote about 9%, not 2.8%.

**Dropping disputes flatters it.** They are not random: of the 38 disputed hard sentences, A (Claude) called 36 impact and B (Codex) none. Jev tells on 8 of the 38.
With disputes counted as non-impacts the held-out half still passes (0.773), the pooled one falls to 0.70. Taking A's labels as truth, held-out recall at 0.82 is only 0.76.
At least one dropped dispute is an impact by the rubric (`s7cfa05820e`, scored 0.49).

**Part of it is separable without the work.** A bag-of-words model on the sentence alone reaches AUC 0.88 on held-out labels (words such as *fields, deleted, exported*
against *limit, order, timeout*). Jev beats it clearly at equal recall, and the **control** rules out a judge that reads style alone. It cannot rule out one that reads
"on topic, and worded like an interface change": almost no wrong work shares a file with the swapped sentence.

**The labels mostly recover the writer's brief** (331 of 336 match the written kind) and the middle is nearly empty: five same-rule impacts. A real announcement
may well sit in that middle. In three of the 11 held-out `alters` the reviewer read, the sentence is close to the task's own fix.

**Jev is cheaper than Haiku, not better.** Their rankings are alike (AUC over all labels 0.967 for Jev, 0.977 for Haiku); the 2 against 19 above is where each threshold
happened to land. At recall 0.90, pooled, Haiku's false tells are 6 of 145 and Jev's 12. Jev costs about a thirty-second as much.

What does hold: recall is steady (46 of 48, 46 of 49); no sentence about another part of the repository was told on (0 of 94); `alters` outranks both hard kinds
in 90 of 94 works; and every false tell read was a defensible label.

## What this supports

- `watch`, which records what Jev would have told and tells nobody. That is where real precision is measured: the 0.22 share and the
  quality of real announcements are both assumptions here.
- **The 0.82 is not carried forward.** A threshold is fitted on labelled real announcements, and `watch` keeps the raw score so it can be.
- It does not support `tell`, and it does not show that Jev can judge impact in general.
- A second judged round on written sentences would mostly repeat this set's limits. Real ones are the next evidence.

Spent: 169 writer and labeller turns of 220 (9 of them the smoke), 336 Haiku turns, 760 Jev requests and USD 0.02. Independent review recomputed every number and all 376
label pairs and request hashes, with no difference and no rule broken; the checks on stability, disputes and cues above are that review's and the author's.
Answers carry no clock time, so "labels before answers" rests on commit order.

## What is measured

**94 works, 376 sentences** ([set.json](morse-sentences/set.json)). A work is a task landed since 1 October 2026 that is a receiver in neither the first study's sample nor its
announcements, read as it stood before its task first landed. For each, `claude-opus-5-5` wrote four sentences as other agents would: one that **alters** the work, one change in the
**same file** and one in the **same function, flag or rule** that the work would carry on through, and one **elsewhere**. A sentence that said
whether it mattered (a list of banned words) was rewritten once. One work was dropped for a banned word in the rewrite, as the rule says
(`your`). Halves are by work, 47 and 47.

Jev and Haiku read the sentence and the paths it names, and the work's title, first paragraph and declared files. The labellers read more: the whole task and excerpts of
the files before either change, because the question is whether the work really was affected, and a judge may be sent only the short text.

| Frozen | SHA-256 |
|---|---|
| `docs/research/morse-sentences/set.json` | `8fca029edc51e22a459d7a0d52fa9ced2e26bb648368d19c34651b73f5c4c720` |
| the question (`IMPACT_QUESTION_SHA256`) | `e8308d1c4d2ae3db2089e766be70889c5dbdbf2d3e4712a3e90d7beede6abd51` |
| the mapping (the source line of `asRequest`) | `3ced980dfdc82149a975cb9aebbaf957ca90b5bd8e6f760ea4af101ab34451b7` |
| the labellers' rubric (`RUBRIC`) | `e8ed787556a4289a17418cfe1c702dbed8147643d5e5e85ce379f7b4258acf68` |
| `experiments/jev/impact/sentences.mjs` | `4dba2ffede1646a7fed24d40bdb1a14d03f1a99f515374cf9836fbfa316519ea` |
| `experiments/jev/impact/sentences-score.mjs` | `c58c6eb6fde7c6270d141c36ab36715c4454a9fcf9ec396cac17946d64ccdfba` |

**Smoked through every stage, outside the set:** one work. All eight labels came out as written; Jev answered 0.94, 0.51, 0.40 and 0.04 for alters, same file, same
rule and elsewhere, Haiku 0.85, 0.60, 0.70 and 0.02. No prompt, rubric or rule was changed after it.

**Seen before registering, from the set alone.** Sentences average 263, 245, 248 and 241 characters by kind. An `alters` sentence names 1.35 paths on average, the others
1.01: a cue that has nothing to do with the work. It is left as it is, and the control below is what would expose a judge living on it. All sentences are by one model and
describe changes that were never made, and the announcer knew the work; both make the set easier than life.

## Registered rules

Labellers: A is `claude-sonnet-5-5` (the writer's family, not its model) and B is `gpt-6.1-sol` through Codex; six sentences a turn, from six works, never two of one work together. They
see the work, the files as of its revision, the sentence and its paths, never the kind. The rubric is the first study's question and its "name the specific thing" clause, with *answer
for the agent doing this work, hearing this sentence now; judge what it says, not how it is put.*

- **Truth** is agreement. A dispute is `unknown` and left out. Over 20% unknown stops it and nothing is scored. Labels, not kinds, are the truth; how often they differ is reported by kind.
- **Enough**: in the held-out half, at least 35 impacts and at least 70 non-impacts written as `same-file` or `same-rule`; else **too-few**. Two Jev stops, or over 5% of the labelled held-out sentences
  unanswered by any judge, is also **too-few**. (At 35, recall's lower end needs 32 hits: 0.776; 31 is 0.740.)
- **Threshold**: the highest with recall at least 0.95 on the fitting half's labels, for Jev and for Haiku alike.
- **Recall**, held out: at least 0.90, with the Wilson 95% lower end at least 0.75.
- **False tells** `f`, held out: the rate on non-impacts written as `same-file` or `same-rule`, the population the reach filter lets through. `elsewhere` is reported, never averaged in. A sentence
  written as `alters` that the labellers agree is not an impact is reported beside it.
- **Projected precision** `r·p / (r·p + f·(1−p))` at `p` 0.22: at least 0.75 at the point (at `r` 0.95 that is `f` at most 0.089), and at least 0.60 with `f` at its Wilson 95% upper end. Reported, not
  barred, at 0.10.
- **The control**: every sentence with a wrong work of its half. If, in the held-out half, Jev's AUC for `alters` against the two hard kinds, by written kind, is there within 0.10 of its AUC on the true works, a
  pass is **void**: it is reading the writer. A control never turns a fail into anything.
- **Against Haiku**: recall at most 0.05 below Haiku's, spend per correct verdict lower. Haiku answers only sentences with an agreed label.
- **pass** permits slice 2 in `watch` and nothing more. **void**, **too-few** and **fail** go to the operator; a fail or a void ends the judge.

The held-out half opens once (`experiments/jev/impact/sentences-score.mjs --open`). One Jev resume after a stop; a second stop is inconclusive. Caps: 220 writer and labeller turns
(33 for the set and 9 for the smoke so far, counted in the scratch log), 360 Haiku turns.
