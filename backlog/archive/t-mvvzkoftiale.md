---
id: T-MVVZKOFTIALE
title: S6 — bounded consolidation audit
type: RS
kind: feature
status: DONE
owner: agent
stream: implement
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-31
origin: { by: operator }
acceptance_criteria:
  - id: S6-AUDIT
    done: true
    covers: behaviour-test
    text: "Given reviewer-labelled duplicate, related-with-extra-condition and contradictory fixtures, audit totals preserve those distinctions; dry-run leaves original snapshot and entry bytes unchanged; only scratch review/lock files may be written."
    check: {command: "node --test tests/design-map-depth-audit.test.mjs", expected_exit: 0}
  - id: S6-TABLES
    done: true
    text: "Seeded samples, labels and explicit denominators reproduce public audit counts; missing labels remain unresolved."
    check: {command: 'node docs/research/design-map-depth/audit.mjs --verify-private "$STUDY"', expected_exit: 0}
  - id: S6-DOC
    done: true
    covers: docs-updated
    text: "Audit documents candidate-selection bias, replay versions and no-mutation boundary."
    check: {command: "node docs/research/design-map-depth/audit.mjs --verify-public", expected_exit: 0}
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes the whole suite; PR body records ci-ok run ID, head SHA and result."
    check: {command: "npm test", expected_exit: 0}
  - id: AC-PRIVACY
    done: true
    text: "Public changes contain no private source or study payload; private/public verifier checks the export allowlist."
    check: {command: "node --test tests/scan.test.mjs", expected_exit: 0}
actuals: { model: gpt-6-astra, harness: codex, session: 01a19611-7927-71e3-804e-e0305f47776a, usage: { input: 182621, cache_read: 39076864, output: 68204 } }
---

## What and why

Audit bounded seeded samples of consolidation candidates, existing merge links and retrieved lists without changing the map. Preserve duplicate/related/conflicting distinctions, unresolved counts and denominators; no production consolidation is authorized.

## Dispatch note and dependencies

**Dispatch-note value:** `$STUDY = ~/.local/share/orbit/studies/design-map-depth-20261031`.
This private folder lives outside every checkout. Before private checks bind
`export STUDY="$HOME/.local/share/orbit/studies/design-map-depth-20261031"`.
The S0-prep instruction explicitly records this value in each task.

S6 has no minted dependency. It needs the S0 supervisor brief and archived NF-MVIX28HAS241 candidate machinery. It is independent of S1–S5 and owns equivalent schema/hash/privacy checks without S1 imports. Only the preregistered live fallback needs explicit network-enabled dispatch, Jev/key/runtime and headroom.

Shared source: v4 plan `~/.claude/plans/design-map-retrieval-rework.md` (2026-10-31), especially
Common specification and evidence contract, this unit, Measurement specification, and Risks and
traceability. Source notes: `~/.claude/plans/design-map-retrieval-rework-sources.md`.
Shared rules below are copied for self-contained dispatch. Cross-unit contracts describe
hand-offs; implement only this unit’s owned outputs. No dispatch or merge authority is granted.

## Unit specification

**RS / feature / 2 / Codex; separate from experiment completion; depends_on S0 and NF-MVIX28HAS241.** Build standalone `R/audit.mjs`, `R/audit.md`, `tests/design-map-depth-audit.test.mjs`; public `audit.json`; private `$STUDY/audit/{selection,pairs,labels,top5}.jsonl`. Freeze existing `docs/research/design-map-dev/queries.json` and map/embedding hashes. Work independently of pilot questions and S1 scripts; audit.mjs owns schema/hash/export/privacy checks equivalent to the common contract so S6 can run immediately after S0.

Reuse same-domain cosine≥0.92 candidate generation; record directive-token Jaccard, whose ≥0.80 threshold is the existing automatic-merge gate, not an exclusion from this audit. Include lower-Jaccard candidates. **Never `--apply`**. `dedupMap` writes a review file even in dry-run: run it only on `$STUDY/audit/scratch-map`, copied from the frozen audit snapshot. Seed-select up to 50 surviving candidate pairs, 30 existing deprecated/duplicate links and 30 dev queries’ top-five lists. Freeze selections before labeling. Label duplicate only when procedure, applicability and exceptions match; otherwise related, conflicting or unresolved. Report missed duplicates among candidate pairs, incorrect existing merges among sampled links, and duplicate/conflict occupancy per top-five list, with denominators and unresolved counts. This targeted audit cannot estimate corpus duplicate prevalence; neither can 6% multi-source. Use existing retrieval replays matching the frozen map/configuration. If absent, preregister the fallback and retrieve the 30 selected queries once with production hybrid/Jev: ≤30 searches, ≤3,000 pair attempts including retries, USD 2. For live retrieval require an explicit network grant, headroom, hybrid/Jev, no fallback or unscored candidates, and captured transport results; no new answer calls or query replacement.

