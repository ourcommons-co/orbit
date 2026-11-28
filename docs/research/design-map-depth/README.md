# Canonical source layer study (S1–S4, v5)


## Current recovery disposition

Source-depth research is **parked** by the November 3 operator decision. The
[closeout](closeout.md) records S3/review, completed inconclusive S4, interrupted S5,
separate trials and diagnostics, and the distinction between existing card delivery
and experimental source selection. [Public provenance](public/recovery.json) contains
opaque evidence IDs and hashes; private paths and payloads are not exported.

```bash
node docs/research/design-map-depth/recovery.mjs --verify-public
node docs/research/design-map-depth/recovery.mjs --verify-private "$RECOVERY"
node docs/research/design-map-depth/recovery.mjs --verify-private "$RECOVERY" --require-publication --require-cleanup-readiness
```

These commands read and verify; they never author, score, fetch sources, delete or
release the preservation hold. Private mode requires the actual recovery manifest,
verified bundle/restore receipt and immutable evidence copies. An authorized operator
resolves `RECOVERY` from this task's origin note and private recovery records. Missing
artifacts fail. Inventory completeness requires human/agent review as well as hashes.
`--repository <checkout>` verifies a separate restored checkout; the default is this
repository. CI uses synthetic fixtures and public records only.

S4 replay uses `verify.mjs --private "$STUDY" --unit S4`. S5's registration pins its
historical runtime, including dependencies. Reproduce its checkpoint from the verified
bundle's S5 commit in owned scratch space with the preserved study copy:
`verify.mjs --private "$STUDY" --unit S5 --checkpoint --disposition interrupted`.
Omitting checkpoint or asking for terminal completion must fail. Do not weaken the
runtime pin to make a newer checkout appear historical; never run authoring or build
modes on frozen originals. The private restore instructions record the exact commands.

Cleanup readiness is separate from permission to remove anything. The private
candidate list remains pending a named operator decision, and the post-merge receipt
records source-to-publication mapping and successful final-head CI. Original S3 trees,
corpora, trials, conversations and recovery archives remain retained.

[Documentation index](../../README.md) · [Study boundary](../design-map-depth.md) ·
[Provenance](sources-used.md) · [Schemas](schema.json) · [Aggregate evidence](public/sources.json)

## S4 reviewed pilot

The [reviewed memo](../design-map-depth.md) reports an **inconclusive** pilot: adjudicated
G=3, L=0, net +3 of 60, below the registered +4 continuation threshold. S5 owns the
required disposition. Live confirmation was not eligible at S4 completion, and no S5 calls were made during S4.
All retained worktrees and earlier evidence remain preserved.

## S5 prospective follow-up

The operator subsequently authorized a fresh follow-up despite the inconclusive pilot.
The [S5 registration](confirmation-registration.md) preserves the verdict and records
clean-section eligibility, n=78, fixed era/book balance, author allowance and all remaining
gates. `confirmation.mjs` implements this authoring boundary. It does not implement answer
execution or completed/stopped/infeasible closure; those remain unfinished S5 work.

The current [checkpoint](public/confirmation.json) is **interrupted**: one accepted
question from eight attempts, with zero answers and judgments. Attempt eight requested
a shell tool; Mirror refused approval, and the registered no-tools boundary stopped
the stage. Preserve its native session evidence and do not retry it or substitute a
provider. Continuation needs a prospective operator resolution of that interruption.

```sh
node docs/research/design-map-depth/confirmation.mjs register "$STUDY" "$PREFLIGHT" "$ELIGIBILITY_DECISION"
node docs/research/design-map-depth/confirmation.mjs author "$STUDY" "$TRUSTED_SCRATCH"
node docs/research/design-map-depth/confirmation.mjs verify "$STUDY" --checkpoint
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S5 --disposition interrupted --checkpoint
node docs/research/design-map-depth/verify.mjs --public --unit S5 --disposition interrupted --checkpoint
```

`PREFLIGHT` and `ELIGIBILITY_DECISION` are sealed private paths relative to the active study
root. Register requires committed registration and implementation bytes and reproduces the
earlier material preflight. `TRUSTED_SCRATCH` must be an existing operator-trusted empty
0700 directory; each call creates a fresh native session. The driver never grants trust.
Review each returned draft before another call, signing a private source-support,
application-quality and procedure-novelty decision. Transport/schema failures retry the
same section; rejected drafts use the next seeded section of the same book. Every launch
consumes the 85-attempt allowance. No answer is authorized by an authoring checkpoint.
`confirmation-checkpoint.mjs` audits every launch, source selection, retry, raw response,
review and seal, then creates an immutable private checkpoint. Its public projection is
`public/confirmation.json`. The common verifier reproduces counts and resource missingness;
public-only verification explicitly does not check private evidence. All terminal
dispositions fail this authoring-only interface, and interruption without `--checkpoint`
also fails. A spent author allowance does not establish source-material infeasibility.

The historical S4 interfaces follow.

The following interfaces are proposed until the S4 implementation lands:

```sh
node docs/research/design-map-depth/analyze.mjs review --private "$STUDY"
node docs/research/design-map-depth/analyze.mjs build --private "$STUDY"
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S4
node docs/research/design-map-depth/verify.mjs --public --unit S4
```

Bind `STUDY` to the active recovery root recorded in the private S4 dispatch; the
historical S2 default is not the active root. `review` validates existing independent
review without calling a provider. `build` requires separately signed and sealed
`review/pilot-return.json` adjudications and exclusively creates private analysis files;
an existing output is never overwritten. `verify` replays the completed analysis without
writing evidence. `power.py` is invoked with `python3 -I -B` and uses only the standard
library. Public-only verification reports that private evidence was not checked.

[Pilot](public/pilot.json) and [sizing](public/sizing.json) exports contain only aggregates,
hashes, fixed configuration values and verdicts. Both label versions, era/tag/source and
author-family sensitivities, coverage, missingness and costs are retained. S2 verification
continues to use the unchanged registration object embedded in the pilot export.
The historical stage notes below remain evidence of their respective checkpoints.

**R1 repairs the frozen structural queue; E1 measures experiment feasibility.** All earlier
G2 inputs, numerators, flags and freezes remain immutable. The continuation evaluates every
source before deciding whether S2 may sample. Full canonical quality remains a separate goal.
See the [task](../../../backlog/t-mvvzknis2f01.md) and [aggregate evidence](public/sources.json).

## Optional source-selection trial

