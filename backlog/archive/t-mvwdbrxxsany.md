---
id: T-MVWDBRXXSANY
title: Canonical layer 1 for the whole source library
type: RS
kind: feature
status: DONE
owner: agent
stream: implement
points: 8
depends_on: [T-MVVZKNIS2F01]
blocked_reason: null
created: 2026-10-31
origin: { by: operator }
acceptance_criteria:
  - id: LIB-GATES
    done: true
    text: "Every in-scope source has a gate report; the verifier reproduces source verdicts, manifest and library report from private evidence."
    check: { command: 'node docs/research/design-map-depth/corpus.mjs verify "$LIB"', expected_exit: 0 }
  - id: LIB-PRIVACY
    done: true
    text: "The staged export has zero source-shingle or private-identifier hits, and the repository privacy scan passes."
    check: { command: 'node docs/research/design-map-depth/corpus.mjs privacy "$LIB" && node --test tests/scan.test.mjs', expected_exit: 0 }
  - id: LIB-LEDGER
    done: true
    text: "The append-only ledger has a terminal outcome for every in-scope source, including explicit unsupported formats and conversion failures."
    check: { command: 'node docs/research/design-map-depth/corpus.mjs verify "$LIB"', expected_exit: 0 }
  - id: LIB-TEST
    done: true
    covers: behaviour-test
    text: "Synthetic entry-point tests exercise inventory, source isolation, corpus checkpoints, verdict replay and refusal of changed evidence."
    check: { command: 'node --test tests/design-map-depth-corpus.test.mjs', expected_exit: 0 }
  - id: LIB-DOC
    done: true
    covers: docs-updated
    text: "Research documentation explains corpus commands, private configuration, resume semantics, repair caps and downstream hand-off."
    check: { command: 'rg -q "corpus.mjs" docs/research/design-map-depth/README.md', expected_exit: 0 }
  - id: LIB-CI
    covers: suite-green
    text: "The final PR head passes required ci-ok with run ID, head SHA and result recorded in the PR body; pending while CI is unavailable."
    check: { command: 'npm test', expected_exit: 0 }
actuals: { model: gpt-6-astra, harness: codex, session: 01a19611-7927-71e3-804e-e0305f47776a, usage: { input: 57233, cache_read: 332928, output: 2654 } }
---

Build the private canonical source layer independently of experiment feasibility. All source bytes,
paths, filenames, map identifiers and repair evidence stay outside Git. Only aggregate counts,
hashes and verdicts may enter this task. The operator supplies the private root and source roots.

Agent decision (2026-10-31, operator-approved): build layer 1 for the whole library now, in corpus mode (a source failing a gate is recorded and the build continues), and include vendor documentation. Why: layer 1 fixes provenance whatever the experiment shows, and the pipeline is proven by S1; vendor-doc inclusion here is a private canonical source layer, not the design-map intake NF-MV7VML26VBAF closed WONTFIX, so it doesn't reopen that scope. Alternatives: wait for the experiment verdict (rejected: idle capacity, and the value is independent); stop on the first failing source (rejected: corpus mode needs a full picture).

Agent decision (2026-10-31, yolo): retain unknown era and publication date unless inherited source evidence establishes them; use explicit private title groups for duplicate selection and keep each excluded file in inventory. Why: names alone do not establish edition dates or safe deduplication. Alternatives: infer dates from filenames (rejected: unaudited); silently discard duplicates (rejected: loses inventory accountability).

Agent decision (2026-10-31, yolo): scan distinctive identifiers and complete private paths, excluding only the generic standalone terms `README.md`, `index.md` and `document` from identifier matching. Why: these are public format names and a schema noun, not identifying source information; all three initial identifier hits were these collisions and source-shingle hits were zero. The sealed raw identifier inventory remains unchanged. Alternatives: obfuscate code to evade matching (rejected: hides the collision); omit the privacy check (rejected: loses protection).

## Progress

Inventory sealed: 286 files, 233 in-scope sources, 6 duplicate files and 47 non-source
artifacts. In-scope formats: 45 PDF, 27 EPUB, 158 Markdown, 2 AZW3, 1 MOBI.
Current checkpoint: 233 terminal sources; 173 pass, 55 pass-with-flags, 2 fail, 3 unsupported-format,
0 pending; 6,201 canonical sections. This continuation processed 158 sources.
New repair proposals: 1094 this run, 1,962 corpus total.
Both conversion failures are recorded under deferred task T-MVWG0O2H80PW.
CI unavailable; suite-green pending.
No author, answer, judge, retrieval or additional provider calls were made.

