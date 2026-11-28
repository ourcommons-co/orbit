# What the earlier design-map tests can support, and a registered re-test

[Documentation index](../README.md) · Design map: [DESIGN-MAP.md](../DESIGN-MAP.md) · Consultation plan:
[design-map-consultation.md](design-map-consultation.md)

Task RS-MVNGQRVXFXTJ, 2026-10-28. Research only: this report changes no code, map, configuration or brief. The
earlier tests of the design map are being read as "the map adds noise, or nothing". This report checks each test
against its own protocol, result files and the code that ran it, gives every known issue a verdict
(**confirmed**, **refuted** or **cannot-verify**, with the reason and the source by path), records what a further
investigation found in seven areas, says which decisions rest on the tests and whether each still stands, and
registers, before any run, a re-test of the operator's hypothesis whose null result is as clear as a positive one.

Figures marked *computed* come from [design-map-test-validity/power.mjs](design-map-test-validity/power.mjs), a
seeded offline script that prints every power figure and paired test in this report (`node
docs/research/design-map-test-validity/power.mjs`). Figures marked "computed from" a named file were recounted from
that committed result file for this audit. Everything else cites the report, result file, task or code it comes
from.

**In short.** None of the tests can carry "the map adds noise or nothing". The critic eval had no headroom on its
registered gate and was non-conforming; the RFC pilot stopped at a ceiling on ten cloze questions; the pilot had four
planted flaws; the project-knowledge pilot found the one measured gain, on Orbit's own history, under lexical
retrieval only. No test required consultation, logged use, let an agent look entries up with production retrieval,
ran a delivery arm or touched the newest books, and between them they read four different map builds. What they do
support is
narrower: a plain frontier critic already finds easy one-sentence planted flaws; requirement-strength cloze on the
best-known RFCs is at ceiling; on Orbit's own history, retrieved entries are used when retrieval reaches them.

## Tests reviewed

| Test | Task, report | Date | What it read | Arms, model | Size | Registered rule | Outcome |
|---|---|---|---|---|---|---|---|
| Pilot | NF-MV66KDY2QYDS, [design-map-pilot.md](design-map-pilot.md) | 2026-10-14 | 12 entries written for the pilot (fixture `tests/fixtures/design-map-pilot/`, hash `7e1f0afc…`) | critic default vs architect profile; Claude sonnet and Codex CLI default | 30 notes: 3 flawed (4 planted flaws), 27 sound | DM-2: supported findings on a tenth of notes, no rise on sound notes | none of DM-1 to DM-5 |
| Critic eval | RS-MV7VMKP250RA, [design-map-measurement.md](design-map-measurement.md) | 2026-10-15 | original book build `c34191b6…` (10,991 entries; training snapshot of 9,892; flaws from the 1,099 held out) | Socrates default vs rendered map profile; Codex CLI default both | 30 notes: 20 flawed, 10 sound | gate 4: B supported on 3 more notes than A, no rise on sound notes | net 0; provisional, non-conforming; delivery never enrolled |
| RFC pilot | RS-MV8S57I9WI22, [design-map-rfc-value.md](design-map-rfc-value.md) | 2026-10-24 | assembled map `23718074…` (17,072 entries, 2,077 RFC) | closed-book only; Codex `gpt-6.1-sol`, effort low | 10 of 40 cloze questions | headroom: fewer than 8 of 10 exact | 10/10: no headroom, stop |
| Project-knowledge pilot | RS-MV8S9JQ05ZLW, [project-knowledge-value.md](project-knowledge-value.md) | 2026-10-24 | Orbit's project map `2d06589e…` (6,053 entries; training copy of 5,448) | closed-book vs BM25 top five; Haiku answers, Sonnet judge | 40 questions | +25 points correct, interval excluding zero, wrong +5 at most | +18 points (CI 2 to 33): not met |
| Retrieval measurements | RS-MV7QZUNAGBTT and the dev-set tasks, [design-map-retrieval.md](design-map-retrieval.md), [design-map-dev.md](design-map-dev.md), [lexical](design-map-lexical.md), [embedding text](design-map-embedding-text.md), [fusion](design-map-fusion.md), [reranker inputs](design-map-rerank-inputs.md), then RS-MVNG4HEFDNUH, [combined](design-map-combined-retrieval.md) | 2026-10-14 to 2026-10-25 | the original build `c34191b6…`; growth runs on `fa05ef33…`, `9654ffee…`, `23718074…` | offline ranking: BM25, E5 hybrid, MiniLM rerank and candidates | 300 dev questions; 40 held-out; the project pilot's 40 | per-report adoption margins | candidates measured, combination measured on 2026-10-25, production defaults retained |

Read with each: the task file (open or in `backlog/archive/`), the result files beside the report, and the code at
the commit that ran it. The private study folders outside the repository were not available to this audit; where
one would settle a question, the verdict is **cannot-verify** and says what it would show.

## Known issues

Each issue listed in RS-MVNGQRVXFXTJ, checked against its source and tried for refutation first. "Confirmed, with a
correction" means the issue holds but a figure or detail in it is wrong, and the correction is given. Code is cited
at the commit that ran it (`git show <commit>:<path>`): `b219b2f` for the critic eval, `11795d64` for the pilot's
context checkout.

### Pilot (NF-MV66KDY2QYDS, design-map-pilot.md)

| # | Issue | Verdict | Source and reason |
|---|---|---|---|
| 1 | Only 3 flawed notes, too few | **confirmed** | design-map-pilot.md "The frozen set": 3 flawed notes, 4 planted flaws, 27 sound. DM-2's tenth-of-notes rule (3 of 30) needs a 3–0 sweep; the report itself says recall needs at least ten (its "What would change", 2) |
| 2 | Matcher recall 0/4 three times, 1/4 once; words rarely matched | **confirmed, with a correction** | The figures match `design-map-pilot/critic-claude.json` and `critic-codex.json`. The cause is mostly not wording: in the report's substance table, 10 of 16 cells are "none", the reviewer never raised the mechanism. The matcher (`ops/socrates_eval.mjs`, every word in one finding, no stemming) settles little either way |
| 3 | Entries written for the pilot, not the built map | **confirmed** | design-map-pilot.md "Domain and entries": twelve hand-written entries from Orbit's record, in `tests/fixtures/design-map-pilot/`; the built map was first built the same day (design-map-build.md) and never read by the pilot |

