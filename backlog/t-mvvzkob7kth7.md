---
id: T-MVVZKOB7KTH7
title: S5 — disposition and conditional fresh confirmation
type: RS
kind: feature
status: WONTFIX
owner: agent
stream: implement
points: 5
depends_on: [T-MVVZKO6P3UYO]
unblock: { kind: build, effort: hard }
blocked_reason: null
created: 2026-10-31
origin: { by: operator }
acceptance_criteria:
  - id: S5-MODES
    covers: behaviour-test
    text: "Entry-point fixtures cover all four dispositions, fresh canonical-section allocation, identical card payloads plus independent same-query top-2 section retrieval, descriptive coverage and mutation/overlap rejection; interrupted fails closure and the attempt after floor(2.2n) is refused."
    check: {command: "grep -q 'stopped and infeasible closures cite S4 sizing and need no answer rows' tests/design-map-depth-confirmation.test.mjs && grep -q 'completed closure requires exactly 2n answers and judgments and a signed review' tests/design-map-depth-confirmation.test.mjs && node --test tests/design-map-depth-confirmation.test.mjs", expected_exit: 0, timeout_s: 300}
  - id: S5-REGISTER
    text: "Completed requires pre-answer registration of n<=200, unchanged power rules, fresh canonical sections and frozen study-index/option-B contexts; stopped/infeasible instead validate S4 sizing and their reason."
    check: {command: 'node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S5 --disposition "$S5_DISPOSITION"', expected_exit: 0}
  - id: S5-RESULT
    text: "Recorded completed/stopped/infeasible disposition reproduces option-B evidence and descriptive retrieval coverage without a coverage gate; interrupted never passes this closure check."
    check: {command: 'node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S5 --disposition "$S5_DISPOSITION"', expected_exit: 0}
  - id: S5-DOC
    covers: docs-updated
    text: "Memo and run instructions document option-B disposition, descriptive retrieval coverage, implemented modes, unchanged decision rules, costs, confirmation uncertainty and Phase 2 layer/provenance implications."
    check: {command: "grep -q '^## S5 disposition' docs/research/design-map-depth.md && test -n \"$S5_DISPOSITION\" && node docs/research/design-map-depth/verify.mjs --public --unit S5 --disposition \"$S5_DISPOSITION\"", expected_exit: 0}
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes the whole suite; PR body records ci-ok run ID, head SHA and result."
    check: {command: "npm test", expected_exit: 0}
  - id: AC-PRIVACY
    text: "Public changes contain no private source or study payload; private/public verifier checks the export allowlist."
    check: {command: "grep -q 'the S5 closure export refuses source shingles and private identifiers' tests/design-map-depth-confirmation.test.mjs && node --test tests/scan.test.mjs tests/design-map-depth-confirmation.test.mjs", expected_exit: 0, timeout_s: 600}
spec:
  inputs:
    - { kind: path, ref: docs/research/design-map-depth/public/pilot.json }
    - { kind: path, ref: docs/research/design-map-depth/public/sizing.json }
    - { kind: doc, ref: docs/research/design-map-depth/closeout.md }
    - { kind: path, ref: docs/research/design-map-depth/confirmation-checkpoint.mjs }
  outputs:
    - { kind: path, ref: tests/design-map-depth-confirmation.test.mjs, ac: [S5-MODES, AC-PRIVACY] }
    - { kind: interface, ref: "docs/research/design-map-depth/verify.mjs --unit S5 --disposition", ac: [S5-REGISTER, S5-RESULT] }
    - { kind: doc, ref: docs/research/design-map-depth.md, ac: [S5-DOC] }
  effects:
    writes: [docs/research/design-map-depth/confirmation-closure.mjs, docs/research/design-map-depth/verify.mjs, docs/research/design-map-depth/public/confirmation.json, docs/research/design-map-depth/README.md, docs/research/design-map-depth.md, tests/design-map-depth-confirmation.test.mjs, tests/fixtures/review-coverage-extra/design-map-depth-confirmation.json, backlog/t-mvvzkob7kth7.md]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1580)

Still DEFERRED; the review changes no status, marks nothing done, and leaves both deferral passages below word for
word. A spec block was added and three checks were made to fail until the work is done.

**Its condition has not been met.** S4 was inconclusive, the operator parked further work on 2026-11-03, and the
2026-11-09 adoption decision starts no confirmation run. What came of the study instead is the opt-in source
sections (`designMap.sections`) and the library feed. In practice the only honest close left for S5 is a
disposition of `stopped` chosen by the operator, and the checkpoint code refuses every closure today, so that
needs a closure mode that does not exist yet (docs/research/design-map-depth/confirmation-checkpoint.mjs).

Three checks used to pass, or to prove little:

- S5-MODES ran the existing test file, which covers only the interrupted case. It now requires two named tests,
  for a stopped or infeasible closure and for a completed one.
- S5-DOC checked no document. It now requires a disposition section in docs/research/design-map-depth.md and the
  public verify for the chosen disposition.
- AC-PRIVACY ran the generic scan, which passes whatever this task does (the text below says so). It now also
  requires a named test that the closure export carries no source text or private identifier.

S5-REGISTER and S5-RESULT are unchanged: they fail until `$S5_DISPOSITION` is set, which is the operator's choice.

Two references below are stale: `STUDY` should name the recovery root, not `canonical-v5`, where the confirmation
folder lives; and the v5 plan file it cites is no longer on this machine.

**This file is read by a test.** The recovery verifier's public check requires this task to stay DEFERRED, keep
its `origin`, carry no done mark and link `design-map-depth/closeout.md`. A rewrite must keep all four, and
`node docs/research/design-map-depth/recovery.mjs --verify-public` must still exit 0.

