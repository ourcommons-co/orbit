# Prospective design-map measurement

Task RS-MV7VMKP250RA. Protocol drafted on 2026-10-14 and inputs verified on 2026-10-15, before enrolling
a new program or running an eval. Registration takes effect at this report's first landed commit.
This is a **pre-registration, not a completed measurement**. The [pilot](design-map-pilot.md) supplies the
independence rules and stop condition; the [delivery baseline](delivery-baseline.md) supplies the delivery
measures. The build makes no effectiveness claim. AC1 and AC2 remain open until the results and provenance
below are complete; matching headings or the word `hash` cannot establish that the study ran.

## Pre-registered

### Freeze and readiness

The inspected tooling commit is `f6c4b611bc064324899387db797ed1ef01099ea0`. Preserve this protocol's first
landed commit and UTC timestamp, then record any amendment in a separate dated section before exposure.
Do not overwrite a rule after seeing an outcome. An amendment after exposure starts a new study.

Before the next program launches, complete these gates:

1. Use the original book-map build, not the expanded map now configured for ordinary work. Verify its
   full SHA-256 against `map.json.hash` and `split_hash`, using
   `readMap` and `mapHash` from `ops/design_map.mjs` without rewriting the source. Require 10,991 entries,
   exactly 1,099 distinct existing codes in `held_out`, seed **20261014**, and `held_out_pct` 10. The
   verified full hash is `c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c`.
   Reproduce seeded membership as well as the counts. A missing map or mismatch blocks enrolment;
   do not regenerate the split to make it pass. The provenance record below pins the sorted-code digest.
2. Prepare an independent, immutable training snapshot containing only the other 9,892 entry files, at
   their original relative paths. Regenerate its indexes from those files; do not copy full-map indexes,
   trade-off tables, raw distillations, source books or other derived content. Record a training hash and
   verify that its code set is exactly the full set minus `held_out`. Keep the full map and held-out
   entries out of every execution and reviewer context. Render the treatment profile from this snapshot.
3. Verify the exposure controls described below through the actual program-unit launch path. This is
   **proposed study setup**, not a shipped per-unit switch. NF-MV8141ZZ99FM tracks this prerequisite.
   A pointer on the program planner or an Ops-dispatched task does not prove exposure in a batch unit.
4. Select the first newly planned program after this registration with at least 40 eligible units and
   sufficient grant/headroom. Record its program ID, plan hash, unit roster, assignments and executable
   tooling commit in a dated addendum **before its first launch**. Do not restart the stopped
   `2026-10-13-1` or treat its previous units as prospective observations. Do not launch a substitute
   program merely to obtain a result. No grant, budget or operator STOP is extended for this study.
5. Freeze the independently authored eval set and manifests before either critic sees any note. Store
   them in an experiment directory outside every repository, profile and corpus. Prove the configured
   reviewer cannot read that directory, the full map or the held-out snapshot. Repository separation
   alone is not access isolation. Do not proceed if the sandbox/read scope cannot enforce the separation.

The current renderer **does not exclude `held_out`**. `render profile` uses its entire source directory as
`corpusDir`, even when `--domain` or `--max` bounds the questions; the profile hash does not hash that
external corpus. Search and brief snippets likewise read the supplied entry set. Therefore the training
snapshot is required, not just a promise that the critic will ignore the held-out codes. Entry separation
does not establish concept separation: the train split can teach related concepts. This study measures
transfer to withheld entries' checks, not knowledge absent from the model's pretraining.

### Delivery arms and assignment

**Control A:** ordinary briefs with no design-map pointer or snippet, no map read access, and the shipped
default Socrates profile at review. **Treatment B:** the same workflow plus the training-map pointer and
a nonempty domain-selected snippet in the unit's brief, and the rendered training-map Socrates profile
at review. The joint intervention is what is measured; a result cannot attribute benefit separately to
the snippet, pointer or profile. Both arms get one review at the same stage, before implementation.

