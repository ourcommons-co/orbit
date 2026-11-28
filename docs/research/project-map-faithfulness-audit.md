# Project-map faithfulness audit

T-MVRHF8ZAA0AI, 2026-10-28. Lint proves a project-history entry's provenance: its citation names a real source,
path, commit and line range. It does not prove the entry says what those lines say (docs/DESIGN-MAP.md,
"Project-history intake"). This audit measures that second property on a sample of the product repository's
project-history map, distilled with Haiku, so the decision on a stronger-model rerun rests on evidence.

The utility is [project-map-faithfulness/audit.mjs](project-map-faithfulness/audit.mjs); the frozen sample is
[sample.json](project-map-faithfulness/sample.json) and the verdicts are
[grades.json](project-map-faithfulness/grades.json). The pre-registration below was committed (commit `4cde7d12`)
before the first grading turn ran; the Results section was added after.

## Pre-registered

**The map.** The product repository's project-history map (its `projectMap.dir`, read by path; never named here),
`map.json` hash `70b902145040fec1ff777e9bfd00dbdbd8c0042c9cb8b715060c5f89ec972008`, equal to the hash of its entry
bytes. It was distilled with Haiku (`map.json` model and source models `haiku`) and written 2026-10-28T02:01:37Z:
16,253 entries from 16,286 candidate units, 33 set aside at merge. The map folder is a clone at commit `43bd41f6`.
Every grade is made against the map's frozen `sources/` snapshot: each sampled row records the SHA-256 of its source
file and of its window, and the utility refuses to grade a source or window whose bytes changed.

**The entry sample.** Seed `T-MVRHF8ZAA0AI-project-map-faithfulness-20261028`. 50 entries stratified by kind: five
per kind, the remaining 25 proportional to each kind's remaining population by largest remainder, ties by kind
name. Within a kind, entries are ranked by SHA-256 of the seed, a newline and the entry code, ascending.

| Kind | Map population | Sampled |
|---|---:|---:|
| convention | 5,151 | 13 |
| decision | 2,902 | 9 |
| finding | 2,316 | 9 |
| gotcha | 4,175 | 11 |
| incident | 1,709 | 8 |

**What is graded.** Each entry has one citation. The grader reads the cited lines with 20 lines of context either
side, clipped to the segment the writer saw; context may clarify the cited span but cannot stand in for it. Graded
fields are the directive, the rationale (when not empty) and every `details` field. The title and the retrieval
fields (`applies_when`, `does_not_apply_when`, `trade_off`, `check`, `anti_pattern`, tags, eval queries) are not
graded, as in the [design-map faithfulness audit](design-map-faithfulness.md). Each graded field gets one verdict:
**supported** (stated, or a plain paraphrase or direct implication, qualifications kept), **overstated** (a weaker
or narrower claim is supported, but a material condition, scope or uncertainty is dropped, or a one-off becomes a
standing rule), **unsupported** (not in the window: an invented reason, alternative, number, date, cause or step) or
**contradicted** (the window says the opposite, or a different number, date, cause or outcome).

**The grading scale**, each grade against the entry's cited source lines in the frozen `sources/` snapshot. An
entry's central claim is its directive plus its kind's core detail: a decision's `choice`, an incident's `symptom`
and `cause`, a finding's `result`, a convention's `rule`, a gotcha's `trap`.

- **faithful**: every graded field is supported.
- **partly faithful**: no central field is unsupported or contradicted and no field is contradicted, but at least
  one field is overstated or unsupported (for example an invented `why` or `alternatives`, or a dropped condition).
- **unfaithful**: a central field is unsupported or contradicted, or any field is contradicted.

The utility derives the grade from the field verdicts (`gradeOf`); the grader never names it. Whether the cited span
alone, without context, holds the directive's support is recorded apart and does not change the grade.

**The grader.** Claude Opus 5.5 (`--model opus`, which a smoke turn on 2026-10-28 resolved to `claude-opus-5-5`),
a stronger model than the Haiku writer, run through Orbit's isolated provider turn (`runTurn` in
`ops/design_map_distill.mjs`: no settings, MCP servers, tools or session, an empty working folder), one turn per
entry with a JSON schema. It sees the entry's kind and graded fields, never its code, title or writer model. A turn
that omits a field is retried once. All grading turns share a USD 10 cap on provider-reported cost.