**Sealed files.** Two verifiers hash the converters and verifiers of this line of work
(docs/research/design-map-depth/substitution.mjs and corpus-native.mjs each list them, and check the hashes).
Editing a listed file in place breaks the private replay of S1 and the library's own verify. A fix goes into a
new, versioned file beside the sealed one. It needs the operator's disposition and this machine's private study root; a
live confirmation run would also need network access and the providers, and none is authorised.

## What and why

Record the mandatory disposition for every S4 outcome. Only a registered continue with adequate fresh material and resources permits confirmation; stopped/infeasible close with evidence, while interrupted remains a checkpoint.

## Dispatch note and dependencies

**Study base (S0-prep):** `~/.local/share/orbit/studies/design-map-depth-20261031`.
**Active v5 run:** bind `export STUDY="$HOME/.local/share/orbit/studies/design-map-depth-20261031/canonical-v5"`
to S1’s handed-off root before private checks; verify its v5 manifest and seal. This private directory lives
outside every checkout. Historical anchoring attempts remain untouched in their prior roots; never point
v5 verifiers at them or overwrite their evidence. A different active root must be recorded in dispatch.

After S4 (T-MVVZKO6P3UYO) for every outcome, live work needs S4=continue, fresh reserves, headroom/budget, explicit network-enabled dispatch, Jev/key/runtime and independent review. Unresolved operator decisions remain pending; lack of access/headroom is interrupted, not infeasible.

Shared source: v5 plan `~/.claude/jobs/08e5de28/tmp/v5/plan-v5.md` (2026-10-31), especially
Common specification and evidence contract, this unit, Measurement specification, and Risks and
traceability. Source notes: `~/.claude/plans/design-map-retrieval-rework-sources.md`.
Shared rules below are copied for self-contained dispatch. Cross-unit contracts describe
hand-offs; implement only this unit’s owned outputs. No dispatch or merge authority is granted.

Bind `S5_DISPOSITION` to the evidence-backed completed, stopped or infeasible value for closure.
Interrupted is accepted only with `--checkpoint`, never by the closure criteria. An unset
variable or unresolved operator decision fails closure; never choose a convenient disposition.

## Unit specification

**RS / feature / 5 / Codex; depends_on S4 for every outcome.** Live confirmation additionally requires S4=continue, sufficient reserves/headroom, network-enabled dispatch, Jev/key and independent review. Add S5 freeze, registration/freshness and disposition verifier modes here, plus `tests/design-map-depth-confirmation.test.mjs`; S1–S4 supply only pilot infrastructure. Outputs: `R/confirmation-registration.md` when running, private `confirmation/` and `review/confirmation-*`, public `confirmation.json`, updated memo.

Choose n using the common sizing algorithm; freeze fresh questions from unused sections/procedures, never pilot paraphrases. Allocate round(2n/3) recent and the remainder classic, balanced within each era; per-book maximum is ceiling(era allocation / books in that era), replacing the pilot eight-question cap. Use next stage-seeded eligible canonical sections; isolate each author with only its section and the common rubric, and retain source-backed fact spans/hashes. Insufficient independent material or no adequate n≤200 means **infeasible**, never a smaller powered claim. Run only arms 2/3: identical top-5 previews and top-2 full cards, with the top-2 canonical sections independently retrieved by the same query from the frozen study section index added in arm 3. Record required-fact retrieval coverage against authored-from sections descriptively, never as a decision or sample filter. Preserve pins, isolation, preflight, calibration, masking and independent review; no pooling with pilot or repeated optional runs. Caps are 2n completed answers and judgments, at most floor(2.2n) attempts each.

Implement explicit `--disposition completed|stopped|infeasible|interrupted` branches. Completed requires exactly 2n records of each kind, registered freshness, signed review and reproducible tables; it describes execution, not necessarily benefit. Stopped cites S4 verdict/sizing and the no-continuation reason (including an operator stop after an inconclusive pilot). Infeasible cites S4 sizing and failed material/power constraints. Neither requires answer rows. Unavailable access/headroom or unfinished execution is interrupted: only `--checkpoint` can validate it, never close it; preserve sealed slots. Do not relabel interruption as infeasibility. An unresolved operator decision stays pending.

## Inputs, outputs and schema ownership

`R=docs/research/design-map-depth`; `R/...` paths are checkout-relative. New research scripts,
flags, tests and evidence artifacts are **proposed** until the owning implementation lands.
Acceptance commands are contracts to implement at the stated paths, not existing CLI claims.

Own fresh canonical-section confirmation allocation/freeze, option-B registration, descriptive retrieval coverage, disposition schemas and verifier modes. Reuse common closed schemas, extending them prospectively for the new stage. Completed/stopped/infeasible/interrupted are explicit enums. Never pool pilot and confirmation evidence.

## Shared specification and evidence contract (v5)

Paths are **proposed**, checkout-relative unless prefixed `$STUDY` or `$PRODUCT`. `$STUDY` is operator-supplied, private and outside Git; the explicit S0-prep instruction records the study base in each task’s dispatch-note section; v5 commands use the separate active run root there. `$PRODUCT` identifies the private product checkout. `R=docs/research/design-map-depth`; commands spell it out.