Use the same execution provider/model, review provider/model, acceptance gates and budgets in both arms.
Use fresh sessions, with no cross-arm resume or shared conversational memory. Keep the program planner's
brief free of the map in both arms. Record exposure on every recovery; preserve the original assignment.
Archive the actual prompt bytes, selected domains/codes, profile hash, corpus hash, provider/model/version
and review result for every unit. Audit that A contains no map block and B contains both pointer and
directive text within the existing 1,200-code-point budget. Missing or leaked exposure is a protocol
deviation, never silently reclassified as the other arm.

Freeze the first 40 eligible units in plan order; one unit may contain several tasks but counts once.
Eligibility: agent-owned delivery work with a predeclared applicable canonical map domain and no changes
to the study, map, exposure controls or evaluator. Record exclusions and domains before assignment;
do not infer domains from observed outcomes. The ordinary type defaults cover AR, DB, BF and CH only;
NF/EN/RS and other units need a domain selected from their scope to ensure treatment includes a snippet.

Pair these 40 units by sorting on kind key, total points at mint, then plan/unit ID, and taking adjacent
pairs. The kind key is `JSON.stringify` of the byte-sorted list of constituent task kinds, retaining
duplicates and using `unknown` for a missing kind; compare keys by byte order and points numerically.
Record this key and the points alongside each assignment. Within each pair, order members by SHA-256
of UTF-8 `JSON.stringify([20261014, programId, unitId])`,
breaking a hash tie by unit ID. Assign the first to B and the second to A. Freeze all 20 pairs before
launch, including the inputs to the sort. Execute the existing dependency order; assignment changes no
dependency. Record dependencies across arms and shared-code exposure as interference, a limit of using
one evolving repository. Do not claim an independent-unit causal estimate.

### Delivery measures and observation window

Collect the baseline's row shape from `.orbit/chain/<run>/log.jsonl`, `.orbit/programs/<id>/log.jsonl`,
backlog actuals, PR metadata and CI run records. Record program, run, unit, task IDs, assignment, kind,
points, model, PR, merge commit, launch/end times, exposure hashes and source references. Unknown values
are `null` with a reason, never zero. Keep all 40 assigned units in the flow table, including stopped,
unmerged and missing-data units. Publish accepted/assigned separately for each arm.

| Measure | Numerator and denominator |
| --- | --- |
| First-pass share by attempts (primary CI guard) | Accepted units with exactly one non-cancelled `pull_request` run / accepted units with complete GitHub CI records |
| First-pass share by program metric (secondary) | Accepted logged units with no `test-failure` episode and `ci_attempts` 1 on `unit-end` / accepted logged units with complete evidence, matching the baseline's collection definition |
| CI attempts per PR | Non-cancelled `pull_request` runs on each unit branch; mean over accepted units with complete CI records; also list same-commit rerun attempts separately |
| Later bug-citation share (primary delivery outcome) | Accepted units named by at least one later bug task / accepted units with complete follow-up; a unit counts once even if several of its tasks or bugs cite it |
| Causal note-flaw share (secondary) | The same denominator, restricted to citations whose bug demonstrates a flaw in the pre-implementation note, using the pilot's causal/incidental judgment |

The program runtime's own `first_pass_share` is reported separately: `chain/program-model.mjs` uses no
test-failure episode plus a successful `unit-accepted` CI record. Do not silently substitute that metric
for either baseline definition. Preserve both logged CI attempts and GitHub counts when they disagree.

Each accepted unit gets exactly **14 days after its merge timestamp** for bug follow-up. Include bugfix
records created on or after close and within that window whose body names any of the unit's task IDs,
from both open and archived backlog records. Where only a creation date is available, include dates from
the merge's UTC date through its date plus 14 days and mark the date-only boundary uncertainty. One
judge, blinded to the arm, records causal, incidental or unresolved plus a reason from the bug and mint
note; unresolved pairs stay in raw citation counts but not confirmed causal counts. Do not reinterpret
the baseline's 7/40 raw citations as seven established note flaws.

### Prospective held-out eval