## Inputs, outputs and schema ownership

`R=docs/research/design-map-depth`; `R/...` paths are checkout-relative. New research scripts,
flags, tests and evidence artifacts are **proposed** until the owning implementation lands.
Acceptance commands are contracts to implement at the stated paths, not existing CLI claims.

Own standalone version-1 audit selection, pair, label, replay/top-five and aggregate records: UTF-8 JSON/JSONL, additionalProperties:false, explicit nullable fields. Bind sampling frames, saved orders and denominators to frozen map/embedding/config/query/replay hashes and reviewer provenance. Preserve duplicate/related/conflicting/unresolved labels. Raw codes, queries and reviewer payloads stay private. No S1 dependency.

## Shared specification and evidence contract (v4)

Paths are **proposed**, checkout-relative unless prefixed `$STUDY` or `$PRODUCT`. `$STUDY` is operator-supplied, private and outside Git; the explicit S0-prep instruction records its value in each task’s dispatch-note section. `$PRODUCT` identifies the private product checkout. `R=docs/research/design-map-depth`; commands spell it out.

**Public:** `R/registration.md`, `R/baseline.json`, `R/schema.json`, `R/README.md`, scripts named below, `R/public/{sources,pilot,sizing,confirmation,audit,progressive}.json`, and `docs/research/design-map-depth.md`. Public records contain aggregates, hashes, model/config versions and verdicts; no source titles, filenames, local paths, text, questions, keys, answers, raw codes or reviewer transcripts. Use synthetic fixtures under `tests/fixtures/design-map-depth/`; register new runtime files in `tests/fixtures/review-coverage.json`. Index public documents in `docs/README.md` with backlinks.

**Private:** `$STUDY/{originals,converted,sections,map,authoring,pilot,confirmation,progressive,audit,review}`; `$STUDY/manifest.json`, `anchors.jsonl`, `budget.json`, `events.jsonl`, `freeze.json`. `baseline.json` copies the verified S0 model/rubric/delegation pins and public CI evidence; never embeds private baseline payloads. Make directories mode 0700 and evidence files 0600. No private artifacts in CI uploads or PR attachments. Provider payloads may contain source material only to pinned author/answer/judge/reviewer providers; Jev receives question and existing card fields, never source sections, keys, or project-map material.

**Version-1 schemas** (`additionalProperties:false`, explicit nullable fields, UTF-8 JSON/JSONL):

| Record | Required fields and invariants |
|---|---|
| Manifest | `schema_version`, `study_id`, `baseline_sha`, `sources[]`; source: opaque `source_id`, private `original_path`, `original_sha256`, `converted_path`, `converted_sha256`, `edition`, audited `publication_date`, `date_evidence`, `earliest_procedure_date` or null, `era`, `domains[]`, `in_map`, converter name/version/arguments, `conversion_review`, `generated`, `verified[]`. Unknown dates are not silently classified. |
| Anchor | `code`, `card_sha256`, `source_id`, original citation, inclusive 1-based `cited_lines`, `heading_path`, `ranges`, `section_sha256`, extractor version, match method, `status`, failure reason. Multiple citations produce ordered separate sections; identical spans deduplicate. |
| Question | `qid`, `stage`, `source_id`, `section_ids[]`, `era`, `domains[]`, `difficulty` (1–3), `procedure_type`, scenario, decision request (combined maximum 2,000 Unicode characters), key, acceptable alternatives, `facts[]`, `tag`, author/session provenance, review status. Fact: `fact_id`, proposition, `kind: step\|prerequisite\|exception`, required boolean, supporting source span/hash, acceptable equivalents. Tags: `card-sufficient\|section-only`; probe tag is null because no card exists. |
| Retrieval | `qid`, query/hash, map/config/model digests, ordered hit codes/card hashes/section hashes, leg ranks, actual reranker, fallback/unscored counts, token counts, context hashes. Same hit list, preview bytes and full-card bytes in arms 2/3; probes record selected section hashes with retrieval fields explicitly null. |
| Answer | `qid`, private arm, opaque `answer_id`, attempt, session ID, model/effort/settings, prompt/context hashes, status, response, `needed_context` boolean, missing-context reason, timestamps, latency, input/cache/output/unique-context tokens, reported USD or null. |
| Judgment/review | opaque `answer_id`, question/key hashes, judge/rubric version, label, per-fact `present\|absent\|contradicted`, unsupported claims, rationale, calibration ID, session/model; review adds delegation reference, reviewer family (different from judge family), sealed packet hash, independent label and adjudication reason. Arm mapping lives separately. |