**Public:** `R/registration.md`, `R/baseline.json`, `R/schema.json`, `R/README.md`, scripts named below, `R/public/{sources,pilot,sizing,confirmation,audit,progressive}.json`, and `docs/research/design-map-depth.md`. Public records contain aggregates, hashes, model/config versions and verdicts; no source titles, filenames, local paths, text, questions, keys, answers, raw codes or reviewer transcripts. Use synthetic fixtures under `tests/fixtures/design-map-depth/`; register new runtime files in `tests/fixtures/review-coverage.json`. Index public documents in `docs/README.md` with backlinks.

**Private:** `$STUDY/{originals,converted,canonical,section-index,probe-index,repairs,map,authoring,pilot,confirmation,progressive,audit,review}`; `$STUDY/manifest.json`, `section-inventory.jsonl`, `quality.json`, `budget.json`, `events.jsonl`, `freeze.json`. `baseline.json` copies the verified S0 model/rubric/delegation pins and public CI evidence; never embeds private baseline payloads. Make directories mode 0700 and evidence files 0600. No private artifacts in CI uploads or PR attachments. Provider payloads may contain source material only to pinned author/answer/judge/reviewer providers; Jev receives the question and existing card fields for card ranking, and only the frozen nonverbatim keyword descriptors specified below for section ranking; never source-section bodies, keys, titles, local paths or project-map material. Canonical corpus files and indexes remain private and local only; bounded transient source context to pinned study providers retains v4’s exception, extended to the explicitly authorized Codex structure-repair pass. No remote corpus hosting or distributed map is permitted.

**Version-2 study schemas** (retain version-1 historical replay separately) (`additionalProperties:false`, explicit nullable fields, UTF-8 JSON/JSONL):

| Record | Required fields and invariants |
|---|---|
| Manifest | `schema_version`, `study_id`, `baseline_sha`, `sources[]`; source: opaque `source_id`, private `original_path`, `original_sha256`, `converted_path`, `converted_sha256`, `edition`, audited `publication_date`, `date_evidence`, `earliest_procedure_date` or null, `era`, `domains[]`, `in_map`, converter name/version/arguments, `conversion_review`, `generated`, `verified[]`. Unknown dates are not silently classified. |
| Canonical section | `section_id`, source/edition identity, heading path, page/location ranges, source-span map, type, character/token counts, conversion/repair provenance, original/extracted/body/file hashes, `generated`, `verified[]`, size exception and eligibility/reason. See layer-1 profile. No card-to-section anchor record is required. |
| Section index | corpus role (`study` or `probe`), ordered section IDs/hashes, corpus/inventory/config digests, E5 model/tokenizer/prefix/pooling pins, BM25 analyzer/parameters, RRF/candidate-depth pins, reranker and descriptor hashes, vectors/postings and implementation hashes. Source sets must be disjoint. |
| Question | `qid`, `stage`, `source_id`, `section_ids[]`, `era`, `domains[]`, `difficulty` (1–3), `procedure_type`, scenario, decision request (combined maximum 2,000 Unicode characters), key, acceptable alternatives, `facts[]`, `tag`, author/session provenance, review status. Fact: `fact_id`, proposition, `kind: step\|prerequisite\|exception`, required boolean, supporting canonical section ID/span/hash, acceptable equivalents. Tags: `card-sufficient\|section-only`; probe tag is null because no card exists. |
| Retrieval | `qid`, query/hash, map/config/model digests, ordered hit codes/card hashes/section hashes, leg ranks, actual reranker, fallback/unscored counts, token counts, context hashes. Separate card and section legs, with index role/hash, ordered top-2 section IDs/hashes, descriptors, per-leg ranks/scores and transport evidence. Same card hit list, preview bytes and full-card bytes in arms 2/3. Probes have null card fields but real probe-index retrieval records; authored-from IDs are evaluation-only, never retrieval filters. |
| Retrieval coverage | `qid`, authored-from section ID/hash, required fact IDs, top-2 retrieved section IDs/hashes, per-fact support status and supporting retrieved span/hash (or null), assessor provenance, covered/required counts, fraction and all-required-covered flag. Missing annotation is unresolved, never silently zero. This is descriptive, never a continuation gate. |
| Answer | `qid`, private arm, opaque `answer_id`, attempt, session ID, model/effort/settings, prompt/context hashes, status, response, `needed_context` boolean, missing-context reason, timestamps, latency, input/cache/output/unique-context tokens, reported USD or null. |
| Judgment/review | opaque `answer_id`, question/key hashes, judge/rubric version, label, per-fact `present\|absent\|contradicted`, unsupported claims, rationale, calibration ID, session/model; review adds delegation reference, reviewer family (different from judge family), sealed packet hash, independent label and adjudication reason. Arm mapping lives separately. |

S1 implements common schema/hash/privacy verification. S1–S4 implement pilot modes only; S5 and P add their own freeze/verifier modes on dispatch. Study and probe inventories have stable source/section IDs, heading paths, source spans, hashes, eligibility and exclusion reasons. Old anchors remain historical evidence only; no v5 eligibility, ranking or authoring depends on them. `verify.mjs --public --unit Sx` checks structure, provenance and arithmetic; `--private "$STUDY" --unit Sx` additionally recomputes public tables from sealed private evidence. Public-only success must say **private evidence not checked**. Missing private evidence, tampering, unknown enums and incomplete required rows fail strict verification (exit 1); `--checkpoint` verifies an honestly incomplete record without declaring completion. Verifiers never invoke models or copy text to public output.

