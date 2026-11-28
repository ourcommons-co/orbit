# Does project-map retrieval improve answers about the project?

Task RS-MV8S9JQ05ZLW, the value measurement of the [project knowledge map](project-knowledge-map.md). Pre-registered
on 2026-10-24 before any answer was collected; registration takes effect at this report's first commit on its branch,
named below once the pilot has run. The [design-map study](design-map-measurement.md) could not show a gain because its
critic started near the ceiling; this measurement checks that headroom first, with a closed-book pilot, and asks only
questions the project's own history answers.

## Pre-registered

### Materials and freeze

- **Map.** Orbit's project map as served from `~/orbit-project-map-live` (the first intake, NF-MV8S9J43MM98, at
  repository commit `140c898c`): 6,053 entries, entry hash and `split_hash`
  `2d06589ef85e363f8712240e04da90f98d97f46caa5c65766bc81eab4c8b26ff`, seed 20261014, 10 percent held out: 605 codes.
  The harness refuses a map whose `map.json` hash or split is stale and verifies that every held-out code exists.
- **Training copy.** `~/orbit-project-map-value/training`: the 5,448 entry files that are not held out, at their
  original relative paths, indexes regenerated from them (`writeIndexes`); entry hash
  `f542afb86bcbd4b288a34395f170b8bb9c52e21e9828308530bd747d2ac56f6b`. The harness verifies the code set is exactly
  the full set minus `held_out`, and the search condition refuses to run if a question's own entry is ever retrieved
  (an answer-key leak). The training copy has no embeddings: retrieval is lexical BM25 (`searchEntries`), top five.
- **Question set.** `project-knowledge-value/questions.json`: 40 held-out entries, 8 per kind (decision, incident,
  finding, convention, gotcha), chosen by the seeded rank SHA-256(`[20261024, code]`) within each kind and ordered by
  that rank, so the opaque IDs `Q01` to `Q40` say nothing about kind or source. Each question is the entry's first
  distill-time `eval_queries` item, written when the entry was distilled from the source and never seen by the
  answering model; the answer key is the entry's title, directive, rationale, applicability and typed details; the
  source is the entry's citation (task ID, PR number or path at commit). Set SHA-256
  `212a354e814d4bbde492445e0ed4ef92906585a46f4933fa3a019a48f5b6fd31`. Changing the set after this commit is a
  deviation and must be recorded.
- **Harness.** `project-knowledge-value/run.mjs`, committed with this section. It reuses the design-map modules for
  the map, the search and the isolated provider turn (`claude -p` with the intake's isolation flags: no settings,
  MCP servers, tools or session, an empty working directory, and no Orbit or chain variables), so every answer and
  every judgment is a fresh session.

### Conditions

One pinned answering model, `haiku` as the CLI resolves it on the run date (the exact model ID the provider reports
is recorded per answer), answers each question once per condition:

- **closed** (closed-book): the question alone, with a one-paragraph description of what Orbit is and the instruction
  to answer in at most 80 words and to say plainly when it does not know rather than guess.
- **search**: the same, preceded by the training map's top five lexical hits for the question text, rendered as the
  answer key is (title, kind, directive, rationale, applicability, details), with the instruction to answer from them
  where they answer the question and to say so where they do not.

Nothing else differs: same model, same prompt frame, same limits, four sessions in parallel, each answer's cost
(provider-reported USD) and wall time recorded.

### Judge

One pinned judge model, `sonnet` (exact ID recorded per judgment), grades every answer in a fresh session, blind to
condition: it sees the question, the held-out source entry and the answer, in an order shuffled by
SHA-256(`[20261024, id, condition]`), never the condition label or the other condition's answer. The rubric is fixed
in the harness:

| Verdict | Meaning |
| --- | --- |
| correct | states the source's key fact or rule, the one the question asks for, and contradicts nothing in it |
| partly | states some of it, or is vague but compatible, and contradicts nothing |
| wrong | contradicts the source on the point asked |
| unsupported | states nothing the source states: declines, speaks only in generalities, or asserts specifics the source lacks |

The judge is a model, so its verdicts are themselves a measurement; the per-answer reasons are kept for an audit.

### Keep rule

Retrieval is worth pointing consumers at when, over the 40 questions, **correct answers rise by at least 25
percentage points** (search minus closed-book) with the 95 percent normal interval of the difference excluding zero,
**and wrong answers do not rise by more than 5 points**. Partly-correct and unsupported counts are reported, not
gated: a closed-book model that declines is unsupported, and retrieval is expected to lower that count. If the rule
passes, the decision names the consumers that should point at the project map first; if it fails, it says so and
what the gap looks like.

### Pilot and stop rule

Before any search answer is collected, the first ten questions in seeded order (`Q01` to `Q10`) are answered
closed-book and judged. If **six or more of the ten are correct**, the report stops here and says the eval cannot
show a gain against a model that already knows the answers. Otherwise the remaining 30 closed-book answers and all 40
search answers follow, then the judging. The pilot answers are kept and count in the 40.