### Critic eval (RS-MV7VMKP250RA, design-map-measurement.md, 2026-10-15 run)

| # | Issue | Verdict | Source and reason |
|---|---|---|---|
| 4 | Ceiling: plain critic 18/20, gain of 2 at most, below the +3 rule | **confirmed** | design-map-measurement.md "Provisional blinded adjudication": 18/20 is the adjudicated measure, the one gate 4 counts; matcher recall was 11/20 and 12/20 and is only a no-loss check. The ceiling was visible only after the run: no headroom pilot preceded it. The gate also failed on its own second half (raw sound-note findings 50 to 53) |
| 5 | Flaws were easy: one sentence each, both critics mostly found them | **confirmed, with a correction** | One sentence per flaw is the protocol ("Prospective held-out eval"). "Mostly found" holds for the adjudicated measure (both arms on 17 notes), not the matcher (11 and 12). Easiness is one reading of the 18/20: the labelled filenames (6) and a judge given each check (Further issues) fit it too. The flaw sentences are in the private source manifest, so their difficulty itself is **cannot-verify** here |
| 6 | Label leak: `fNN`/`sNN` filenames | **confirmed** | Recorded as deviation 1. The name reached the critic: the prompt carries `<idea-note path="…">` with the note's file name (`b219b2f:ops/socrates.mjs`, the prompt builder), and the sorted order ran every flawed note before any sound one |
| 7 | Codex model not pinned | **confirmed** | Deviation 2. The default profile hash `4492a790…` is the shipped profile with no model key; `study prepare --review-model` existed (`b219b2f:ops/design_map_study.mjs`) but was not used, and the eval recorded `model: null`, so which model ran is unknown |
| 8 | Freeze hash used the run's own framing | **confirmed** | Deviation 3: 61 set files instead of the registered aggregate over the set plus `source-manifest.json`; `backlog/archive/en-mv8s57mzkw1v.md` records the different framing. The framing actually used is private |
| 9 | Machine adjudication, unsigned; `unsupported` a floor | **confirmed** | design-map-measurement.md "Provisional blinded adjudication"; RS-MV7VMKP250RA is still BLOCKED awaiting sign-off, and no later commit records the operator's judgments |
| 10 | Exposure is not use; nothing recorded what the critic opened | **confirmed** | Map arm: the profile's 40 training directives (ranked over the whole map, not chosen for the notes), worked examples and a corpus pointer in the prompt, the training folder readable; default arm: shipped method, training folder denied; no MCP in either (`b219b2f:ops/socrates_eval.mjs`, `ops/socrates.mjs`, `ops/design_map_study.mjs`). The raw event stream was read for usage and not stored, so file reads are unrecoverable |
| 11 | A critic on notes, not an implementer; no delivery arm | **confirmed** | design-map-measurement.md "Delivery": not enrolled, by the operator's decision of 2026-10-15 |
| 12 | Fourth intake (2026-10-22) never tested | **confirmed, with a correction** | No critic, answer or delivery study read a fourth-intake entry. Its entries were measured once in retrieval, as distractors only: in the growth runs (design-map-dev.md, "Growth-tolerant evaluation") they took 564 of 3,000 top-ten slots across 207 of 300 questions, and hit@10 lost 11 known targets against 1 gained (computed from `growth-pre-batch4.json` and `growth-post-batch4.json`). No question targets them. Which first-build books supplied the 20 eval entries is private |
| 13 | Set in Orbit, whose docs cover much; architecture 6 of 20 | **confirmed, except one part: cannot-verify** | Unbuilt work in the frozen context is the protocol; eight candidates were rejected for "no Orbit counterpart", and the prompt points the critic at the checkout's AGENTS.md. Architecture 6 of 20 is in "Authoring". Whether Orbit's docs already answer the notes needs the private notes: **cannot-verify** |
| 14 | Claude wrote each flaw from its entry: conformity risk | **confirmed** | "Prospective held-out eval": each flaw violates its held-out entry's check, authored by Claude; the judge was then given that check. The pilot warned of exactly this (design-map-pilot.md, opening). Codex critics and the held-out exclusion soften it, not remove it |
| 15 | One serial run, default first | **confirmed** | "Matcher results": serial, default first; profiles run in command-line order, and within each arm every flawed note before any sound one |

### RFC pilot (RS-MV8S57I9WI22, design-map-rfc-value.md)