S1 implements common schema/hash/privacy verification. S1–S4 implement pilot modes only; S5 and P add their own freeze/verifier modes on dispatch. Probe headings have source/section IDs, heading paths, inclusive ranges, hashes, eligibility and exclusion reasons, with no fabricated card anchors. `verify.mjs --public --unit Sx` checks structure, provenance and arithmetic; `--private "$STUDY" --unit Sx` additionally recomputes public tables from sealed private evidence. Public-only success must say **private evidence not checked**. Missing private evidence, tampering, unknown enums and incomplete required rows fail strict verification (exit 1); `--checkpoint` verifies an honestly incomplete record without declaring completion. Verifiers never invoke models or copy text to public output.

**Execution contract:** Ranking uses production E5/RRF, cross-encoder and explicit Jev on the frozen map; require no fallback/unscored candidates and capture transport results. Query = scenario + decision request, once; no rewrites/target forcing. Freeze top-5 previews/top-2 cards and contexts before answers; deduplicate their sections, each ≤12,000 Unicode characters. Overflow blocks, never shrinks context. Each answer runs isolated, without keys/tools/MCP/repository instructions; P permits only its registered source tool.

**Freeze:** normalize converted text once to LF; retain original bytes. Canonical JSON sorts object keys recursively, preserves array order and uses no insignificant whitespace. Hash files with SHA-256; aggregate hash is SHA-256 of canonical sorted `[relative_path, byte_length, sha256]` tuples. Exclude the aggregate’s own file. Seal source/map/extractor hashes in S1, registration commit plus question/key/tag hashes in S2, retrieval/context/order hashes before S3’s first answer, and raw answers before judging. Freeze judgments and review packets separately. Changed bytes invalidate dependent stages; no quiet re-freeze after exposure.

**Randomness:** root seed `design-map-depth-20261031`; rank candidates by SHA-256 of canonical `[seed, stage, purpose, id]`, bytewise ascending, ID tie-break. Separate purposes `sample`, `order`, `judge`, `review`, `bootstrap`; stage names prevent S5/P reusing S2 order. For bootstrap draws, map SHA-256 of `[seed,stage,"bootstrap",replicate,draw]` to an integer modulo the sampling-frame size; freeze frame order. Save every order. Model seed is pinned if supported; otherwise record unsupported, never promise deterministic model outputs.

**Costs/stops:** S0/S1/S6 make no additional author/answer/judge calls. S2 authoring: at most 14 turns plus one short delegated calibration turn; S3: 200 completed answers and 200 completed judgments (≤ 220 attempts each), and one review packet; S5: `2n` completed answers and judgments (≤ 2.2n attempts each), `n≤200`, plus at most 20 author turns and one packet; P: 120 completed answers and judgments (≤132 attempts each), 12 author turns, one packet. Each packet allows at most four delegated review turns. Proposed supplementary ceilings: USD 20 reported provider cost per S2/S3/P, USD 40 S5, and USD 2 retrieval per study stage. Unknown Codex dollar cost stays unknown; call ceilings still bind. Pin prices/budget before execution; increases require a new prospective decision.

S0 verifies current headroom CLI forms, including proposed `orbit chain headroom --json --provider codex` / `--provider claude`, for every pinned provider; check before each batch and call. Save decisions privately. Pin an independent reviewer from a different model family than the judge; Claude is suitable only if that condition holds. Record both families in calibration and each packet. No unregistered provider substitution. Use the baseline’s timeout, bounded at 180 seconds per answer/judge call. For a ceiling of C completed records, permit at most C + floor(0.10C) attempts, separately for answers and judgments; extra attempts are only for transport/schema failures. Thus S3 caps are 220/220 and S5 caps are floor(2.2n) each. Retain every attempt; a fixture must refuse attempt 221 for S3 and the attempt after the computed S5/P allowance. If slots remain when the allowance is exhausted, stop incomplete: do not drop questions or expand the ceiling. No quality retries, repeat sampling or interim efficacy peeking. Interrupted operations resume sealed unfinished slots only.