`section-selection.mjs` is a separate product-trial policy; registered study retrieval
and frozen source indexes remain unchanged. `eligibleSectionIndex` creates a derived
view excluding recognized book-index and non-guidance headings, including their
breadcrumb descendants. It preserves payloads, vectors and privacy-safe descriptors
and recomputes lexical population statistics without re-embedding.

After retrieval, `selectUsefulSections` returns zero, one or two sections. Its default
score cutoff of 0.5 is a provisional operating choice, not a calibrated probability
or a claim that no relevant material exists below it. Record the rule before a replay;
do not tune it on the replay's outcomes. `augmentContext` preserves the card context
byte-for-byte when the result is `no-useful-source`. Transport, integrity and privacy
failures remain errors and must not be relabeled as a no-match result.

Use separate private trial records, include relevant repository operating rules in
both answer prompts, and retain the original evidence. If both arms have identical
context after selection, record that fact and share one answer rather than spending
another call on a duplicate prompt. Such a case is a fallback, not an observed
quality win or tie. This module is not wired into ordinary delivery or S5.

## Whole-library corpus checkpoint

`corpus.mjs` owns a separate, operator-supplied private `LIB`; it never writes into the
frozen study. It inventories every file, retains duplicate/exclusion reasons, and imports
existing S1 sources by original hash. The `run` command continues native conversion in sealed
inventory order. The older `reuse` command stops before a source requiring native conversion.

```sh
node docs/research/design-map-depth/corpus.mjs init "$LIB" "$PRIVATE_CONFIG"
node docs/research/design-map-depth/corpus.mjs reuse "$LIB" 5
node docs/research/design-map-depth/corpus.mjs run "$LIB" 5
node docs/research/design-map-depth/corpus.mjs bind-map "$LIB" "$PRIVATE_BINDINGS"
node docs/research/design-map-depth/corpus.mjs status "$LIB"
node docs/research/design-map-depth/corpus.mjs verify "$LIB" --checkpoint
node docs/research/design-map-depth/corpus.mjs verify "$LIB"
node docs/research/design-map-depth/corpus.mjs privacy "$LIB"
```

The private JSON configuration contains `roots` (absolute source directories), optional
`study` (the existing S1 root), `identifiers`, and `decisions` keyed by absolute original path.
A decision can set `exclude` with a reason, `title_group`, `include: true` for text documents,
`map_codes`, `map_match`, `era`, `publication_date`, `date_evidence`, and `rights`.
Markdown files with the same basename in different directories remain separate sources.
Exact byte duplicates and explicitly grouped titles form transitive duplicate groups;
EPUB wins over PDF, then MOBI/AZW3. Existing S1 evidence breaks format ties. New IDs derive
from original hashes; reused files retain their S1 IDs and bytes. Unknown eras and rights
remain explicitly unaudited. Source filenames, paths and map codes stay private.

If a later audit resolves short citation aliases missed during inventory, `bind-map` accepts
a private configuration with `map_index` and explicit `bindings` entries containing
`source_id`, `book` (the exact citation alias) and `reason`. It snapshots the read-only map
index, seals the decisions against the original inventory hash, and supplements previously
unbound sources in the manifest. The verifier reproduces each code set from that snapshot.
The inventory, canonical bytes and existing bindings remain unchanged; a title association
does not establish edition or passage equivalence. Invalid or duplicate bindings are refused
before publication. An interrupted import can retry identical bytes. The supplement is
immutable and must be recorded before `DONE`; it cannot mutate a completed corpus.

Before `run`, provide private `runtime.json` with `python` and `model` paths to an existing
offline E5 tokenizer runtime. No download is attempted. `native-rules.json` freezes tokenizer
files, implementation hashes, G1/G2 rules, the section rules and proposal caps before the first
native source. The command refuses changed pins. It copies each original into its source's
isolated directory before parsing; Python always runs with `-I -B`. EPUB uses the inherited
native h1–h6/spine reader; PDF retains `pdftotext -layout` and `pdftohtml -xml` output with the
outline/typography rules. Markdown retains its original bytes separately and uses only LF
normalization in its canonical body. Fences, indented code and tables remain atomic; unresolved
HTML tables and malformed blocks stay flagged. No validated lossless legacy ebook converter
is configured, so AZW3/MOBI receives `unsupported-format` with a reason. Conversion subprocess
failures receive `fail`, sealed private diagnostics and explicitly unassessed gates, then the
batch continues. Missing executables, changed originals and implementation errors interrupt
the checkpoint instead of being classified as source failures.

The inventory is sealed before the append-only ledger starts. Each selected source records
`pending`, then `in_progress`, then its terminal outcome. Interrupted imports resume exact
immutable files; changed originals, predecessor seals, canonical bytes or evidence are refused.
Headroom runs before each source; BLOCK or unknown provider availability stops the batch.
`pass-with-flags` retains every structural failure when character coverage is at least 98%;
character failure is `fail`. Empty extraction also fails. A pass is source quality, not
experiment authorization. Each batch defaults to five sources so the task's progress can be
updated at the required cadence. Resume reads frozen partial artifacts and never repeats a
terminal source or charges the same proposal twice.

Each reused source retains its isolated original, native extraction evidence, repaired input,
frozen token counts, original gate result, repair ledger, F1 evidence, and unchanged canonical
section and directory-index files. `quality.json` binds those bytes and the gate verdict.
Native sources additionally retain before/after gate reports, token counts, repair plans,
diffs, locator registries and seeded review packets. `verify` reconstructs native extraction
from the isolated original and retained layout, replays every proposal and all four gates,
recreates canonical files/indexes, and reconstructs the library manifest, report and change log. It
refuses any incomplete corpus in strict mode. `--checkpoint` checks partial evidence without
claiming completion. `DONE` is written only when all inventory sources have terminal outcomes.
Files use mode 0600 and directories 0700. No network, author, answer, judge or retrieval calls
are made. The current agent's inherited structure procedure remains the only repair mechanism.

New repair ceilings are frozen at `min(150, 2 × flagged sections)` per source and 3,000 overall;
unchanged historical S1 repairs consume zero new proposals. The inherited conservative R1
procedure makes one proposal per frozen flagged section while budget remains; unchanged
proposals count too. The verifier checks source order and cumulative budget accounting.
Repairs preserve source characters, code whitespace and table cells; no inferred F1 content
correction is authorized. A source that exhausts its repair budget retains its residual flags.
Downstream consumers can inspect the partial manifest and source quality reports but must wait
for strict verification and `DONE` before treating the library as complete. Privacy checks scan
staged additions against imported extraction shingles and distinctive inventoried identifiers.
The generic standalone terms `README.md`, `index.md` and `document` are excluded from identifier
matching; their full private paths and the sealed raw identifier inventory are retained. The
repository scanner remains a separate check. Final-head CI remains pending.