Agent decision (2026-10-31, yolo): retain the inherited conservative R1 procedure with one proposal per flagged section and leave unsupported legacy formats explicitly unconverted when no validated lossless path exists. Why: this preserves existing gates and evidence while staying within both corpus repair caps. Alternatives: add an unverified legacy converter (rejected: no clean path is configured); guess missing source characters (rejected: F1 requires source evidence).

Agent decision (2026-11-01, yolo): resolve reviewed citation aliases through an immutable private map-binding supplement, preserving the original inventory and canonical bytes. Why: short aliases and combined documentation sources escaped the initial title matcher; title or source-family associations can be recorded without claiming edition or passage equivalence. Alternatives: rewrite sealed inventory metadata (rejected: destroys checkpoint provenance); infer bindings from card text (rejected: unnecessary and less auditable).

## Evidence (local, pre-CI)

Initial fifteen-source import checkpoint:

- `bin/orbit chain headroom --json --provider codex`: checked before each of 15 source imports;
  provider availability known, no BLOCK. No new repair proposals or additional provider calls.
- `node docs/research/design-map-depth/corpus.mjs init "$LIB" "$PRIVATE_CONFIG"`: complete
  inventory and initial ledger created; 286 files accounted for, 233 in scope.
- `node docs/research/design-map-depth/corpus.mjs reuse "$LIB" 5`: three successful batches;
  15 imported originals, 1,272 unchanged canonical sections. Every import replays all gates.
- `node docs/research/design-map-depth/corpus.mjs verify "$LIB" --checkpoint`: exit 0;
  manifest, report, canonical root index, gate verdicts, copied seals and F1 evidence reproduce.
  Strict completion remains pending because 218 sources have no terminal outcome. `DONE` absent.
- `node --test tests/design-map-depth-corpus.test.mjs`: 8/8 pass, including interrupted
  setup/source recovery, headroom stop, exact reuse, duplicate groups, flags, tampering and privacy.
- `node docs/research/design-map-depth/corpus.mjs privacy "$LIB"`: exit 0 after staging;
  zero source-shingle hits and zero distinctive-identifier hits. The initial three generic
  identifier collisions and the fixed policy are documented in the agent decision above.
- Private permission audit: zero mode violations; directories 0700, files 0600.
- `node ops/backlog_cli.mjs lint`: 717 tasks pass; `git diff --check`: clean.
- `node --test tests/scan.test.mjs`: 4/4 pass; no denylisted names, personal home paths or secrets.
- Final `bin/orbit test affected` selected eight files. Running the listed files with
  `node --test tests/backlog-lint.test.mjs tests/design-map-depth-corpus.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-source.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs`
  passes **355/355**, exit 0. The final run had process-table access required by timeout fixtures;
  the earlier sandboxed run was stopped after it stalled. No product guard was overridden.
  An earlier affected run exposed two missing coverage-map rows/groups; both focused regression
  checks pass after adding the corpus test's direct and one-level research dependencies.
- No full suite run; final-head CI and `suite-green` remain unmarked.

## Native continuation evidence (local, pre-CI)

- `node --test tests/design-map-depth-corpus.test.mjs`: 16/16 pass. Tests include native
  EPUB and PDF conversion, Markdown byte preservation, atomic code/table handling,
  unsupported and failed conversion outcomes, interrupted resume, headroom, proposal caps,
  canonical replay and tampering refusal.
- `node docs/research/design-map-depth/corpus.mjs run "$LIB" 5`: two five-source batches checkpointed;
  4 pass, 5 pass-with-flags, 1 unsupported-format, 799 new canonical sections, 296 new proposals. Headroom checked
  before every source; no BLOCK. Original S1 copies and study outputs remain unchanged.
- Native extraction, before/after gate results, token counts, source-local repair plans,
  proposal diffs, canonical files, directory indexes, locator registries and review packets
  stay private. Rules and implementation/tokenizer hashes were frozen before conversion.
- Final `bin/orbit test affected` selects the same eight files listed in the initial checkpoint.
  Running them with `node --test` passes **363/363**, exit 0, with the process-table access
  required by timeout fixtures. Earlier runs caught a tracked-file snapshot taken before
  staging and a wrapped decision paragraph rejected by backlog lint; both are corrected.
- `node docs/research/design-map-depth/corpus.mjs verify "$LIB" --checkpoint`: exit 0;
  25 terminal sources, 208 pending, 2,071 canonical sections. Native extraction, repair diffs,
  gate reports, canonical packaging, manifest, report and change log reproduce. `DONE` absent.