Use **30 fresh notes: 20 flawed and 10 sound**, one planted flaw per flawed note. This exceeds the pilot's
minimum of ten flawed notes and keeps one third sound. Rank held-out codes by SHA-256 of UTF-8
`JSON.stringify([20261014, "eval", code])`, tie by code; take the first 20 for which a realistic fresh
design note can violate the entry's check. Record every rejected candidate and its reason before any
critic run; never select by a critic's success. Use varied domains when the fixed order supplies them,
and report actual coverage rather than promising representativeness.

A fresh Claude authoring session, separate from the Codex critics, writes each note and sidecar using
only its held-out entry, a generic prospective scenario and the five-kind sidecar schema. It sees no
training profile, pilot answers or critic output. As in the pilot, each flaw is a one-sentence violation,
one of `false premise`, `unsupported claim`, `missed alternative`, `wrong consequence`, `existing duplicate`,
and one to three whole matching words a reviewer naming the violation would use. Store the explanatory
sentence and source check in the private source manifest; the eval sidecar carries its ID, kind and
`match.words`. Notes must describe unbuilt work against the frozen context. The ten sound notes are
independently written, similarly sized proposals across the same domains with sidecars `[]`; do not
include repaired twins that teach an adjacent flawed note's answer. No reused critic session between notes.

Before freezing, inspect the notes for actual check violations, sound controls and answer leakage, with
no critic output available. Fix or replace invalid notes then, and log the reason; never edit after
freeze. Assign opaque filenames `n01.md` through `n30.md` via the same seeded hash ordering over stable
authoring IDs; the filenames and prompts disclose neither source code nor flaw/control label.

Private artifacts, all under the external experiment directory:

- `set/`: the 30 notes and 30 `.md.flaws.json` sidecars; `eval-manifest.json` maps each note filename to
  its full context commit, in the evaluator's existing flat-object format.
- `source-manifest.json`: source map/training hashes, split seed and codes, author provider/model/version,
  candidate/rejection ledger, note-to-entry/check/flaw mapping, sound-note rationales, context commit,
  protocol/tooling commits and UTC freeze time. This is separate from `eval-manifest.json`.
- `SHA256SUMS` and `freeze.json`: per-file hashes and a freeze hash over the 60 note/sidecar files plus
  `set/eval-manifest.json` and `source-manifest.json`. Sort their experiment-relative paths by byte order;
  for each file feed UTF-8 path bytes and file bytes into SHA-256 as
  `pathByteLength:pathBytesfileByteLength:fileBytes`, matching the pilot's length-framing convention.
  Do not include `freeze.json`, `SHA256SUMS` or mutable results in their own aggregate. Recheck before and
  after each arm; any changed input invalidates the comparison.
- `profiles/`: fixed default and map runtime profiles, with matching explicit model metadata;
  `training/`: the filtered snapshot. Record profile hashes and the separate training hash before/after.
- `runs/`: complete eval JSON/reports, prompts, usage, actual CLI versions, timestamps and failure logs;
  `delivery/`: assignments, captured briefs, unit rows, bug judgments and frozen source records.

Run the shipped Socrates eval with Codex on both profiles, the same pinned model (`gpt-6.1-sol`), context
commit and note order. Use runtime copies of the default and rendered map profiles to pin that model;
neither profile sets a different provider. The invocation shape is:

```sh
node ops/socrates.mjs eval --set "$EVAL_SET" --profile default --profile map --reviewer codex --context "$EVAL_CONTEXT" --json
```

`EVAL_SET` and `EVAL_CONTEXT` are operator-supplied experiment paths, not literal defaults. Configure
`socrates.profilesDir` in the isolated context to the external runtime profiles. The shipped eval runs
profiles serially; report fixed order as a possible temporal effect. Allow at most one repeat of the
whole paired run for a transport/schema failure, retain the failed attempt, and never rerun to improve
a score. Check headroom before starting; stop on a grant, capacity or budget limit. Record reported
usage and elapsed time; Codex tokens are not a dollar price.

Report matcher recall (`found/20`), the number of notes with a supported finding, findings on the ten
sound notes, unmatched findings on flawed notes, usage and review minutes. A judge blind to profile
identity adjudicates all findings as supported, adjacent, unsupported or irrelevant, using the frozen
note and check. Adjacent does not count as supported. The matcher and human judgments stay separate;
do not edit matching words to fit an answer. The pilot's high sound-note finding counts are a warning
about this proxy: publish both the raw false-accusation count and the adjudicated unsupported count.
Until the operator records those judgments, the human result is provisional and cannot pass the rule.