## S2 freeze and supervisor hand-off

[Registration](registration.md) precedes sampling. The historical provisional
[baseline pins](baseline.json) were re-verified against landed PR #1000; the original
frozen bytes remain unchanged. The `registration` field in the
[pilot aggregate](public/pilot.json) preserves that sealed S2 checkpoint. The S4
fields describe the reviewed outcome and do not grant launch authorization.
The freeze contains 60 study questions and ten probes, with nine card-sufficient
and 51 section-only study tags. Independent Beam/GPT calibration agrees on all eight
anchors. The supervisor signed **GO** on the completed S2 packet. Verification of
that separate record, its five sealed files and 88 packet-evidence files found no
hash mismatches; registration and calibration bindings match. The accepted review
caveats remain in the private record without changing frozen questions or keys.

The signed record has SHA-256
`a3f344acaa89069d72bf60d92378d363312a26dcd3cf2cd35f61dfb87eed2424`.
S1/S2 implementation landed in #1010 with successful final-head run 41282244799
and post-merge run 41283349773. The historical verifier's supervisor-pending label
remains a sealed checkpoint statement; it is not the current supervisor disposition.
See the [S2 reconciliation](../../../backlog/archive/t-mvvzknvn7xx4.md).

**S3 network dispatch is authorized (2026-11-01).** The operator approved the
registered 180 main plus 20 probe answers, with combined expenditure strictly below
USD 50, and rejected a separate ten-answer opening probe. The historical signed GO
and frozen questions remain unchanged. The runner must still seal its exact budget,
current headroom, rate assumptions, inputs and runtime hashes before transmission.
Unknown reported costs remain unknown; reservations remain in the accounting ledger.
The operator raised the combined ceiling to USD 100 on 2026-11-02 during recovery,
before any study calls. Keep the original launch immutable and record the amendment
in a separate launch. On 2026-11-02 the operator subsequently removed S3 dollar-budget
gates after local initialization failures exhausted conservative reservations. Dollar
estimates, usage and historical ceilings remain evidence; they no longer gate S3 calls
or result acceptance. Original attempts and launch records remain immutable.
Full S1 canonical quality remains separate from experiment feasibility and corpus completion.

### S3 execution

The operator prepares a private launch record through `freezeInputs` in `run.mjs`.
It binds 180 + 20 answers, 220 answer attempts, 220 judge attempts, four maximum
review turns and historical dollar-accounting settings. The operator also removed
S3 call and unit wall-clock deadlines on 2026-11-02: model calls may finish at their
own pace, while attempt limits, provider availability and evidence checks still hold. The retrieval request ceiling remains 13,000.
Record the account's USD-per-Codex-credit value and standard-speed rate card when known. Each Codex launch reserves 300 credits at that value; successful usage
reconciles input/cache/output tokens, while unknown usage retains the reservation.
Do not interpret an unavailable reported dollar amount as zero. No credit purchase,
auto-reload change, provider substitution, extra pilot, or follow-on stage is implied.

After input and implementation verification, run from the development checkout:

```sh
node docs/research/design-map-depth/run.mjs retrieve --private "$STUDY"
node docs/research/design-map-depth/packet.mjs coverage --private "$STUDY"
node docs/research/design-map-depth/run.mjs answer --private "$STUDY"
node docs/research/design-map-depth/judge.mjs prepare --private "$STUDY"
node docs/research/design-map-depth/judge.mjs run --private "$STUDY" --scratch "$SCRATCH"
node docs/research/design-map-depth/packet.mjs build --private "$STUDY"
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S3
```

Retrieval uses one unchanged scenario-plus-request query. Main questions use the
frozen production E5/BM25/RRF/cross-encoder/Jev card search: five complete code/title/
directive previews and two complete card files. Arms 2 and 3 share those exact bytes.
Independent section retrieval adds two complete study-index sections to arm 3.
Probes use only their disjoint section index. Section Jev sees frozen nonverbatim
keyword descriptors; the complete section text stays local. Every transport request
and response is retained privately. Missing candidates, partial scoring, fallback,
model drift and context overflow stop execution before answering. Retrieval retries
are bounded to two identical requests per pair for transport failures.

Coverage is sealed before answers are inspected. The initial annotation resolves
exact S2-approved supporting spans, including an identical span in another section;
other semantic equivalents remain explicitly unresolved, never inferred absent.
S2 support offsets count Unicode code points; replay them with the same convention
before checking the frozen quote hash. JavaScript string offsets count UTF-16 code
units and can select a different span when supplementary characters precede it.
Unresolved facts stay in denominators and require later semantic review. This is a
coverage limitation, not a selection, efficacy or continuation rule.

An operator-authorized implementation repair after retrieval may append
`pilot/s3/implementation-amendment.json` and its `implementation-amendment-freeze.json`.
The original launch and retrieval seals remain unchanged. The version-1 amendment records
`scope: post-retrieval-implementation-only`, `authorized_by: operator`, the authorization
and reason, SHA-256 hashes of the original launch and retrieval-freeze files, and a
nonempty `changes` list of `{path, before, after}` implementation hashes. Its seal covers
only the amendment file. Coverage and answer/judge/review attempt reservations validate
the binding, every replacement, and every unchanged pin. Create the amendment while
calls are stopped; record verification evidence alongside it. Later repairs append
`implementation-amendments/001.json`, then consecutive numbered records, each with a
matching `001-freeze.json` seal and `previous_sha256` binding the preceding amendment.
Every change binds its immediately preceding implementation hash; earlier amendments
remain immutable. Record any separately authorized policy change explicitly in the
amendment. Retrieval itself still requires the original implementation pins.

S3 configures Codex with a separate provider ID (`orbit-study-openai`) and OpenAI
authentication. HTTP/stream retries are disabled; the built-in `openai` ID is reserved.
Configuration-load failures are non-retryable local failures, not transport retries.

Codex answers use the registered GPT model at high effort in fresh tool-disabled
sessions, with standard service tier, memories disabled, and internal HTTP/stream
retries disabled so the durable attempt journal owns retries. Beam judgments use Reflection through Mirror from an operator-trusted,
empty mode-0700 directory with one iteration and native session inspection. Tools,
compaction, reused sessions, missing isolation evidence and quota refusals stop.
Reflection enforces its actual allowance; local usage totals are accounting-only,
with cached input reported separately from uncached input. No full-context or
maximum-output token reserve blocks the next call. Provider refusals still stop
execution, and maximum fifty calls/minute remains binding.
Each attempt is reserved durably before launch. Resume completed slots from sealed
bytes; retry only recorded transport/schema failures, never answer quality.