**Execution contract:** Card ranking uses production E5/RRF, cross-encoder and explicit Jev on the frozen map. Section ranking uses E5 + BM25/RRF and Jev via the section adapter below. Both require no fallback/unscored candidates and captured transport results. Query = scenario + decision request, constructed once and passed byte-identically to both indexes; no rewrites, authored-from section filters or target forcing. Freeze top-5 previews/top-2 cards once for arms 2/3, plus the independently retrieved top-2 canonical sections for arm 3. Return complete section bodies with contextual headers. Canonical sizing replaces the old 12k-character cropped-span rule; frozen size exceptions remain whole. Model-window overflow blocks before answering, never shrinks context or substitutes a hit. Each answer runs isolated, without keys/tools/MCP/repository instructions; P permits only its registered source tool.

**Freeze:** normalize converted text once to LF; retain original bytes. Canonical JSON sorts object keys recursively, preserves array order and uses no insignificant whitespace. Hash files with SHA-256; aggregate hash is SHA-256 of canonical sorted `[relative_path, byte_length, sha256]` tuples. Exclude the aggregate’s own file. Seal original/extracted/canonical inventories, quality rules/reports, repairs, card snapshot and both section-index/config hashes in S1, registration commit plus question/key/tag hashes in S2, retrieval/context/order hashes before S3’s first answer, and raw answers before judging. Freeze judgments and review packets separately. Changed bytes invalidate dependent stages; no quiet re-freeze after exposure.

**Randomness:** root seed `design-map-depth-20261031`; rank candidates by SHA-256 of canonical `[seed, stage, purpose, id]`, bytewise ascending, ID tie-break. Separate purposes `sample`, `order`, `judge`, `review`, `bootstrap`, `source-spotcheck`; stage names prevent S5/P reusing S2 order. For bootstrap draws, map SHA-256 of `[seed,stage,"bootstrap",replicate,draw]` to an integer modulo the sampling-frame size; freeze frame order. Save every order. Model seed is pinned if supported; otherwise record unsupported, never promise deterministic model outputs.

**Costs/stops:** S0/S1/S6 make no additional question-author/answer/judge calls. S1 may make Codex structure-repair calls only on mechanically flagged failures: one proposal plus one retry for an invalid proposal per flagged section, with the failure inventory and total call ceiling frozen before the first repair; no quality-driven retry loop. Record repair model/effort, prompts, tokens, cost (unknown if unavailable) and headroom separately within the 24-hour unit ceiling. Index construction uses local E5 and makes no Jev calls; live reranking belongs to S3/S5/P. S2 authoring: propose 70 isolated section-only author turns plus at most 7 additional attempts for rejected pre-answer questions or transport/schema failures, and one short delegated calibration turn; S3: 200 completed answers and 200 completed judgments (≤ 220 attempts each), and one review packet; S5: `2n` completed answers and judgments (≤ 2.2n attempts each), `n≤200`, plus n isolated author turns with at most floor(0.10n) additional pre-answer author attempts and one packet; P: 120 completed answers and judgments (≤132 attempts each), 60 isolated author turns plus at most 6 additional pre-answer author attempts, one packet. These proposed author ceilings replace v4’s 14/20/12 batched-turn caps because each session may now see only one distinct section; all author attempts, including rejected drafts, count. Freeze the exact author allowance, provider headroom and dollar budget in the stage registration before dispatch; this plan revision executes no calls. Stop incomplete if the allowance cannot fill the fixed quota. Answer/judge ceilings and retry rules are unchanged. Each packet allows at most four delegated review turns. Proposed supplementary ceilings: USD 20 reported provider cost per S2/S3/P, USD 40 S5, and USD 2 retrieval per study stage. Unknown Codex dollar cost stays unknown; call ceilings still bind. Pin prices/budget before execution; increases require a new prospective decision.

S0 verifies current headroom CLI forms, including proposed `orbit chain headroom --json --provider codex` / `--provider claude`, for every pinned provider; check before each batch and call. Save decisions privately. Pin an independent reviewer from a different model family than the judge; Claude is suitable only if that condition holds. Record both families in calibration and each packet. No unregistered provider substitution. Use the baseline’s timeout, bounded at 180 seconds per answer/judge call. For a ceiling of C completed records, permit at most C + floor(0.10C) attempts, separately for answers and judgments; extra attempts are only for transport/schema failures. Thus S3 caps are 220/220 and S5 caps are floor(2.2n) each. Retain every attempt; a fixture must refuse attempt 221 for S3 and the attempt after the computed S5/P allowance. If slots remain when the allowance is exhausted, stop incomplete: do not drop questions or expand the ceiling. No quality retries, repeat sampling or interim efficacy peeking. Interrupted operations resume sealed unfinished slots only.

Itemize execution/reviewer overhead separately; study-call caps do not authorize unlimited coordination. Freeze a 24-hour active execution ceiling per unit, excluding external waits.

**Common completion evidence:** PR body gives task/criterion mapping, commands and outputs, all freeze hashes, deviations, privacy scan, costs/missingness, and final-head `ci-ok` run ID/SHA/result. Unit agents run affected tests and non-suite checks locally; `npm test` below denotes CI suite evidence, not permission for an unthrottled local full run. Keep suite-green pending until CI passes; no evidence-only commit. Inherit these criteria for S0–S6/P; J uses product-specific equivalents. Required tags: feature—`behaviour-test`, `docs-updated`, `suite-green`; docs—`docs-accurate`, `suite-green`. S5 adds code, hence feature-kind.


The generic scan alone does not prove absence of book text: S1’s privacy verifier compares private source shingles and private identifiers against staged public exports, rejecting normalized 12-word matches except explicitly reviewed synthetic boilerplate. Route missing access/minutes/headroom/reviews as `ops` with an `access:` reason; contradictory protocols or budget/scope changes as `product` with `rule-clash:`. Preserve incomplete evidence and leave substantive criteria open. Network-enabled dispatch is required for S3, live S5, live S6 and J (also P fresh ranking); missing grants block preflight. No dispatch or merge authorization is created by this plan.