- `node docs/research/design-map-depth/corpus.mjs privacy "$LIB"`: exit 0 on staged additions;
  zero source-shingle hits and zero distinctive-identifier hits. `node --test tests/scan.test.mjs`
  passes 4/4; the combined focused corpus/scan run passes 20/20.
- Private permission audit: zero violations. `node ops/backlog_cli.mjs lint`: 717 tasks pass;
  `git diff --check`: clean. All 296 native proposals replay: 293 accepted, 3 unresolved;
  zero provider calls and no inferred F1 character edits. No full suite run; CI remains pending.

## Continuation evidence (2026-11-01, local, pre-CI)

- `node docs/research/design-map-depth/corpus.mjs run "$LIB" 5`: two completed batches;
  10 terminal sources, 1,017 new sections, 4 pass, 5 pass-with-flags, 1 unsupported-format.
  Every converted source retains 100% character coverage; no conversion failures.
  All 10 per-source headroom readings had known provider availability and no BLOCK.
- New proposals: 396 (386 accepted, 10 unresolved), bringing corpus usage to 692/3,000.
  No additional provider calls or F1 character changes. Existing study evidence is unchanged.
- `node docs/research/design-map-depth/corpus.mjs verify "$LIB" --checkpoint`: exit 0;
  all 35 terminal sources replay, including native extraction, repair diffs, gate reports,
  canonical packaging, map bindings, manifest, report and change log. There are 198 pending
  sources; strict whole-library completion remains unverified and `DONE` is absent.
  Manifest SHA-256: `c01af1c42b4a5e76b1ab7970f615b5091b5046a2d5d33f497b11ef0f33a530c1`.
  Report SHA-256: `b931e029d07051f3b0ffe30facc55f393cdbb26c59fb1f0857364eb4b51e6077`.
- `node docs/research/design-map-depth/corpus.mjs bind-map "$LIB" "$PRIVATE_BINDINGS"`:
  14 reviewed associations sealed; 61 sources now have map codes. The original inventory,
  canonical bytes and existing bindings are unchanged. Supplement seal SHA-256:
  `c1539b32df83984d194bf5216ae08bb1d08074065c1394c88dd55bde9aad3c5f`.
- `node --test tests/design-map-depth-corpus.test.mjs`: 18/18 pass, including supplementary
  alias replay, duplicate/absent alias refusal, changed snapshot refusal and completed-corpus
  protection. The initial affected run passed 363/363 before the two new tests; the affected
  run after the code and documentation change passed 365/365 with process-table access.
- Staged privacy scan: zero source-shingle hits and zero distinctive-identifier hits.
  `node --test tests/scan.test.mjs`: 4/4 pass. Private permission audit: zero violations.
  Backlog lint: 717 tasks pass. `git diff --check`: clean. No full suite run; CI pending.

## Forty-five-source checkpoint evidence (local, pre-CI)

- `node docs/research/design-map-depth/corpus.mjs run "$LIB" 5`: two five-source batches;
  7 pass, 2 pass-with-flags, 1 conversion failure, and 219 new canonical sections.
  All nine successful conversions retain 100% character coverage. Headroom was checked
  before each source; provider availability was known and no BLOCK was reported.
- New proposals: 176 (165 accepted, 11 unresolved); corpus total 868/3,000. No additional
  provider calls or F1 character changes. The frozen study and converter pins are unchanged.
- One native conversion failed while parsing a named XML entity. Its isolated original,
  diagnostic and unassessed-gate report are sealed privately. The corpus continued;
  T-MVWG0O2H80PW records the follow-up as DEFERRED under the test-reliability cutoff.
- `node --test tests/backlog-lint.test.mjs tests/design-map-depth-corpus.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-source.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs`:
  365/365 pass, exit 0, with process-table access for timeout fixtures. No runtime code changed.
- `node --test tests/scan.test.mjs`: 4/4 pass. Private permission audit: zero violations;
  per-source headroom audit: zero BLOCK records and zero unknown provider readings.
  Backlog lint: 718 tasks pass; `git diff --check`: clean. No full suite run; CI pending.
- Manifest SHA-256: `43c49eb4dea0b1ea2369019516175a5e50315aecb5dd70d74c7bc205aec042e5`.
  Report SHA-256: `edef361e3bef82422e10f357fc8d5d2f5bfceda7cacf634eb51aa3c9ce9612d7`.