Judging begins only after all raw answers are sealed. Opaque target IDs and exact
identifier masking remove arm/source metadata; original answers remain immutable.
The eight frozen calibration anchors accompany the rubric. The review packet has
ten seeded main targets stratified by era/tag/arm plus both answers from every
category-discordant arm-2/3 pair, deduplicated. Its mapping and judge labels remain
separate. Delivery is not completed independent review or an S4/S5 verdict.

The completed S3 recovery contains 200 sealed answers and 200 sealed judgments. Independent review covered 18 targets; the ten seeded targets had 1 label disagreements, so the reliability gate is passed. Independent returns and reasons are sealed separately from the original machine judgments. The public execution record describes packet delivery; its `review_complete: false` field retains that stage-specific meaning. Adjudications and any pilot efficacy verdict belong to S4 and are not claimed here.


`sample.mjs` implements the initial pilot-only seeded 40/20 allocation plus five questions from
each of two probe sources. It preserves the S1 clean frame, source spans, disjoint index
roles, selected slots and unused reserves. Under RA5, `author.mjs` uses the pinned Beam
adapter in `beam.mjs` from an operator-trusted empty private scratch directory. Two
failed Beam drafts for one slot enable a fresh tool-disabled Codex fallback through
`codex-call.mjs`. The legacy Claude entry point refuses RA5 runs. Every call retains
prompts, sessions, outputs, launch provenance and available usage; unknown costs remain null.
The Beam adapter checks the Reflection host before transmission, parses a single strict
JSON object, paces at most fifty calls per rolling minute and checkpoints quota/rate
refusals. I1 adds approval-required execution, one iteration and read-only native session
inspection. Tool activity, multiple turns or compaction discards the response; three
consecutive violations stop. A failed empty call is charged as a transport retry, while
a successful response still requires a complete inspected final iteration. Tests use
fixture processes only.
Exact source-support failures and pre-answer scenario rejections consume attempts.
RA1 pre-screens new candidates by frozen section type and at least 800 body tokens;
RA2 prospectively reallocates unavailable slots within each era. RA3 authorizes bounded
automatic capacity transfers; RA4 permits classic-to-recent transfers down to fifteen
classic questions. The completed author allocation is 44 recent and 16 classic. All amendments are in
registration. Original selection and checkpoint bytes remain sealed. The amended selection
is separately sealed and replayed before authoring, draft construction and final verification.
Initial RA3 allocations are 8/8/1/8/8/0/11/8/1/7 in manifest order, with unchanged 5/5 probes.
Before each call, an era shortage of at most two transfers unfilled slots to the same-era
book with the most eligible unused sections (manifest order breaks ties), capped at twelve.
Larger shortages, probe shortages and exhausted recipients stop before provider access.
Each transfer preserves drafted IDs and seals its attempt boundary, rejections and selection;
verification replays the full chain. RA1 eligibility and attempts are never reset.

The next call is refused when cumulative observed mechanical yield cannot fill the fixed
70-question quota within the 145 additional attempts (168 including the original 23).
Every source must also retain enough eligible unused sections to fill its amended slots.
Failed or rejected sections are consumed, never retried or silently reclassified.
No source text or payload is printed by these CLIs.

`freeze.mjs` contains pilot validation and immutable seal checks. Final sealing requires
70 reviewed questions, unchanged keys, exact supporting spans and separate card-inventory
annotations. Under RA5 the question freeze precedes fresh Beam/GPT calibration; strict
completion verification requires both and binds the calibration to that freeze. Card membership is reconstructed from
the sealed S1 source-assignment audit, preserving resolved aliases and multi-source cards;
a reduced annotation inventory fails verification. The strict verifier refuses incomplete authoring. `supervisorPacket` requires a verified
freeze and selects ten study questions by seeded round robin over nonempty era/tag strata.
The private packet binds allocations, clean/eligible counts, original and amended registration
hashes, calibration, source hand-off and question freeze. Packet readiness does not grant
supervisor approval; S3 remains gated.

```sh
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S2
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S2 --calibration
node docs/research/design-map-depth/verify.mjs --public --unit S2
node --test tests/design-map-depth-freeze.test.mjs
```

Use S1's active run root for `STUDY`. RA5 requires Beam and a fresh isolated Codex
reviewer to label the same eight synthetic anchors independently. More than two
disagreements stops S2. Calibration is bound in registration and checked against both
original session transcripts, attestations and the signature hash. The earlier Claude-era
calibration remains historical evidence. Calibration is not supervisor sign-off and does
not assess live treatment-judge agreement.

The historical original author batch stopped with 23 launches: 13 mechanically accepted, nine failed and one
interrupted; a separate placeholder-key rejection leaves 12 provisional drafts. The
background batch exceeded the seven-spare feasibility boundary before termination, while
remaining below 77 total launches. This deviation is preserved. Local regression coverage
now checks that the first infeasible next call is refused. RA1 and RA2 are the subsequent prospective supervisor decisions; neither resets prior
attempts or permits source-support relaxation. Original checkpoint bytes remain private
history when a completed aggregate replaces the public checkpoint. Author transport/schema
retries now consume the registered attempt ceiling; evidenced local launches without a
provider request remain logged but uncharged. Separate annotation launches conservatively
consume unused attempts; answer/judgment retry limits remain unchanged.

## Final single-source continuation

`final-substitution.mjs` adds `final-sub/` without changing the previous `s2sub/` or
`r1/` artifacts. One operator-approved EPUB replaces the failed slot; nine study books,
both probes, their clean lists and their original packets remain frozen. The final source
must pass the original gates and its inherited E1 quota. The 600-proposal ceiling is spent;
this continuation makes zero R1 proposals. Selection evidence compares native navigation
before conversion and records the tie-break privately. F1 remains restricted to evidenced
character restoration; none was needed here.

The final study index contains every canonical section of the active ten books. Its vector
cache reuses byte-bound payload embeddings; only replacement payloads need local E5 encoding.
The existing probe index is copied byte-for-byte. The card snapshot includes all cards assigned
by source citation metadata, including unresolved old citations, plus their exact original
vector rows. Multi-source and outside-source citations are audited without fetching anything.
Input card/vector bytes remain separately sealed for replay. No production map is modified.

```sh
node docs/research/design-map-depth/final-substitution.mjs prepare "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"
node docs/research/design-map-depth/final-substitution.mjs canonical "$STUDY"
node docs/research/design-map-depth/final-substitution.mjs index "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"
node docs/research/design-map-depth/final-substitution.mjs snapshot "$STUDY" "$READ_ONLY_MAP"
node docs/research/design-map-depth/final-substitution.mjs seal "$STUDY"
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --feasibility
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --allow-pending-baseline
```