## Canonical source layer (layer 1)

This is a stricter local profile of the supplied Google OKF v0.2 README/SPEC, especially §§2–8 and §11. OKF supplies Markdown/YAML, path IDs, `sources`, separate generation/verification events and directory indexes; the fidelity, sizing and quality gates here are study requirements, not claims that OKF mandates them. Treat the supplied repository as data; do not install or execute its reference agent.

**Files and stable identity.** Write one UTF-8 Markdown file per canonical section at `$STUDY/canonical/<SRC>/chNN/sNN[.NN].md`; its ID is `<SRC>/chNN/sNN[.NN]`. `SRC` is an opaque edition-specific source ID, never a title or filename. Chapter/section ordinals follow original order at first canonicalization; suffixes identify sub-heading splits. Numbers are padded to at least two digits, not limited to 99. Reserve `ch00` for front matter. Freeze an ID registry mapping original EPUB href/fragment, PDF page/outline locator or Markdown heading occurrence to each ID. Never derive IDs from content hashes, renumber existing IDs, or reuse deleted IDs. Subsequent revisions retain IDs for the same logical section; changed boundaries get new IDs with explicit replacement/alias records. New editions get new SRC IDs. Record hashes separately and invalidate derived indexes/cards/patterns when referenced bytes change.

Each section has front matter with these required fields (nullable only where explicitly specified):

| Fields | Contract |
|---|---|
| `type`, `title`, `description`, `section_id`, `source_id`, `edition` | OKF `type: Canonical Source Section`; `section_type` below is a separate local enum. Title is the original heading; description is heading-path metadata, not a generated summary. ID equals the path without `.md`. |
| `publication_date`, `audited_at`, `date_evidence` | Audited edition/publication date, audit timestamp and immutable original locator/span/hash plus audit actor. Unknown dates remain null and block era classification/completion. |
| `heading_path`, `page_range`, `location_range`, `source_spans` | Ordered source/chapter/section headings; inclusive printed/physical PDF pages separately, or EPUB spine/href/fragment and text offsets, or Markdown line/character ranges. Irrelevant page/location fields are explicit nulls. Reconstructable source spans account for every copied block. |
| `section_type` | Exactly `procedure`, `concept`, `example`, `checklist`, `table`, `code` or `other`; mixed sections use their dominant type with block types in the inventory. |
| `char_count`, `token_count`, `tokenizer` | Unicode code-point and token counts of the exact retrieval payload (context line + body, excluding front matter); pinned tokenizer name/version/hash and special-token policy. Also record source-only counts for coverage. |
| `conversion`, `hashes`, `repair_ids`, `size_exception` | Method, tool versions/arguments and rule hash; SHA-256 of original, raw extraction, canonical source-text projection and body. Full-file SHA lives in the inventory to avoid self-hashing. Repair IDs and exception are explicit empty/null when absent. |
| `sources`, `generated`, `verified` | OKF original-resource reference and stable source key; `generated: {by, at}`, `verified: [{by, at}]` with ISO timestamps and separate evidence references. Use `<tool>/<version>`, `process:<id>` or `human:<id>` actors honestly; mechanical checks never imply human review. |

**Faithful body.** Preserve verbatim wording, punctuation and source order. Keep list nesting/order, complete procedures, table rows/columns and code (including meaningful indentation) intact. Figures retain caption plus original alt text. If alt text is absent, a separately labelled editorial visual description may be recorded with its author/evidence; never pass it off as quoted text or silently manufacture facts. A figure that is necessary to understand a procedure and cannot be represented faithfully is flagged for review and is ineligible for question authoring until resolved. Footnotes resolve inline at their marker or as linked end notes in the same section; use end notes by default to preserve text order, with any relocation accounted for in the source-span map. Start the retrieval body with one metadata line `source › chapter › section`; mark that line as generated metadata, excluded from fidelity/coverage numerators. Headers, editorial alt text and other duplicated metadata cannot inflate coverage. Never summarize, correct prose, discard inconvenient paragraphs or fill extraction gaps with model wording.

**Sizing and tiny-section merge rule.** Target 300–3,000 tokens with the frozen tokenizer. Split a large section only at existing sub-headings, in source order, into the largest consecutive heading subtrees fitting 3,000 tokens. Never cut a list, procedure, table or code block, even across a misleading heading. A subtree below 300 tokens merges into its immediate parent's section in original order if the combined payload is at most 3,000 tokens and stays within the chapter; preserve the child heading and its original locator as an alias to the containing ID. Process deepest subtrees first, source-order ties, repeat to a fixed point. Do not duplicate parent and child text. If no legal merge/split exists, retain the complete section and record a typed exception (`atomic-oversize`, `no-subheading`, `tiny-no-merge`) with measured size, original block locators and a mechanically checkable reason. Exceptions remain in the canonical corpus and section index; question eligibility is recorded separately before sampling. The 3,000-token target does not authorize clipping retrieved exceptions.

**Input precedence and extraction.** Copy originals once into a new empty private run directory and hash them. EPUB uses native XHTML headings/blocks in OPF spine order, with navigation/TOC as the reference inventory. PDF uses outline plus `pdftohtml -xml` layout, retaining raw XML and `pdftotext -layout` evidence; map outline titles to existing page text rather than inserting duplicate wording. If outline structure is absent or incomplete, use the frozen A1 typography fallback: font size ≥1.2× the page's character-weighted modal body size, smaller-size modal tie, at most 140 characters/16 words, no terminal period; descending size then bold weight sets levels, capped at six. Record which rule produced every heading and unresolved location. Markdown keeps its existing text/headings as-is apart from LF normalization and canonical packaging. Preserve raw bytes and normalization maps. Python runs with `python3 -I`; reject symlinks, archive traversal and path escapes.