| # | Issue | Verdict | Source and reason |
|---|---|---|---|
| 16 | Questions from the most-documented RFCs | **confirmed, with a correction** | The 40 cover 9110 (17), 8446 (7), 6749 (6), 9112 (5), 9700 (2) and one each of 6750, 7519 and 8725 (JWT best practice, missing from the issue's list); the pilot ten cover 9110, 8446, 6749, 9112 (`design-map-rfc-value/questions.json`). The mix comes from the intake (19 source files) and the eligibility rule (875 of 2,077 RFC entries, 72 percent from four RFCs), not the seed. That a ceiling was expected is inferred |
| 17 | Exact match tests recall, not application | **confirmed** | Each question blanks the one keyword of a verbatim clause (`design-map-rfc-value/evaluate.mjs`). The 40 keys use five phrases (MUST 14, MUST NOT 11, SHOULD 7, MAY 5, SHOULD NOT 3): always answering "MUST" scores 5 of the pilot's 10. Several clauses cue their polarity ("for any reason", "unless …"). The report states the limit itself |
| 18 | Low effort; retrieval never ran | **confirmed, with a correction** | `design-map-rfc-value/results.json`: effort `low`, `paired: []`, gate `proceed: false`. Low effort makes errors likelier, so it is the conservative setting for a headroom gate and does not weaken the ceiling. "No headroom" covers the ten pilot items only (10/10 bounds accuracy below at 69 percent, 95 percent exact); the 30 reserved items and retrieval are unmeasured |

### Project-knowledge pilot (RS-MV8S9JQ05ZLW, project-knowledge-value.md)

| # | Issue | Verdict | Source and reason |
|---|---|---|---|
| 19 | Haiku may not represent the implementers | **confirmed** | Every answer is `claude-haiku-5-5` (`project-knowledge-value/closed.json`, `search.json`); no archived task's actuals record Haiku as the implementing model (they record gpt-6.1-sol, gpt-6-astra, claude-opus-5-5 and claude-fable-5-1). The same model also distilled the entries and wrote their queries (the project-map entries' `generated.by: distill/haiku`) |
| 20 | BM25 only; source in the top five for 14 of 40; gain bounded by retrieval | **confirmed figures; the inference refuted in part** | Recomputed from `search.json`: 14 of 40 hits (6 correct, 5 partly, 3 unsupported), 26 misses (4 correct, 9 partly, 11 unsupported, 2 wrong). But the report's "three times in four" is 26 of 40, 65 percent; 8 of the 14 hits were still not correct; one wrong answer (Q26) comes from conflicting history, a content problem; and with hybrid search the combined study found the source less often (9 of 40) yet answered more correctly (15 of 40) (design-map-combined-retrieval.md). Rank of one labelled source does not bound the gain |
| 21 | Questions in the map's idiom | **confirmed** | A pre-registered limitation. The queries were written in the same distill reply as their entry (`ops/design_map_eval_queries.mjs`), and the study used each entry's *development* query (`eval_queries[0]`, `project-knowledge-value/run.mjs`), not the one held back for evaluation |
| 22 | Orbit only; keep rule missed (18 against 25, wrong +5) | **confirmed, with a correction** | Wrong answers rose exactly 5 points, which "not more than 5" allows, so the rule failed on the correct-answer gain alone (17.5 points, printed 18). The interval is an unpaired normal one (`run.mjs`, report); paired, 9 questions were correct only with search and 2 only closed-book, exact McNemar p = 0.065, so "the gain is real" depends on the method. All sources are Orbit's |

### Retrieval measurements (design-map-dev.md and the 2026-10-24 reports)

| # | Issue | Verdict | Source and reason |
|---|---|---|---|
| 23 | Single-target labels | **confirmed, with a correction** | Each of the 300 dev questions has one `target` (`design-map-dev/queries.json`), and no pooled labels were ever added (design-map-dev.md, "Growth-tolerant evaluation"). Two sets differ: the held-out forty carry multi-relevance lists (`design-map-retrieval/labels.json`), and the combined report's project half credits any entry from the source segment (`design-map-combined/measure.mjs`) |
| 24 | Dev questions derived from entries | **confirmed, with a correction** | Codex wrote each from its target entry's fields (design-map-dev.md, opening); 67 percent share a term with the target's title or directive, and production hybrid with reranking finds the target in the top ten for 152 of those 202 against 37 of the other 98 (computed from `results-bm25.json` and `rerank-ms-marco-MiniLM-L-6-v2.json`). No report uses a logged agent query. The held-out forty are paraphrases of concerns from Orbit's records, not of entries |
| 25 | Candidates measured one at a time; combination unmeasured | **refuted** (superseded from 2026-10-25) | RS-MVNG4HEFDNUH measured the baseline, each landed candidate and their combination (design-map-combined-retrieval.md) and adopted none. Its limits are recorded under Further issues |

### Across tests