- `node docs/research/design-map-depth/corpus.mjs verify "$LIB" --checkpoint`: exit 0;
  all 45 terminal outcomes replay, including re-extraction, repair diffs, canonical files,
  gate reports, map bindings, manifest, report and change log. Whole-library gate/ledger
  criteria remain pending for 188 sources; `DONE` is absent.
- Final `bin/orbit test affected` selects the same eight files listed above. Their combined
  run with `tests/scan.test.mjs` passes 369/369 after the final task edit.
  `node docs/research/design-map-depth/corpus.mjs privacy "$LIB"`: zero source-shingle
  hits and zero distinctive-identifier hits on the staged checkpoint.

## Fifty-five-source checkpoint evidence (local, pre-CI)

- `node docs/research/design-map-depth/corpus.mjs run "$LIB" 5`: two five-source batches;
  10 pass, 23 new canonical sections, and 100% character coverage on all 10 sources.
  Progress was updated after each batch. All 10 per-source headroom readings had known
  provider availability and no BLOCK. New proposals: 0; corpus total 868/3,000.
- `node docs/research/design-map-depth/corpus.mjs verify "$LIB" --checkpoint`: exit 0;
  all 55 terminal outcomes replay, including re-extraction, repairs, gate reports,
  canonical packaging, map bindings, manifest, report and change log. Whole-library
  gate and ledger criteria remain pending for 178 sources; `DONE` is absent.
- Manifest SHA-256: `019ff512e964c3629e7c21cac1b1f7b420bbd50d5473c343ea9f7ea70a9a4917`.
  Report SHA-256: `8f7ff2001b8e80620048bdfa0852561327af34898f0189459b33975d6b759137`.
- `bin/orbit test affected` selects the same eight files listed above. Their combined
  `node --test` run with `tests/scan.test.mjs` passes 369/369, exit 0, with process-table
  access for timeout fixtures. No runtime code or converter pin changed.
- `node docs/research/design-map-depth/corpus.mjs privacy "$LIB"`: staged additions
  have zero source-shingle hits and zero distinctive-identifier hits.
- Private permission audit: zero violations. Backlog lint: 718 tasks pass.
  No new found work, provider calls, F1 character changes or human route.
  No full suite run; final-head CI and `suite-green` remain pending.

## Seventy-five-source checkpoint evidence (local, pre-CI)

- `node docs/research/design-map-depth/corpus.mjs run "$LIB" 5`: four five-source batches;
  17 pass, 3 pass-with-flags, and 39 new canonical sections. All 20 sources retain
  100% character coverage. Progress was updated after each batch. All 20 headroom
  readings had known provider availability and no BLOCK. New proposals: 0;
  corpus total 868/3,000. No runtime code, converter pin or frozen study output changed.
- Private permission audit: zero violations. All 75 terminal outcomes are checkpointed;
  158 sources remain pending and `DONE` is absent. Whole-library gate and ledger
  criteria remain unmarked, as does suite-green.
- Manifest SHA-256: `edba4491df3dd93719da52830adf2863169b2f08c1ff383235a7d31717435686`.
  Report SHA-256: `2a4acc04be6692b75d77e2d53cce1484f95a86b0b3db370924edab5725f6f3df`.
- `node docs/research/design-map-depth/corpus.mjs verify "$LIB" --checkpoint`: exit 0;
  all 75 terminal outcomes replay, including extraction, repair diffs, gate reports,
  canonical packaging, map bindings, manifest, report and change log. The verifier
  reports `verified: true`, `complete: false`, and `done: false`.
- `bin/orbit test affected` selects the same eight files listed above. Their combined
  `node --test` run with `tests/scan.test.mjs` passes 369/369, exit 0, with process-table
  access for timeout fixtures. No full suite run; final-head CI remains pending.
- `node docs/research/design-map-depth/corpus.mjs privacy "$LIB"`: zero source-shingle
  hits and zero distinctive-identifier hits on staged checkpoint additions. The new
  deferred task also passed its staged privacy scan before its separate local commit.
- `node ops/backlog_cli.mjs lint`: 719 tasks pass; `git diff --check`: clean.
  Research documentation check passes. No human route or headroom blocker.
- Found work: T-MVWH9ZD52U86 (DEFERRED). An empty heading reference inventory correctly
  fails the heading gate, but the aggregate residual-flags report omits its reason when
  every flag field is zero or false. Private gate reports retain the complete failure.
  The frozen implementation and existing verdicts remain unchanged.

## Whole-library completion evidence (local, pre-CI)