**The review.** The session agent running this task (also Claude Opus 5.5, so a check on misreadings rather than an
independent second grader) reads every window the grader graded unfaithful, every source the miss check calls a
miss, and the first five entries in the sample's seeded `review_order` that the grader graded faithful or partly
faithful. It may overturn a grade or a miss, with its reason kept in the private record. The decision rule uses the
reviewed grades; Results also gives the grader's own counts and the number overturned.

**The miss check.** The map's 3,206 distill segments (the operator's "3,206 sources"; 14 are second or later
segments of a long source) include 236 that published nothing: 225 completed extractions that returned no unit and
11 that failed after repair. Five more segments yielded units that were all set aside at merge; they yielded units,
so they are outside this population. From the 236, 20 seeded segments, stratified by source book in proportion to
size (largest remainder), ranked by SHA-256 of the seed, a newline and the segment prefix:

| Book | Zero-unit segments | Sampled |
|---|---:|---:|
| project-memory | 7 | 0 |
| project-pr | 137 | 12 |
| project-research | 80 | 7 |
| project-task | 12 | 1 |

For each sampled segment, one isolated grader turn reads the whole segment and lists every decision, incident or
finding it states, marking whether every required detail of that kind (docs/DESIGN-MAP.md, the project details
table) is stated, with two search queries for each. Each candidate's queries search the same map (hybrid with
rerank, eight hits each, merged), and one more isolated turn decides whether any returned entry states the same
choice, the same cause of the same symptom, or the same result. A segment **holds a decision, incident or finding
the map lacks** when at least one complete candidate is absent. An absent candidate that lacks a required detail
is reported as partial-only and does not count, because the intake tells the provider to omit such a candidate and
a stronger model under the same contract would omit it too.

**The decision rule.** Recommend a stronger-model rerun of a source slice only if more than 10% of sampled entries
are unfaithful (6 or more of 50; 5 of 50 is exactly 10% and does not exceed it) or more than 25% of the zero-unit
sources hold a decision, incident or finding the map lacks (6 or more of 20; 5 of 20 does not exceed it). No early
stop, no resampling. When the rule fires, Results names the slice: the source books holding the unfaithful entries
or misses. The follow-on runs that slice into a new raw folder, merges it into a new map folder and swaps it in, so
the served map is never half rebuilt.

