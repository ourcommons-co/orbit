---
id: T-MVVZKNIS2F01
title: S1 — canonical source layer + section index for the study books and probe sources
type: RS
kind: feature
status: IN_REVIEW
owner: agent
stream: implement
points: 5
depends_on: []
unblock: { kind: build, effort: hard }
blocked_reason: null
created: 2026-10-31
origin: { by: operator }
acceptance_criteria:
  - id: S1-EXTRACT
    done: true
    covers: behaviour-test
    text: "EPUB/PDF/Markdown fixtures produce stable IDs and faithful complete sections with indexes; repairs preserve non-whitespace content except heading/list markup. Rewording, duplicate IDs, lost table cells/code, undocumented size exceptions, symlinks and path escapes fail."
    check: {command: "node --test tests/design-map-depth-source.test.mjs tests/design-map-depth-substitution.test.mjs", expected_exit: 0}
  - id: S1-INDEX
    done: true
    covers: behaviour-test
    text: "Separate E5/BM25/RRF section indexes bind complete payloads and frozen Jev descriptors; index drift, probe contamination, question/key indexing, fallback and raw-section export to Jev fail through the adapter entry point. Existing card/vector bytes are preserved without an anchor filter."
    check: {command: "node --test tests/design-map-depth-section-index.test.mjs tests/design-map-depth-final.test.mjs", expected_exit: 0}
  - id: S1-EVIDENCE
    text: "Audited dates, ten books/seven recent/three classic/four domains, probe inventory, ID registry, repairs, source coverage, card snapshot and disjoint index hashes reproduce; altered bytes or missing source evidence fail."
    check: {command: 'node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1', expected_exit: 0}
  - id: S1-FEASIBILITY
    done: true
    text: "Under E1 each of ten study books has at least twice its frozen pilot quota of clean sections (zero block flags, matched heading, 300–3000 tokens), and at least two probes have four clean sections each. Evaluate all original source gates and retain residuals and seeded supervisor packets; S2 samples only the sealed clean lists."
    check: {command: 'node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --feasibility', expected_exit: 0}
  - id: S1-DOC
    done: true
    covers: docs-updated
    text: "README documents the OKF profile, stable IDs, fidelity/repair gates, source and index freezes, privacy/licensing boundary and hand-off; public evidence contains only allowlisted aggregates/hashes."
    check: {command: "node docs/research/design-map-depth/verify.mjs --public --unit S1", expected_exit: 0}
  - id: S1-CLOSURE
    covers: behaviour-test
    text: "Strict S1 completion can be proved from evidence that now exists: an additive closure record (public/s1-closure.json) binds the merged baseline export, the final-head CI run and the signed S2 GO, and `verify.mjs --private \"$STUDY\" --unit S1` accepts it without the pending-baseline allowance. A missing record, an unmerged baseline, a failed run or a changed recovery hash each still fail. The tests 'strict S1 completion binds the merged baseline, final-head CI and the signed S2 GO' and 'strict S1 completion refuses an unmerged baseline, a failed run or a changed recovery hash' in tests/design-map-depth-final.test.mjs prove it."
    check: {command: "grep -q 'strict S1 completion binds the merged baseline, final-head CI and the signed S2 GO' tests/design-map-depth-final.test.mjs && grep -q 'strict S1 completion refuses an unmerged baseline, a failed run or a changed recovery hash' tests/design-map-depth-final.test.mjs && node --test --test-name-pattern='strict S1 completion' tests/design-map-depth-final.test.mjs", expected_exit: 0, timeout_s: 300}
  - id: AC-SUITE
    covers: suite-green
    text: "The final PR head passes the whole suite; PR body records ci-ok run ID, head SHA and result."
    check: {command: "npm test", expected_exit: 0}
  - id: AC-PRIVACY
    done: true
    text: "Public changes contain no private source or study payload; private/public verifier checks the export allowlist."
    check: {command: "node --test tests/scan.test.mjs", expected_exit: 0}
spec:
  inputs:
    - { kind: path, ref: docs/research/design-map-depth/final-substitution-verify.mjs }
    - { kind: path, ref: docs/research/design-map-depth/baseline.json }
    - { kind: path, ref: docs/research/design-map-retest/recovery.json }
  outputs:
    - { kind: path, ref: tests/design-map-depth-source.test.mjs, ac: [S1-EXTRACT] }
    - { kind: path, ref: tests/design-map-depth-section-index.test.mjs, ac: [S1-INDEX] }
    - { kind: path, ref: tests/design-map-depth-final.test.mjs, ac: [S1-CLOSURE] }
    - { kind: interface, ref: "docs/research/design-map-depth/verify.mjs --private $STUDY --unit S1", ac: [S1-EVIDENCE, S1-FEASIBILITY] }
    - { kind: doc, ref: docs/research/design-map-depth/README.md, ac: [S1-DOC] }
    - { kind: path, ref: docs/research/design-map-depth/privacy.mjs, ac: [AC-PRIVACY] }
  effects:
    writes: [docs/research/design-map-depth/s1-closure.mjs, docs/research/design-map-depth/public/s1-closure.json, docs/research/design-map-depth/verify.mjs, docs/research/design-map-depth/README.md, tests/design-map-depth-final.test.mjs, tests/fixtures/review-coverage-extra/design-map-depth-final.json, backlog/t-mvvzknis2f01.md]
  capabilities:
    required: [node-tests, gh-api]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1580)

Still IN_REVIEW; the review changes no status, and no done mark was touched. A spec block and one criterion,
S1-CLOSURE, were added.

**Why it is still open.** Its code landed in #1010; no pull request was ever opened from its own branch. One
criterion is unmet, S1-EVIDENCE: the strict check exits 1 with "PR #1000 baseline export pending" and passes only
with the pending-baseline allowance. The text below calls PR #1000's baseline export and the final-head CI
"explicit pending gates".

**Those gates have since been met.** PR #1000 merged on 2026-11-01; the recovery record at its merge commit hashes
to the value the baseline file pins; #1010's final-head CI run succeeded; and the supervisor's GO for S2 is signed
in the README. But the strict check cannot pass as written: the verifier passes "baseline pending" as a literal,
the baseline file still says provisional, and editing either trips the verifier's own drift check.

**So the missing piece is additive**, and it is S1-CLOSURE: a closure record that binds the three pieces of
evidence, and a route in verify.mjs that accepts it, with tests for the record and for each way it must still
refuse. S1-CLOSURE fails today (its tests do not exist); the other criteria are as they were.

**Sealed files.** Two verifiers hash the converters and verifiers of this line of work
(docs/research/design-map-depth/substitution.mjs and corpus-native.mjs each list them, and check the hashes).
Editing a listed file in place breaks the private replay of S1 and the library's own verify. A fix goes into a
new, versioned file beside the sealed one. The closure record and its module are new files.

It needs this machine: the strict check re-runs a converter over a private original under `$STUDY`, and it reads
GitHub for the merged pull request and the run. Accepting that external evidence as closing the gates is the
operator's call, recorded in the pull request. docs/research/design-map-depth/verify.mjs and README.md are also
written by T-MVWC3LDYS546 and T-MVVZKOB7KTH7, both DEFERRED.

Operator decision (2026-11-04): take this task out of NF-MVX0V9MXZ89H's depends_on, because its layer has been on main since #1010, and reopen that task's hold. This task stays IN_REVIEW; its S1-EVIDENCE and AC-SUITE marks remain unset.

## Final single-source continuation (active)

The operator authorized one final replacement in the same era/domain and quota slot.
The required verbatim decision is recorded privately in `final-sub/decision.md` to keep
source titles and author identifiers out of this repository. That record is sealed with
the continuation evidence. Earlier routes and failed results below are historical.
Nine study books and both probes remain frozen. No R1 proposal allowance remains.
PR #1000's baseline export and final-head CI remain explicit pending gates.

## Evidence (local, pre-CI): final single-source continuation

**S1-FEASIBILITY is met under E1 for all ten books and both probes.** The last
replacement passes the original source gates: 230/230 heading matches, 692,859/692,859
represented characters, zero block flags, and 56 clean sections against a requirement of 12.
Its 112 complete canonical sections include 22 recorded size exceptions, which earn no
clean-section credit. Every credited heading is carried in the canonical units. No F1
restoration or R1 proposal was needed; the cumulative proposal count stays 600.

The two title-matching EPUB candidates tie on navigation: 243 distinct NCX targets,
four levels, 235 HTML contents links and 312 native headings. The chosen copy retains
chapter-specific HTML titles and the original package title. Selection preceded quality
evaluation; the reformatted copy was not tried as a second quality attempt. An unrelated
substring inventory match was excluded without conversion. Private originals were copied
into separate empty directories before parsing, with isolated Python and private modes.
The original edition statement establishes the replacement's 2025 cohort.

Nine passing books and both probes retain their exact metadata, canonical bytes, registry
rows, clean lists and original source packets. All prior R1/S2-sub freezes and failed
attempts remain immutable. The extended packet adds ten seeded replacement sections;
supervisor review is pending, not implied by mechanical verification.

| Source hash | Pilot quota | Clean / required | E1 |
| --- | --- | --- | --- |
| c9f9b435 | 6 | 56/12 | pass |
| d2d6ee88 | 6 | 222/12 | pass |
| d31f5b3c | 6 | 67/12 | pass |
| 802f83fa | 6 | 78/12 | pass |
| b87b7023 | 6 | 126/12 | pass |
| 3402f5cf | 5 | 12/10 | pass |
| d1b56903 | 7 | 88/14 | pass |
| 6209f336 | 7 | 81/14 | pass |
| d34beeb7 | 6 | 19/12 | pass |
| b80f9ab9 | 5 | 57/10 | pass |
| 3bfc2695 | probe | 125/4 | pass |
| fb04dcb6 | probe | 48/4 | pass |

The roster retains seven recent and three classic books and at least four domains. The
pilot allocation remains 40/20, with 60 total questions. There are **806 clean study** and
**173 clean probe** sections. Retrieval indexes include all **1,346 study** and **233 probe**
sections, including exclusions and residual flags. The probe index is byte-identical to its
predecessor. Only 112 replacement payloads were embedded locally; all retained embeddings
were reused. No live Jev, author, answer or judge calls occurred.

The frozen card/vector snapshot contains **2,949 cards**, selected only by source metadata,
without an anchoring filter. Original card bytes and vector rows are preserved, and the
complete input inventory/vector evidence is sealed privately. The read-only audit covers
17,072 map entries, with **zero probe citations**; multi-source/outside-source citations
remain explicit and were not fetched. The live map was not modified.

### Current local acceptance status

- [x] S1-EXTRACT: source/repair tests and native replacement conversion pass locally.
- [x] S1-INDEX: both complete indexes and the unfiltered card/vector snapshot are built;
  adapter negative tests pass, including raw-section export and fallback refusals.
- [ ] S1-EVIDENCE: source audits, byte preservation, freeze chain and full hand-off are
  verified locally with the explicit baseline exception. **PR #1000 baseline export remains
  pending**, so the unqualified strict criterion stays unmarked.
- [x] S1-FEASIBILITY: **met under E1**, ten books and both probes pass unchanged quotas.
- [x] S1-DOC: final continuation, verifier modes, privacy boundary and S2 hand-off documented.
- [ ] AC-SUITE: **pending**, no final-head CI evidence; no suite-green or full-suite claim.
- [x] AC-PRIVACY: aggregate allowlist and private source/identifier checks pass locally.

### Local verification commands

The final affected run and strict verifier outputs are recorded below before the evidence
commit. Initial snapshot replay exposed a verifier-only timestamp comparison: the runtime
validation helper generates a new timestamp on each call. The fix preserves the recorded
timestamp while checking its format and all content/scanner hashes. A regression test
rejects altered hashes. `final-sub/completion-freeze.json` seals the corrected verifier and
references the unchanged preliminary freeze; no source, index, snapshot or hand-off bytes
were rebuilt for this correction. `--allow-pending-baseline` excepts only the named external baseline gate; E1,
source evidence, card/vector bytes and indexes remain mandatory. The default strict command
must continue to reject the pending baseline. Nothing in this mode grants CI evidence.

- `bin/orbit test affected`: nine files selected.
- `node --test tests/backlog-lint.test.mjs tests/design-map-depth-final.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-source.test.mjs tests/design-map-depth-substitution.test.mjs tests/operator-docs.test.mjs tests/ops-test-affected.test.mjs tests/review-inventory.test.mjs tests/test-affected.test.mjs`:
  **364/364 pass** with process-table access before the final timestamp regression was added.
  That regression and all final-source focused cases then pass **9/9**. The earlier sandboxed
  run fails process-containment checks; the first unsandboxed run fails only two tracked-file
  inventory checks because staging had not completed. Both causes are resolved, not waived.
- `node --test tests/scan.test.mjs`: **4/4 pass**.
- `node ops/backlog_cli.mjs lint`: **716 task files pass**; `git diff --check`: clean.
- `verify.mjs --public --unit S1`: **exit 0**, public-verified, with baseline/CI explicitly pending.
- `verify.mjs --private "$STUDY" --unit S1 --allow-pending-baseline`: strict local completion
  replay; source, packet, index and original card/vector evidence must pass. Raw output is
  retained in `final-sub/review/local-completion.log`; the evidence commit requires exit 0.
- `verify.mjs --private "$STUDY" --unit S1 --feasibility`: full E1 replay; output is retained
  in `final-sub/review/local-feasibility.log`; the evidence commit requires exit 0.
- Default `verify.mjs --private "$STUDY" --unit S1`: must exit 1 specifically for the pending
  PR #1000 baseline, with output in `final-sub/review/local-baseline-pending.log`.
- `privacy.mjs --private "$STUDY" --staged`: source-shingle/identifier scan, requiring zero
  hits after staging the aggregate and task evidence. No raw source payload is exported.
- After the last evidence edit, repeat `bin/orbit test affected` and its nine listed files.
  The post-evidence log is `final-sub/review/local-affected-final.log`; the evidence commit
  requires exit 0. Its exact summary is retained privately. No full suite was run.

### S2 hand-off and immutable seals