| # | Issue | Verdict | Source and reason |
|---|---|---|---|
| 26 | No test used production hybrid retrieval with reranking as the agent's lookup | **confirmed, with a correction** | Production lookup is MCP hybrid search with MiniLM reranking of the top 50, five rows (docs/DESIGN-MAP.md, "Local MCP server"; `ops/design_map_mcp.mjs`); the pointer advertises `--hybrid --rerank`. The pilot read a fixture, the critic eval a profile, the RFC pilot nothing, the project pilot BM25 rows pasted into the prompt. After this task was minted, the combined study pasted hybrid-plus-rerank top fives into isolated answer turns: production ranking, but not an agent's own lookup |
| 27 | No test required consultation; optional consultation almost never happens | **confirmed, with a correction** | The audit's figures are in design-map-consultation.md "Usage evidence" (0 of about 25 dispatches consulted; about 36 of 48 pointer-carrying sessions never queried). Correction: the project pilot and the combined study put retrieved rows into every search-arm prompt, so their exposure was forced, and 36 of 40 search answers mention the entries; those results are not confounded by non-use, but they measure injection, not an agent's consultation |
| 28 | No query log, so use unknown | **confirmed** | `designMap.log` was unset and CLI search unlogged until CH-MVNHYCNPWPAX (design-map-consultation.md, measurement 4), and no test kept a read log (issue 10). The log has been on since 2026-10-26: 155 successful queries from 60 sessions by 2026-10-28 (observed in the local log), none of them part of a test |
| 29 | No delivery outcomes in any repository | **confirmed** | The only delivery protocol (design-map-measurement.md) was never enrolled; the pilot set its questions against the delivery baseline by argument only ("Against the baseline") |
| 30 | Different map builds; results do not compose | **confirmed, with a correction** | The pilot read a 12-entry fixture; the critic eval and the retrieval reports the original build `c34191b6…`; the RFC pilot the assembled `23718074…`; the project pilot the project map `2d06589e…`; the served map is now `92c315dd…`. Correction: the five retrieval reports on `c34191b6…` reproduce one baseline and compose with each other (the combined study's baseline dev hit@10 is 0.6300), but not with the served maps, where the same pipeline's dev hit@10 is 0.6267 on the 13,059-entry map and 0.5933 on both 17,000-entry maps (design-map-dev.md, "Growth-tolerant evaluation") |

## Further issues found

Beyond the list, each protocol, its result files and the code that ran it were read for the seven areas below.
Each area says what was checked and the result, test by test, including where nothing was found.

### Answer-key or label leakage

- **Pilot: leak found.** The bug records were removed from the critics' checkout, but the pilot's own task file
  stayed: `11795d64:backlog/nf-mv66kdy2qyds.md` line 226 states one flawed note's flaw outright ("the brief itself
  writes the absolute path; … BF-MV66QPSC224T"), and a test name in `11795d64:tests/program.test.mjs` (line 1483)
  is another note's flaw. The one matched finding (Codex default, the landing step) cites the post-fix
  docs/OPS-MENU.md (`design-map-pilot/critic-codex.md`), so the checkout supplied it. The eval denied no reads, so a
  critic could also have read the set folder with its sidecars (inferred; the folder's place is private).
- **Critic eval: two possible leaks, neither settled.** The set sat in the study's `private/` folder, denied to both
  critics (`b219b2f:ops/design_map_study.mjs`), but the deny was tested only as command-line words
  (`tests/design-map-study.test.mjs`), and the live proof the protocol required ("Prove the configured reviewer
  cannot read that directory") was never recorded. The checkout held committed samples of map entries
  (`design-map-faithfulness/` and `paired-original-sample.json`), at least two of them likely held out by the seeded
  ranking (inferred). The labelled filenames (issue 6) did reach the prompt. **cannot-verify** without the private
  source manifest: it would show whether any eval entry's directive was readable in the checkout.
- **RFC pilot: no issue found.** The prompt is built from the question field alone (`design-map-rfc-value/pilot.mjs`);
  none of the ten prompts contains an uppercase keyword, entry code or expected phrase. The only giveaways are the
  clauses' own polarity cues (issue 17).
- **Project-knowledge pilot: no key leak; the blinding leaked.** No retrieved list contains its own question's entry
  (guarded in `run.mjs`, rechecked for all 40); siblings from the same source are pre-registered as how the served
  map works. But the judge was blind by label only: the search prompt tells the model to say when the entries do not
  cover the question, so 36 of 40 search answers mention the entries and 39 of 40 closed-book answers say they do not
  know, which tells the judge the condition.
- **Retrieval: no direct leak; an indirect one likely.** `eval_queries` is in none of the BM25 fields
  (`ops/design_map.mjs`), the embedding text (`ops/design_map_embeddings.mjs`) or the reranker input
  (`ops/design_map_rerank.mjs`), and the code says so (`ops/design_map_eval_queries.mjs`). But the dev questions'
  writer read the whole entry, while the wording audit measured overlap only with title and directive; the long-field
  lexical arm, which indexes the other fields the writer read, took 33 of its 48 net new fused hits from the 98
  questions with no title or directive overlap (computed from `design-map-dev/results-lexical.json`). Part of that
  gain is likely the writer's vocabulary, not a better index (inferred).

### Selection and authoring bias

- **Pilot.** One judge (Codex) ruled on all 34 bug-to-task pairs. The report says each rejection's reason is in
  `design-map-pilot/eval-manifest.json`; the committed manifest has no reason or causal field, so that claim is
  **refuted** for the committed file (the flaws log is private). "Sound" means only that no bug names the task.
- **Critic eval.** The authoring session itself rejected 12 of 32 candidates, 8 for "no Orbit counterpart", although
  the protocol asked for a generic prospective scenario; this narrowing is not listed as a deviation. The rejection
  ledger and its timing are private: **cannot-verify**.
- **RFC pilot.** Eligibility (one uppercase phrase, the directive verbatim in its source) keeps the shortest, most
  quotable clauses, 875 of 2,077 RFC entries; the excluded ones are not in the manifest. The seeded draw itself is
  reproducible (`tests/design-map-rfc-value.test.mjs`).
- **Project-knowledge pilot.** Eight per kind is stratified, not proportional; the pilot ten hold no `finding`; some
  findings ask for run-specific numbers that only the exact held-out entry holds (Q25, Q36).
- **Retrieval.** Target selection: no issue found (seeded, no replacement by difficulty, changed and missing targets
  kept in the denominator). **Tuning on the evaluation set: issue found.** About fifty configurations (models,
  rerankers, the four 2026-10-24 reports' arms, then the combined arms) were chosen on the same 300 dev questions, and
  the combined study confirmed them there and on the project pilot's 40, with no fresh set; the "once-only" held-out
  forty were run three times (design-map-retrieval.md; design-map-fusion.md). Every gain on those sets is in-sample.

### Judge and matcher validity

- **Matcher (pilot and critic eval).** Whole words, case-folded, every word in one finding, no stemming
  (`ops/socrates_eval.mjs`). The words were chosen by Codex (pilot) and by the authoring Claude session (critic eval)
  and are private. A finding in other words scores zero; a long finding that happens to contain them scores one.
- **Critic eval judge.** It saw each note's check and its sound status, not the planted sentence, so "supported" may
  credit any breach of the check, not the planted one (inferred). Map-arm findings may carry entry codes, which could
  unblind it (inferred). It labelled 11 and 13 findings on *sound* notes "supported", so the label's meaning is
  unclear. Its scripts were ad hoc (`backlog/archive/en-mv8s57mzkw1v.md`).
- **Pilot.** The provisional substance reading is the entries' own author's; the operator's judgments were never
  recorded (`design-map-pilot/figures.json` has 20 null `judgment` fields).
- **RFC pilot: no issue found.** Exact match after trimming; strictness could only lower scores, and all ten matched.
- **Project-knowledge pilot.** One Sonnet judge, no agreement check. Hedged guesses earned "correct" (Q05, Q06, Q18
  closed-book, each after "I don't know"); true content from a sibling was marked unsupported (Q36 search, while a
  vaguer closed-book answer scored partly). Q08's "wrong" may follow an outdated key (inferred).

### Exposure versus actual use

- **Pilot.** Claude got the profile in its system prompt, Codex inline; no MCP; no read log. The run-time profile
  copies sat under `.orbit/socrates`, possibly readable by the default arm (inferred).
- **Critic eval.** The protocol required archiving prompts and CLI versions; the eval kept neither, and no prompt
  audit runs on the eval path (it exists only at unit launch). Issue 10 covers the rest.
- **RFC pilot.** Prompts, hashes, thread IDs and full event streams are archived, with no tool events. About 19,400
  input tokens per call against a prompt of about 120 means the Codex harness context is unarchived (inferred).
- **Project-knowledge pilot.** Answer rows store no prompt, prompt hash, timestamp or session; the answers ran in
  `$TMPDIR` (`run.mjs`), not the registered empty directory (one answer remarks that "this directory isn't a git
  repository"); four answers exceed the 80-word cap. None is reported as a deviation.
- **Every test.** None proved, per item, that the treatment content was read and used: exposure was a prompt or a
  folder, never a logged read. This is the core of issue 27, and it holds for the retrieval reports too, which
  measure ranking only.

### Model and setting comparability

- **Pilot.** Provider and model are confounded (Claude on sonnet, Codex on an unrecorded default); the run-time
  profile hashes recompute to the shipped method plus only a model key, so the arms otherwise match. Default ran
  first on both.
- **Critic eval.** One unpinned model, the same effort, in both arms. The default method asks for under 600 words of
  Markdown; the map method carries 40 items. The finding counts (139 against 116 on flawed notes, 53 against 50 on
  sound) plausibly track that format, which biases gate 4's sound-note half against the map arm (inferred).
- **RFC pilot: no issue found** (one arm, one model, effort and CLI, serially).
- **Project-knowledge pilot.** Same models in both conditions, four in parallel, but not interleaved: the
  closed-book pilot ran first.
- **Across tests.** Five different answering or reviewing set-ups (sonnet, an unpinned Codex default, gpt-6.1-sol
  at low effort, Haiku, and no model for retrieval), none of them the implementing agents' usual model and effort.

### Corpus and map-hash drift between tests

- **Pilot: no issue found.** Freeze at 00:33:13Z, run at 00:33:30Z, profile hashes unchanged before and after.
- **Critic eval.** The registered section is unchanged between its first landing and the results commit; the
  training hash matches `design-map-measurement-inputs.json`. The code never rechecks the set before and after each
  arm as registered, and the map profile and set hashes are private: **cannot-verify**.
- **RFC pilot: no issue found within the study** (before, after and manifest hashes equal). The live map has since
  been repaired to `92c315dd…` (design-map-rfc-procedure-repair.md), so its map is no longer the served one.
- **Project-knowledge pilot.** Hashes are checked at selection and training only; the answer step does not re-hash
  the training copy. The combined study later asserted the same training hash and reproduced 14 of 40, which
  corroborates it.
- **Across tests.** Issue 30's builds, plus the brief-retrieval study on `92c315dd…`. The book map grew from 10,991
  to 17,072 entries between the first and the last test, and the original build that most results describe is no
  longer served.

### Statistical power against each rule's effect size

*Computed* by `power.mjs` unless cited.

- **Pilot.** DM-2 needed a 3–0 sweep of three flawed notes; with a 10 percent default find rate, a perfect profile
  passes 73 percent of the time and an 80 percent one 37 percent (the audit's binomial arithmetic); four flaws cannot
  estimate recall.
- **Critic eval.** With independent arms, the +3 rule passes 21 percent of the time with no effect at a 55 percent
  find rate, 57 percent for a 15-point gain and 81 percent for a 25-point gain. At the observed 90 percent, no effect
  passes 9 percent and a perfect map arm only 32 percent; at 18 of 20 in this run it could not pass at all.
- **RFC pilot.** At a true 90 percent closed-book, the gate proceeds about 7 percent of the time: the gate worked as
  meant, and a 10/10 stop says the questions were too easy, not that the content is worthless.
- **Project-knowledge pilot.** The keep rule passes 21 percent of the time at the observed true gain (search 25
  percent), 56 percent at 33 percent and 82 percent at 40: a true effect near +32 points was needed for 80 percent
  power. The two-wrong ceiling alone fails about a third of the time if the true wrong rate is 5 percent.
- **Retrieval.** Several decisions sat on small margins (E5 by 0.0068 MRR within a 0.01 margin; richer embedding
  text missing its gate by one query; the five-field input 0.0177 against 0.02). Paired on the combined study's dev
  hit@10: combined 27 gained against 8 lost (exact McNemar p ≈ 0.002), five-field 11 against 2 (p ≈ 0.02), long-0.75
  11 against 7 (p ≈ 0.48), weighted 8 against 6 (p ≈ 0.79). The combined arm's rejecting project loss was 1 gained
  against 2 lost (p = 1.0). No report ran a paired test.
- **The registered consultation A/B** (RS-MVNHYCNU96A6, not yet run). At a 17.5 percent defect base and 30 units
  per arm, its defect gate says "keep" 26 percent of the time with no effect and 53 percent with a real one-third
  cut; the smallest difference 30 per arm detects at 80 percent power is 27.5 points, against a base of 17.5.

### Private artifacts that would settle the cannot-verify items

None is needed to finish this audit, so the task is not routed for them. If the operator supplies them, they would
settle: the critic eval's study folder (`source-manifest.json`: which entry each note came from, the flaw sentences,
the rejection ledger and its timing, the freeze framing; the profile and set hashes before and after each arm), the
pilot's flaws log and match words (why each of 31 pairs was judged incidental), and the fourth intake's spot-check
queries and results (not committed). The critic eval kept no prompts or event streams, so nothing private can show
what its critics read.

## What the evidence supports

Supported, within each test's own limits:

- A plain frontier critic already finds most easy, one-sentence planted flaws in design notes; on such flaws a
  rendered map profile added no net catches and more findings (critic eval, provisional and non-conforming).
- Requirement-strength cloze on the best-known RFCs is at ceiling for a strong model even at low effort (RFC pilot).
- A bug record that names a task is usually incidental, not evidence that the task's note was wrong (pilot, 31 of 34
  pairs), so later-bug citations are a noisy proxy for design flaws.
- On Orbit's own history, a closed-book model knows little (3 of 40 correct), and retrieved entries are used
  when they reach the prompt (project pilot; combined study: 15 to 17 of 40 correct with hybrid retrieval).
- Agents almost never consult the map when consultation is optional and unchecked (the 2026-10-25 audit).
- Offline, the combined retrieval candidate ranks dev targets better than production (27 gained against 8 lost,
  paired), on in-sample questions written from the entries.

Not supported by any of them:

- "The map adds noise": no test put map content in an implementer's brief or measured delivery; the only "noise" is
  a reviewer's finding counts on easy flaws, which track output format.
- "The map adds nothing": no test had headroom on its registered gate *and* production retrieval *and* proven use;
  the one test with headroom found a gain (+17.5 points, interval method-dependent) under lexical retrieval.
- Anything about the fourth intake's books, about an adopting product repository, about required consultation, or
  about delivery outcomes: none was tested.

## Decisions resting on it

Each decision that cites these tests, found by searching the backlog (open and archived), the docs, the project map
and the pull requests that cite them. **Stands**: the evidence supports it as worded. **Narrower reason**: the decision
can stay, but not for the reason it gives. **Revisit**: the evidence it cites cannot carry it.

| Decision | Where | Cites | Verdict |
|---|---|---|---|
| Drop the directive snippet from ordinary briefs; keep the pointer | EN-MV8S57WOV4AV (PR #667), from PR #345 | the critic eval: "injected directives were measured as noise" | **Stands for a narrower reason.** The eval gave a *reviewer* a rendered profile; no brief snippet reached an implementer, because the delivery arm never ran. What holds: the snippet has no measured benefit, it costs prompt bytes in every brief, and the change is cheap to undo. "Measured as noise" should not be repeated as its reason |
| Close the exemplary-repository and API-documentation intakes as won't fix ("generic knowledge") | NF-MV7VMKXUY4JF, NF-MV7VML26VBAF (PR #345) | the critic eval: generic design knowledge adds no catches | **Stands for a narrower reason.** Neither content was ever tested; the eval tested book entries on easy planted flaws. The closures hold as a cost choice (no measured benefit yet for any generic intake), not as a measured null. Reopen only if the re-test's design half passes stage 2 |
| "Inconclusive: no adoption claim" | RS-MV7VMKP250RA, design-map-measurement.md "Decision" | its own run | **Stands.** It is worded as narrowly as the evidence allows. The operator's adjudication, which the task waits for, cannot turn a non-conforming run into the registered decisive eval, and at the machine adjudication's 18/20 control the rule could not pass; the task can close as inconclusive. A revived critic arm needs the changes listed under "Not in the re-test" |
| "No headroom: this test cannot show a gain" | RS-MV8S57I9WI22, design-map-rfc-value.md | its own pilot | **Stands**, for its ten cloze questions at low effort only. The reading built on it in design-map-consultation.md ("the second sign that generic map content adds little over what a frontier model already knows") is **revisit**: a stop at a ceiling measures the questions, not the content's value in a design |
| Keep rule not met; consumers not re-pointed to the project map | RS-MV8S9JQ05ZLW, project-knowledge-value.md | its own run | **Stands for a narrower reason.** The rule passes only 56 percent of the time for a true 25-point gain (*computed*), and retrieval missed the source in 26 of 40 questions. "Not shown at this size, with lexical retrieval" is what holds, not "not worth pointing at" |
| No candidate adopted; production retrieval defaults retained | RS-MVNG4HEFDNUH, design-map-combined-retrieval.md | its own run | **Revisit.** The combined arm passed the design dev gate and failed only the project hit@10 and MRR non-regression rules, on one question gained against two lost, while correct answers rose from 15 to 17 of 40 within the wrong-answer ceiling; every arm was chosen on the same development sets. A fresh frozen set decides it (follow-on below). **Decided: stands** ([design-map-retrieval-fresh.md](design-map-retrieval-fresh.md)): on 93 logged agent queries with pooled blind judgments, the combined arm's nDCG@5 and hit@5 are lower (McNemar p = 0.754) and it falls on the project map's rows |
| Required consultation leads with the project map: "the only content with a measured gain" | RS-MVNESDUJSCFY (design-map-consultation.md), EN-MVNHYCNSJOKR | the project-knowledge pilot | **Stands**, as a statement about Orbit's own history. It does not show that the design half adds nothing; the re-test measures each half apart |
| Injection rejected: "the one measurement of injected directives found noise" | design-map-consultation.md "Recommendation" | the critic eval | **Stands for a narrower reason**: instructed retrieval is cheaper to test first, and injection has no measured benefit. The eval measured a reviewer's profile, not directives injected into an implementer's brief |
| The consultation A/B's keep rule (keep required if B's defect share is at most two thirds of A's, A at least three events) | RS-MVNHYCNU96A6, design-map-consultation.md "Measurement" | registered for the next program | **Revisit.** With no effect at all, its defect gate says "keep" 26 percent of the time at 30 units per arm and 28 percent at 25; with a real one-third cut, 53 and 52 percent (*computed*). Its seed 20261025 is not what `study assign` uses: assignment orders pairs by the source map's split seed (`ops/design_map_study.mjs`, `freezeAssignment`). The re-test's rule replaces it; the change is recorded in that task |
| "Generic directives in every prompt added noise" | docs/DESIGN-MAP.md "Deployment layers"; docs/research/project-knowledge-map.md "Why"; design-map-rag-lessons.md 5.2; agent-coding-lessons.md (facts held fixed) | the critic eval | **Revisit the wording.** The eval measured one reviewer given one rendered profile on 20 easy flaws, adjudicated provisionally; it put nothing in "every prompt". The project map has distilled the same reading as a decision (`PHC4CDF273DB7059A60468-S1-BRIEFS_CARRY_POINTER_ONLY`, from PR #345), so it now propagates through consultation. Follow-on below |
| None of DM-1 to DM-5 warranted | NF-MV66KDY2QYDS, design-map-pilot.md | its own run | **Stands for a narrower reason.** DM-2 cannot be judged on four flaws; DM-5 fails on its cost side (3 note-level flaws among 56 bugs), which holds independently of the critic results |

## Re-test design

**Registered on 2026-10-28, before any run; proposed until its follow-on tasks run it.** Registration takes effect
at this report's first landed commit. Do not change a rule below after seeing an outcome: an amendment before the
first model answer goes in a dated section here, and an amendment after exposure starts a new study.

### Hypothesis

The operator's hypothesis, tested and not assumed: with consultation a required step (the routed procedure of
EN-MVNHYCNSJOKR), better lookup (production hybrid retrieval with reranking, CLI rows that carry `applies_when`,
routing by kind) and the query log on (CH-MVNHYCNPWPAX), the map helps implementing agents in real product work, in
an adopting product repository that the operator names, not in Orbit itself. The null: on that work the map's
content, so retrieved, does not answer what the agents' model gets wrong, is not found or not applied when consulted,
or does not change delivery. The two halves are tested and reported apart: the **project map** (the product
repository's own history, as its `.orbit/config.json` names it) and the **design map** (the shared book map).

The test is a chain of three links, and each link's failure is a distinct, stated null, so that a null names what
broke: the model already knows it (stage 1), retrieval and content cannot supply what it lacks (stage 2), or agents
do not find, apply or benefit from it in real work (stage 3).

### Decision rule (written first)

Applied per half (project map, design map), in order; a half stops at its first null.

1. **Stage 1, headroom.** If the closed-book pilot answers **7 or more of 10** correctly, stop that half:
   **null, no headroom**: the model already knows this content, and no later stage can show a gain from it.
2. **Stage 2, paired questions.** Retrieval passes when, over the 30 reserved questions, it gives **at least six more
   correct answers** than closed-book (20 points, net of losses) **and no more than two more wrong answers**. Otherwise
   **null, content or retrieval**: the report says which, from the per-question retrieval record (whether the
   question's source was in the rows the procedure read).
3. **Stage 3, real-world arm**, run only for halves that passed stage 2 (if neither passed, stage 3 does not run and
   the hypothesis fails at stage 2). Use is judged per half; harm, cost and benefit are judged on the step as B
   received it, since a unit's defects cannot be split between halves. With complete records for at least 25 merged
   units per arm:
   - **Use.** A unit *applied* a half when its PR-body record names an entry from that half as `applied` and a blinded
     judge confirms the diff reflects that entry's directive at the named place. If fewer than **one in five** B units
     applied the half: **null, not applicable to product work**; remove that half from the required step, whatever
     the verdicts below.
   - **Harm.** If B's defect share is higher than A's with the one-sided 90 percent interval of B minus A above zero,
     or B's median tokens per unit exceed **1.15 ×** A's with no defect gain: **remove** the step.
   - **Benefit.** If B's defect share is lower with the one-sided 90 percent interval of A minus B above zero, and
     B's median tokens per unit are at most 1.15 × A's: **keep the step required** for the halves that were used.
   - **Otherwise** (used, no harm, no shown benefit): **keep it optional** for the used halves and make no effect claim.
     The report states the difference the cohort could have detected (below), so this null reads "no benefit of that
     size", not "no benefit".
   - Fewer than 25 merged units per arm with complete records, or a failed exposure check in more than one unit in
     five in either arm: **inconclusive**. Report everything; never extend the cohort, replace units or pool a second
     product to obtain a pass.

What the rule can see (*computed*): stage 2 passes 7 percent of the time with no effect (both arms at 40 percent
correct), 56 percent for a true 20-point gain and 83 percent for a 30-point gain. Stage 3's benefit rule keeps the
step 11 percent of the time with no effect; at 30 units per arm it detects a halving of a 35 percent defect share 62
percent of the time, a one-third cut 40 percent, and at a 17.5 percent base 40 and 27 percent. The delivery arm alone
therefore cannot establish a moderate benefit: the decision rests on headroom, content value, use and no harm, and a
delivery-benefit claim is made only when its interval excludes zero.

### Stage 0: preconditions, checked before any answer

Each is a command or a record, not an assumption; a missing one blocks the run and is reported.

- The operator names the adopting product repository, in the private manifest beside the study folder. Its details
  (name, paths, domain) stay in that repository and the private manifest, never in Orbit.
- That repository's `.orbit/config.json` names the shared design map (`designMap.dir`), its own project-history map,
  and a query log (`designMap.log`); `orbit design-map search --map project --hybrid --rerank <terms> --json` and the
  same with `--map design` each return rows with `applies_when`, from that repository's root.
- The routed consultation procedure renders there: `<backlog cli> list --json | node "$ORBIT_HOME/ops/task_brief.mjs"
  <id> --design-map "$PWD"`.
- The live design map's hash, split and held-out list are recorded; at registration the live map holds 17,072 entries
  (hash `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12`, seed 20261014, 1,707 held out). A change
  of hash between stages is drift: record it and re-verify the held-out list before the next stage.
- Retrieval is the production configuration at the run date, recorded with its model digests; the combined-retrieval
  measurement (RS-MVNG4HEFDNUH) retained the production defaults.

### Stage 1: headroom (closed-book pilot)

- **Design half: the fourth intake.** Eligible entries are the live map's held-out entries from the 2026
  agentic-engineering intake (docs/research/design-map-build-batch4.md: the agent, coding and testing books
  `AAPM`, `AAC`, `AAPT`, `AAPW`, `BVC`, `CR`, `MSEC`, `AAEG`, `STGA`, `AIST`; 208 held-out entries at registration),
  never the original build's held-out split, which earlier studies exposed. Rank by SHA-256 of
  `JSON.stringify(["design-map-retest-20261028", code])`; the first 10 are the pilot, the next 30 are reserved.
  Exclude, before any answer and with a recorded reason, entries that cannot apply to a product repository (for
  example corpus-format specifications).
- **Project half: the product's own history.** Eligible entries are the product project map's held-out decisions and
  incidents (the kinds where Orbit's pilot measured a gain), ranked the same way with the same seed string.
- **Questions.** For each entry, an author session that never answers writes one question **from the entry's cited
  source** (the book passage, or the task or pull request), phrased as an implementer working in the product
  repository would ask it before writing an approach: a situation and a choice, never the entry's own `eval_queries`,
  title or directive wording, and never a cloze. The answer key is the source's fact or rule, recorded with the
  source lines. Freeze questions, keys and hashes before any answer.
- **Answering.** The implementing agents' pinned model and effort as the product repository's program runs them, one
  fresh isolated session per question, tools and MCP off, no repository instructions, in an empty working directory.
- **Judge.** A pinned model from the other provider, blind to condition, with the project-knowledge pilot's rubric
  (correct, partly, wrong, unsupported) against the frozen key; the operator re-judges a seeded sample of 10 of every
  stage's judgments, and a disagreement on more than two of them makes the stage inconclusive.

### Stage 2: paired questions with production retrieval

For each half that passed stage 1: the 30 reserved questions, each answered closed-book and with retrieval, in
separate fresh sessions with the same model and settings, arm order alternating by question index. The retrieval arm
follows the routed consultation procedure as production renders it (project map first for decisions and incidents,
one query per routed design domain, at most two reads per domain and four in all, `none found` stops), through
production hybrid search with reranking over a snapshot that excludes the held-out entries, with the query log on.
Record every query, returned code, read and answer; record per question whether the source entry or a sibling from
its source segment was among the rows read. A run that retrieves a question's own held-out entry is refused as
leakage. The judge sees the question, key and answer only.

### Stage 3: the real-world arm in the adopting product repository

This extends the consultation A/B already registered in RS-MVNHYCNU96A6 (its outcomes and study tooling) to the
product repository, with the decision rule above in place of its ratio rule:

- **Cohort.** The first 60 eligible units of the product repository's programs after stage 2, enrolled through
  `orbit design-map study prepare --exposure consultation --project-dir <frozen product project map>` and `study
  assign`/`enrol`, pairs frozen before the first launch. Eligible: agent-owned delivery work of kinds bugfix,
  feature, refactor, hook and ops-view; excluded with a recorded reason before assignment: work on the map, the study
  or the measurement. A fixed calendar cap of 60 days from the first launch; units not merged by then count against
  completeness.
- **Arms.** A: no map in the prompt and map reads denied. B: the routed consultation step, the PR-body
  `## Design map` record and its checks, with any half that failed stage 1 or 2 removed from the step.
- **Exposure proof, per unit.** B: query-log rows under the unit's session, at least one project query and one per
  routed design domain. A: no query-log row and no read of a map root in the unit's agent log (shell commands
  included: a Claude unit's shell is sandboxed too since NF-MV8N8UDDCJGF, so such a read is also a sandbox failure to report). A unit that fails is a recorded
  deviation; analyse as assigned, and report per protocol beside it.
- **Outcomes, not citations.** Primary: a defect within 14 days of merge, meaning a revert of the merge, a later
  bugfix task naming the task, or a defect a blinded review confirms. The review is one session from the other
  provider on the merged diff and the task, with the PR body's `## Design map` section and every entry code removed
  so it cannot tell the arms apart; the operator confirms each reported defect blind to arm. Secondary: review
  findings per pull request, first-pass CI share, CI attempts, tokens and cost per unit, wall time. Use (above) is
  reported per half.
- **Separate halves.** Project-map and design-map use, applied codes and outcomes are reported apart; per-kind
  results are reported, not used to keep a half for one kind.

### What a null and a positive each mean

| Ends at | Reads as |
|---|---|
| Stage 1 stop | The model already knows this half's content; the map cannot help on it, whatever the retrieval |
| Stage 2 null | Headroom exists, but retrieval with this content does not supply it; the retrieval record says whether the source was found |
| Stage 3 not used | The content answers questions but rarely fits real product work |
| Stage 3 harm or cost | The step hurts or costs more than it returns: remove that half |
| Stage 3 used, no shown benefit | Optional, no effect claim; benefit below the detectable size is not excluded |
| Stage 3 benefit | Keep the step required for that half, for this repository, model and map hash only |

### Not in the re-test

No critic arm. If one is revived (RS-MV7VMKP250RA), it needs flaws a plain critic misses (subtle, project-specific or
a known model blind spot, checked by a closed-book critic pilot first), opaque filenames, a pinned model, the
registered freeze hash and the operator's adjudication. No injection arm: instructed retrieval is tested first, as
the consultation plan decided. Orbit's own A/B (RS-MVNHYCNU96A6) can run beside this on Orbit's programs under the
same rule; the two never share a program.

## Follow-on tasks

Minted as TODO in `backlog/`, each naming RS-MVNGQRVXFXTJ:

| Task | Scope |
|---|---|
| RS-MVROX0IJ1PPB | Run the re-test's stages 0 to 2 (preconditions, headroom pilot, paired questions) per half, on the fourth intake and the adopting product repository's history, under the rule above |
| RS-MVROX0P4GQBJ | Re-decide the combined retrieval candidate on a fresh frozen set of logged agent queries, with pooled judgments and a paired test, scored at five rows |
| DO-MVROX0LWXJYT | Correct the docs that state the critic eval as "generic directives in every prompt add noise" (docs/DESIGN-MAP.md and four research notes) |

Changed in the existing open tasks rather than duplicated:

- **RS-MVNHYCNU96A6** (the consultation A/B) is extended to the adopting product repository as the re-test's stage 3,
  runs only for a half that passes stage 2 (it now depends on RS-MVROX0IJ1PPB), and is decided by the rule above in
  place of its ratio rule; its body records why, and that `study assign` orders pairs by the source map's split
  seed, not the 20261025 its criterion names.
- **RS-MV7VMKP250RA** (the critic eval) gets a dated note: its run cannot become the registered decisive eval
  whatever the adjudication says, so it can close as inconclusive; a revived critic arm needs the changes under "Not
  in the re-test".

Not changed: RS-MVNG4HEFDNUH and RS-MVNHYCNWB8M8 are done and archived, so the retrieval follow-on is a new task
rather than a reopening. NF-MV8N8UDDCJGF (sandboxing a Claude study unit's shell reads) stays deferred: stage 3
audits shell reads from each unit's agent log instead, and a unit that read a map root is a recorded deviation.