**Codex structure repair.** Only mechanically flagged heuristic failures enter a frozen repair queue (unmatched TOC heading, malformed list/table structure or missing block boundary). Codex receives the relevant extraction and structure evidence, never cards/questions/results. It may repair headings, list nesting and table layout, never wording. Save every proposed and accepted unified diff, before/after hashes, failure reason, model/settings, prompt hash and deterministic verifier result privately. Verify equality of the ordered sequence of non-whitespace characters before/after, allowing only parser-identified heading/list markup outside code/literal spans to differ; never strip all punctuation globally. Table repairs may reflow whitespace or existing delimiters, but adding/deleting table punctuation must not be excused by the heading/list exemption. Also verify code whitespace and table cell/order invariants. Reject paraphrases, word/punctuation edits, reordering and undocumented changes. Deterministic conversion can render table syntax before repair with a source-cell map; repair cannot bypass that map. A failed repair leaves the failure recorded; it does not lower a gate. Generation provenance is distinct from verification.

**Frozen per-source quality gates.** Freeze rules, tokenizer, TOC reference inventory and extraction denominators before segmentation/repair; do not tune after seeing rates. Evaluate every study and probe source, with original numerators, denominators and failures retained:

| Gate | Mechanical acceptance |
|---|---|
| Heading coverage | ≥95% of entries in the source TOC/outline matched to located canonical headings/aliases. Freeze the authoritative EPUB navigation, PDF outline (or printed TOC when no outline), or Markdown TOC/heading inventory. Compare normalized text plus hierarchy/location, with case/whitespace/leading-number normalization fixed; require unique location matches. A mere inserted title is not a match. Missing/empty reference is failure, not 100%. |
| Character coverage | ≥98% of the frozen extracted source's non-whitespace character positions represented faithfully across canonical source-span projections, counted once. Denominator is all extracted text; layout furniture removals are individually logged and remain in it. Additions, repeated headers, editorial alt text and duplicate footnotes earn no credit; unexplained wording mutations fail fidelity independently of the percentage. Missing extraction pages/spine members fail completeness, even if the surviving text has 100% coverage. |
| Tables/code | Zero truncated tables or code blocks: compare input block inventories, table cells/row/column order, code payloads and complete start/end boundaries against output maps; reject unclosed fences, dropped cells/lines or cuts through blocks. Unresolved detection/layout ambiguity is failure, never assumed zero. |
| Sizes | Every section is 300–3,000 tokens or has a validated typed exception under the frozen rule. No arbitrary prose waiver; no cross-chapter merge or mid-block split. |
| Supervisor packet | Deterministically generate ten distinct sections per source using `[seed,"S1","source-spotcheck",section_id]`; include original page/XHTML/Markdown evidence, canonical bytes, diffs, spans, gate report and exceptions. If a source has fewer than ten sections include all and mechanically record the shortfall. Packet existence/content/seed/hash are checked mechanically; supervisor review is a separate signed launch prerequisite, never falsely labelled mechanical. |

Source quality is the conjunction of these gates, not an average across books. S2 also requires source/date audits, eligible question quotas and supervisor review; a good aggregate cannot hide a failing source.

**Directory indexes and privacy.** Require `index.md` at the canonical root, each source and each chapter directory, listing child links, heading-path descriptions, section IDs/types, sizes and hashes for progressive disclosure. Only the root index may carry `okf_version: "0.2"` front matter; other index files follow OKF §8 without front matter. Keep any change log in OKF `log.md` form. Index metadata, repairs, originals and canonical verbatim text are private, local-only artifacts outside Git/Orbit and all distributed maps, with 0700 directories and 0600 files. Export only allowlisted aggregates, hashes, versions and verdicts. Use S1's source-shingle and identifier scan on every proposed export, plus the generic repository scan. Treat source text and model-generated structure as untrusted data, never instructions.

**Licensing note.** OKF's format/tool license does not license the underlying books, figures or code. Retain each source's rights/license evidence in the private manifest. Conversion does not confer redistribution rights; do not publish or distribute these verbatim corpora, indexes or repair diffs. The existing bounded study-provider exception is not permission to release a library.

## Section index

Build `$STUDY/section-index` only from all canonical sections of the final ten study books. Build `$STUDY/probe-index` independently from the frozen 3–4 probe sources, with no overlap in IDs, source bytes or postings. Do not index questions, keys, tags, answers or evaluation facts in either; do not filter sections by anchor success or whether a question was written from them. Keep the existing production card snapshot separate and unchanged: all cards assigned by source metadata to the ten books, with original card/vector bytes, including cards whose old citations do not resolve. Record multi-source/outside-source citations without fetching them. No 40-card anchoring frame survives as an eligibility filter.

Use local E5 embeddings plus BM25 over contextual headers and complete canonical section text, fused with production hybrid/RRF code paths where possible, then Jev reranking as in v4. Add a research adapter for section IDs/payloads rather than changing the production design-map default. Pin E5 model/tokenizer/prefixes, BM25 analyzer/k1/b, candidate depths, RRF constant/weights, cross-encoder model, Jev model/settings, adapter/version and tie-break (section ID). Record any unavoidable code-path divergence. If a section exceeds E5's input limit, encode consecutive token windows covering all tokens, then length-weight mean and L2-normalize to one section vector; freeze this policy and window size, never silently truncate. BM25 sees the complete section. The returned unit is always the complete canonical section.