Itemize execution/reviewer overhead separately; study-call caps do not authorize unlimited coordination. Freeze a 24-hour active execution ceiling per unit, excluding external waits.

**Common completion evidence:** PR body gives task/criterion mapping, commands and outputs, all freeze hashes, deviations, privacy scan, costs/missingness, and final-head `ci-ok` run ID/SHA/result. Unit agents run affected tests and non-suite checks locally; `npm test` below denotes CI suite evidence, not permission for an unthrottled local full run. Keep suite-green pending until CI passes; no evidence-only commit. Inherit these criteria for S0–S6/P; J uses product-specific equivalents. Required tags: feature—`behaviour-test`, `docs-updated`, `suite-green`; docs—`docs-accurate`, `suite-green`. S5 uses the explicit S0-prep docs-kind override recorded in its task; its implementation scope is unchanged.


The generic scan alone does not prove absence of book text: S1’s privacy verifier compares private source shingles and private identifiers against staged public exports, rejecting normalized 12-word matches except explicitly reviewed synthetic boilerplate. Route missing access/minutes/headroom/reviews as `ops` with an `access:` reason; contradictory protocols or budget/scope changes as `product` with `rule-clash:`. Preserve incomplete evidence and leave substantive criteria open. Network-enabled dispatch is required for S3, live S5, live S6 and J (also P fresh ranking); missing grants block preflight. No dispatch or merge authorization is created by this plan.

## Independent audit boundaries

Use root seed `design-map-depth-20261031`, stage `S6`, separate sample/order purposes and saved
frames/orders before labels. Audit snapshot/query/replay hashes replace pilot question/context
hashes in shared freeze rules. Missing labels remain unresolved and in denominators. Standalone
public verification says **private evidence not checked**; private verification recomputes counts
and source-shingle/identifier export checks without models. Never mutate frozen map/entry bytes,
use `--apply`, merge entries, tune thresholds or infer corpus-wide duplicate prevalence.
No S1 scripts, new author/answer/judge calls or pilot questions are prerequisites. Live fallback
caps include retries: 30 searches, 3,000 pair attempts, USD 2, no query replacement.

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

**Done/hand-off:** common evidence plus review of all positive duplicate/conflict labels and uncertain cases; Phase 2 consumes audit recommendations. No merging or threshold tuning.

Phase 1 completion requires S0–S4 landed with reproducible privacy/CI evidence plus S5 verified
completed/stopped/infeasible disposition. A documented null is successful; interruption is a
checkpoint. S6/J are separate optional Phase 2 inputs; P needs separate authorization. Phase 2
decides return units, interaction, private-store acceptability, consolidation and corpus scope.
Whole-library conversion, semantic rebuilds, pattern pages, MCP changes, vendor intake, overlays
and field notes wait for that decision. Reconcile NF-MV7VML26VBAF before reopening vendor intake
and RS-MVNHYCNU96A6 before later delivery testing; never enrol one program twice.

## Agent decisions

Agent decision (2026-10-31, yolo): sample every returned active same-domain cosine candidate, including the dry run's hypothetical merge proposals and lower-Jaccard review pairs. Why: a hypothetical retirement is not a change to the frozen snapshot, and the contract excludes no candidate by the automatic-merge gate. Alternatives: sample only review actions (rejected: hides high-Jaccard false positives); remove hypothetically retired entries (rejected: makes the frame depend on unreviewed merges).

Agent decision (2026-10-31, yolo): use the preregistered production hybrid/Jev fallback for the fixed 30-query selection. Why: existing Jev replays use another map or query set; matching-map development results lack the required Jev configuration. Alternatives: reuse mismatched replays (rejected: violates the frozen evidence contract); accept cross-encoder-only rankings (rejected: degraded rankings are forbidden).

Agent decision (2026-10-31, yolo): retain explicit uncertainty and zero-denominator results without changing samples. Why: complete review can identify ambiguity without resolving it, and the frozen map has no existing deprecated duplicate links. Alternatives: silently drop uncertain pairs (rejected: hides missingness); infer correctness for an empty link frame (rejected: zero observations cannot assess merge correctness).

## Evidence (local, pre-CI)