### Sample size, stop and decision rule

One fixed cohort, no interim efficacy decisions: **40 assigned delivery units (20 per arm)** and one
**30-note paired eval (20 flawed, 10 sound)**. Assess after the final unit's 14-day follow-up. Do not
replace failed or unmerged units, extend follow-up selectively, add notes or pool a second program to
obtain a pass. If either arm has fewer than 20 accepted units with complete evidence, the study is
inconclusive; report attrition and all observed outcomes. A program STOP is obeyed immediately.

Keep the map in briefs on this evidence only if every gate passes:

1. Valid exposure, unchanged frozen inputs, complete provenance and completed blinded adjudication.
2. B's later bug-citation share is at most **7/60 (11.67%)**, a reduction of at least one third from the
   pilot's **7/40 (17.5%)**, and at most two thirds of A's share. A must have at least one cited unit;
   two zero-event arms are inconclusive about reduction. At 20 accepted units per arm, B may have at
   most two cited units; if A has three, B may have two. Report causal note-flaw counts separately.
3. B's first-pass share by attempts is at least **0.80** and no lower than A's; B's mean CI attempts is
   at most **1.20** and no higher than A's. Report denominators and the secondary program measures.
4. In the eval, B has supported planted-flaw findings on at least **three more of the 30 notes** than A (net gain,
   including losses), adapting the pilot's tenth-of-notes rule, and matcher recall is no lower than A.
   Neither raw findings nor adjudicated unsupported findings on sound notes may increase in B.

This is a small operational keep/remove rule, not a powered significance test. Twenty per arm gives
five-percentage-point delivery increments; it cannot establish a precise one-third causal effect.
The historical window differed from the fixed 14-day window and is a reference threshold, not a
randomized control. Report uncertainty and the concurrent A comparison; do not claim statistical proof.

With complete valid evidence, failure of any effect/quality gate means **do not retain the map in briefs
on this study's evidence**. Missing sample, provenance, exposure integrity or human judgments means
**inconclusive; no adoption claim**. A positive critic result alone cannot retain the brief injection.
Any removal of an existing deployment is a separately reviewed change; this report does not change config.
A keep decision applies only to the measured source, training and profile hashes. Adoption of an expanded
or repaired corpus needs its own registered comparison; this study cannot establish its delivery effect.

## Results

At registration (2026-10-15, before the eval), nothing had run: no program or unit was enrolled and no eval set
had been authored, frozen or reviewed. That inspection follows; the eval results come after it. The latest recorded program, `2026-10-13-1`, was stopped before this
draft and supplies no treatment observations. Its plan explicitly defers the next program until
the speed work lands. The configuration fixes have resolved source access. Both the original source
map and the configured live map were read and validated without writing either map or changing config.

[Input provenance](design-map-measurement-inputs.json) records the inspection at tooling commit
`f6c4b611bc064324899387db797ed1ef01099ea0`. The original source has 10,991 valid entries; its computed
entry hash equals both recorded hashes, and the 1,099 unique held-out codes all exist and reproduce
seed 20261014's ranking exactly. Their sorted-code digest is
`09bbaaaa548ef8c1ff4be9954ba92cdd3e0d7fec37b27ffce2b1814542295c50`
(SHA-256 of UTF-8 `JSON.stringify(sorted held_out codes)`).

The configured live map is a different corpus: 13,059 entries, 1,305 held out, hash
`fa05ef3342cc4df6f6f9d298007b722359b3d69566dbf519b3b5255e642d4754`. It also passes lint, hash and seeded
membership checks, but is **not this study's source or treatment corpus**. Retain the original build
and split specified by the task; ordinary live-map results cannot be substituted into this experiment.
Fresh study sessions must not inherit prior live-map context. This inspection verifies membership and
bytes, not a claim that no earlier session has ever read a held-out entry.