Preparation consumes copied originals, candidate/navigation selection, native conversion,
pinned token counts, date audit, source metadata and the private decision record. It replays
all predecessor evidence before freezing new inputs. `final-substitution-verify.mjs` exports
`exportFinal` for the allowlisted public aggregate. `verify.mjs` automatically chooses this
continuation once its final freeze exists. The immutable `completion-freeze.json` binds the
verifier and references the preliminary freeze, preserving any pre-verification checkpoint. `--allow-pending-baseline` performs strict local
completion verification with exactly the PR #1000 baseline gate excepted; it neither bypasses
E1, snapshot or source evidence nor establishes CI/suite-green. The default strict command
continues to fail while that baseline export is pending.

S2 consumes `final-sub/handoff.json`: ordered clean-section lists with quotas, canonical
inventory and registry, study/probe index paths and hashes, card snapshot seal, date audits,
and the extended spot-check packet. It retains all previous packet bytes and adds ten seeded
sections from the replacement. Supervisor signatures remain pending for S2's launch review;
mechanical packet verification never implies sign-off. Baseline and CI remain external gates.
Source titles, filenames, author identifiers, excerpts and all payloads stay private. The
public exporter permits only counts, hashes, versions and verdicts.

## Historical targeted format substitution (S2-sub)

The active continuation replaces four failing study sources and all prior probes. It retains
six passing sources byte-for-byte, including eligibility lists and original source packets.
Replacement books inherit their active R1 roster positions and quotas. Each of the two new
Markdown collections is one probe source; files are chapters, native headings are sections,
and file mtimes are retained as as-of evidence rather than publication dates. Code fences,
tables and complete source text remain inert data. Source dates are audited against original
edition statements or package metadata; filenames are not date evidence.

`substitution.mjs` writes additive `s2sub/` inputs, results, canonical files, inventory,
registry and separate study/probe indexes. The canonical root links to the six retained R1
source directories. R1/E1 and G1/G2/F1 retain their existing thresholds and fidelity rules.
The remaining repair allowance is **83 proposals**, including unresolved proposals, for a
combined ceiling of **600**. A frozen queue determines source order; no quality retry or
further source substitution is implied. F1 is available only for evidenced extraction losses.
No fidelity patches were needed in this continuation.

```sh
node docs/research/design-map-depth/substitution.mjs prepare "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"
node docs/research/design-map-depth/substitution.mjs evaluate "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"
node docs/research/design-map-depth/substitution.mjs canonical "$STUDY"
node docs/research/design-map-depth/substitution.mjs index "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --checkpoint
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --feasibility
```

Preparation consumes the privately copied `s2sub/intake.json` and native EPUB conversion
inputs; audit evidence and the complete read-only live-map citation inventory are sealed
separately. `substitution-verify.mjs` exports `seal`, `exportPublic` and `verifySub`; seal only
after all input, gate, canonical, index and evidence freezes exist. The public/private CLI
automatically selects this continuation when its final freeze exists. Checkpoint success
proves reproducibility, not E1 success or completion. The verifier replays new conversions,
proposals, gates, clean lists, source metadata assignments and the no-probe-citations audit,
while checking retained R1 seals and exact frozen inventory rows. Tampered source bytes,
repair diffs, corpus/index membership, audit evidence and public fields fail.

The new ten-section review packet covers every substitute and both probes, with one seeded
section per source followed by four seeded remaining sections. Six additional per-source
packets preserve the existing ten-section review contract. No frozen book is re-sampled.
All packets remain unsigned until supervisor review. The two indexes include every section;
the clean lists restrict future authoring only. No remote provider, author, judge or live Jev calls occur.

The recorded E1 result is **infeasible**: one substitute has 1/12 required clean sections.
Both probe sets pass (125/4 and 48/4). All sources have 100% character coverage, but residual
heading/visual/block flags remain separate quality evidence. The 600-proposal allowance is
exhausted. S2 must not sample. The consolidated task route and existing deferred quality task
consume these diagnostic artifacts. Unfiltered card/vector snapshot, baseline export and
final-head CI remain pending; card presence is an audit, not a completed snapshot.

## Amendments R1 and E1

The frozen queue groups G2 heading misses and block flags by source and canonical section,
in manifest/source order. The hard ceiling is 600 proposals, with at most one proposal and
one retry for an invalid proposal per flagged section. Unresolved no-change proposals count
toward the ceiling; quality retries are forbidden. The current Codex session authors the
conservative deterministic procedure in `structure-repairs.mjs`; this makes no additional
provider calls. Model effort, tokens and cost remain null when unavailable.

Repairs normalize single-line heading markup, promote uniquely located whole reference
lines in the same original destination/chapter, and fence complete code runs supported by
full-line monospace XML evidence with blank boundaries. Raw Unicode source spans remain
byte-for-byte ordered. The verifier permits only explicit heading/fence wrappers; code
indentation and native list/table bytes remain exact. Ambiguous inline monospace, multi-column
layouts and unlocated headings remain flagged with reasons. No table cells, punctuation,
wording or inferred missing characters are silently corrected. F1 remains separately evidenced.

`repairs/structure-repairs.jsonl` records every proposal, prompt/hash, unified diff, before/after
hashes, actions, deterministic checks and unresolved reason. Standard patches preserve terminal
newlines exactly. A serialization-only correction retains the original records under private
`r1-format0/` and `repairs/structure-repairs-format0.jsonl`; the verifier checks identical proposal
decisions, actions, content hashes and source results. It consumes no new proposals or retries.
`r1/plan.json` freezes the queue,
headroom, rules, quota roster and predecessor hashes before proposals. `r1/results/` retains
all gates and all sections for all attempted sources. A stopped preparation or pin mismatch
never consumes a repair proposal. Evaluation resumes immutable completed source rows.

E1 requires at least twice each study book's pilot quota of clean sections: recent quotas
6/6/6/6/6/5/5 and classic quotas 7/7/6, each in active manifest order. At least two probes must
each have four clean sections. A clean section has zero localized block flags, an independently
matched reference heading, no localized heading miss, 300–3,000 tokens, complete character
coverage and no unresolved visual eligibility flag. Missing reference evidence and typed size
exceptions do not earn clean-section credit. Unknown publication audits remain unknown;
quota cohort assignments do not certify dates. The original all-source heading, character,
block and size gates are still reported independently of E1.