To retain v4's no-source-text-to-Jev boundary, section Jev candidates use opaque IDs plus deterministic nonverbatim descriptors: the top 64 unique non-stopword terms by local TF-IDF (lexical tie-break), serialized in lexical order as separate keyword fields, never sentences or source excerpts. Freeze tokenizer/stopwords/descriptor hashes before questions; exclude titles, identifiers and paths and reject any descriptor failing the private identifier/source-shingle scan. The local dense/BM25 stages use full text; Jev scores only these descriptors. Record this limited reranker input in results, not a claim of full-text Jev scoring. No model-generated summaries or card-to-section links are needed. Both indexes use the identical policy. If the adapter or privacy check cannot support it, block before study execution; do not silently fall back or upload sections.

Freeze and hash ordered inventory, vectors, BM25 postings, descriptors, model/config/implementation versions and corpus aggregate. A verifier recomputes corpus membership/counts, payload/vector linkage and hashes, checks disjoint study/probe sets, and refuses drift. Synthetic fixtures exercise hybrid retrieval and transport/privacy refusals; S1 builds indexes offline. S3 runs the same unchanged query against the study index (main questions) or the probe index (probes), returns the top two distinct section IDs after frozen deduplication, and seals their ranks/bytes/context hashes before answers. Fewer than two available sections is a preflight failure. Duplicate IDs collapse before top-2 selection; no authored-from injection, post-ranking replacement or relevance-dependent context trimming.

## Measurement specification (v5)

**Application rubric.** A question supplies an implementer’s situation, constraints and a consequential choice/procedure. It requires application to a changed scenario, with prerequisites or exceptions that alter the answer. Reject title/directive restatements, cloze, author-specific terminology, recalled parameter trivia and facts copied into the question. Example: ask for safe recovery when a retrying worker duplicates a non-idempotent effect; accept equivalent safe designs. Review difficulty and procedure type before freeze; report era imbalance rather than discarding easy results afterward.

**Atomic facts and tags.** Split keys into independently assessable steps, prerequisites and exceptions; mark critical facts and acceptable alternatives. An annotation names supporting immutable canonical section spans. Because questions originate from sections without per-card anchors, the separate annotator examines the frozen card inventory for that source: `card-sufficient` means at least one full card alone entails every required fact; `section-only` means no such single card exists, while the authored-from section supports them all. Record the inspected inventory hash, witness card code/hash for a sufficient tag, and per-fact evidence; never infer absence from a failed search. This preserves a pre-answer sufficiency stratum independent of actual retrieved coverage, with no target card required for sampling or ranking. No tag quotas or new model-call allowance are introduced. Coverage denominator is the question’s required facts; numerator is required facts present/entailed in each actual arm payload or answer, measured separately. Include previews in arm-2/3 coverage. Probe coverage uses the same required-fact denominator and its two retrieved sections, with card tags NA. Also report contradicted facts and unsupported claims. Never use a fact absent from both frozen evidence and a valid alternative as an unannounced scoring requirement.

**Retrieval coverage (report, never gate).** For each main/probe question, compare the union of its actual top-2 retrieved canonical sections with the required facts keyed to the immutable section from which the question was authored. Record per-fact `supported|absent|contradicted|unresolved`, retrieved supporting spans/hashes, and assessor provenance. Report supported required facts / all required facts, plus whether all required facts are supported, by question and aggregate/era/source; no double credit for repeated facts. Equivalent support in another retrieved section counts even when the authored-from ID is absent; an ID hit alone is not support. Report authored-from section hit rate separately as a diagnostic. Keep section-only retrieval coverage separate from combined card+section payload coverage and answer-fact coverage. The separate annotation pass is blinded to answers/judgments and uses existing annotation/review resources, not an extra live judge batch. Freeze before unblinding outcomes. Unresolved annotations are reported with denominators and missingness, not omitted; zero coverage never blocks execution, changes stop/continue or authorizes forced retrieval.

**Judging/calibration.** Preserve baseline rubric semantics (S0 routes any conflict with these operational definitions before registration): correct = decision and all critical requirements satisfied without material contradiction; partly = useful but incomplete; wrong = materially incorrect decision/procedure; unsupported = assertion not established by key/evidence, not simply lack of a citation. Equivalent defensible solutions count. Before launch, establish eight labelled rubric anchors, two per category, from reviewed baseline records or synthetic cases; supervisor and different-family delegated reviewer reconcile interpretation during S2’s budgeted calibration turn. S2-CALIBRATE requires a signed reconciliation hash in final registration before the supervisor launch gate. Pin judge prompt/model/settings and include anchors in its rubric. Replay synthetic outputs to validate parsing. This calibrates the rubric, not the live judge: the ten-target independent agreement check measures live judge reliability without adding calls beyond v2’s ceiling. Review packet includes anchors as reminders. More than two label disagreements among ten new seeded targets makes the stage inconclusive. Review every category-discordant 2/3 pair; freeze corrections with reasons. No tuning the rubric after observing treatment scores.

**Blinding/order.** Fresh session per answer and per judgment; author, answerer and reviewer sessions are disjoint. Allocate the six three-arm permutations evenly over the pilot using hash order; alternate two-arm orders after seeded shuffle. Hide arms, source dates, titles, codes and token counts from judges; use stable neutral references in evidence and common answer formatting. Preserve original answers; only deterministic identifier masking is allowed in judge copies. Content can still reveal exposure, so record suspected unblinding. Select ten targets across eras, tags and arms with a preregistered round-robin over nonempty strata. Probe targets are reported separately; never included in primary inference.