**What the report names.** Entry ids are opaque, `<segment prefix>#<first 8 hex digits of SHA-256 of the entry
code>`, so no code slug leaves the map; zero-unit segments are named by their segment prefix. The report and its JSON
files carry ids, kinds, verdicts, counts, hashes and costs only, never entry text, source text or a grader's reason.
The private records (each turn's output with its reason, and the review) stay in a folder outside every checkout;
`audit.mjs show` prints an id's entry and window there for a local reader.

**Not measured.** The ungraded retrieval fields; the 33 units set aside at merge; retrieval quality; whether a
source was right. Fifty entries bound the unfaithful rate only loosely: Results gives the Wilson interval beside the
point estimate.

## Results

Graded on 2026-10-28 against the frozen map and sources above; the map hash and every source and window hash
matched the sample. Counts are by entry, after the review.

<!-- BEGIN GENERATED RESULTS -->
| Kind | Map population | faithful | partly faithful | unfaithful | Audited |
|---|---:|---:|---:|---:|---:|
| convention | 5151 | 3 | 9 | 1 | 13 |
| decision | 2902 | 6 | 2 | 1 | 9 |
| finding | 2316 | 5 | 4 | 0 | 9 |
| gotcha | 4175 | 5 | 5 | 1 | 11 |
| incident | 1709 | 7 | 1 | 0 | 8 |
| all | 16253 | 26 | 21 | 3 | 50 |

- Unfaithful: 3/50 = 6.0% [Wilson 95%: 2.1%, 16.2%]; population-weighted by kind: 6.8%. Threshold: more than 10%.
- Grader's own grades before review: 26 faithful, 20 partly faithful, 4 unfaithful. Reviewed 9 judgments (entries and miss checks), overturned 1.
- Entries with a field the grader did not mark supported: directive 14, rationale 18, a details field 10 (of 50).
- Cited span alone locates the directive's support: 48/50. Grader's main-problem modes: none 25, invented-reason 9, invented-detail 3, dropped-qualification 1, one-off-as-rule 11, citation-span 1.
- Zero-unit miss check: 0/20 = 0.0% [Wilson 95%: 0.0%, 16.1%] hold a decision, incident or finding the map lacks. Threshold: more than 25%. Verdicts: miss 0, partial-only 3, covered 4, none 13. Misses by book: project-pr 0, project-research 0, project-task 0.
- Grading cost: USD 2.41 for the entries and USD 1.75 for the miss check and USD 0.17 for a discarded trial turn, USD 4.33 in all (provider-reported, claude opus (claude-opus-5-5)).
- Rule: entry trigger did not fire; miss trigger did not fire; **no rerun recommended**.
<!-- END GENERATED RESULTS -->

**Verdict against the rule: no stronger-model rerun.** 3 of 50 sampled entries are unfaithful (6.0%; the rule
needed 6 to fire), and none of the 20 zero-unit segments holds a complete decision, incident or finding the map lacks
(0%; the rule needed 6). The rule did not fire, so no slice is named and the served map stays as built. Fifty entries
bound the rate loosely: the Wilson interval for the unfaithful share reaches 16.2%, so this is evidence against a
rerun at the operator's threshold, not proof that the map's rate is below 10%.

**The unfaithful entries.** Three, after review:

- `PH67792D3DD58BB3F787C5-S1#ca1e4ab9` (convention). Its central claims are absent from its window but are stated on
  another line of the same segment: a citation-range error rather than an invented claim. Its rationale is still
  invented.
- `PHA72CE94A4FEAFB11F124-S1#76f4c2ff` (decision). Every value in its choice matches the cited line, but the choice
  attaches one label to a limit that the source says does not apply. A borderline unfaithful.
- `PH86819EC901AAD024BDFF-S1#d61ff625` (gotcha). Its trap is a hazard inferred from the test fixture, not the failure
  the source describes, which ran the other way.

The review overturned one grade: `PH092FC4354C3BC5FBDECC-S1#696b8cd3` (incident). The grader had marked a symptom
detail unsupported that is a direct implication of names in the window. With its overstated directive it is partly
faithful.

**Partly faithful is the common lapse.** 21 of 50 entries (42%) are partly faithful, against 33.5% partial in the
[design-map faithfulness audit](design-map-faithfulness.md) (a four-grade scale over book citations, so this is a
rough comparison). Two habits account for most of them: a rationale that supplies a reason the source does not
give (18 of 50 rationales not supported), and a directive or rule that turns a one-off action into a standing rule
(the grader's mode for 11). The required details hold up better: 10 entries have a details field not supported.
The rule counts only unfaithful entries, so none of these calls for a rerun. A reader should treat a project-map
rationale as the writer's gloss and check the cited lines before relying on it. Whether a stronger model would invent
fewer rationales is not measured here.

**The miss check.** No sampled zero-unit segment holds a missed unit:

- 13 state no decision, incident or finding about the project's own work. All seven research segments are saved
  copies of external vendor documentation kept in the research folder; in the other six (five pull requests and a
  task) the grader found none.
- 4 hold units that other sources had already put in the map.
- 3 hold a decision whose rejected alternatives the source never states. That includes both sampled segments that
  failed after repair. The intake requires alternatives, so these would be recovered by a contract change, not a
  stronger model.

**Deviations.** After a two-entry, one-segment trial and before the full run, the miss check's match step changed
from one turn per candidate to one turn per segment: per-candidate turns on long segments would have breached the
USD 10 cap. The trial's two entry grades were kept, since their prompts were unchanged. Its miss-check turn was
discarded but counts in the cost. Nothing else departed from the pre-registration.