### Provider headroom and cost

The run proceeds only while `orbit chain headroom --json --provider claude` reports no block (the reading at
registration: 5-hour window 29 percent, 7-day window 83 percent, `block` empty). Expected spend: 90 Haiku answer
turns and 80 Sonnet judge turns, about USD 5, within the unit's cap. Actual cost and latency are reported.

### Deviations expected

None: opaque IDs, a pinned model, a sealed set and a registered freeze. Anything that departs from this section is
listed under Results.

### Limitations stated in advance

- Questions are the entries' own eval queries, so they are phrased in the map's idiom; this favours lexical retrieval
  and is a ceiling on the realistic gain, not a floor.
- Sibling entries from the same source stay in the training map (the split is by entry, not by source), so the search
  condition can answer from a sibling; that is how the served map works too, and it is said here, not corrected.
- One answering model, one judge, 40 questions: the intervals are wide and the result is a pilot of value, not a
  measurement of magnitude.

## Run record

- Registration: commit `48f9a9e02798b47ff327ef0a78d20afc6b8f3de8` on branch feat/p12-project-map-unit-4, 2026-10-24 17:32 UTC,
  carrying the section above as written, the sealed set and the harness. Pilot answers and judgments: commit `1c386ee`.
- Models as the provider reported them: every answer `claude-haiku-5-5`; every judgment `claude-sonnet-5-5`.
- Pilot (`Q01` to `Q10`, closed-book): 2 correct, 2 partly, 6 unsupported. Below the six-correct stop threshold, so the run
  proceeded. The pilot answers and their judgments count in the 40 below; the other 70 answers were judged in one blind
  shuffle after both conditions had answered.
- Provider headroom at registration and at the run: `block` empty (5-hour window 29 percent, 7-day 83 percent).
- Deviations: none. The set, conditions, judge rubric and keep rule are as registered; no question was changed, no answer
  rerun. The harness refused nothing: no retrieval ever returned a question's own entry.

## Results

| Condition | n | correct | partly | wrong | unsupported | correct, 95% CI | answer cost (USD) | mean latency (s) |
|---|---|---|---|---|---|---|---|---|
| closed | 40 | 3 (8%) | 7 | 0 | 30 | 3% to 20% | 0.02 | 5.4 |
| search | 40 | 10 (25%) | 14 | 2 | 14 | 14% to 40% | 0.03 | 5.2 |

Difference in correct answers (search minus closed-book): **18 points, 95 percent CI 2 to 33 points**. Wrong answers: 0
percent closed-book, 5 percent with search (2 of 40). Unsupported answers fell from 30 to 14; partly-correct rose from 7 to 14.
Judging: 80 Sonnet sessions, USD 0.58, 4.6 seconds each. Answering: 80 Haiku sessions, USD 0.04. The whole run, pilot
included, cost under USD 1 of provider-reported usage and about 12 minutes of wall time with four sessions in parallel.

**Keep rule.** Not met. The gain is real (the interval excludes zero) but 18 points is under the registered 25, and wrong
answers rose by exactly the 5-point limit (two contradictions, both where retrieval missed the source and the model
answered from a neighbouring entry: `Q08`, `Q26`).

**Per kind** (correct, closed-book then search, of 8): decision 1 then 5; incident 0 then 3; finding 0 then 2; convention 0
then 0; gotcha 2 then 0. Decisions and incidents are where history pays; conventions and gotchas, phrased as rules the model
can guess at or as traps retrieval did not surface, gained nothing.

**Retrieval, not reading, is the gap.** The question's source (any entry distilled from the same source segment as the
held-out one) was among the five lexical hits for 14 of 40 questions: 6 of those 14 were answered correctly, 5 partly, 3
unsupported, none wrong. For the 26 misses: 4 correct, 9 partly, 11 unsupported, 2 wrong. When the source was retrieved
the model used it; lexical search missed it for 26 of 40 questions (65 percent). The training copy had no embeddings, so this
is BM25 over a 5,448-entry map with questions in the map's own idiom.

Per question (`id`, kind, source, closed-book verdict, search verdict):