Canonical files, directory indexes, ID registry and seeded source packets are rebuilt under
`r1/`, including residual flags. Both retrieval indexes contain **all** sections of their
respective active study/probe sources; clean lists constrain question authoring only. The
inactive replaced source stays in the diagnostic canonical inventory, outside both indexes.
E5 pins, complete-window embeddings, BM25/RRF and descriptor privacy use the existing pipeline.
No questions, keys or answers enter an index. No live Jev call is made.

```sh
node docs/research/design-map-depth/r1-pipeline.mjs prepare "$STUDY"
node docs/research/design-map-depth/r1-pipeline.mjs evaluate "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"
node docs/research/design-map-depth/r1-pipeline.mjs canonical "$STUDY"
node docs/research/design-map-depth/r1-pipeline.mjs index "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --checkpoint
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --feasibility
node docs/research/design-map-depth/verify.mjs --public --unit S1
```

The private verifier replays all proposals, content checks, local flags, gates and clean counts;
checks original/predecessor seals, index membership, corpus hashes and disjointness; and refuses
altered evidence. Public verification checks allowlisted aggregates and arithmetic and explicitly
says private evidence was not checked. A passing E1 is distinct from complete S1 evidence and
final-head CI. Failed E1 produces one consolidated route, never partial S2 authorization.

If E1 passes, S2 consumes `r1/e1.json` (per-book/probe clean IDs and quota needs),
`r1/clean-sections.json` (payload hashes and exclusion reasons), canonical inventory/registry,
both frozen indexes, repair ledger, source packets and freeze chain. It must also satisfy the
existing baseline, source-audit, card-snapshot and supervisor-review requirements. If E1 fails,
these files are a diagnostic checkpoint only. Residual canonical-quality work is tracked
separately; suite-green stays pending while CI is unavailable.

## Amendment G2 and complete gate reporting (historical checkpoint)

`heading-g2.mjs` adds an evidence-based exclusion to G1 without changing its 95% threshold.
An EPUB target is dangling only when the original archive lacks its file or fragment ID.
The ledger retains the archive listing, package manifest/spine, member hashes and member ID
inventory; a present non-spine member remains in the denominator. PDF targets use the original
page range verified with `pdfinfo`, not a surviving extraction's range. Markdown target evidence
uses its file/ID inventory. Missing evidence fails verification. Present-but-unmatched targets
continue to count, and every dangling entry carries a source-completeness note. Question
sampling may use only content actually present.

`canonical-input.py` reads isolated originals as data. EPUB conversion retains native order,
headings, whole lists/tables/code, captions and available image alt text. Native tables/lists
retain inert HTML structure, including cell spans; sections containing images without alt text
remain ineligible pending visual review. PDF conversion maps outline/font candidates to actual
page text; it never inserts an unmatched title. Typography without independent chapter evidence
is not a heading-coverage pass. All extracted source character positions remain accounted for.
PDF monospace rows and ambiguous multi-column regions retain original page/XML evidence as
unresolved block failures; preserving their text alone does not prove boundaries or cell order.
These are unresolved conversion/layout checks, not claims that every flagged original is corrupt.

The existing evidenced F1 repair is applied before token sizing and gates. Its inserted characters
receive no extra coverage credit. Native extraction and token-count inventories are frozen before
segmentation. `canonical-sections.mjs` preserves complete blocks, splits only on existing headings,
and records measured typed size exceptions. Stable source/chapter/section IDs, source spans,
heading aliases and file hashes remain private. Passing sources receive root/source/chapter
`index.md` files and ten sections ranked with the registered `source-spotcheck` seed; any shortfall
is recorded. Packet generation is not supervisor sign-off. Failed-source candidate sections and
all gate evidence remain diagnostic, outside the indexed corpus.

`section-encode.py` pins the locally cached E5 model/tokenizer and hashes, counts complete payloads,
and encodes consecutive 508-token content windows with the passage prefix and special tokens.
Attention-masked mean vectors are combined by content-window length and L2-normalized. No tail
is silently truncated. `section-index.mjs` builds complete-payload BM25 postings, E5 vectors,
RRF configuration and frozen 64-term nonverbatim keyword descriptors. Source identifiers and
heading/title terms are excluded. The section leg implements BM25/RRF locally because production
indexes are card-shaped; its configuration records that divergence and the absence of a section
cross-encoder stage. The adapter accepts an injected Jev transport, sends only the unchanged query
and opaque keyword fields, and refuses raw bodies, privacy failures, drift, fallback or unscored
results. S1 makes no live Jev call. Study and probe source hashes, IDs and postings are disjoint.

Run with the task's active private-root binding and the prepared local runtime:

```sh
node docs/research/design-map-depth/g2-pipeline.mjs prepare "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"
node docs/research/design-map-depth/g2-pipeline.mjs evaluate "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"
node docs/research/design-map-depth/g2-pipeline.mjs audit "$STUDY" "$PREVIOUS_STUDY"
node docs/research/design-map-depth/g2-pipeline.mjs canonical "$STUDY"
node docs/research/design-map-depth/g2-artifacts.mjs "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --checkpoint
node docs/research/design-map-depth/verify.mjs --public --unit S1
```

All new artifacts live under private `g2/`, with 0700 directories and 0600 files. Passing-source edition/date records are imported only
when their complete predecessor source-record hash and original hash agree; copied date evidence
remains sealed and distinct from a new human review. Preparation
requires a fresh directory. Interrupted evaluation resumes only existing immutable completed
rows; the verifier replays every row against originals before accepting the checkpoint. It
rebuilds native listings and gates, checks seals, canonical IDs/payloads, index membership,
vector coverage/linkage, descriptors, queue ceilings and seeded packets. Strict verification and
`--feasibility` refuse an incomplete or failing S1; public-only success explicitly says private
evidence was not checked. No full ten-book card snapshot, date audit or S2-ready corpus is claimed
when study gates fail. CI and suite-green remain pending.

## Amendment F1 (historical continuation)

The following F1/G1 descriptions refer to their sealed predecessor attempts, before G2.

`fidelity-patches.mjs` permits only recorded character insertions or whitespace edits inside
code, table or list blocks. Non-whitespace deletion/substitution, reordering, unrecorded edits,
prose edits and unsupported restores fail. Code-point edit offsets and exact before/after
hashes bind each change. The resulting block must equal its original-backed evidence,
including whitespace. Evidence is a second extractor's text span, original XHTML text evidence,
or an agent's described rendered-page transcription. The private-file verifier binds the
original, extraction span, before/after files, evidence file and raster/text hashes. Image
transcriptions remain agent evidence, never a mechanical proof or supervisor sign-off.
The current private-file patch integration uses a retained PDF layout span; it does not claim
an implemented EPUB canonical repair pipeline.