Consume `final-sub/handoff.json` under the active private v5 root. It supplies ordered,
per-book clean section IDs and quotas, both probe lists, canonical inventory and registry,
source/date audits, both complete indexes, the card snapshot, and the extended review
packet at `final-sub/review/spotcheck.json`. Eleven retained source packets and the new
replacement packet remain linked; signatures are pending for the S2 review gate.

| Artifact | SHA-256 |
| --- | --- |
| Completion freeze | 2c2786a39449ebcc8ce90301456a3d11cf41c02e6b8227cf7da79ad43b6049a8 |
| Study index | 01ef63528b011c6978e355e0d3cacb85263e7d8e003775afd941cb768e824bc3 |
| Probe index | f31492211f052d4f0dc1a5e57e3d433c1dfdf08c438a8829345c3bb76596f38f |
| Card/vector snapshot seal | c7d942b190c09ea503d1591a6bfb4c4e334a37c53a481062e9f4c73e13e7f957 |
| S2 hand-off | 5f2798ec620ee6dd77eab3cdf211236ebb86165a76efd74767b87c040ea77844 |
| Verbatim private operator decision | f52867febfd6e1c1cd745096ef0de5ca0e118bdf0650bdba8bc13eeec1e3684e |

No new blocker route or found-work task is needed. Existing
[T-MVWC3LDYS546](t-mvwc3ldys546.md) stays **DEFERRED** and records the 648 retained block
flags separately from successful E1. No new repair authorization is implied. S2 consumes
this source hand-off subject to its baseline and registration/calibration prerequisites;
supervisor source review remains part of its signed launch gate. CI remains independently
pending. No push, PR, merge, installation or production-map write occurred.

## Dispatch note (v5)

Bind `STUDY="$HOME/.local/share/orbit/studies/design-map-depth-20261031/canonical-v5"` for all v5 commands. Earlier attempts stay immutable under the study base. S0 baseline and CI remain external gates. The supplied v5 plan and replacement task contract are authoritative; private roster names remain outside the repository.

Agent decision (2026-10-31, operator-approved direction): retire per-card anchoring; build canonical layer 1 and a section index; arm 3 uses query-retrieved sections. Why: four feasibility attempts anchored 0–72.5%, because cards are paraphrased and their line references point at missing conversions; a faithful, structured source layer with stable section IDs fixes provenance at the root. Alternatives: semantic card-to-section join (rejected: still a guessed link with a non-deterministic gate); keep tuning anchoring (rejected: post-hoc fitting).

## Amendment S2-sub (active)