- `node docs/research/design-map-depth/corpus.mjs run "$LIB" 5`, then
  `node docs/research/design-map-depth/corpus.mjs run "$LIB" 153`: exit 0. All 158
  remaining sources reached terminal outcomes in inventory order: 127 pass,
  29 pass-with-flags, 1 conversion failure and 1 unsupported format. Progress was
  updated from the append-only ledger after every five sources. The final manifest,
  report, root index, change log and hash-bound `DONE` were written.
- Whole library: 233 terminal sources, 173 pass, 55 pass-with-flags, 2 conversion
  failures, 3 unsupported formats, zero pending; 6,201 canonical sections.
  This continuation added 2,832 sections. All 156 newly converted sources retain
  100% character coverage. Corpus completion does not mean every source passes
  every structural gate or qualifies for an experiment.
- New proposals: 1,094 (1,050 accepted, 44 unresolved); corpus total 1,962/3,000.
  Per-source limits remain unchanged. No additional provider calls or inferred F1
  character edits. All 158 headroom records have known provider availability and
  zero BLOCK readings. Frozen implementation pins and study outputs are unchanged.
- A second native EPUB conversion failed on an undefined named XML entity. Its
  isolated original, diagnostic and unassessed-gate report remain sealed privately.
  The existing DEFERRED task T-MVWG0O2H80PW now records two observed instances.
  Empty heading-reference reporting remains covered by T-MVWH9ZD52U86 (DEFERRED).
  No new task, human route or access blocker was needed.
- Private permission audit: zero mode violations and zero symlinks; directories
  remain 0700 and files 0600.
- Manifest SHA-256: `2c5b598f828f4113962948ab910e75a4bc629483856f914f880513bd046c50b2`.
  Report SHA-256: `3d25eac58c7ff025f62b2bcdeb1c4cd454cb19536d33f180e16bc5afa536b52a`.
  DONE SHA-256: `213a13dba8c57df34887527c1aa333cc337a430ae48c4891b1c4ec593f1c1268`.
- `node docs/research/design-map-depth/corpus.mjs verify "$LIB"`: exit 0, with
  `verified: true`, `complete: true` and `done: true`. Strict replay reproduces all
  233 outcomes, extraction evidence, repairs, gate reports, canonical packaging,
  map bindings, manifest, report, change log and DONE binding.
- The eight files selected by `bin/orbit test affected`, plus `tests/scan.test.mjs`,
  pass **369/369**, exit 0, with process-table access for timeout fixtures. The exact
  test command is recorded in the earlier checkpoints. No runtime code changed
  and no full suite ran.
- `node ops/backlog_cli.mjs lint`: 719 tasks pass; `git diff --check`: clean.
  Research documentation check passes.
- `node docs/research/design-map-depth/corpus.mjs privacy "$LIB"`: staged export
  passes with zero source-shingle hits and zero distinctive-identifier hits.
- CI is unavailable. `suite-green` remains unmarked and the task remains IN_PROGRESS
  pending final-head CI. Nothing was pushed, opened as a pull request or merged.

## Downstream hand-off

The next unit consumes `$LIB/inventory.json`, `$LIB/ledger.jsonl`, `$LIB/native-rules.json`,
`$LIB/manifest.json`, `$LIB/report.md`, `$LIB/DONE`, `$LIB/canonical/`,
`$LIB/map-bindings/`, source quality/repair evidence and `$LIB/runtime.json`.
There are no pending sources to resume. Preserve the frozen originals, terminal ledger,
converter pins and stable section IDs; any later repair needs an additive continuation
that retains the current evidence. The frozen study remains read-only.

Use the per-source gate reports to distinguish passes, structural flags, unsupported formats
and conversion failures. The report's known empty-reference omission does not erase the full
failure from the source gate report. The 14 sealed supplementary map associations identify
sources, not edition or passage equivalence. This corpus supplies provenance and canonical
source access; it does not authorize question authoring, experiment launch or a production
map rebuild. Strict corpus verification passes locally; CI remains pending.

## Landing reconciliation

Closure is staged conditional on the final PR head passing required `ci-ok`; the local
LIB-CI mark remains unset until hosted evidence exists. The PR body records that run and
head without changing immutable corpus evidence or making an evidence-only commit.
The original source branch and recovery bundle retain development history. Publication
applies only the corpus delta to current main, preserving landed S1/S2 documentation.
All 233 terminal outcomes and the quality distinction above remain unchanged. No new
conversion, structure proposals, research/model calls or experiment launch are performed.