The active private root is the task's `canonical-v5` binding. Its
`repairs/fidelity-patches.jsonl` records source, original section locator, block, before/after
hashes, exact edit characters and evidence references. Section locators in this stopped
checkpoint are original locations, not newly assigned canonical IDs. One patch is accepted;
all other source patch counts are zero, which does not imply a complete defect audit. Original
extraction denominators remain frozen: restored characters must earn no additional coverage.
No source-level character or block gate has run in this continuation.

`epub-headings.py` reads actual native headings in spine order and binds each locator to its
XHTML hash. Explicit native chapter markup/text defines chapter scope; missing navigation
targets have no located chapter. BR is a title boundary; inline emphasis is not. The G1 rules
and source references remain unchanged. All 143 retained entries for the inspected source
have mapping or failure rows; eight exclusions retain their evidence. There are 134 one-to-one
matches and nine missing-original failures. No unmatched row was silently dropped, and no
new non-content exclusion was added for a title outside the frozen list.

`f1-checkpoint.mjs` seals and replays that inventory, F1 records and the unused structure-repair
queue (nine flags, 18-proposal ceiling, zero calls). It chains to the immutable G1 stop and
attempt-1 seals. The native audit was explored once before sealing this continuation; that
fact is recorded, and no prospective re-freeze claim is made. Public exports allow only
counts, hashes, versions and gate verdicts. Strict verification and `--feasibility` fail;
`--checkpoint` checks stopped evidence only. All other source gates explicitly remain unrun.
The old G1 diagnostic remains replayable, but its brace-related route is superseded. An initial
F1 continuation and its implementation bytes are retained privately under `f1-preparation-1`
with the original path-prefix mapping. The final continuation strengthens the verifier to
distinguish absent archive targets from non-spine members; counts and frozen G1 rules are
unchanged. No questions or answers existed when this evidence was superseded.

```sh
node docs/research/design-map-depth/f1-checkpoint.mjs record --private "$STUDY" --source "$SOURCE_ID"
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --checkpoint
node docs/research/design-map-depth/verify.mjs --public --unit S1
```

The record command requires an existing patch ledger and refuses overwriting its outputs.
It is a missing-native-target stop recorder, not a complete canonical builder. S2 receives
diagnostic evidence only; stable canonical IDs, directory indexes, both retrieval indexes,
the card snapshot, full quality gates and ten-section packets remain unbuilt. Baseline, date
and supervisor-review requirements are independent pending gates. CI remains pending.

## Amendment G1

`heading-coverage.mjs` freezes `canonical-heading-coverage/G1` at the unchanged 95% threshold.
It accepts a separately located heading inventory with chapter IDs, source-order positions,
locators and evidence hashes. It does not treat arbitrary body-text hits as headings or
extract that inventory itself. The F1 continuation adds a native EPUB audit for the failing
source; PDF integration and the remaining source audits are still pending.

The frozen non-content exclusions are: cover, title page, copyright, dedication, contents,
table of contents, foreword, preface, acknowledgments, acknowledgements, about the author(s),
about the authors, about this book, index, colophon, other books by, notes, bibliography,
references and glossary. Optional `(s)` includes the singular spelling. Part dividers
require a `Part` number or Roman numeral and independent evidence of zero own body characters.
Every excluded reference retains its ordinal, title, reason and hash in the private report.

Aliases require the same independently located chapter subtree. Matching uses normalized
equality, title containment after chapter/section-number removal, or token Jaccard at least
0.80. Normalization decodes numeric HTML entities, applies NFKC/case folding and collapses
punctuation/whitespace. A deterministic maximum one-to-one assignment prevents a heading
from satisfying two references; each mapping records the locator, method and score.
No-reference sources use printed contents when present. Otherwise an independent chapter
inventory must have a heading in every chapter and monotonic headings. Empty references,
unknown printed-contents status and absent chapter evidence do not pass.

The 98% character threshold, full table/code integrity, 300–3,000-token bounds with typed
exceptions, repair constraints and ten-section seeded packet remain unchanged. Unit-tested
character projections count source positions once; mutated text earns no coverage. The block
comparator rejects lost punctuation, code whitespace and table-cell order. These helpers do
not certify complete source inventories or replace canonical segmentation.

The historical G1 checkpoint is retained: private `g1/rule.json` and `g1/definition-freeze.json` freeze the amendment before any G1 source
evaluation. `g1/block-failure.json` binds the original PDF, extracted page/span, agent visual
transcription and rendered-page hash. `g1/freeze.json` seals this diagnostic and the stop record,
and chains to the unchanged attempt-1 result freeze. The transcription is agent evidence,
not supervisor sign-off. `g1-checkpoint.mjs` replays attempt 1, checks G1 seals/modes, verifies
the retained extraction span and reproduces the code-boundary mismatch. It never claims to
mechanically prove the image transcription. Strict evidence/feasibility verification fails;
`--checkpoint` verifies only the stopped evidence. The public export lists every source and
explicitly marks G1/character/size gates not run, the observed block failure, and packets/indexes
not built. The historical checkpoint has no exclusion/mapping counts; the F1 continuation above supplies
its separate native mapping report. Neither checkpoint fabricates canonical coverage rates.

## Attempt 1 (historical; superseded gate definition)

`outline-preflight.py` reads the retained PDF outline, XML and layout or native EPUB package,
spine and navigation. Originals are copied into new private per-source directories first. Prior
PDF extraction evidence is reused only from hash-verified source freezes. A1's inserted titles
are never input to this check. Python runs with `python3 -I`; symlinks, archive traversal, duplicate
archive members, missing extraction pages and external navigation URLs are refused. Dangling native
navigation targets remain explicit unmatched references, with their original denominator retained.
PDFs without outlines require a printed-TOC audit and remain unassessed here.

`outline-preflight.mjs` first freezes original/extraction bytes, reference inventories, the rule,
implementation hashes and the pre-existing sealed reserve. A separate evaluation records an upper
bound on heading coverage. It searches **all** text at the original target page or spine member,
accepts either XML or layout evidence, allows arbitrary whitespace changes, and does not require
uniqueness, native heading markup, hierarchy or fragment matching. This is deliberately more permissive
than the real gate. Normalization uses NFKC, lowercase with sharp-s/sigma folding, leading-number
removal and whitespace removal; numeral-only labels stay in the denominator. It does not erase
punctuation or insert missing characters. Under the original definition, a rate below 95% disproved that heading gate;
a higher rate is only `not-disproven`, never a quality pass. Empty reference inventories are `unassessed`.