Implementation and preregistration are local commits on this task branch. No push,
PR, merge, production map mutation, embedding rebuild or apply operation occurred.
No author, answer or judge calls were made. The auditor read all selected full
cards, recorded 350 pair labels privately, and reviewed the positive conflict and
both uncertain comparisons again. Public outputs contain counts, hashes and
verdicts; synthetic test cards contain no study text.

- `node --test tests/design-map-depth-audit.test.mjs`: 16 passed, zero failed.
  Covers real scratch-only dedup, original/snapshot byte preservation, all four
  labels, lower-Jaccard inclusion, deterministic selections, explicit missing
  denominators, closed schemas, forged/rehashed replay scores, private exports,
  immutable completed review, attempt/dollar cap refusals and source/study overlap.
- `node docs/research/design-map-depth/audit.mjs --verify-private "$STUDY"`:
  exit 0, `audit private verified: complete`. Regenerated the complete candidate
  frame on scratch and reproduced selections, all counts, transport evidence,
  freeze hashes, and the source-shingle/identifier export checks.
- `node docs/research/design-map-depth/audit.mjs --verify-public`: exit 0,
  `audit public verified; private evidence not checked`.
- `node --test tests/backlog-lint.test.mjs tests/design-map-depth-audit.test.mjs tests/operator-docs.test.mjs tests/review-inventory.test.mjs tests/scan.test.mjs`:
  147 passed, zero failed in the regression run (before the final additional
  source/study-overlap fixture, which passes in the 16-test audit run).
  This includes all four privacy-scan checks. An earlier sandboxed attempt failed
  process-inspection cases with EPERM and exposed missing import-selector rows;
  normal process access and the added coverage rows resolve those failures.
- `bin/orbit test affected`: run during implementation and again for the final
  change. The final list includes backlog-lint, design-map-depth-audit,
  operator-docs, ops-test-affected, review-inventory and test-affected tests.
  Run these with `node --test tests/backlog-lint.test.mjs tests/design-map-depth-audit.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs`.
  The complete final-run result is retained privately in the audit evidence log.
  The selector checks also exposed two transitive research-import mappings; both
  are now registered for the dedup and vector modules.
- `git diff --check`: clean. No full-suite or shell-file check was needed.
- `AC-SUITE`: **pending and unmarked**. Actions is unavailable; no CI run ID,
  tested-head SHA or suite-green evidence is claimed. Task closure remains pending.

The frozen frame contains 17,072 map entries, 1,538 eligible candidate pairs,
zero existing duplicate links and 300 eligible development queries. Selected:
50 candidate pairs, zero links and 30 top-five lists (300 within-list pairs).
Candidate labels: 0 duplicate, 48 related, 1 conflicting, 1 unresolved.
Retrieved-list labels: 0 duplicate, 299 related, 0 conflicting, 1 unresolved.
There are no missing labels or lists. Existing-merge correctness is not assessable.

Live retrieval: 30 searches, 1,500 pair attempts, zero retries, reported cost
USD 0.029015784; all 50 candidates in every fused window were Jev-scored, with no
fallback. Runtime/configuration, transport responses, account credit headroom,
sampling, labels and complete cards stay private. No private CI attachment exists.

All freeze and final-evidence hashes are recorded in
[the public aggregate](https://github.com/ourcommons-co/orbit/blob/58753d6732e72097173c7859c4442b402ecd0f88/docs/research/design-map-depth/public/audit.json).
The report and schema/verification contract are in
[the audit document](https://github.com/ourcommons-co/orbit/blob/58753d6732e72097173c7859c4442b402ecd0f88/docs/research/design-map-depth/audit.md).

## Routes, found work and hand-off

No human-access or protocol blocker remains; the known CI outage is the pending
suite criterion. No separate found-work task was minted: the conflict and two
uncertain comparisons are S6 findings for Phase 2, not authorization to modify
production content or thresholds.

The next unit consumes the public aggregate/report plus the sealed private
selection, pair, label, top-five and replay evidence. It can inspect the identified
conflict and uncertainties before any consolidation decision. This sample does
not estimate corpus-wide duplicate prevalence and supports no automatic merge.
The supervising session owns push/PR handling and final CI evidence.

## Landing reconciliation

The retained audit is published after corpus #1013 landed with successful main run
41293126992. This is replay of the frozen audit; no new retrieval, labels, review/model
calls, production writes, threshold changes or consolidation are authorized or performed.
The original source branch and recovery bundle preserve development history.
Closure is conditional on this PR's final-head `ci-ok`; the local AC-SUITE mark stays
unset until hosted evidence is recorded in the PR body without an evidence-only commit.