| id | kind | source | closed | search |
|---|---|---|---|---|
| Q01 | decision | pr:518 | unsupported | correct |
| Q02 | incident | pr:523 | partly | partly |
| Q03 | decision | pr:335 | unsupported | partly |
| Q04 | decision | task:CH-MVJFPQVA3UA7 | unsupported | correct |
| Q05 | gotcha | pr:323 | correct | partly |
| Q06 | gotcha | pr:226 | correct | partly |
| Q07 | convention | task:EN-MV8S57DIMHFW | unsupported | partly |
| Q08 | gotcha | pr:428 | unsupported | wrong |
| Q09 | convention | task:NF-MV3GJ06DWUC9 | unsupported | unsupported |
| Q10 | incident | task:BF-MV3PAEWTUNU6 | partly | partly |
| Q11 | gotcha | task:DO-MV3FHHOIOJHG | partly | partly |
| Q12 | convention | task:EN-MVI04PCHPZOI | unsupported | unsupported |
| Q13 | convention | task:T-MUV6RLN440EX | partly | partly |
| Q14 | convention | pr:278 | unsupported | unsupported |
| Q15 | convention | task:BF-MVEL4ZMG9VV5 | unsupported | partly |
| Q16 | convention | pr:2 | partly | partly |
| Q17 | gotcha | task:EN-MVI04PCHPZOI | unsupported | unsupported |
| Q18 | decision | task:BF-MV83B3E803VN | correct | correct |
| Q19 | decision | task:NF-MUYXRBZOQL5H | unsupported | correct |
| Q20 | convention | pr:30 | unsupported | unsupported |
| Q21 | decision | task:EN-MV91WATQ5OAR | unsupported | correct |
| Q22 | gotcha | task:NF-MV6MG0V3W85G | unsupported | partly |
| Q23 | gotcha | pr:513 | unsupported | unsupported |
| Q24 | gotcha | pr:182 | unsupported | partly |
| Q25 | finding | pr:89 | unsupported | unsupported |
| Q26 | decision | task:NF-MV66KDY2QYDS | unsupported | wrong |
| Q27 | decision | docs/research/agent-coding-lessons.md | unsupported | unsupported |
| Q28 | incident | pr:539 | unsupported | unsupported |
| Q29 | finding | docs/research/design-map-retrieval.md | unsupported | unsupported |
| Q30 | incident | pr:328 | partly | correct |
| Q31 | incident | task:T-MUVZ3RZRJP6W | unsupported | correct |
| Q32 | incident | task:BF-MV8ZQSSLT7LF | unsupported | correct |
| Q33 | incident | task:T-MUV6RLY7JL8N | unsupported | partly |
| Q34 | incident | task:CH-MV7I005ZYOSR | unsupported | partly |
| Q35 | finding | pr:394 | unsupported | unsupported |
| Q36 | finding | pr:136 | partly | unsupported |
| Q37 | finding | task:EN-MVHPYZ2OF657 | unsupported | correct |
| Q38 | finding | pr:351 | unsupported | correct |
| Q39 | finding | pr:89 | unsupported | unsupported |
| Q40 | finding | pr:106 | unsupported | unsupported |

The answers, retrieved codes and judge reasons are in `project-knowledge-value/` (`closed.json`, `search.json`,
`judgments.json`; `pilot-*.json` and `closed-rest.json` are the batches they were merged from).

## Decision

**The keep rule did not pass; consumers are not re-pointed on this evidence.** The brief pointer stays as unit 2 left it:
both maps named, `--map all`, the project map first only for the program planner and Einstein, where "we tried that" is
worth most and the cost of a wrong neighbour is a plan rather than a commit. Task briefs, the brainstorm and mint briefs
and the MCP default keep the design map first.

What the run does establish, within its 40 questions: a closed-book frontier model answers 8 percent of questions that
Orbit's own history answers, so the headroom the design-map study lacked is here (the pilot's 2 of 10 cleared the stop
rule by a wide margin); retrieval that reaches the source is used (6 of 14 correct, none wrong); and the shortfall is
retrieval: lexical search alone missed the source for 26 of 40 questions (65 percent).

Next, in order, each its own task and each a re-run of this harness against the same sealed set so the numbers compare:

1. Embed the training copy and run the search condition with `--hybrid --rerank`, as the served map is configured. If
   same-source hits reach three in four, the keep rule is within reach on this set.
2. Retrieve by source, not by entry: return the five best entries' siblings from the same source segment, so a hit on one
   unit of a task or pull request brings its decisions, incidents and gotchas together.
3. Re-run after the first scheduled refresh (NF-MV8S9JXFTIHN), since the questions' sources are frozen at `140c898c` and
   a refreshed map has more neighbours.

A pass would re-point the remaining consumers in the order the task names: Einstein and the planner first (already
project-first), then task briefs, then the MCP default `source`.

## Repository claim checks

- `test -f docs/research/project-knowledge-value/run.mjs && test -f docs/research/project-knowledge-value/questions.json`
- `jq -r '.questions|length' docs/research/project-knowledge-value/questions.json` prints 40;
  `jq -r '.judgments|length' docs/research/project-knowledge-value/judgments.json` prints 80.
- `node docs/research/project-knowledge-value/run.mjs report --judgments docs/research/project-knowledge-value/judgments.json --answers docs/research/project-knowledge-value/closed.json,docs/research/project-knowledge-value/search.json`
  reproduces the Results table from the committed artifacts without a provider turn.