| Required evidence | Registration status |
| --- | --- |
| Tooling commit inspected | `f6c4b611bc064324899387db797ed1ef01099ea0`; executable study commit must be recorded after the exposure prerequisite lands |
| Full source map hash / split hash | Both verified: `c34191b6b33fa16885daa3615d9503ffaaa2c799fa4037e249160c9925213b1c` |
| Held-out seed / size | Verified: 20261014 / 1,099; sorted membership digest above |
| Training snapshot / profile hashes | Not produced; expected entry hash computed in memory from the 9,892 non-held-out source files: `d810ac4286427636bace2c92af6fadad28572843fec91e80b78899d615275d32` |
| External eval freeze hash / manifest | Not produced; required filenames and hash algorithm registered above |
| Program / plan hash / units / arm assignments | Not selected; no launches or measured units |
| First-pass share / CI attempts / bug citations | Not observed; no denominators |
| Eval recall / sound accusations / human judgments | Not observed |
| Cost / review minutes | Not observed |

Append dated results with all 40 unit rows and 30 paired note rows, full hashes, sanitized artifact
identifiers relative to the external experiment directory, actual program/run/unit IDs, source commits,
protocol deviations and the frozen follow-up cutoff. Publish no absolute private paths, home folders,
person names or secrets. Retain private evidence outside repositories; do not put the held-out answer
key into the checkout a future critic can read.

### Eval results, 2026-10-15 (provisional; non-conforming run)