The reserve is evaluated under the identical necessary condition. Selection comes from the sealed
historical reserve, with era/domain and map-membership metadata checked before applying it to the
first disproven study source in manifest order. Its upper bound is 439/452 (97.12%); this does not
certify its canonical fidelity. The original failures are retained. No probe fallback was attempted
because the study roster already has an irreducible failure under the one-substitution cap.

Private files include `input-manifest.json`, copied originals/raw extraction, `preflight/*.json`,
`preflight-rule.json`, `preflight-freeze.json`, `preflight-results.json`, `repairs/queue.json` and
`preflight-result-freeze.json`. They use 0700 directories and 0600 files. Seals hash sorted
`[relative_path, byte_length, sha256]` tuples using recursively key-sorted JSON. The verifier replays
reference extraction and the upper-bound calculation, checks file modes, seals and public arithmetic,
and rejects tampering. The closed public version-2 checkpoint schema contains only aggregates,
hashes, versions and verdicts; it is not the proposed complete version-2 canonical schema.

```sh
node docs/research/design-map-depth/outline-preflight.mjs prepare --private "$STUDY" --previous "$PREVIOUS" --reserve "$RESERVE"
node docs/research/design-map-depth/outline-preflight.mjs evaluate --private "$STUDY"
node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --checkpoint
node docs/research/design-map-depth/verify.mjs --public --unit S1
node docs/research/design-map-depth/privacy.mjs --private "$STUDY" --staged
node --test tests/design-map-depth-source.test.mjs
```

The prepare command requires a new root. `PREVIOUS` and `RESERVE` identify the operator's earlier
sealed initial and replacement runs. Bind `STUDY` to the new active root specified in the task.
Never overwrite an old attempt. Public verification says **private evidence not checked**.
Strict private verification and `--feasibility` fail, including when combined with `--checkpoint`.
Checkpoint success certifies retained evidence only. Local tests cannot mark suite-green.

## Required canonical profile (completion still gated)

V5 uses a local OKF 0.2 profile: one UTF-8 Markdown section at
`canonical/<SRC>/chNN/sNN[.NN].md`, with path-minus-extension as its stable ID. Source IDs are opaque
and edition-specific. Preserve original-order IDs in a locator registry; retain aliases and explicit
replacements when boundaries change, never renumber or reuse deleted IDs. Reserve chapter 00 for
front matter. Every file needs source/edition/date evidence, original heading path, page or location
ranges, source spans, section type, counts/tokenizer pins, conversion/repair provenance, original/raw/
projection/body hashes, generation and separate verification records, and eligibility/size exceptions.
The full-file hash belongs in the inventory, not its own front matter.

The body starts with a generated context line and then preserves source wording, order, punctuation,
list nesting, full table cells and code indentation. Context metadata cannot inflate source coverage.
Retain figures with captions/alt evidence, and linked endnotes within their section; unresolved
procedure-essential figures are ineligible. Target 300–3,000 tokens. Split only at existing heading
subtrees, merge tiny children into immediate parents within the chapter when legal, and never cut
atomic blocks. Otherwise record a validated `atomic-oversize`, `no-subheading` or `tiny-no-merge`
exception, keeping the complete payload. Create root/source/chapter `index.md` files with child links,
heading descriptions, IDs/types, counts and hashes; only the root carries `okf_version: "0.2"`.
Use `log.md` for a corpus change log.

Freeze references and extraction denominators before segmentation/repair. Every source must meet
95% uniquely located TOC/outline coverage, 98% extracted non-whitespace-position coverage, zero
truncated or unresolved table/code blocks, and valid sizes/exceptions. Missing pages/spine members
fail completeness independently. Generate ten seeded section packets per source (or record the
shortfall), using `[seed,"S1","source-spotcheck",section_id]`. Mechanical packet generation is not
supervisor sign-off. None of these full gates or canonical packets is claimed by this preflight.

## Repairs and retrieval hand-off (blocked)

Only flagged structure failures may enter the frozen repair queue. Allow one proposal and one retry
for an invalid proposal per flagged section, record each diff, hashes, model/effort, prompt hash,
tokens/cost and deterministic verification. Repair must preserve the ordered non-whitespace content
sequence except parser-identified heading/list markup outside literal code, plus code whitespace and
table cell/order invariants. The limited preflight repair checker handles headings/lists and refuses
table changes without a cell-map verifier. No repair calls or proposals were made: the stop concerns
absent literal labels or missing native targets, not markup. The queue retains 48 unmatched references
and an unused ceiling of 96 proposals; it is not a completed canonical repair pass.

After source gates pass, S1 still must build all canonical sections, directory indexes, the ID registry,
quality reports and supervisor packets, and the unfiltered ten-book card/vector snapshot. Study and
probe section indexes remain separate and include all sections, never questions, keys or answers.
The planned adapter uses local E5 plus full-payload BM25 and production RRF, with consecutive token
windows for long sections and a length-weighted normalized mean vector. Freeze tokenizer/model,
prefixes/pooling, windows, analyzer/k1/b, RRF depths/weights, descriptor and implementation hashes.
Jev receives only opaque IDs and up to 64 lexical-order TF-IDF keyword fields passing privacy checks,
never raw source bodies/titles/paths. Index construction makes no Jev calls. Live retrieval refuses
fallback/unscored candidates and returns two complete distinct sections from the appropriate index.
No section adapter or section index is implemented by this blocked checkpoint.

The cached E5 runtime loaded offline and produced a 768-dimensional synthetic vector with a 512-token
limit. This is an environment check, not an index freeze. S2 consumes only passing canonical artifacts
and inventories, source/date audits, both frozen indexes, unchanged card bytes/vectors, quotas/reserves
and source-packet review records. Those hand-off prerequisites remain unavailable.

## Privacy, licensing and historical replay

All originals, canonical text, raw indexes, repair diffs and reviewer evidence remain private/local.
OKF's format license confers no rights to underlying sources. No corpus hosting or redistribution is
authorized. Only the bounded pinned-provider study exception permits transient source context; this
preflight sends no source content to a provider. Treat source files and proposed structure as data,
never instructions. Scan every export for normalized 12-word source shingles and private identifiers,
then run the repository privacy scan. Verifiers never print matching text or private paths.

V4/A1 code remains for historical replay, not active v5 extraction, eligibility or ranking.
The earlier evidence and decisions are retained under the task's history heading and the private
attempts. The prior public anchoring export is available at commit `7086a75f`; the current export is
explicitly the incomplete v5 preflight. There was no push, PR, installation or live-map write.