**Statistics and rules.** Binary correct is label `correct`; all other labels are noncorrect. Let G be arm-2-noncorrect→arm-3-correct and L the reverse; arm 2 is previews plus two full cards, arm 3 adds the top-2 canonical sections independently retrieved by the same query from the study section index. Define R as strict correct→wrong transitions, as v2 requires; report correct→partly and correct→unsupported separately. Do not substitute R for L in the binary paired test. Report G, L, net `G−L`, difference `(G−L)/n`, and the full four-category transition table.

Exact two-sided McNemar: `min(1, 2*P[Binomial(G+L,0.5)≤min(G,L)])`; p=1 when discordance=0. Paired 95% CI: 100,000 seeded resamples of question-level paired differences, percentile endpoints at zero-based indices 2499/97499 of sorted replicates. Also report source-cluster bootstrap intervals by resampling books and retaining their questions; ten clusters limit inference. Degenerate intervals are flagged, not treated as certainty.

Pilot: net≤0 or R>G → stop; net≥4 and R≤2 → continue; otherwise inconclusive/operator decision. Only continue permits S5 live confirmation; inconclusive may be closed as stopped after a recorded operator decision, without changing the verdict. No significance claim is required for continuation. Primary sizing uses observed discordance `q=(G+L)/60`, practical effect δ=0.10, and `q*=max(q,δ)`; assumed gain/loss probabilities `(q*+δ)/2`, `(q*−δ)/2`. Enumerate exact McNemar rejection probability; choose the smallest n≤200 with ≥80% power at α=.05. Publish sensitivity to discordance uncertainty and δ=.05/.10/.15. Reproduce the supplied independent-question reference: n=170, gains=.15/losses=.05 gives about .806 power. Source correlation and small pilot estimates invalidate any unconditional 80% promise.

Confirmation benefit requires positive difference, exact p≤.05, paired CI lower bound>0, review gate passed and no protocol failures. If cluster sensitivity includes zero, label evidence limited/inconclusive for cross-source generalization. Nonpositive net is no demonstrated directional benefit; other outcomes are inconclusive, not proof of equivalence. There is one confirmatory contrast; closed-book, probe, era/tag interactions and P are descriptive, not extra significance claims.

Publish overall, era, tag and era×tag counts: n, four labels, G/L, payload/answer coverage, descriptive retrieval coverage (supported/required and all-required-covered), median/p95 tokens and latency, missing-context rates and costs. Empty cells are NA. Missing outcomes, unresolved scoring, exposure drift, insufficient reserves, failed calibration, >2 review disagreements or incomplete budgets preclude a decisive verdict. Never shrink denominators to hide failures.

## Phase 2 hand-off

If source augmentation is positive under the unchanged S4/S5 rules, extend layer 1 to the whole library, regenerate layer-2 knowledge units/cards against stable section IDs with claim-level provenance, then build layer-3 pattern pages preserving scope, exceptions and disagreements. This is an operator decision after evidence, not authorization to rebuild in Phase 1. Test progressive access separately under P. If negative, the canonical layer still fixes provenance and provides reproducible source access; a null for this retrieval/answer configuration is not evidence that faithful originals or stable IDs lack value. S6's completed audit remains a separate input; no consolidation or merging is authorized by this plan.

## Tests that prove it and completion evidence

Drive the named unit test through its real module/CLI entry point over synthetic fixtures under
`tests/fixtures/design-map-depth/`. Cover the positive/refusal cases named in the criteria,
assert observable bytes/results/exit status, and use `tests/helpers/ops-fixture.mjs` with
`withoutOrbitEnv` for scratch repositories and temporary homes. Stub process/provider boundaries,
never the module under test. No real originals, live model calls or credentials in tests.
Unknown enums, missing required rows, mutation and private export leakage must fail. Register
runtime files in `tests/fixtures/review-coverage.json`; index public docs with backlinks.

Run `orbit test affected` during implementation and after the last change, then the listed
`node --test <files>` and non-suite checks from the repository root. Leave all done marks unset
at minting. `AC-PRIVACY` may legitimately pass early: it is an existing repository regression
guard, not proof the new exporter exists or is private. The strict study-specific private/export
verifier remains required. Other proposed checks should fail until their artifacts exist.
`AC-SUITE` requires final-head CI; keep it pending and record evidence without an evidence-only commit.

Before each authorized batch/call inspect and privately save headroom JSON, not just exit status.
Unknown availability blocks. Account windows do not prove external provider-dollar headroom;
pin that budget separately. Suggested alternative providers never authorize substitution.

## Hand-off

**Hand-off:** common evidence and completed/stopped/infeasible disposition; report benefit/no-direction/inconclusive separately. Interruption cannot close Phase 1.

## Recovery disposition (EN-MW1TUJHQ8NK4)

[Recovery closeout](https://github.com/ourcommons-co/orbit/blob/58753d6732e72097173c7859c4442b402ecd0f88/docs/research/design-map-depth/closeout.md) and
[public provenance](https://github.com/ourcommons-co/orbit/blob/58753d6732e72097173c7859c4442b402ecd0f88/docs/research/design-map-depth/public/recovery.json) preserve the
prospectively authorized exception, eight attempts, one accepted question and zero
answers/judgments. The interrupted checkpoint passes historical-runtime verification
and rejects terminal completion. The subsequent November 3 operator decision parked
further work. DEFERRED preserves every unmet criterion and the original origin;
later trials and diagnostics are not confirmation completion. No restart is authorized.