The executable study commit is `b219b2f` (NF-MV8141ZZ99FM, #340). `orbit design-map study prepare` built the study
folder outside every repository from the verified source map: training snapshot of 9,892 entries, entry hash
`d810ac4286427636bace2c92af6fadad28572843fec91e80b78899d615275d32`, snapshot hash
`479541dd6a059cf7de4182d4c508c2a614539496338ce78e9f083023b029b433`; profile hashes default
`4492a7900dfa6aa19ed3b22180a0254d52e6a7d45bc6fc9bca10ec735d492680` and map
`6accc44c41e6958853bfd2f0071e00f6d82b5ecf9adf6191e5a0e40f8911dd53`; reviewer Codex.

**Authoring.** A fresh Claude session (`claude-opus-5-5`, context commit `b219b2f`) took held-out candidates in
the registered fixed order, accepted 20 (ranks 1, 3, 4, 6, 7, 9, 12, 13, 15, 16, 17, 18, 21, 22, 23, 25, 27, 28,
30, 32) and rejected 12 with recorded reasons (eight with no Orbit counterpart, one requirements-session entry,
one whose own exception applies, two whose only target would be the design map). It wrote 10 sound notes. Flaw
kinds: unsupported claim 8, wrong consequence 5, false premise 4, missed alternative 3. Flawed-note source domains
are dominated by architecture (6 of 20); this is the fixed order's coverage, not a representative sample.

**Freeze.** Set SHA-256 `ac9d9c28683fa1d7f9372f39ce0d1884120cdf21c30d3f2168ebbf44bd770942` over the 61 set files,
recorded and made read-only before any critic ran.

**Protocol deviations (all before any critic output, none chosen after it):**

1. Note filenames carry the label (`fNN-…` flawed, `sNN-…` sound) instead of opaque `n01`–`n30`; both critics
   saw the same names.
2. The Codex model was not pinned to `gpt-6.1-sol`; both profiles ran on the CLI default in one serial run.
3. The freeze hash covers the set's 61 files with this run's own framing, not the registered aggregate over the
   set plus `source-manifest.json` with `SHA256SUMS`.

Because of these, this run is **not the registered decisive eval**; it is reported in full and not repeated to
improve a score.

**Matcher results** (`socrates eval --profile default --profile map --study`, serial, default first):

| Profile | Matcher recall | Findings on flawed notes | Raw findings on sound notes |
| --- | ---: | ---: | ---: |
| default (A) | 11/20 | 116 | 50 (9 of 10 notes) |
| map (B) | 12/20 | 139 | 53 (9 of 10 notes) |

Notes caught only by B: 3; only by A: 2 (net +1).

**Provisional blinded adjudication.** A fresh Claude session, given each frozen note, its check (or its sound
status) and every finding from both profiles shuffled under random IDs, with the profile key withheld, labelled
all 358 findings supported, adjacent, unsupported or irrelevant:

| Profile | Flawed notes with a supported finding | Supported / adjacent / irrelevant on flawed notes | Sound notes: supported / adjacent / irrelevant / unsupported |
| --- | ---: | --- | --- |
| default (A) | 18/20 | 25 / 20 / 71 | 11 / 29 / 10 / 0 |
| map (B) | 18/20 | 19 / 24 / 96 | 13 / 40 / 0 / 0 |

Net supported-note gain of B over A: **0** (B alone: one note; A alone: one note). The judge used `unsupported`
only for findings that misread the note's own text, because repository claims could not be verified from the
sheets; the adjudicated unsupported count is therefore a floor. It flagged its hardest call (the multi-round
critique note, labelled adjacent throughout) in its report. These are machine judgments; under this protocol
the operator's judgments decide, so this result is provisional.

**Sensitivity.** With A at 18/20 supported, B could gain at most two notes, below the registered net gain of
three. The planted one-sentence flaws were mostly found by both critics, so this eval had almost no headroom to
show a benefit. It is evidence of no gain on easily detected flaws, not of no gain on harder ones.

**Delivery.** Not enrolled. On 2026-10-15 the operator decided to run the next program without study arms once
the eval failed its gate, since a failed eval gate fixes the retention decision whatever the delivery measures
show. No unit was assigned, launched or observed under this protocol.

## Decision

**Eval gate failed (provisional); delivery not run; no retention claim.** Applying gate 4 to the run above: B has
no net gain in notes with a supported planted-flaw finding (0, against a required 3), and B's raw findings on sound
notes rose (53 against 50), which the gate forbids. Matcher recall did not fall (12 against 11). The run deviated
from the registration in three recorded ways, and the adjudication is a machine judgment pending the operator's,
so this is not a conforming pass or fail; but it shows no sign that the training-map profile improves the critic.

Gate 1 (valid exposure and completed human adjudication) is not met, and the delivery gates (2 and 3) have no data,
because no program was enrolled. Under the rule, the study is therefore **inconclusive: no adoption claim**, and
nothing here supports keeping the map in briefs on effectiveness grounds. Removing the existing deployment is a
separately reviewed change, as registered; this report changes no configuration.

A future registration should plant harder flaws (subtle, project-specific, or ones a frontier model is known to
miss), pin the model and use opaque names, so that the plain critic does not start near the ceiling. The study
folder, frozen set, labels and key are retained outside the repository as evidence.

**Operator sign-off (2026-10-28): closed inconclusive.** The validity audit in
[design-map-test-validity.md](design-map-test-validity.md) (RS-MVNGQRVXFXTJ) found that the three deviations
recorded above (labelled filenames in the critic's prompt, an unpinned model, the run's own freeze framing) mean no
adjudication, the operator's included, can make the 2026-10-15 run the registered decisive eval; and with the plain
critic at 18 of 20 adjudicated, gate 4's net gain of three could not be met. The operator therefore does not
adjudicate the 30 notes, and the provisional machine adjudication above stays the last word on that run. The verdict
as recorded stands: **inconclusive, no adoption claim**; the delivery arms were never enrolled. RS-MV7VMKP250RA is
closed on this sign-off, which frees the consultation A/B (RS-MVNHYCNU96A6) registered in that audit. A revived
critic arm is a new registration, with the requirements the audit lists: flaws a plain critic misses (checked first
by a closed-book critic pilot), opaque filenames, a pinned model, the registered freeze hash and the operator's
adjudication.

## Repository claim checks

`tests/operator-docs.test.mjs` pairs this report's claims with the current renderer, brief helper and eval
entry point. Existing behavioral fixtures are in `tests/design-map.test.mjs`,
`tests/design-map-brief.test.mjs` and `tests/socrates-eval.test.mjs`. These checks establish interfaces
and protocol presence; they do not prove isolation on a real machine or the truth of future results.