Agent decision (2026-10-31, yolo): substitute the four E1-failing study sources with EPUB sources that have map cards, preserving era and domain coverage, and replace the probe sources with un-ingested vendor documentation (amendment S2-sub). Why: well-structured EPUBs converted cleanly, while outline-less, layout-heavy PDFs failed E1 even after 480 accepted structure repairs; vendor docs are already Markdown, dated 2025–26 and never ingested, a stronger post-2025 probe. Alternatives: more PDF repair (rejected: flags fell only 1,528 → 1,459); run with six books (rejected: can't reach 60 questions within per-book caps or keep the spread).

The continuation uses `s2sub/` beneath the active private root. Six passing sources and
all their canonical bytes, eligibility lists and source packets remain frozen. Substitutes
inherit replaced active roster positions and quotas. Two Markdown collections replace
all earlier probes; each file is one chapter. Remaining R1 proposal allowance is 83.
Earlier failed gates below are historical evidence. Baseline export and CI stay pending.

## Evidence (local, pre-CI): targeted S2-sub continuation

**E1 fails for one study source. S2 remains blocked.** Four EPUB replacements and two
Markdown probe collections were evaluated. Six retained books were neither rebuilt nor
re-sampled; their exact canonical inventory rows, files, clean lists and original packets
remain bound to the R1 freeze. Replacement slots preserve the active R1 order and quotas.

| Source hash | Role | Heading matched / denominator | Block flags | Size exceptions | Clean / need | E1 |
| --- | --- | --- | --- | --- | --- | --- |
| 85a7efae | substitute | 307/416 | 0 | 33 | 1/12 | fail |
| d2d6ee88 | frozen | 696/696 | 0 | 46 | 222/12 | pass |
| d31f5b3c | frozen | 365/365 | 199 | 28 | 67/12 | pass |
| 802f83fa | substitute | 212/212 | 0 | 13 | 78/12 | pass |
| b87b7023 | frozen | 74/74 | 0 | 32 | 126/12 | pass |
| 3402f5cf | frozen | 356/622 | 274 | 17 | 12/10 | pass |
| d1b56903 | substitute | 208/208 | 0 | 13 | 88/14 | pass |
| 6209f336 | frozen | 134/134 | 0 | 8 | 81/14 | pass |
| d34beeb7 | frozen | 15/17 | 174 | 3 | 19/12 | pass |
| b80f9ab9 | substitute | 465/476 | 0 | 8 | 57/10 | pass |
| 3bfc2695 | probe | 485/485 | 0 | 48 | 125/4 | pass |
| fb04dcb6 | probe | 368/368 | 1 | 10 | 48/4 | pass |

Every source retains **100% character coverage** and passes the size gate with explicit
exceptions. Exceptions never count as E1-clean. Original heading/block gate failures remain
visible even for books that pass E1. The failed substitute's 109 unmatched references exclude
117 of 118 sections; visual and size exclusions are separately retained, not waived.

The frozen new queue contains 116 sections. **83 proposals: 74 accepted, 9 unresolved, no
retries; 33 sections unattempted at the ceiling.** Combined with R1: **600 proposals, 554
accepted, 46 unresolved**. All 83 proposals target the first replacement in frozen source
order. Its heading matches increase 286 → 307; clean sections remain 1. No further repair,
source replacement for quality, authoring or provider call is performed. F1 required no
character restoration. Recorded diffs, before/after hashes and structural actions remain private.
Final heading inventories include only headings carried by canonical units: another substitute's
native inventory loses 11 unavailable heading nodes at this reconciliation (476 → 465),
retaining the same 476-reference denominator; its final 57 clean sections still pass E1.

Private edition/date audits cover the ten books and both probe sets. One replacement's title
page establishes a 2025 first edition despite 2026 package metadata; another is a 2025 second
edition. The classic replacement's 2021 publication statement takes precedence over its 2022
copyright year. The retained unknown-date source carries a supplied 2002 release statement;
its publisher edition remains explicitly unspecified. No filename date is used. Probe as-of
mtimes cover all **42 + 27 Markdown files**. The optional PDF is excluded without a conversion
or clean-section claim. These audits establish cohort dates, not unseen knowledge or earliest
procedure dates; S2 still owns procedure-level contamination audits.

The read-only live-map audit covers **17,072 cards** and finds **zero citations** to the probe
files. Every active book has metadata-assigned cards (**2,892 total**, without an anchor
filter); this is presence evidence, not the still-pending byte/vector snapshot. No live-map
file was changed.

Canonical inventory: **1,585 sections**, comprising **1,352 study** and **233 probe** sections.
The E1 lists contain **751 clean study** and **173 clean probe** sections. Both retrieval
indexes include every active section, including residual flags. The new seeded ten-section
packet covers all six new sources; six additional source packets contain ten sections each.
All supervisor packets remain unsigned. No frozen source is re-sampled.

### Current acceptance status

- [x] S1-EXTRACT: local source, repair and targeted Markdown conversion tests pass; complete
  source projections, literal blocks, quota preservation and negative cases are exercised.
- [ ] S1-INDEX: all-section index rebuild and adapter tests complete locally; the unfiltered
  card/vector snapshot remains pending because E1 failed.
- [ ] S1-EVIDENCE: this checkpoint, source/date/map-citation audits and freeze chain reproduce;
  the complete card snapshot and PR #1000 baseline export remain pending.
- [ ] S1-FEASIBILITY: **fail**, source `85a7efae` is 1/12. Both probes pass. No gate is relaxed.
- [x] S1-DOC: active continuation, unchanged gates, diagnostics and blocked hand-off documented.
- [ ] AC-SUITE: **pending**, GitHub Actions unavailable; no suite-green or full-suite claim.
- [x] AC-PRIVACY: public allowlist and staged private source-shingle/identifier scans pass.

### Commands and results

- `bin/orbit test affected`: eight files selected, including the new substitution test.
- `node --test tests/design-map-depth-source.test.mjs tests/design-map-depth-section-index.test.mjs tests/design-map-depth-substitution.test.mjs`:
  **82/82 pass**. The nine new tests cover literal-block preservation/failures, symlinks,
  slot order, frozen-source sampling exclusion, citation inventory, public tampering and privacy.
- `substitution.mjs prepare/evaluate/canonical/index`: offline private continuation; original
  copies are isolated before parsing; Python uses `-I`; no remote provider or live Jev calls.
- Initial sandboxed affected run: 343/356 pass; process-containment failures need process-table
  access, and two mapping guards identify missing transitive test-selection rows. Those rows
  are added; both mapping guards and all nine new tests pass afterward. The final eight-file
  run uses process-table access and records its result in `review/s2sub-affected-final.log`;
  the evidence commit is conditional on exit 0. None of these runs is CI or suite-green evidence.
- `node ops/backlog_cli.mjs lint`: **716 task files pass**; `git diff --cached --check`: clean.
- `privacy.mjs --private "$STUDY" --staged`: **pass**, zero source-shingle and identifier hits.
- Standard `patch` replay: **74/74 accepted diffs apply byte-exactly**, with no new proposals.
- Codex headroom remains known with no provider block; OS/CI readings are partly unavailable.
  No separate repair provider was launched; current-session effort/tokens/cost remain null.

### Final local verification and seals

- Eight-file affected run with process-table access: **356/356 pass**; source/index focused
  run: **82/82 pass**; repository privacy scan: **4/4 pass**.
- `verify.mjs --public --unit S1`: **exit 0**, public-verified; no private completion claim.
- `verify.mjs --private "$STUDY" --unit S1 --checkpoint`: **exit 0**,
  checkpoint-verified-not-complete; all new conversions, proposals and gates replay;
  six retained sources and predecessor seals are unchanged; both complete indexes are disjoint.
- `verify.mjs --private "$STUDY" --unit S1 --feasibility`: **exit 1**, expected E1 rejection.
- `verify.mjs --private "$STUDY" --unit S1`: **exit 1**, expected incomplete-evidence rejection.
- Implementation commit: `ca424e20`. The subsequent evidence commit records this route,
  aggregates and the deferred-task update. Both are local and carry the required co-author.
- After the aggregate export and final evidence edit, repeat `bin/orbit test affected` and
  its listed eight files. `review/s2sub-post-export-affected.log` is the final evidence;
  the evidence commit requires exit 0. No suite-green checkbox is marked.

| Artifact | SHA-256 |
| --- | --- |
| S2-sub input freeze | 3cac4c43369b27f0b7ccf419214bc25e833ef2b3f53cccac8393b699f4702222 |
| S2-sub gate freeze | 9203c90ba69065d8024c655a4f62b06f4fb75e7cff5b1a5262c9518d622baa48 |
| S2-sub canonical freeze | 4e05c0ca38419e2d62504e3de24e823176213ad5f79b09422efb37f624e79f7b |
| S2-sub index freeze | 73cb6d6b32246618971f7fa71eb4ac07ebf9329fc24c1c81a66df2e195221cdb |
| S2-sub audit freeze | d53980eaddfe85db7aa9463b863a8e6fde595e62eec48ef7e39b3f457edd80a0 |
| S2-sub supplement freeze | 69b34760abe3224277f9209222fb86cfa2cf6770ea216510c1c444b10745d66d |
| S2-sub final freeze | 764368e08466846d9e000f7fbe20f5e89c64a5c5783cf2db62999adcf682b4b2 |
| Study index | 6d30d557f2927a6a3afe30ee876569cd8963415d3842b6c048bb8af7bf679517 |
| Probe index | f31492211f052d4f0dc1a5e57e3d433c1dfdf08c438a8829345c3bb76596f38f |

### Found work and S2 hand-off

No new task is minted. Existing [T-MVWC3LDYS546](t-mvwc3ldys546.md) remains **DEFERRED** and
now records the exhausted total ceiling and targeted residuals. Further repair requires a
new operator decision. No push, PR, merge, installation, full suite or live-map write occurs.

S2 receives diagnostic `s2sub/` manifest, date/map audits, before/results, repair queue/ledger,
E1/clean lists, inventory/registry, all-section study/probe indexes, review packets and freeze
chain, linked to immutable R1 evidence. **It must not sample or author questions.** E1,
card/vector snapshot, PR #1000 baseline export and supervisor review remain launch gates;
CI remains pending independently. The single route in front matter is the current blocker.

## Amendments R1 and E1 (active)

Agent decision (2026-10-31, yolo): run the structure-repair pass at scale with a raised, frozen ceiling (amendment R1): at most one proposal plus one retry per flagged section, and at most 600 repair proposals in total, then re-evaluate all gates. Why: content fidelity is already 100% and the remaining failures are the structural defects the repair pass was designed for; the operator wants a consistently formatted canonical layer. Alternatives: skip repair (rejected: leaves the canonical layer inconsistent); unbounded repair (rejected: uncontrolled cost).

Agent decision (2026-10-31, yolo): an experiment-grade feasibility gate (amendment E1). S1 hands off to S2 when every study book has at least 2× its pilot question quota of fully clean sections (zero block flags, heading matched, size within bounds); character coverage is already 100%. S2 samples only from clean sections; remaining flags are documented and fixed in a separate canonical-quality task. Why: the experiment needs faithful, cleanly bounded sections for questions, not a perfect corpus; full canonical quality is the corpus goal, not the experiment's prerequisite. Alternatives: require every gate to pass for every book (rejected: blocks the experiment on PDF layout repair); proceed with flagged sections (rejected: questions could be written from mis-bounded text).

Agent decision (2026-10-31, yolo): retain the existing independent reference-heading requirement for clean-section credit, and count only strict 300–3,000-token sections under E1. Why: typography-only fallback and size exceptions are unresolved quality evidence, not fully clean sampling sections. Alternatives: credit unassessed headings (rejected: no independent match); count size exceptions (rejected: E1 explicitly requires size within bounds).

Agent decision (2026-10-31, yolo): generate the bounded per-section proposals with a Codex-authored deterministic repair procedure in this session, retaining unresolved proposals and exact replay evidence. Why: repeated PDF layout patterns admit conservative source-bound transformations without additional provider calls; the current agent is the authorized repair agent. Alternatives: spawn more repair agents (rejected: not authorized by this unit); infer table cells or absent headings (rejected: cannot verify structure or fidelity).

Agent decision (2026-10-31, yolo): correct only the unified-diff serialization of the existing 517 proposals, preserving the format-0 evidence and proving identical actions, content hashes, statuses, counts and source results. Why: a trailing-newline regression made recorded patches non-applicable even though structural/content checks passed. Alternatives: keep malformed patches (rejected: evidence must replay); make new repair proposals (rejected: no quality retry or budget increase is authorized).

R1/E1 supersedes the earlier all-source feasibility prerequisite only. The sealed G2 inputs, queue and results remain unchanged. The continuation writes `r1/` artifacts and `repairs/structure-repairs.jsonl` beneath the active private root. Historical completion/route paragraphs below describe earlier attempts, not the active gate.

## Evidence (local, pre-CI): R1/E1 continuation

The bounded pass evaluated all 517 flagged sections in frozen source order: **480 accepted proposals with
structural edits, 37 unresolved no-change proposals, zero retries, zero unattempted sections**.
Every proposal is recorded privately; the 600 ceiling was not reached. No additional provider,
author, answer, judge or Jev calls were made. Current-session effort/tokens/USD are unavailable
and remain null. All sources retain **100% character coverage**. Block flags fall from
1528 to 1459; the strict all-source gates remain separately reported.

| Source hash | Role | Heading matches before → after | Block flags before → after | Clean / need |
| --- | --- | --- | --- | --- |
| fb173a94 | study | 0/0 → 0/0 | 43 → 41 | 0/12 |
| d2d6ee88 | study | 696/696 → 696/696 | 0 → 0 | 222/12 |
| a52ba8b1 | replaced | 36/45 → 36/45 | 12 → 12 | — |
| d31f5b3c | study | 364/365 → 365/365 | 216 → 199 | 67/12 |
| 5e4f150a | study | 333/352 → 333/352 | 453 → 447 | 1/12 |
| b87b7023 | study | 67/74 → 74/74 | 0 → 0 | 126/12 |
| 3402f5cf | study | 356/622 → 356/622 | 274 → 274 | 12/10 |
| 5078590b | study | 0/0 → 0/0 | 253 → 253 | 0/14 |
| 6209f336 | study | 134/134 → 134/134 | 0 → 0 | 81/14 |
| d34beeb7 | study | 15/17 → 15/17 | 218 → 174 | 19/12 |
| 568db421 | probe | 15/15 → 15/15 | 0 → 0 | 6/4 |
| ff521c86 | probe | 1/38 → 38/38 | 43 → 43 | 2/4 |
| 1d7aaccd | probe | 0/69 → 0/69 | 7 → 7 | 0/4 |
| 8c3456a7 | study | 285/416 → 341/416 | 0 → 0 | 1/10 |
| 40ba25dd | probe-fallback | 0/0 → 0/0 | 9 → 9 | 0/4 |

A 0/0 heading count is **unassessed**, never 100%. Four study books fail E1; only one of four
probes reaches four clean sections. No E1 feasibility or S2 authoring hand-off is claimed.
The conservative localization retains an unresolved reference against its whole original
destination when a narrower position cannot be proven; it does not infer a clean span.

All 1272 canonical sections are rebuilt with directory indexes, registry and 15 seeded
source packets. The retrieval corpus comprises 1206 active study sections and 49
probe sections; clean authoring lists do not filter retrieval. The replaced source remains
diagnostic and excluded from both indexes. Source packets remain unsigned.

### Acceptance status

- [x] S1-EXTRACT: recorded diff/content/code/table invariants, frozen source order, ceiling,
  exact replay and E1 quota tests pass locally.
- [ ] S1-INDEX: section/probe adapter tests and full canonical index rebuild are implemented;
  the contract's unfiltered ten-book card/vector snapshot remains pending from G2.
- [ ] S1-EVIDENCE: R1 checkpoint evidence is reproducible; complete edition/date audits,
  baseline and unfiltered card snapshot remain pending. No audit is fabricated.
- [ ] S1-FEASIBILITY: E1 fails at the counts above. The single consolidated route supersedes
  the old G2 route. Remaining canonical quality is found work, not a lowered gate.
- [x] S1-DOC: active R1/E1 rules, verifier and conditional hand-off are documented.
- [ ] AC-SUITE: final-head CI remains pending; Actions unavailable. No full-suite claim.
- [x] AC-PRIVACY: public evidence uses only hashes/counts/verdicts; staged private-source
  shingle/identifier scan and generic repository scan pass.

### Commands and results

- `bin/orbit chain headroom --json --provider codex`: known Codex plan headroom, no block;
  operating-system/CI readings unavailable in the sandbox. No additional provider calls.
- `r1-pipeline.mjs prepare "$STUDY"`: 517 flagged sections, ceiling 600, frozen before repair.
- `r1-pipeline.mjs evaluate "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"`: all 15 sources evaluated;
  517 proposals, 480 accepted, 37 unresolved. The first cache selection failed the frozen E5
  pin check before proposals; the existing managed cache matches every original pin.
- `r1-pipeline.mjs canonical "$STUDY"`: 1272 sections, 15 packets, private modes.
- Focused repair/counting tests pass, including source-entry-point replay and tamper refusal.
- Initial affected run: 343/345 pass. New-task origin metadata and unstaged runtime inventory
  caused two setup failures; both are corrected before the final affected run.
- No full-suite run, push, PR, merge, installation or live-map write.

- `r1-pipeline.mjs index "$STUDY" "$STUDY_PYTHON" "$E5_MODEL"`: 1206 study and 49 probe
  sections encoded under the unchanged local E5 pin; both full-payload indexes are disjoint.
- Standard `patch` application of every accepted proposal: **480/480 byte-exact**; all 517
  actions, verification hashes, statuses and source results are identical to format 0.
  The original evidence remains archived; serialization replay consumes no new proposals.
- Trailing-newline regression: fails before the serialization fix, passes afterward, covering
  terminal newline, missing terminal newline, trailing blank line and empty-input cases.
- `verify.mjs --public --unit S1`: exit 0, public-verified; private evidence not checked.
- `node --test tests/scan.test.mjs`: 4/4 pass. Final staged privacy verification also scans
  the aggregate and task evidence against all retained source text and private identifiers.

| Artifact | SHA-256 |
| --- | --- |
| R1 input freeze | d8f4aa34d6226323067621af643f658d0f000f6f85f5590dd03dc533f4fde97f |
| R1 gate freeze | 50d6d9b29c200d2417b41bd3ef48b32e80fab13d393344c60d1bc28f1c905dc4 |
| R1 canonical freeze | 6dbc9372b5522645610d7470225c77dbc76b427d6228d82267a731dd605de428 |
| R1 index freeze | 21fd4228a21be0a9227422931bbd25e1a2c8a1417dbb698a80c9972b0a3c245e |
| R1 final freeze | d81c6a37c857474a121da37ca7db7fe4c7f882dd19177ac74765ce0339c7a1c1 |
| Study section index | 520be29f1549adb4c56f45c4320f2d507c00e6eefc446011b136795e123038ea |
| Probe section index | b3eeec4bbeeb45073aa942d58080f040d19024a6f94f2ec13b4e2acbeb63dd85 |

- `verify.mjs --private "$STUDY" --unit S1 --checkpoint`: **exit 0**, checkpoint-verified-not-complete;
  15 sources, 517 proposals, 480 accepted, 1206 study/49 probe indexed sections, 529 clean
  study/8 clean probe sections, feasibility false. The full replay includes archived diff-format
  evidence and proves unchanged proposal choices and source results.
- `verify.mjs --private "$STUDY" --unit S1 --feasibility`: **exit 1**, expected E1 rejection;
  every source is evaluated before the failure. The checkpoint pass is not feasibility success.
- `bin/orbit test affected` selects backlog-lint, design-map-depth-section-index,
  design-map-depth-source, operator-docs, ops-test-affected, review-inventory and test-affected.
  Run these seven files with `node --test`; the authoritative final result is retained privately
  in `review/r1-affected-final.log` and `review/r1-affected-final.exit`. The evidence commit is
  conditional on exit 0. No `npm test` or full suite was run.
- `node ops/backlog_cli.mjs lint`: 716 task files pass. `git diff --check`: clean.
- Local implementation commits: `44e18b20` (R1/E1), `a1f76e17` (patch serialization/replay).
  The final evidence commit carries this task, public aggregates and the deferred follow-up.


### Found work and next consumer

[T-MVWC3LDYS546](t-mvwc3ldys546.md), **DEFERRED**, owns the remaining structural quality.
It records per-source residuals and requires a fresh authorized repair budget. No additional
found-work task is minted.

S2 receives **no authorization to sample**. The supervisor and follow-up task consume
`r1/e1.json`, `r1/clean-sections.json`, result/eligibility inventories, canonical files and
registry, both indexes, repair ledger, source packets and freeze chain as diagnostic evidence.
If a later authorized continuation passes E1, S2 samples only its sealed clean lists and
still satisfies the baseline/audit/snapshot/supervisor-review requirements.

## Amendment G2 (historical checkpoint)

Agent decision (2026-10-31, yolo): amendment G2. Exclude TOC entries whose targets are absent from the original archive itself from the heading-coverage denominator, with evidence, and record them as a source-completeness note; sample questions only from content present. Why: the gate measures conversion fidelity, and a conversion can't reproduce content the supplied original lacks; conversion-caused losses still fail. Alternatives: drop the source (rejected: the reserve is spent, and the conversion is faithful to what exists); lower the threshold (rejected: would also excuse conversion losses).

Agent decision (2026-10-31, yolo): evaluate every gate for every source before deciding feasibility, and report all failures together, instead of stopping at the first failing source. Why: serial stops cost one full run per defect; a complete picture lets the supervisor dispose of all issues at once. Alternatives: keep stopping at the first failure (rejected: six serial runs so far); auto-resolve all failures (rejected: removes supervisor disposition of genuine fidelity failures).

## Amendment F1 (active)

Agent decision (2026-10-31, yolo): add fidelity patches (amendment F1): restore characters verifiably present in the original but lost in extraction, with recorded evidence, and judge block integrity and character coverage after patching. Why: a missing closing brace is an extraction loss, not an editorial change; restoring what the original contains keeps the canonical layer faithful, while the structure-only rule exists to prevent rewording. Alternatives: drop the source (rejected: the reserve is spent, and one character is not a fidelity failure); accept the truncated block (rejected: violates the zero-truncation gate).

F1 continuation evidence is separate from the immutable preflight and G1 stop. Each patch records source, section, block, exact characters, before/after hashes and original evidence in the active private root’s `repairs/fidelity-patches.jsonl`. Only evidenced insertion/restoration or block whitespace repair is allowed; rewording, reordering and inferred content fail. Gates are evaluated after patching.

## Amendment G1 (active)

Agent decision (2026-10-31, yolo): refine the heading-coverage gate's definition (amendment G1) without changing its 95% threshold or any other gate. Why: TOC entries for front/back matter and part dividers have no body heading, and TOC wording routinely abbreviates body headings, so the original count measured TOC style, not conversion fidelity; character coverage, block integrity and size gates remain the faithfulness checks. Alternatives: lower the threshold (rejected: post-hoc loosening); substitute more books (rejected: the reserve is spent, and the defect would recur).

The preflight and its substitution remain immutable attempt 1. G1 is a separate versioned
attempt, frozen before re-evaluation. Its private mapping ledger records every exclusion,
located heading, alias method and fallback. No heading may satisfy two TOC entries.
The 95% heading threshold, 98% character threshold, block/size gates, repairs and
supervisor packet requirements remain unchanged. A study faithfulness failure stops this
attempt without another substitution. Failed probes remain recorded; at least two passing
probes are needed for a later S2 allocation.

## Unit specification

**RS / feature / 5 / Codex; T-MVVZKNIS2F01; depends_on S0**, private originals and converters. Implement the Canonical source layer and Section index specifications above. Own `R/convert.py`, `extract.mjs`, `library.mjs`, `section-index.mjs`, `schema.json`, `verify.mjs`, `privacy.mjs`, `README.md`; extend `tests/design-map-depth-source.test.mjs` and add `tests/design-map-depth-section-index.test.mjs`. Private outputs include original/conversion evidence, canonical files/indexes/ID registry, source-span and block inventories, repair diffs, quality reports and supervisor packets, the bounded card snapshot, and separate study/probe section indexes. Public `sources.json`, privacy-filtered `sources-used.md` and baseline export contain no source payloads.

Keep the operator-approved ten-book roster and substitutions recorded in the private v5 contract. Audit editions/dates from originals, not filenames; confirm seven recent (2025–26), three classic (before 2022), and at least four domains including concurrency. Preserve unknown-date checkpoints until evidence resolves them. Keep the three approved probe sources and single declared fallback in the private roster; freeze final membership before sampling. All sources pass identical gates and probes remain absent from the card snapshot. Private titles and identifiers are deliberately retained only in the supplied contract and private manifest.

Reuse A1 conversion artifacts only when original/converter hashes and v5 fidelity gates support them. Reuse `safePath`, private file modes, immutable writes, canonical JSON/hash seals, heading/block helpers, schema validation, original vector-preserving snapshot code and privacy scans. The existing converter can inform EPUB structure, PDF XML/outline and the frozen font fallback, but blind page-start heading insertion and lost figures/footnotes must be corrected under the new rules. Retire `anchor()` matching, lexical thresholds, 40-card frames, cropped citation windows and anchor-rate acceptance from the active path; preserve their sealed evidence and old implementation for historical replay. Version the new schemas and gates; never reinterpret old successful checkpoint checks as v5 completion.

Write v5 artifacts into a fresh private run directory, e.g. under the study base's `canonical-v5`, recording predecessor hashes. Dispatch binds `$STUDY` to this active root for all v5 commands; old attempts remain unchanged. Freeze rules and inventories before repairs; build canonical sections and quality evidence, then both indexes and the unfiltered-by-anchor card snapshot. S1 does no question authoring or answer/judge calls. Codex repair limits and local indexing are specified in the common budget contract.

**Feasibility and substitution.** Every study book must pass every layer-1 quality gate; every probe source must pass before S2's probe authoring. On a source-quality failure, apply the recorded substitution rule once: a prospectively declared reserve preserving era/domain coverage and map availability for a study book (or the named probe fallback), selected and hashed before v5 gate outcomes, then run the identical gates in a separate immutable attempt. There is at most one replacement attempt in the v5 study roster and one named probe fallback attempt, not iterative book shopping; a remaining failure or failed replacement stops and reports with full original denominators. The prior anchoring replacement attempt stays in historical evidence and is not a pass under the new gates. Missing originals/access routes `ops/access`, not a convenience substitution. No questions are sampled before a final passing roster and inventories are sealed.

## Hand-off

**Hand-off:** common evidence plus active private-root binding, final roster/edition/date audits, immutable canonical inventory and ID registry, quality numerators/denominators/exceptions and repair diffs, per-source supervisor packets/review records, both index/model/config hashes, unchanged card snapshot, eligibility/exclusion ledger and available section quotas/reserves. S2 samples canonical sections only. Unfilled quotas or failed mechanical source gates block authoring. Source-packet supervisor review is completed in S2 and included in the signed post-registration go/no-go that gates S3; packet generation alone does not imply sign-off. S1's own branch owns its task update; the replacement brief is supplied separately, not applied to that worktree here.

## Common specification and evidence contract (v5)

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


## G2 disposition (active, local, pre-CI)

The previous route was removed and blocked reason cleared on resumption. G2 now evaluates all
15 attempted sources before deciding feasibility: the ten original study slots, spent study
reserve, three original probes and sole named probe fallback. Two active study books and one
probe pass every gate. Eight active study books fail, as do the replaced diagnostic study source
and three probe/fallback sources. One consolidated product route lists every failure. S2 remains
blocked; no additional study substitutions or question sampling occurred.

Agent decision (2026-10-31, yolo): evaluate the sole predeclared probe fallback after the original probe evaluation establishes fewer than two passing probes. Why: the amended hand-off still requires at least two passing probes, and the contract permits exactly this fallback. Alternatives: stop after the first probe failure (rejected: violates evaluate-all-then-report); choose another probe (rejected: unauthorized source shopping).

The nine absent-original targets are evidenced in the private archive listing, manifest/spine,
member hashes and fragment inventories. That source now passes at 134/134, with eight G1
exclusions and nine G2 dangling entries. Its completeness note restricts later questions to
present content. Present-but-unmatched entries still count. One original-bound F1 patch is
applied before gates and token counts; no additional original-backed restoration was identified.
Restored characters earn no additional coverage against the frozen extraction denominator.

### Every source and every gate

All character denominators are frozen non-whitespace positions. Size columns show section count /
validated typed exception count. † means no authoritative TOC or independent chapter denominator is established:
typography alone earns no coverage credit, so the heading gate is unassessed and fails. Block flags retain page/XML or native evidence;
unresolved detection/layout ambiguity fails the gate even when all extracted characters survive.

| Source / identity hash | Heading G1/G2 | Dangling | Character | Block integrity | Size: sections / exceptions | F1 | Artifacts |
| --- | --- | ---: | --- | --- | --- | ---: | --- |
| Study 1 / fb173a94 | **Fail** unassessed † |  | Pass 623235/623235 | **Fail** 43 flags | Pass 100 / 10 | 0 | Diagnostic only |
| Study 2 / d2d6ee88 | Pass 696/696 |  | Pass 950641/950641 | Pass 134 blocks | Pass 270 / 46 | 0 | Built |
| Study 3 (replaced) / a52ba8b1 | **Fail** 36/45 |  | Pass 83799/83799 | **Fail** 12 flags | Pass 17 / 8 | 0 | Diagnostic only |
| Study 4 / d31f5b3c | Pass 364/365 |  | Pass 890292/890292 | **Fail** 216 flags | Pass 181 / 28 | 0 | Diagnostic only |
| Study 5 / 5e4f150a | **Fail** 333/352 |  | Pass 704330/704330 | **Fail** 453 flags | Pass 99 / 7 | 0 | Diagnostic only |
| Study 6 / b87b7023 | **Fail** 67/74 |  | Pass 460435/460435 | Pass 571 blocks | Pass 162 / 32 | 0 | Diagnostic only |
| Study 7 / 3402f5cf | **Fail** 356/622 |  | Pass 600315/600315 | **Fail** 274 flags | Pass 106 / 17 | 0 | Diagnostic only |
| Study 8 / 5078590b | **Fail** unassessed † |  | Pass 678203/678203 | **Fail** 253 flags | Pass 1 / 1 | 1 | Diagnostic only |
| Study 9 / 6209f336 | Pass 134/134 | [object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object] | Pass 588149/588149 | Pass 22 blocks | Pass 92 / 8 | 0 | Built |
| Study 10 / d34beeb7 | **Fail** 15/17 |  | Pass 519677/519677 | **Fail** 218 flags | Pass 71 / 2 | 0 | Diagnostic only |
| Probe 1 / 568db421 | Pass 15/15 |  | Pass 69671/69671 | Pass 29 blocks | Pass 12 / 0 | 0 | Built |
| Probe 2 / ff521c86 | **Fail** 1/38 |  | Pass 234450/234450 | **Fail** 43 flags | Pass 7 / 3 | 0 | Diagnostic only |
| Probe 3 / 1d7aaccd | **Fail** 0/69 |  | Pass 185888/185888 | **Fail** 7 flags | Pass 12 / 9 | 0 | Diagnostic only |
| Study reserve / 8c3456a7 | **Fail** 285/416 |  | Pass 702044/702044 | Pass 94 blocks | Pass 116 / 32 | 0 | Diagnostic only |
| Probe fallback / 40ba25dd | **Fail** unassessed † |  | Pass 230065/230065 | **Fail** 9 flags | Pass 8 / 3 | 0 | Diagnostic only |

Passing sources have 374 private canonical sections (362 study,
12 probe), stable ID/alias records and root/source/chapter directory indexes.
Passing-source edition/date evidence is copied from matching sealed predecessor source records,
with original hashes checked; canonical front matter carries those audits. Each passing source
has ten seeded distinct spot-check sections: 30 total, zero shortfalls,
with original evidence, canonical hashes, spans and gate/exception references. Supervisor review
remains pending. The complete frozen repair queue has 2069 flags and a 4138-proposal ceiling;
zero proposals, retries or provider calls were made. Dollar cost remains unknown. Failed source
candidates remain diagnostic; they are not indexed or available to S2 authoring.

The private G2 preparations preserve parser fixes, the interrupted token-input transport and
subsequent original/figure checks. A preserved gate-evaluation record also shows the correction
from a provisional document-shaped fallback count to an explicitly unassessed heading gate:
no independent chapter denominator is invented. All 15 gates were replayed against the same
frozen extraction/token counts; the three passing sources and all their payload bytes stayed
unchanged. Gate definitions were not tuned to rates; all source outcomes
were retained, and no questions or answers were exposed. Earlier preflight/G1/F1 seals and their
original decisions remain immutable. The new manifest extends them only with the named fallback.

### Acceptance status (G2)

| Criterion | Local status |
| --- | --- |
| S1-EXTRACT | Open. G2 exclusion/evidence, present-target retention, native extraction, whole-block segmentation and size-exception fixtures pass. The full ten-book canonical contract is not established while source gates fail. |
| S1-INDEX | Open. Complete-window E5, BM25/RRF, descriptor transport/privacy, drift and disjointness fixtures pass. Passing-source indexes are partial; the full ten-book index and unfiltered card snapshot are not established. |
| S1-EVIDENCE | Open. All source gates and partial artifacts are recorded. Full source/date/edition, card-snapshot and S0 evidence remain incomplete. |
| S1-FEASIBILITY | Failed. Eight active study books fail; only one probe passes, including the evaluated fallback. |
| S1-DOC | Locally verified. The public verifier passes; G2 workflow and the stopped partial hand-off are documented. |
| AC-SUITE | Pending and unmarked. CI unavailable; local checks cannot establish suite-green. |
| AC-PRIVACY | Locally verified by the generic scan and zero-hit source-shingle/identifier scans; only allowlisted hashes/counts/verdicts are exported. |

## Evidence (local, pre-CI; G2)

- Implementation commit: `634163b4` (local only). Every commit includes the requested Codex co-author trailer.
- `node --test tests/design-map-depth-source.test.mjs tests/design-map-depth-section-index.test.mjs`:
  **63/63 pass**, including G2 dangling-file/ID evidence, retained present targets, native archive replay,
  no invented chapter denominator, atomic sizing, index drift/privacy refusals, long-section window
  coverage and nullable identifier/posting handling.
- `bin/orbit test affected` selects backlog-lint, design-map-depth-source, design-map-depth-section-index,
  operator-docs, ops-test-affected, review-inventory and test-affected. The selected files plus
  `tests/scan.test.mjs` pass **341/341** in the completed integration run. Existing containment fixtures
  require process-table access. Earlier attempts exposed decision-line formatting and coverage-map
  registration/shape errors; both were fixed. The final post-edit repetition is retained privately in
  `review/g2-affected-last.log` and `review/g2-affected-last.exit`; it does not establish suite-green.
- G2 `prepare`, `evaluate`, `audit`, `canonical` and `g2-artifacts.mjs` complete locally. All 15 sources
  have every gate evaluated. The final private checkpoint replays original listings, all source gates,
  F1 evidence, edition/date records for passing sources, canonical IDs/payloads, all index links and
  the 30-section seeded packets. Unresolved reference structure is explicitly unassessed, never a
  fabricated chapter denominator. Intermediate gate/index freezes are retained with preservation notes.
- Local E5 encodes all **906,338 payload tokens** across **1,972 windows**: 1,925 study and 47 probe.
  Both indexes contain every section of their passing sources, including typed size exceptions.
  No eligibility, anchoring or question filter changes index membership. Embedding caches bind
  payload IDs/hashes, model/tokenizer pins and encoder hash; final metadata/verifier assembly reuses
  the same verified vectors. The section adapter records its local BM25/RRF implementation and
  descriptor-only Jev policy; S1 performs no Jev request.
- `node docs/research/design-map-depth/verify.mjs --public --unit S1`: exit 0, explicitly **private
  evidence not checked** and completion not established. `verify.mjs` private entry-point checks,
  including reconciliation to the public record: checkpoint exit 0; strict completion and feasibility
  both exit 1 as required for the remaining gate failures. Results are in `review/g2-verifier-final.json`.
- `node docs/research/design-map-depth/privacy.mjs --private "$STUDY" --staged`: zero identifiers
  and zero 12-word source shingles. Public export uses the closed G2 schema and arithmetic checks.
  `node ops/backlog_cli.mjs lint`, `git diff --check` and staged whitespace checks pass.
- No full suite, CI, remote provider repair, live reranking, question authoring, answer/judge call,
  push, pull request or merge. `suite-green` remains unmarked. Old preflight/G1/F1 evidence is unchanged.

| Final private artifact | SHA-256 |
| --- | --- |
| `g2/input-freeze.json` | `79eebb9a6bee63fcbff757c23cb4d2d413f01afb29303de2a986c72acf1dc55e` |
| `g2/gate-freeze.json` | `3d88d77de9969e55144856a655b8eb1d15a3440fce01040d65dc114edd8564fa` |
| `g2/canonical-freeze.json` | `4d472241a15f037009b583b5e6141e5672ed18d371d0131f4ba5bef5ddd3252f` |
| `g2/index-freeze.json` | `ebec09354a49910150687c2a6c50c44f9db40dbf3c183a0a0552af98d3164c8b` |
| `g2/freeze.json` | `751c0270c944579d146e2d4c989293e97c8d09791dd6028e46d505de048b1809` |
| Study index record | `a01e8ee2e383d085c97d23229e327f7709dae98f7d9fd091f5f965aabef5ff35` |
| Probe index record | `c4a85be3880ad987f58f4079ecc04fdbffefeb429bf7bb97e716fbb55196ba99` |

### Found work and next-unit consumption

No separate found work: parser, tokenizer and verifier defects discovered during this run are
fixed within S1. S2 may inspect the private G2 gate/freeze records, every failed-source candidate,
source-completeness ledgers, F1 evidence, bounded repair queue, passing-source canonical/ID
inventories, both partial indexes and the 30-section review packet. These are diagnostic and
review inputs, not an executable authoring hand-off. The supervising unit consumes the single
consolidated route and must resolve every active study failure and the probe shortfall before S2.
No push, pull request, merge, live Jev call, question, answer or judge call is authorized or performed.

## F1 disposition (historical, superseded by G2)

The prior brace route was removed and `blocked_reason` cleared on resumption. F1 now restores
that block from rendered original evidence: one closing brace plus evidenced code whitespace,
one patch with nine exact edit operations. No non-whitespace character was deleted, substituted
or reordered. The before/after files and evidence remain private. This repairs one observed
block; it does not claim a full source block-integrity pass.

Agent decision (2026-10-31, yolo): inspect the remaining native-navigation failure after recording the evidenced fidelity patch, before further PDF canonicalization. Why: the original archive and frozen G1 rules can settle this necessary study gate without extra conversions or provider calls. Alternatives: build every canonical/index artifact before checking the known missing targets (rejected: ignores the required failing-book stop); reinterpret absent targets as new non-content exclusions (rejected: changes the frozen G1 list after seeing the failures).

The inspected study source has 151 original navigation entries, eight permitted G1 exclusions,
143 retained entries, 134 uniquely located native-heading matches and nine unmatched entries:
**93.7063%, below 95%**. Each unmatched target is absent from the original archive, not merely
unmatched by typography or alias matching. Their titles are outside the frozen exclusion list.
F1 cannot infer absent source contents or change heading/reference wording. The original
archive, member inventory, heading locators, chapter assignments and mapping/exclusion/failure
ledger bind the result. This is a real G1 heading audit of that source, not the old literal
upper bound. A read-only exploratory evaluation preceded continuation sealing; the unchanged
G1 rules and original inputs were already frozen, and no new prospective-freeze claim is made.
The preliminary F1 continuation and its implementation bytes are retained under
`f1-preparation-1` with a path-prefix preservation record. Verifier hardening then distinguished
absent archive targets from non-spine members; the nine failures and all gate counts stayed
unchanged. No question/answer exposure or frozen-rule change occurred.

The study reserve remains spent on its original replacement target. This failure belongs to a
remaining study book. The operator's failing-book stop applies: character, full block and size
gates, canonical files/IDs/directory indexes, both section indexes, card snapshot and seeded
section packets were not built. No two passing probes are established. No further defects or
sources were assessed after this conclusive stop, and zero patches does not mean defect-free.

### Per-source gate results and F1 patch counts

Rows retain all attempted source identities, including the replaced study slot and spent reserve.
The new heading result applies to a remaining study source. All non-heading gates are unrun;
there is no eligible corpus or generated canonical supervisor packet.

| Source / identity hash | Heading G1 | Character | Full block gate | Size | F1 patches | Packet |
| --- | --- | --- | --- | --- | ---: | --- |
| Study 1 / fb173a94 | Not run | Not run | Not run | Not run | 0 | Not built |
| Study 2 / d2d6ee88 | Not run | Not run | Not run | Not run | 0 | Not built |
| Study 3 / a52ba8b1 | Not run | Not run | Not run | Not run | 0 | Not built |
| Study 4 / d31f5b3c | Not run | Not run | Not run | Not run | 0 | Not built |
| Study 5 / 5e4f150a | Not run | Not run | Not run | Not run | 0 | Not built |
| Study 6 / b87b7023 | Not run | Not run | Not run | Not run | 0 | Not built |
| Study 7 / 3402f5cf | Not run | Not run | Not run | Not run | 0 | Not built |
| Study 8 / 5078590b | Not run | Not run | Not run | Not run | 1 | Not built |
| Study 9 / 6209f336 | **Fail: 134/143 (93.71%)** | Not run | Not run | Not run | 0 | Not built |
| Study 10 / d34beeb7 | Not run | Not run | Not run | Not run | 0 | Not built |
| Probe 1 / 568db421 | Not run | Not run | Not run | Not run | 0 | Not built |
| Probe 2 / ff521c86 | Not run | Not run | Not run | Not run | 0 | Not built |
| Probe 3 / 1d7aaccd | Not run | Not run | Not run | Not run | 0 | Not built |
| Study reserve / 8c3456a7 | Not run | Not run | Not run | Not run | 0 | Not built |

### Acceptance status (historical F1)

| Criterion | Local status |
| --- | --- |
| S1-EXTRACT | Open. F1 restore/refusal, native G1 and tamper fixtures pass; full canonical generation/IDs/sizing remain unimplemented after the required stop. |
| S1-INDEX | Open. Neither index nor its adapter is built. |
| S1-EVIDENCE | Open. The stopped private checkpoint replays; full canonical/date/snapshot/index evidence is absent. |
| S1-FEASIBILITY | Failed. One remaining study book fails G1 at 134/143; later gates and probe feasibility remain unrun. |
| S1-DOC | Locally verified. README/schema/verifiers distinguish the F1 continuation, preserved history and incomplete hand-off. |
| AC-SUITE | Pending and unmarked. CI unavailable; local tests are not suite-green. |
| AC-PRIVACY | Locally verified. Closed public allowlist and source-shingle/identifier checks pass; only aggregate counts, hashes and verdicts are exported. |

## Evidence (local, pre-CI; F1)

- `node --test tests/design-map-depth-source.test.mjs`: 50/50 pass. Includes evidenced restore,
  unevidenced restore refusal, rewording refusal, exact whitespace evidence, code-point offsets,
  native-heading extraction, unchanged predecessor replay, strict/feasibility refusal and tamper checks.
  The first run exposed a fixture-refactor variable error; it was fixed before the passing run.
- `node docs/research/design-map-depth/f1-checkpoint.mjs record --private "$STUDY" --source "$SOURCE_ID"`:
  exit 0, stopped heading checkpoint. The private F1 ledger has one patch. The new structure-repair
  queue has nine flags, ceiling 18 proposals, zero proposals/retries/provider calls; the historical
  queue and its 96-proposal ceiling remain immutable. No repair dollar cost is invented.
- `node docs/research/design-map-depth/verify.mjs --public --unit S1`: public-only verification,
  explicitly private evidence not checked and completion not established.
- `node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --checkpoint`:
  stopped checkpoint verified, 134/143 heading matches, one F1 patch, feasibility false.
- Strict private verification and `--feasibility` (including with `--checkpoint`) refuse completion.
  This is a failed acceptance gate, not a passing source-quality claim.
- `bin/orbit test affected` selects backlog-lint, design-map-depth-source, operator-docs,
  ops-test-affected, review-inventory and test-affected. Run those files with `node --test`, plus
  `tests/scan.test.mjs`, using process-table access required by existing containment fixtures.
  The first combined run passes 328/328. After verifier hardening, the final post-edit run
  repeats the same selection; its result and exit status remain private in
  `review/f1-affected-final.log` and `review/f1-affected-final.exit`.
- `node docs/research/design-map-depth/privacy.mjs --private "$STUDY" --staged`: zero identifier
  and zero 12-word shingle hits. `git diff --check` and staged whitespace checks pass.
- No full suite, CI, additional provider repair call, source embedding, Jev call, question authoring,
  answer/judge call, push, PR or merge. `python3 -I -B` reads the already isolated EPUB original.


### F1 immutable evidence

| Record | SHA-256 |
| --- | --- |
| `f1/input-freeze.json` | `0af948954cbac1704fbd4756fdcf983e930c4301ecff6cf0ee16103d2b9ce92d` |
| `f1/freeze.json` | `5d5c648f8f3215574b338ff4f74b01466784ee44b87401571ea4ffaf9a90a165` |
| `repairs/fidelity-patches.jsonl` | `4cfbc381b038a2918f813c4fff65b8cc0665f0d6658b88f738ae6c5b02c225db` |

### Found work and S2 hand-off

No separate found work was minted: this is the task's source/reference failure, and the fixture
error was fixed within this change. The new product route supersedes the brace route.
S2 may inspect `repairs/fidelity-patches.jsonl`, `f1/definition.json`, `f1/heading-input.json`,
`f1/result.json`, `f1/repair-queue.json`, and both F1 freezes alongside the immutable earlier
attempts. These are diagnostic evidence, not an executable corpus/index hand-off. S2 must not
sample sections or author questions. Canonical/index/packet construction, dates, S0 baseline,
supervisor review and CI remain required after source/reference disposition.

## G1 disposition (historical, superseded by F1)

The old heading route was cleared and `blocked_reason` set to null on resumption. G1 is
implemented and frozen, with tests for exclusions, all alias methods, same-chapter scope,
printed-contents precedence, independent chapter fallback and one-to-one matching. The
actual source run stopped during preparation, before G1 re-evaluation: an original-page
inspection revealed a separate faithfulness defect. The new route above concerns that
defect, not TOC style. This is an early diagnostic stop, not the requested completed sequence
of heading → character → block → size → canonical-packet gates.

A rendered study original contains a code block's closing brace on a distinct line. Both
retained raw extraction representations omit that brace. The private comparison binds the
original hash, rendered page hash, exact extraction span and visual transcription; replay
confirms the mismatch. The visual review actor is Codex, not a supervisor signature. Adding
the missing code punctuation would violate the unchanged repair content-sequence rule.
The operator explicitly requires stopping on a study faithfulness failure, so no additional
conversion, substitution or gate evaluation was performed after confirming this diagnostic.

The amendment was frozen before any G1 source re-evaluation. Attempt 1's preflight rule,
inventories, denominators, repairs and sole reserve result remain byte-for-byte intact.
There are no real-source G1 exclusion/mapping ledgers yet; only synthetic reports exercise
them. The raw-input diagnostic must not be reported as canonical coverage or a completed
block inventory. No complete canonical corpus, directory indexes, section index, probe
index or ten-section packet was produced. Feasibility is false; S2 must not author questions.

### Per-source gate status (G1 attempt)

All original ten study sources, three probes and the spent reserve remain visible. These
rows preserve attempted-source membership, not a newly selected final roster. `Failed
diagnostic` means an observed original/extraction mismatch, not a completed source gate run.

| Source hash prefix | Role | Heading G1 | Character | Block | Size | Canonical packet |
| --- | --- | --- | --- | --- | --- | --- |
| fb173a94 | study | not run | not run | not run | not run | not built |
| d2d6ee88 | study | not run | not run | not run | not run | not built |
| a52ba8b1 | study | not run | not run | not run | not run | not built |
| d31f5b3c | study | not run | not run | not run | not run | not built |
| 5e4f150a | study | not run | not run | not run | not run | not built |
| b87b7023 | study | not run | not run | not run | not run | not built |
| 3402f5cf | study | not run | not run | not run | not run | not built |
| 5078590b | study | not run | not run | **failed diagnostic** | not run | not built |
| 6209f336 | study | not run | not run | not run | not run | not built |
| d34beeb7 | study | not run | not run | not run | not run | not built |
| 568db421 | probe | not run | not run | not run | not run | not built |
| ff521c86 | probe | not run | not run | not run | not run | not built |
| 1d7aaccd | probe | not run | not run | not run | not run | not built |
| 8c3456a7 | reserve | not run | not run | not run | not run | not built |

### Acceptance status (historical G1 stop)

| Criterion | Local status |
| --- | --- |
| S1-EXTRACT | Open. G1 and fidelity-helper fixtures pass; complete v5 extraction/segmentation/packaging remains unimplemented. |
| S1-INDEX | Open. No study/probe section indexes or adapter were built. |
| S1-EVIDENCE | Open. Stopped checkpoint replays; full canonical evidence, date resolution, snapshot and index freezes remain absent. |
| S1-FEASIBILITY | Failed. Confirmed study code-boundary loss triggers the operator stop; remaining gates are unrun. |
| S1-DOC | Locally verified. G1, actual execution limits, old attempt replay, new diagnostic and absent S2 hand-off documented. |
| AC-SUITE | Pending and unmarked. CI unavailable; no suite-green evidence. |
| AC-PRIVACY | Locally verified by repository and private export scans. No source text, filenames, paths or raster evidence enters Git. |

## Evidence (local, pre-CI; G1)

- `node --test tests/design-map-depth-source.test.mjs`: 45/45 G1/fidelity and historical fixtures pass, including stopped-checkpoint replay and tamper refusal.
- `bin/orbit test affected` selects backlog-lint, design-map-depth-source, operator-docs,
  ops-test-affected, review-inventory and test-affected. Run with `node --test` and process-table
  access required by existing containment fixtures. Final output and exit status are retained
  privately in `review/g1-affected-final.log` and `review/g1-affected-final.exit`.
  The initial run caught the supplied decision paragraph's line wrapping in task lint; it
  was joined onto one line without changing its wording. `node ops/backlog_cli.mjs lint`
  then passes all 715 tasks. This is not a CI-red finding or separate found work.
- `node --test tests/scan.test.mjs`: generic repository privacy check; its four-test result
  is reported with the final local checks. Staged source-shingle/identifier scans return zero
  hits. `git diff --check` passes.
- `node docs/research/design-map-depth/verify.mjs --public --unit S1`: public-only verification;
  explicitly does not check private evidence.
- `node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --checkpoint`:
  verifies unchanged attempt 1 plus the sealed G1 definition and block-failure diagnostic.
- Strict private verification and `--feasibility`: expected exit 1. This is failed acceptance,
  not a successful feasibility check.
- Original-page inspection used `pdftoppm` on the already isolated private original, followed
  by a local image view; all image/text evidence remains under private `g1/`. No Python
  conversion, model repair, authoring, answer, judge, Jev, full-suite, CI, push, PR or merge.
- G1 freeze SHA-256: `f55b28018dda6b03d19b7f3c34db6bb9b38e454d32282207745d94be0d709810`.
- Gate rule SHA-256: `6ee64ae11d47e3f87402476cb0e9243619332ed4ab7d71bd46dea4c302ac98ea`.
- Preserved attempt-1 result-freeze SHA-256: `1e3937fd0c3fc0e3d1245b358e2ba04bdd8f48e7e31f658dde02df72e5566015`.

### Found work and next-unit hand-off

No separate found work: the confirmed fidelity defect and incomplete canonical implementation
belong to this task. The supervisor consumes `g1/rule.json`, `g1/definition-freeze.json`,
`g1/block-failure.json`, the private original-page raster, `g1/disposition.json` and
`g1/freeze.json`, alongside unchanged attempt 1. The public aggregate lists every source's
actual status. S2 receives **no executable corpus/index hand-off**. No passing probes were
established, so its allocation cannot yet be adjusted or frozen. S0, source review and CI
remain independent pending gates.

## Attempt 1 disposition (historical, superseded by G1)

Stopped at a necessary-condition outline preflight, before canonical segmentation, source indexing,
card snapshot creation or authoring. Three study sources cannot meet the unchanged 95% heading
requirement even when all text at the target location, either XML/layout representation and arbitrary
whitespace repairs are allowed. Two remain after the single declared study reserve attempt. One probe
also fails this bound. A higher bound is not a full heading pass, and no source is certified layer-1-ready.

Agent decision (2026-10-31, yolo): stop at the immutable necessary-condition preflight and route source/reference authority for resolution. Why: the native outline wording or target locations disagree with source evidence, and heading/list markup cannot add absent non-whitespace content or repair missing native targets; one eligible study replacement still leaves two disproven study sources. Alternatives: change source wording, punctuation or frozen reference locators (rejected: violates fidelity/reference rules); build and index an uncertified corpus anyway (rejected: cannot provide the required passing S2 hand-off).

Agent decision (2026-10-31, yolo): carry forward the already selected and hashed study reserve, then apply it to the first disproven study source in manifest order under the unchanged necessary condition. Why: reserve identity predates the diagnostic, its sealed era/domain/map metadata supports the substitution, and no new book shopping is allowed. Alternatives: choose a new reserve after inspecting outcomes (rejected: outcome-driven selection); attempt multiple replacements (rejected: exceeds the one-attempt ceiling).

The active root is the dispatch's `canonical-v5`. A read-only exploratory diagnostic of prior raw
extraction preceded the new freeze; no quality threshold or reserve identity changed. This is an
honest blocker checkpoint, not a claim that the complete prospective v5 quality run occurred.
Two unsuccessful preparation directories remain private and unchanged: one stopped on dangling native
navigation targets; the next caught numeral-only outline labels becoming empty under leading-number
normalization. The completed preparation keeps dangling targets unmatched, retains all numeric labels,
and freezes inventories before evaluation. Original v4/A1 attempts were not altered.

The current preflight has 14 inventories: ten study sources, three probes and one predeclared study
reserve. Each original was copied into a fresh private per-source directory. Reused PDF XML/layout
bytes were verified against the predecessor seals. Nine absent native EPUB navigation members remain
explicit failures; the full reference denominator also retains other unmatched labels. Dates remain
unresolved for two inherited inputs. The probe fallback was not attempted after the study stop condition.

### Per-source necessary heading bound

Source labels below are roster ordinals; hashes bind their private identities. An upper bound below
95% disproves the full heading gate. `Not disproven` cannot satisfy any acceptance criterion.
Character coverage, table/code completeness, section sizes and ten-section supervisor packets are
**not evaluated for every row** because canonicalization stopped; no missing result is a pass.

| Source ordinal | Identity hash prefix | Possible / reference entries | Upper bound | Status |
|---|---|---:|---:|---|
| Study 1 | fb173a948cf4 | 0 / 0 | NA | Printed-TOC audit required |
| Study 2 | d2d6ee88baf6 | 698 / 698 | 100% | Not disproven |
| Study 3 | a52ba8b1e0bd | 44 / 47 | 93.62% | Disproven; sole replacement target |
| Study 4 | d31f5b3c363e | 369 / 369 | 100% | Not disproven |
| Study 5 | 5e4f150aea3a | 358 / 360 | 99.44% | Not disproven |
| Study 6 | b87b7023cde7 | 84 / 84 | 100% | Not disproven |
| Study 7 | 3402f5cfe4ae | 627 / 628 | 99.84% | Not disproven |
| Study 8 | 5078590bb55e | 0 / 0 | NA | Printed-TOC audit required |
| Study 9 | 6209f336db33 | 132 / 151 | 87.42% | Disproven; remains blocked |
| Study 10 | d34beeb70cdd | 16 / 19 | 84.21% | Disproven; remains blocked |
| Probe 1 | 568db4216936 | 16 / 16 | 100% | Not disproven |
| Probe 2 | ff521c8648fd | 0 / 0 | NA | Printed-TOC audit required |
| Probe 3 | 1d7aaccdd203 | 62 / 69 | 89.86% | Disproven |
| Study reserve | 8c3456a7506c | 439 / 452 | 97.12% | Not disproven; no full quality pass |

Input-freeze SHA-256: `9a35ae3604ab33e85b96b1d68feeaa57cc7070c70c8e764582498055032ae51e`.
Result-freeze SHA-256: `1e3937fd0c3fc0e3d1245b358e2ba04bdd8f48e7e31f658dde02df72e5566015`.
Public exports contain only the closed aggregate/hash/version/verdict shape. The private review
packet contains the unmatched references and raw target evidence; it is not the required seeded
canonical-section packet and carries no supervisor sign-off.

The repair queue retains 48 unmatched references with an unused ceiling of 96 proposals.
No proposal or retry was made: the blocker requires content or reference-location changes outside
structure-only repair. No author, answer, judge, source-provider or Jev calls occurred. One synthetic
local E5 check passed offline (768 dimensions, 512-token model limit); no source embeddings or indexes
were built. Existing production card/vector files were read-only and no unfiltered v5 snapshot exists.

### Acceptance status (v5)

| Criterion | Local status |
|---|---|
| S1-EXTRACT | Open. Preflight/repair-refusal fixtures pass, but full canonical generation, stable IDs, body/index and sizing fixtures are not implemented. |
| S1-INDEX | Open. Offline model readiness passed; section adapter/indexes and their test file remain unimplemented after the source stop. |
| S1-EVIDENCE | Open. Immutable preflight replay passes; strict evidence verification fails because the required full canonical evidence, dates, snapshot and index freezes are absent. |
| S1-FEASIBILITY | Failed/blocked. Two study sources still cannot meet the heading gate after the sole replacement attempt; other full gates remain unevaluated. |
| S1-DOC | Locally verified. README distinguishes implemented preflight from the required OKF profile, repairs, source/index freezes, privacy and unavailable S2 hand-off; public verification passes. |
| AC-SUITE | Pending. CI unavailable; unmarked. |
| AC-PRIVACY | Locally verified. Generic scanner passes; staged source-shingle and identifier scan reports zero hits. |

## Evidence (local, pre-CI)

- `node docs/research/design-map-depth/outline-preflight.mjs prepare --private "$STUDY" --previous "$PREVIOUS" --reserve "$RESERVE"`: exit 0, 14 frozen inventories. `PREVIOUS` and `RESERVE` are the initial A1 and its sealed replacement roots under the private study base.
- `node docs/research/design-map-depth/outline-preflight.mjs evaluate --private "$STUDY"`: exit 0, blocked checkpoint; one study substitution, two disproven study sources remain. All original denominators retained.
- `node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --checkpoint`: exit 0, `checkpoint-verified-not-complete`.
- `node docs/research/design-map-depth/verify.mjs --public --unit S1`: exit 0, `public-verified`, private evidence not checked, completion not established.
- `node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1`: exit 1 as required for incomplete v5 evidence.
- `node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --feasibility`: exit 1 as required; no completion or feasibility pass is claimed.
- `node --test tests/design-map-depth-source.test.mjs tests/scan.test.mjs`: 38/38 pass (34 source/preflight fixtures and four generic privacy tests).
- `node docs/research/design-map-depth/privacy.mjs --private "$STUDY" --staged`: exit 0; zero identifier hits and zero 12-word source-shingle hits. The task-contract commit was also scanned against the prior private attempt with zero hits.
- `orbit test affected` via this worktree's `./bin/orbit`: selected `tests/backlog-lint.test.mjs`, `tests/design-map-depth-source.test.mjs`, `tests/operator-docs.test.mjs`, `tests/ops-test-affected.test.mjs`, `tests/review-inventory.test.mjs`, `tests/test-affected.test.mjs`. Run together with `node --test <listed files>`.
- The initial sandboxed affected run could not inspect owned subprocesses. With process-table access, 307/308 passed; the lone inventory failure captured the tracked-file list before the new modules were staged. After staging, `node --test tests/review-inventory.test.mjs` passed 25/25. Final post-edit affected and privacy rerun outputs are retained privately in `review/affected-final.log` and `review/privacy-final.log`; these are local evidence only, not suite-green.
- `node ops/backlog_cli.mjs lint`: exit 0, 715 tasks. `git diff --check`: clean. No shell files changed, full suite run, network call, push, PR or merge.

### Found work and hand-off

No separate found-work task was minted: the source/reference contradiction is this task's blocker;
the process-table and tracked-file test failures were local execution/staging issues, not CI-red bugs.
S2 has **no executable hand-off**. It may inspect the immutable preflight inventories, unmatched-reference
packet, reserve evidence and blocker route. Canonical sections/IDs/indexes, full quality gates, source/date
audits, unfiltered card/vector snapshot, quotas and seeded supervisor packets remain required before S2.
Resolve the source/reference authority under a prospective operator decision; do not silently rewrite
references, loosen thresholds or treat this checkpoint as canonical completion.

## History (v4 anchoring attempts)

The following evidence and decisions are historical only; their acceptance statuses do not satisfy v5.

### CLI verification (S0)

Verified on 2026-10-31 with this dev checkout’s `bin/orbit`; Node v26.10.0. These establish
command forms, not dispatch permission or external study readiness.

- `orbit chain headroom --json --provider codex` and `--provider claude` both execute with
  provider-specific JSON (exit 0). `headroom --help` prints generic chain help, so both forms
  were exercised. Unknown host/CI readings and a Claude quota warning were reported. Inspect
  JSON and block on unknown study availability even with exit 0. Codex account windows do not
  establish external provider-dollar headroom.
- `orbit backlog lint` exists; `node ops/backlog_cli.mjs lint` is its direct built-in equivalent.
  Help also documents `lint --run-checks <id>` and `--strict`.
- `orbit backlog ready <id> [--json]` exists; no replacement is needed. It checks structural
  readiness separately from ownership/dependency completion and external baseline/network gates.
- `orbit config get <key> [dir]` is valid: `backlog.dir` returns `backlog`, and
  `designMap.rerank.jev` returns `true` here. J’s
  `test "$(orbit config get designMap.rerank.jev)" = true` is valid in the product checkout;
  this Orbit value does not establish the product value.
- `node --test <files>` is supported; `node --test tests/scan.test.mjs` exercises the existing
  command. New `tests/design-map-depth-*.test.mjs`, `verify.mjs` flags and `audit.mjs` modes
  remain **proposed implementation contracts**, tested by their owners, not existing CLIs.
  Keep `python3 -I` for the research Python script. `npm test` is final-head CI evidence,
  not permission for a local full-suite run.
- Initial structural lint passed (709 existing files). Final lint, per-ID readiness and
  prospective-check diagnostics are in the S0-prep hand-back; no acceptance marks are set.

### External baseline gate for the supervisor (S0)

Read-only GitHub inspection on 2026-10-31 found PR #1000 **open and unmerged**, head
`a25f57a9a3684e6c9e64aaacf3558ed819be3df4`. There is no verified merge `BASELINE_SHA` in this prep;
do not use GitHub’s provisional merge commit. Its PR body reports run `41055208261` failed
before `scope`/`ci-ok` could start due to billing/spending limits; no suite ran. That is reported
PR evidence, not a fresh CI-log verification.

The unmerged PR body reports design Stage 1 stopped for no headroom; project Stage 2 has +9 net
correct and -2 additional wrong answers, with two disagreements among ten delegated targets.
It retains four nonconforming BM25 observations, sensitivity bounds and eight consultation-order
deviations. These are provisional pending verification of the merged report/verifier and
private delegation record; the older local checkpoint must not overwrite them.

The PR body identifies actual answer pins `gpt-6.1-sol` / high and machine judge pins
`claude-sonnet-5-5` / high. The delegated Claude review has no exact model pin and is not evidence
of a different family from that machine judge. Older task prose claiming a Codex judge conflicts
with this account. Resolve that provenance before registration; never reuse the old review as
S2’s required new different-family calibration. Preserve correct/partly/wrong/unsupported rubric
semantics, subject to verification of actual baseline rubric/version and timeout.

Before S1 execution the supervisor verifies actual merge SHA/ancestry, final CI run/SHA/result,
the four-pair recovery disposition, model/rubric/delegation pins and the landed S0 PR identifier.
The plan’s baseline queries are `gh pr view 1000 --json state --jq .state`,
`gh pr view 1000 --json mergeCommit --jq .mergeCommit.oid`, and
`git merge-base --is-ancestor "$BASELINE_SHA" origin/main`; their merge assertions have not passed
while the PR is open. Missing minutes, merge evidence or private access is an external
`ops` / `access:` gate, not a fabricated dependency ID.


### Gated product hand-off (J; no task minted here)

J is a separately dispatched EN/feature/1 product change targeting `staging` after PR #1000 and
S0’s verified brief, with access, explicit network grant and key. Merge
`designMap.rerank={"model":"cross-encoder/ms-marco-MiniLM-L-6-v2","jev":true}` into the product
config, preserving other settings; Orbit’s default remains false. Verify resolved
`designMap.rerank.jev` with `orbit config get` in that checkout. Privately record two design-map
searches proving Jev reranking and zero project-map requests in `$STUDY/product-jev-smoke.json`
(maximum two searches, USD 1). Bind existing product CI before dispatch; no Orbit suite or
mandatory new checker/docs. Return only PR identifier/hash/disposition to Orbit. Study Jev is
enabled privately and never waits for J.


### S1 input checkpoint (2026-10-31)

Stopped at the required edition audit, before candidate selection or extraction. One of the
three designated classic sources has a recent edition: internal package metadata and the
copyright page agree. This is an edition mismatch, not an anchoring failure. The substitution
rule therefore does not authorize replacing it. The operator must supply the designated classic
original or approve a revised source/era allocation before sampling. Private source names,
paths, metadata and copyright bytes remain outside Git.

Agent decision (2026-10-31, yolo): Preserve the incomplete audit and route the edition conflict before freezing candidates. Why: the contract requires an audited era allocation and allows substitution only for unanchorable passages. Alternatives: classify the supplied edition by the first edition's date (rejected: misstates publication evidence); substitute another classic now (rejected: no anchoring failure authorizes that change).

Two originals were copied into separate new private directories before inspection. The study,
original-copy directories and review directories have mode 0700; copied originals and audit
evidence have mode 0600. Package metadata and copyright inspection used `unzip` against the
copy, orchestrated with `python3 -I`. The live map was inspected read-only; no map was changed.
One selected original is AZW3-only in the supplied directory; no converter was found on PATH
or at the checked application locations. Its format/converter readiness also remains unresolved.
No new author, answer, judge or embedding calls were made.

Private audit checkpoint SHA-256:
`1362f7ed3ab0598d700fb58dc93b77a1add88c1a544cc90d730b7f340db38b3d`.
Conflicting original SHA-256:
`c9b0972061ad0b47968a19228b54b64e9c9a28762ded6595a2ff34c3c771d119`.
These seal an incomplete input audit, not a source-library freeze.

PR #1000 remains an explicitly pending baseline gate under this run's operator brief. No
merged baseline SHA, CI result or verified model/rubric export is claimed. S1 does not depend
on its numerical results; the immediate stop is the source-edition conflict.

### Prior checkpoint acceptance status (superseded)

- [ ] S1-EXTRACT: not implemented; stopped at input audit.
- [ ] S1-EVIDENCE: incomplete; ten-book/four-domain manifest and sealed snapshot not produced.
- [ ] S1-FEASIBILITY: not evaluated; no candidate frame frozen, no denominator or percentage
  claimed. All ten required books remain outstanding; no failed candidate was removed.
- [ ] S1-DOC: not implemented; research interfaces remain proposed.
- [ ] AC-SUITE: pending final-head CI; GitHub Actions unavailable.
- [ ] AC-PRIVACY: generic regression scan passes; study export verifier not implemented,
  so the complete criterion remains open.

### Prior checkpoint evidence (local, pre-CI)

- Initial `bin/orbit test affected`: exit 0; selected `tests/backlog-lint.test.mjs`.
- Isolated local original audit: metadata and copyright concur on the edition conflict;
  checkpoint retained privately with the hash above.
- `node ops/backlog_cli.mjs lint`: exit 0, 715 task files. An initial decision-entry
  formatting error was corrected before the successful run.
- `node --test tests/backlog-lint.test.mjs tests/scan.test.mjs`: all four privacy scan
  tests passed. The first run failed on the corrected decision formatting and sandbox
  denial of process-table access (`ps` EPERM); the process-control tests pass with
  approved process-table access. The scan found no private names, home paths or secrets.
- Private `python3 -I` audit check: original/metadata/copyright hashes reproduce;
  all six checked directories are 0700 and copied/evidence files are 0600.
- `node --test tests/backlog-lint.test.mjs`: all 36 tests pass with process-table access.
  Final `bin/orbit test affected` selects that file; `git diff --check` passes.
- No full-suite run, study verifier success or feasibility success is claimed.

### Prior checkpoint hand-off (superseded)

This is a blocked checkpoint, not completed S1. Resolve the routed allocation conflict and
format readiness, then resume S1 implementation and the complete per-book feasibility gate.
The next unit has no usable frozen cards/sections, manifest or exclusion ledger yet; S2 remains
blocked. Preserve the private checkpoint when resuming. No separate found-work task was minted:
the issues are input gates within this task's existing scope.

### Approved resume decisions

Agent decision (2026-10-31, yolo): replace the data-and-storage source, whose supplied edition was recent, with an eligible classic source identified in the private manifest. Source identity and detailed selection evidence remain in the sealed private record. Why: the replacement preserves the registered era allocation and has suitable map coverage. Alternatives: change the era allocation (rejected: changes the registration); wait indefinitely for another edition (rejected: an eligible replacement was available).

Agent decision (2026-10-31, yolo): replace the source supplied only in an unsupported format with an eligible recent source identified in the private manifest. Source identity and detailed selection evidence remain in the sealed private record. Why: the replacement preserves the registered scope and can be converted with the available tools. Alternatives: write an unreviewed converter (rejected: fidelity risk); install a converter (rejected: system change outside the unit).

### Resume input checkpoint

The supervising instruction resolves the previous edition/format route. Both approved decisions
above were recorded in the private manifest before any sampling. The old route was removed;
the current route is a new missing-input gate, not a request to reconsider those decisions.

Converted all 13 originals (ten mapped books and three probe sources), each copied into its
own new empty private directory first. Nine PDFs used `pdftotext -layout -f 1 -l <page-count>`;
four EPUBs used `unzip -p` on package metadata and spine-ordered chapter XHTML, parsed with
`python3 -I`. Originals remain byte-identical to supplied files; converted text is normalized
to LF. The manifest records original/converted hashes and converter arguments/versions.
These are preliminary conversions: date/edition review, heading and block metadata, extraction,
anchors and eligibility remain incomplete. One converter emitted embedded-font warnings;
its output is retained without claiming conversion-review success. The private conversion
script and checkpoint verifier are retained with the input audit.

The read-only input inventory contains 2,881 cards selected by the ten approved book prefixes
and 3,185 citation records. Every citation carries legacy file/line coordinates, but none
contains a quotation, excerpt or passage. A direct conversion check confirms a cited old
range points to different text; the cited section appears elsewhere. Section-title matching
alone does not prove a passage match. Historical converted texts were not present in the
supplied input directory or checked local source/cache locations. No live map was changed.
Some merged cards also cite books outside the selected ten; all citations must still resolve
before such a card can become eligible. This inventory is not a sampled candidate frame.

No seeded candidates have been frozen, no failed denominator has been discarded, and no
anchoring percentage is claimed. The contract forbids trusting old line numbers and requires
unique passage matches or recorded independent confirmation. Supplying historical converted
citation inputs is the least invasive route; once supplied, hash their cited passages and
re-anchor them against the copied originals. The missing evidence prevents an honest
S1-FEASIBILITY result. Stop here under the brief's human-blocker rule.

Checkpoint manifest SHA-256:
`4ef089e5e7f5336531cd114bc71f5da1db72d47a9b5f2df32abdf5efd7d9c15c`.
Citation input audit SHA-256:
`647abc720a8468b4e114ed4ad426446a41c0f9eb0c83ea08f6b47fdd6ddc2494`.
These seal incomplete input evidence, not a completed S1 library or S2 hand-off.

### Second checkpoint acceptance status (superseded)

- [ ] S1-EXTRACT: pending; extractor and synthetic tests are not implemented.
- [ ] S1-EVIDENCE: pending; 13 conversions and an input manifest checkpoint exist, but
  audited dates, anchors, heading inventories and the bounded snapshot are incomplete.
- [ ] S1-FEASIBILITY: blocked by missing passage evidence; no candidate frame or rate claimed.
- [ ] S1-DOC: pending; public research interfaces and verifiers are not implemented.
- [ ] AC-SUITE: pending final-head CI; GitHub Actions unavailable.
- [ ] AC-PRIVACY: generic scan only; study-specific private/export verifier remains pending.

### Second checkpoint evidence (superseded)

- Initial `bin/orbit test affected`: exit 0; selected `tests/backlog-lint.test.mjs`.
- Private conversion run (`python3 -I`): exit 0; all 13 originals converted, no model calls.
- `python3 -I "$STUDY/review/s1-resume-audit/verify-checkpoint.py"`: exit 0;
  13 original and converted hashes reproduce, originals match the supplied bytes,
  checked directories are 0700 and files 0600; 2,881 cards / 3,185 citations recount.
  Verdict is explicitly `checkpoint-verified-not-complete`.
- `node ops/backlog_cli.mjs lint`: exit 0, 715 task files.
- `node --test tests/backlog-lint.test.mjs tests/scan.test.mjs`: the sandboxed run
  passed the four scan tests but failed process-control assertions because `/bin/ps`
  returned EPERM. The process-table-access rerun passed all 40 tests (exit 0).
- Final `bin/orbit test affected` selects `tests/backlog-lint.test.mjs`; run that file
  with process-table access after this evidence edit. `git diff --check` passes.
- No full-suite, strict study-verifier or feasibility success is claimed.

### Second checkpoint hand-off (superseded)

Route: historical converted citation files or independently confirmed passage records are
needed. The private manifest retains both approved swaps, 13 conversions and their hashes;
the input audit retains all citation records. Nothing is ready for S2 consumption yet.
Resume S1 from these inputs without repeating the approved substitution decisions. Baseline
and CI gates remain pending. No found-work task was minted: this is an input blocker within
S1's existing contract. No push, pull request, merge or model call was made.

### Revised anchoring decision

Agent decision (2026-10-31, yolo): anchor cards by heading path plus deterministic lexical confirmation instead of exact passage match. Why: cards are own-words paraphrases by design (the build's 12-word quotation gate), so no verbatim passage exists, and legacy line numbers refer to conversions absent from this machine; headings are verbatim titles and the section rule only needs the enclosing heading and a located window. Alternatives: wait for the original conversions (rejected: they don't exist on this machine); a model judges each anchor (rejected: non-deterministic, and adds calls S1 must not make).

Agent decision (2026-10-31, yolo): freeze 40 hash-ranked candidates per book (or all when fewer exist), before anchoring, using the common seed and S1/sample purpose. Why: a fixed denominator permits feasibility measurement and section reserves without screening on outcomes. Alternatives: select only easy headings (rejected: biased denominator); tune sample size after extraction (rejected: post-outcome selection).


### Revised-method disposition

The method, stopwords and thresholds were committed before sampling and sealed with the
prospective reserve policy. The initial frame contains 40 candidates for each of ten books,
400 total. Every citation must anchor; merged cards with an outside-library citation fail.
No candidate was dropped, no threshold changed and no additional model calls were made.
The single declared reserve preserves the first source's recent era and agent-engineering
domain. After its failed replacement gate, extraction work stopped; no further swaps were tried.

Agent decision (2026-10-31, yolo): use one prospectively declared, available reserve for the first failing book, retaining the original frame and running the same 40-card gate in a separate private attempt. Why: the reserve was chosen and hashed before initial rates, preserves the affected era/domain, and keeps the failed evidence intact. Alternatives: select a reserve after looking at its anchoring rate (rejected: outcome-driven substitution); attempt further replacements after this reserve fails (rejected: exceeds the one-attempt stop rule).

Agent decision (2026-10-31, yolo): preserve the historical manifest's optional null candidate_frame field while treating candidate-frame.json as the sole frozen frame. Why: the inherited checkpoint contains that null field and its bytes are already sealed; a closed nullable compatibility field permits honest replay without rewriting the manifest. Alternatives: delete the field and reseal observed evidence (rejected: changes the frozen bytes); allow arbitrary manifest fields (rejected: weakens schema validation).

#### Per-book local feasibility

Rows follow the private manifest order; full opaque source hashes are in the public aggregate.
Reason columns are missing heading (M), ambiguous heading (A), chapter-only subsection (C),
low overlap (L), outside-library citation (X). Oversize and missing-citation counts are zero in
these frames. A failed card can contribute more than one reason, so reason totals can exceed
failed-card counts. Every denominator is 40.

| Slot / source hash prefix | Anchored | Rate | M | A | C | L | X |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 / fb173a94 | 8 | 20% | 13 | 0 | 15 | 4 | 0 |
| 2 / d2d6ee88 | 0 | 0% | 0 | 39 | 1 | 0 | 4 |
| 3 / a52ba8b1 | 3 | 7.5% | 12 | 22 | 2 | 2 | 1 |
| 4 / d31f5b3c | 0 | 0% | 28 | 1 | 10 | 1 | 0 |
| 5 / 5e4f150a | 14 | 35% | 6 | 0 | 8 | 11 | 1 |
| 6 / b87b7023 | 16 | 40% | 0 | 1 | 1 | 23 | 0 |
| 7 / 3402f5cf | 22 | 55% | 1 | 6 | 2 | 9 | 2 |
| 8 / 5078590b | 29 | 72.5% | 0 | 0 | 7 | 4 | 0 |
| 9 / 6209f336 | 12 | 30% | 0 | 22 | 0 | 7 | 0 |
| 10 / d34beeb7 | 6 | 15% | 11 | 0 | 16 | 9 | 3 |
| Replacement / 8c3456a7 | 0 | 0% | 12 | 4 | 26 | 1 | 6 |

All ten initial books fail; the replacement fails too. The other nine rows reproduce unchanged
in the replacement run. Initial output: 434 citation rows and 110 fully anchored snapshot cards.
Replacement output: 442 citation rows and 102 fully anchored snapshot cards. Each run retains
378 probe heading records (363 eligible) and a ten-card seeded private review sample with
window ranges, terms and supervisor notes. Both review samples remain unsigned.

Eleven initial publication declarations were auditable from source bytes; two dates remain
unknown (one mapped book and one probe). One conversion remains limited because of OCR/layout
quality. Readable-text reviews do not certify complete structural fidelity: the inherited EPUB
converter drops list/table/pre tags without rebuilding Markdown structure, and PDF layout
also lacks guaranteed structural metadata. A private qualification note binds this limitation
to the unchanged source freeze. These gates, S0 baseline evidence and CI are still pending. No publication era is
silently inferred for an unknown date. The substitute's package metadata has two dates in the
same recent year; that year is retained without inventing a more precise publication day.

#### Immutable evidence hashes

| Record | SHA-256 |
| --- | --- |
| Extractor rule/implementation | 19af9f06d45c88ab7a5f2524ccb5b600811d4167550e8ed2a924a03b2aa3b3da |
| Initial candidate frame | c2983f3444229e0ac6b292c3478838d632d112e0b6d6f2222dd162896dd99284 |
| Initial manifest | 867207dec79fb5f8b3fea6d51f0e0e24b2c96eb61c82051f2f0b5af7d0257378 |
| Initial source freeze | ad7c71230899aa2a6b6bba26656d1b14be178dbe0d00576a5e0af8d10049caa2 |
| Initial library freeze | 53e650bf66b2d936f02ba4a3a0b5d0223b43b0ffe23b7d85879a64f54580ff4c |
| Replacement manifest | cc52c87509c2c90aa112b3787d58eb20720afb4845a16b9210bf8b8f649e13bc |
| Replacement source freeze | 62b5e041d13b0975762877a588e1bf046bf637181fed2e28e678e8da45fdd4d9 |
| Replacement library freeze | a6b1b131e752648546f5a7804872b0b51de6d17e5ff435b720c030382f7d63c0 |

### Acceptance status (local, pre-CI)

- [x] S1-EXTRACT: deterministic synthetic positive/refusal fixtures pass, including the exact
  0.35 boundary, missing/ambiguous headings, low overlap, oversize, fences and safe paths.
- [ ] S1-EVIDENCE: both checkpoint replays pass, but date/conversion/baseline completion gates
  remain open. Strict verification refuses completion.
- [ ] S1-FEASIBILITY: failed for all ten books; one prospective substitution also failed.
- [x] S1-DOC: implemented schemas, commands, extraction limits, privacy boundary and stopped
  disposition documented and linked; public verification passes with private-evidence caveat.
- [ ] AC-SUITE: pending final-head CI; GitHub Actions unavailable. No suite-green claim.
- [x] AC-PRIVACY: generic scan and study-specific scans pass; zero 12-word source shingle
  matches and zero private identifier matches across the entire resumed branch diff and both
  source sets, plus the staged public changes.

### Evidence (local, pre-CI)

- `node --test tests/design-map-depth-source.test.mjs`: 19 tests pass, exit 0.
- Initial `bin/orbit test affected`: selected backlog lint; after implementation it selects
  backlog lint, source tests and review inventory. Run the final selection after all edits.
- A sandboxed affected run failed existing process-containment fixtures on `ps` EPERM;
  the process-table-access rerun passed all backlog tests. The new inventory initially needed
  staged files and one helper-import coverage row; both were corrected.
- `node --test tests/review-inventory.test.mjs tests/scan.test.mjs`: 29 tests pass, exit 0.
- `node ops/backlog_cli.mjs lint`: 715 tasks pass, exit 0.
- Private `library.mjs prepare` then `build`: two immutable 400-candidate runs, both `infeasible`.
  The second uses the predeclared reserve once; all original failures and denominators remain.
- `node docs/research/design-map-depth/verify.mjs --public --unit S1`: exit 0, public-verified,
  explicitly `private evidence not checked`.
- `node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --checkpoint`:
  exit 0, checkpoint-verified-not-complete, 110 anchored cards, feasibility false, baseline pending.
- Replacement replay through exported `verifyPrivate()` with `{checkpoint:true}`: exit 0,
  102 anchored cards, feasibility false, baseline pending. The replacement's public-shaped
  aggregate is retained privately with its result; the committed source export describes the
  original frame, so the original failed denominator remains visible.
- Strict private/feasibility checks: expected exit 1, feasibility below 80%; this is a failed
  acceptance gate, not an implementation-test success or a completed S1 claim.
- Branch-wide and staged privacy checks: exit 0, zero shingle and identifier matches for both
  the initial and replacement libraries. The private privacy report retains only counts/verdicts.
- Final affected selection: backlog lint, source, operator docs, ops-test-affected,
  review-inventory and test-affected tests. The combined run passed 296/297 tests, including
  the generic privacy scan; the sole failure identified two missing transitive coverage rows
  for this new research harness. Added those rows. Final validation reruns all six selected
  files with process-table access; its exit status and counts are retained privately before
  the final local commit.
- No full-suite run, CI evidence, provider call, push, PR or merge.

### Current hand-off

This is an infeasible, integrity-verified S1 checkpoint. The supervisor receives the frozen
manifest/anchors/sections, both bounded snapshots, exclusion counts, probe inventory and
private ten-card review samples. S2 must not consume these as an eligible source library or
begin question authoring. The routed product decision is how to disposition the failed
protocol, with no post-outcome threshold or heading-detector tuning. Baseline and incomplete
input audits also remain open. No separate found-work task: all observed issues are within
this task's source/feasibility gates. The earlier missing-conversion access route is superseded.

### Protocol amendment A1

Agent decision (2026-10-31, yolo): amend S1 conversion and heading resolution (protocol amendment A1) and re-run the same frozen 40-card frames with unchanged overlap thresholds (0.35 and 4 terms). Why: failure reasons are dominated by missing, ambiguous and chapter-only headings, which come from structure lost in plain-text conversion, not from the anchoring concept; no questions or answers exist yet, so revising tooling before any outcome exposure is legitimate. Thresholds stay frozen. Alternatives: loosen thresholds (rejected: post-hoc tuning); abandon section anchoring (rejected: the failure is fixable conversion fidelity).

Agent decision (2026-10-31, yolo): preserve attempt 1 in place and write A1 into a separate private attempt; interpret chapter-only as the existing failure category where the chapter resolves but the subsection does not. Why: this preserves every old seal and denominator and applies the requested amendment to the failures that motivated it; exact subsection matches still win. Alternatives: overwrite attempt 1 (rejected: destroys evidence); search outside an unresolved named chapter (rejected: violates chapter-scoped resolution).

A1 freezes explicit Markdown heading detection, native EPUB levels, PDF outline insertion and
the font fallback before outcome replay. Font fallback uses character-weighted modal size
(smaller-size tie), inclusive 1.2 ratio, at most 140 characters/16 words and no terminal period;
size then bold weight sets levels. Whole-chapter windows keep the original scoring and tie rule,
so a window spanning sibling sections uses their lowest common enclosing heading.

### A1 disposition and comparison

Attempt 2 is infeasible. All ten books still fail the 80% gate; the previously declared
replacement also fails (3/40). Stop here without changing thresholds, detectors, frames or
substitutions. S2 remains blocked. No questions, answers or model calls exist from this unit.

The A1 implementation was committed as `9f0d2862` and its private rule lock written before
conversion or outcome replay. Attempt 1 remains in place; its implementation is archived and
its sealed files still match. A1 uses separate initial and replacement roots. Each candidate
frame is byte-identical to its predecessor, including all 40 cards per book and their order.

Each cell below is attempt 1 → attempt 2. M = missing heading, A = unresolved ambiguity,
C = chapter-only failure, L = low overlap, X = outside-library citation. R = cards with at
least one `ambiguous-resolved-by-window` citation, including cards subsequently failing overlap
or another citation. R is a resolution count, not an anchoring success or failure reason.
A card can contribute multiple failure reasons. Oversize and missing-citation counts are zero.

| Slot / source hash prefix | Anchored / 40 | Rate | M | A | C | L | X | R |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 / fb173a94 | 8 → 5 | 20% → 12.5% | 13 → 30 | 0 → 0 | 15 → 0 | 4 → 7 | 0 → 0 | 0 → 1 |
| 2 / d2d6ee88 | 0 → 7 | 0% → 17.5% | 0 → 0 | 39 → 1 | 1 → 0 | 0 → 32 | 4 → 4 | 0 → 18 |
| 3 / a52ba8b1 | 3 → 11 | 7.5% → 27.5% | 12 → 12 | 22 → 3 | 2 → 0 | 2 → 15 | 1 → 1 | 0 → 23 |
| 4 / d31f5b3c | 0 → 5 | 0% → 12.5% | 28 → 35 | 1 → 0 | 10 → 0 | 1 → 0 | 0 → 0 | 0 → 1 |
| 5 / 5e4f150a | 14 → 15 | 35% → 37.5% | 6 → 16 | 0 → 0 | 8 → 0 | 11 → 9 | 1 → 1 | 0 → 0 |
| 6 / b87b7023 | 16 → 29 | 40% → 72.5% | 0 → 6 | 1 → 0 | 1 → 0 | 23 → 5 | 0 → 0 | 0 → 0 |
| 7 / 3402f5cf | 22 → 9 | 55% → 22.5% | 1 → 2 | 6 → 3 | 2 → 0 | 9 → 27 | 2 → 2 | 0 → 36 |
| 8 / 5078590b | 29 → 0 | 72.5% → 0% | 0 → 40 | 0 → 0 | 7 → 0 | 4 → 0 | 0 → 0 | 0 → 0 |
| 9 / 6209f336 | 12 → 3 | 30% → 7.5% | 0 → 0 | 22 → 1 | 0 → 0 | 7 → 36 | 0 → 0 | 0 → 8 |
| 10 / d34beeb7 | 6 → 18 | 15% → 45% | 11 → 3 | 0 → 0 | 16 → 0 | 9 → 19 | 3 → 3 | 0 → 0 |
| Replacement / 8c3456a7 | 0 → 3 | 0% → 7.5% | 12 → 37 | 4 → 0 | 26 → 0 | 1 → 1 | 6 → 6 | 0 → 0 |

Initial fully anchored cards fall from 110 to 102; the replacement run has 100 (previously
102). The other nine books reproduce identically between the two A1 runs. Both runs regenerate
ten-card seeded review samples with fresh ranges and hashes; supervisor review remains pending.

#### Conversion evidence

Per-source converter methods and every PDF insertion match method are recorded privately and
sealed. The 13-source initial run uses four native EPUB conversions, six PDF outlines and
three PDF font fallbacks. The replacement substitutes one native EPUB for one fallback PDF.
One mapped fallback PDF yields zero qualifying headings under the frozen typography rule.
No fallback adjustment was made after seeing this. All new structural reviews remain pending;
the two unknown dates and S0 baseline remain unresolved.

| Source hash prefix | Method | Heading insertions | Title matches | Page-start fallback |
| --- | --- | ---: | ---: | ---: |
| fb173a94 | pdf-font-fallback | 1025 | 957 | 68 |
| d2d6ee88 | epub-native-headings | native levels | 0 | 0 |
| a52ba8b1 | pdf-outline | 47 | 5 | 42 |
| d31f5b3c | pdf-outline | 369 | 367 | 2 |
| 5e4f150a | pdf-outline | 360 | 329 | 31 |
| b87b7023 | epub-native-headings | native levels | 0 | 0 |
| 3402f5cf | pdf-outline | 628 | 358 | 270 |
| 5078590b | pdf-font-fallback | 0 | 0 | 0 |
| 6209f336 | epub-native-headings | native levels | 0 | 0 |
| d34beeb7 | pdf-outline | 19 | 16 | 3 |
| 568db421 | epub-native-headings | native levels | 0 | 0 |
| ff521c86 | pdf-font-fallback | 111 | 21 | 90 |
| 1d7aaccd | pdf-outline | 69 | 0 | 69 |
| 8c3456a7 | epub-native-headings | native levels | 0 | 0 |

#### A1 immutable evidence

| Record | SHA-256 |
| --- | --- |
| Extractor rule/implementation | d1ffef2aa0a584f84d28f47d38eee2c8f7482436df21a055873dbf0842dc73eb |
| Initial candidate-frame.json | c2983f3444229e0ac6b292c3478838d632d112e0b6d6f2222dd162896dd99284 |
| Initial manifest.json | 40610e4a4413beb1374f201e25340fdf9ed28a22954920f3818d3cadcb4a5316 |
| Initial source-freeze.json | b99619742f1f9562ddc8aa6a886c244a4e743a1a26598671c80c28e078101108 |
| Initial library-freeze.json | f267e8434134e20ce9a0647ec5346309fbcec55a26122faf905d0bfe57e17813 |
| Initial review/anchor-sample.json | 108aa80a56bbadebfba913458b83cb1873b99ad0cfc2815f4823d391a91afaf3 |
| Replacement candidate-frame.json | b9c1f9bf9747273bd3b9737ac8bba5d11a6e258415b6ce6bcaa8b5d27fdef13b |
| Replacement manifest.json | fbcc95063f09d438ba119c4b2d3c0821a5c61dfc9d69e0a56e62c4bfbd2c4b15 |
| Replacement source-freeze.json | 62b4156fb41f3cd01f336bdaa974e5c7b0e696e5baee9ce027473548b67fccb8 |
| Replacement library-freeze.json | 7b4980189098f6e987620beb6a67e75f5a51e14854eeee0c85dbd4ebff14e0f1 |
| Replacement review/anchor-sample.json | 12ddac88ee29187684af341032c4369dca55269d56b9cea1c3c7eb368092da4d |

### Acceptance status after A1 (local, pre-CI)

- [x] S1-EXTRACT: 27 focused tests pass, including every A1 conversion/resolution fixture,
  unchanged threshold/cap behavior, unresolved ties, source drift and immutable frame reuse.
- [ ] S1-EVIDENCE: initial and replacement checkpoint integrity replay passes; full completion
  still fails feasibility, with date, conversion-review and baseline gates also pending.
- [ ] S1-FEASIBILITY: all ten books and the declared replacement fail the unchanged 80% gate.
- [x] S1-DOC: A1 workflow, frozen rules, replay boundaries and stopped disposition documented;
  public verification passes and explicitly says private evidence was not checked.
- [ ] AC-SUITE: pending final-head CI; Actions unavailable. No suite-green claim.
- [x] AC-PRIVACY: generic scan passes; staged source-shingle/identifier checks are rerun for
  both A1 source sets before the evidence commit. No private source content is exported.

### Evidence (local, pre-CI)

- `node --test tests/design-map-depth-source.test.mjs`: 27/27 pass.
- `bin/orbit test affected` selects backlog-lint, design-map-depth-source, operator-docs,
  ops-test-affected, review-inventory and test-affected. The process-access run of these six
  files passes 301/301. A first sandboxed run failed existing process-containment fixtures
  because process-table access was denied; the approved rerun passes.
- `node --test tests/scan.test.mjs`: 4/4 pass. `node ops/backlog_cli.mjs lint`: 715 tasks pass.
- `python3 -I .../convert.py ORIGINAL NEW_DIRECTORY`: 13 initial conversions plus the reserve;
  copied-original hashes reproduce. Shared replacement inputs reuse the same A1 conversion
  bytes. An initial replacement staging copy accidentally included generated heading inventories;
  immutable-output refusal prevented overwrite before any replacement extraction. The partial
  staging directory is retained; fresh staging copies only conversion inputs and then succeeds.
- `library.mjs prepare --private "$STUDY/attempt-2" --map "$STUDY/input-map" --previous "$STUDY"`
  followed by `build`: frame-frozen, 400 candidates, 102 eligible, infeasible. Replacement prepare
  uses its own previous frozen input-map/frame: 400 candidates, 100 eligible, infeasible.
- `verify.mjs --public --unit S1`: exit 0, public-verified, private evidence not checked.
- `verify.mjs --private "$STUDY/attempt-2" --unit S1 --checkpoint`: exit 0,
  checkpoint-verified-not-complete, 102 anchored, feasibility false, baseline pending.
- Replacement `verifyPrivate(...,{checkpoint:true})`: exit 0, 100 anchored, feasibility false.
- Strict private and `--feasibility` checks for the initial A1 run: expected exit 1,
  `feasibility below 80%`. This is an acceptance failure, not successful S1 completion.
- Final affected selection/tests, staged privacy checks and whitespace checks run after this
  evidence edit; logs and both ten-card sample hashes are retained privately.
- No full-suite run, CI run, model call, push, PR or merge.

### A1 hand-off and route

The supervisor consumes attempt comparisons, per-source conversion/insertion records, sealed
frames, failure ledgers and regenerated ten-card review samples. The active initial root is
`$STUDY/attempt-2`; the replacement is `$STUDY/attempt-2-replacement`. Attempt 1 remains at
`$STUDY` and its original replacement root. Use the attempt-1 implementation at `2800169d`
for old-method replay; A1 deliberately rejects the old extractor seal. The committed aggregate
now describes the initial A1 frame. Replacement aggregates remain private.

Route: product disposition of an infeasible amended protocol. S2 receives no eligible library
and must not begin authoring. No separate found-work task was minted: remaining failures and
input-review gates belong to this task. No further tuning or substitutions were attempted.

Operator decision (2026-11-09): "Opt in. Adopt cards + sources." The design-map depth study stays parked, and its
findings are adopted as an opt-in setting built by T-MW8FZ44KMNUQ, which does not depend on this task. This task stays
IN_REVIEW; its branch is kept, and its worktree was removed on 2026-11-09 after its head was added to the private
recovery folder's `retained-held-2026-11-09.bundle`. Status and findings: docs/research/design-map-depth/adoption.md.
