---
id: T-MVWC3LDYS546
title: "Canonical layer: resolve remaining structural flags for the study sources"
type: T
kind: feature
status: DEFERRED
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-31
origin: { by: operator }
acceptance_criteria:
  - id: QUALITY-REPAIR
    covers: behaviour-test
    text: "Source-bound heading/block repairs replay as recorded diffs without changing wording, punctuation, code indentation, table cells or order; ambiguous layouts stay flagged and unsupported proposals fail. Synthetic fixtures exercise the real repair entry point."
    check: { command: "test -f tests/design-map-depth-r2.test.mjs && grep -q 'R2 repairs a code boundary from original layout evidence without changing code bytes' tests/design-map-depth-r2.test.mjs && grep -q 'R2 keeps an ambiguous multi-column table flagged with a source-bound reason' tests/design-map-depth-r2.test.mjs && node --test tests/design-map-depth-r2.test.mjs", expected_exit: 0, timeout_s: 300 }
  - id: QUALITY-EVIDENCE
    text: "A new private continuation evaluates every source and every gate, retaining the R1 predecessor, per-source residual counts and exclusions. The public/private verifier reproduces all counts, flags and repair-budget arithmetic without payload export. No quality gate is weakened to close residuals."
    check: { command: 'test -n "$STUDY" && test -f docs/research/design-map-depth/r2-verify.mjs && node docs/research/design-map-depth/r2-verify.mjs --private "$STUDY" && node docs/research/design-map-depth/verify.mjs --private "$STUDY" --unit S1 --feasibility', expected_exit: 0 }
  - id: QUALITY-DOC
    covers: docs-updated
    text: "Canonical quality documentation records the new repair evidence, unresolved dispositions, original gate results and sampling impact; E1 and full corpus quality remain distinct."
    check: { command: "grep -q '^## Structural quality continuation (R2)' docs/research/design-map-depth/README.md && node docs/research/design-map-depth/r2-verify.mjs --public", expected_exit: 0 }
  - id: QUALITY-SUITE
    covers: suite-green
    text: "Final PR head passes ci-ok; PR body records run ID, head SHA and result."
    check: { command: "npm test", expected_exit: 0 }
spec:
  inputs:
    - { kind: path, ref: docs/research/design-map-depth/structure-repairs.mjs }
    - { kind: path, ref: docs/research/design-map-depth/final-substitution.mjs }
  outputs:
    - { kind: path, ref: tests/design-map-depth-r2.test.mjs, ac: [QUALITY-REPAIR] }
    - { kind: interface, ref: "docs/research/design-map-depth/r2-verify.mjs --private $STUDY", ac: [QUALITY-EVIDENCE] }
    - { kind: doc, ref: docs/research/design-map-depth/README.md, ac: [QUALITY-DOC] }
  effects:
    writes: [docs/research/design-map-depth/r2-pipeline.mjs, docs/research/design-map-depth/r2-verify.mjs, tests/design-map-depth-r2.test.mjs, tests/fixtures/review-coverage-extra/design-map-depth-r2.json, docs/research/design-map-depth/README.md, backlog/t-mvwc3ldys546.md]
  capabilities:
    required: [node-tests]
    tier_hint: frontier
  consequence: low
  complexity: complex
---

## Review note (2026-11-27, checked at the head after #1580)

Still DEFERRED; the review changes no status and leaves the deferral passage below word for word. Its condition
has not been met: it asks the operator to bind the private study root and approve a new repair ceiling, and the
study's close-out authorises no new runs.

**A question for the operator before this is ever taken up.** The 648 flagged blocks are still there, but the
study that would have used the repairs is parked: S2 sampled only the clean lists. The only place repairs would
matter now is the whole library, which reused S1's sources and feeds the live source sections, and this task never
names that library. So it should either be re-pointed at the library or declined. That is the operator's decision
and is not made here.

All three non-suite checks used to pass with nothing done: each ran an existing test or an existing verify mode.
Each now requires the continuation's own artefacts: a new test file with two named tests, a new verifier (and
S1's sealed replay still passing), and a section in the README. All three fail today.

**Sealed files.** Two verifiers hash the converters and verifiers of this line of work
(docs/research/design-map-depth/substitution.mjs and corpus-native.mjs each list them, and check the hashes).
Editing a listed file in place breaks the private replay of S1 and the library's own verify. A fix goes into a
new, versioned file beside the sealed one. That is why the continuation lives in new files (the spec's writes).
Several rows of the residual table below have left the active roster, and the active predecessor is the final
substitution, not R1. It needs a person (the repair ceiling), model calls and this machine's originals.

## Problem and scope

S1's bounded R1 pass repairs structure while preserving the complete extracted character
sequence. Residual heading misses and ambiguous PDF code/table boundaries remain. E1 is an
experiment sampling gate; it does not certify full canonical quality. This task owns the
remaining structural quality work, not question authoring or protocol relaxation.

Deferred under the 2026-10-30 test-reliability cutoff; this is not a CI-red failure. Dispatch
requires the operator to bind the private study root and approve a new repair ceiling. R1's
600-proposal authorization is not an ongoing grant. Do not change historical freezes or repair
ledgers and do not fetch source material into the repository.

## Starting evidence

Consume the private `r1/plan.json`, `r1/results/`, `r1/e1.json`, `r1/clean-sections.json`,
`repairs/structure-repairs.jsonl`, canonical inventory/registry, both indexes and freeze chain.
G2 remains the immutable before-state. Source originals, retained extraction/layout and F1
restore evidence are in that same private study tree. The operator supplies its absolute path;
no private titles, filenames or paths belong here. Public counts and hashes are below.

## Implementation boundaries

Continue the existing heading/block/canonical modules. Freeze the unresolved section queue
and budget before proposals; retain one proposal plus at most one invalid-proposal retry per
flagged section. Repair code/list/table boundaries from original evidence; investigate
multi-column layout and unlocated/mis-scoped reference headings. Apply F1 only to evidenced
character losses. Evaluate all source gates before deciding, retain unresolvable reasons and
report a consolidated route for genuinely missing evidence or contradictory requirements.

Build an additive continuation with original source spans, directory indexes and ID registry.
Rebuild affected section/probe indexes with the same local pins and complete payloads. Do not
filter retrieval to question-authoring eligibility; never index questions, answers or keys.
Any change to already exposed section IDs/hashes needs an explicit dependent-study invalidation
record before S2 or later units reuse it. Do not alter the live design map or card contents.

## Residual counts

R1 made 517 proposals (480 accepted proposals, 37 unresolved; no retries). Full details and
unresolved reasons stay private. A zero denominator means heading coverage is unassessed.

| Source hash | Role | Residual heading misses / denominator | Residual block flags |
| --- | --- | --- | --- |
| fb173a94 | study | unassessed | 41 |
| d2d6ee88 | study | 0/696 | 0 |
| a52ba8b1 | replaced | 9/45 | 12 |
| d31f5b3c | study | 0/365 | 199 |
| 5e4f150a | study | 19/352 | 447 |
| b87b7023 | study | 0/74 | 0 |
| 3402f5cf | study | 266/622 | 274 |
| 5078590b | study | unassessed | 253 |
| 6209f336 | study | 0/134 | 0 |
| d34beeb7 | study | 2/17 | 174 |
| 568db421 | probe | 0/15 | 0 |
| ff521c86 | probe | 0/38 | 43 |
| 1d7aaccd | probe | 69/69 | 7 |
| 8c3456a7 | study | 75/416 | 0 |
| 40ba25dd | probe-fallback | unassessed | 9 |

E1 failed for four study books and for the two-probe minimum. Fix or explicitly dispose of
all remaining flags under the unchanged source-quality gates; do not treat the 480 accepted proposals as
480 completely repaired sections. Every unresolved source/section needs a source-bound reason.


## S2-sub continuation checkpoint

The four-source format substitution and two new Markdown probes retain the six passing R1
books without rebuilding or re-sampling. The remaining 83 proposals are consumed: 74 accepted,
9 unresolved, no retries; **600 cumulative proposals**, 554 accepted and 46 unresolved.
The 116-section new queue leaves 33 unattempted at the ceiling. A new budget is required.

Source hash `85a7efae` remains at 1/12 clean sections, with 307/416 heading matches and no
block flags. Its unresolved native heading references exclude 117 of 118 sections; size and
visual eligibility reasons are retained separately. The other three replacements and both
new probes pass E1. One probe retains one ambiguous table flag outside its clean list.
All 12 active sources retain 100% character coverage. S2 remains blocked.

Consume `s2sub/` freezes, before/results, repair queue and ledger, E1/clean lists, both indexes,
source/date/map-citation audits and the new seeded packets. Earlier R1 artifacts remain
immutable. This checkpoint neither authorizes further repairs nor changes DEFERRED status.


## Final single-source continuation

The operator-approved last-slot EPUB replacement passes the original source gates with
230/230 heading matches, full character coverage, zero block flags and 56 clean sections
against a 12-section E1 requirement. It adds no repair proposals. All ten study books and
both probes now pass E1; the active inventory has 1,346 study and 233 probe sections, with
806 clean study and 173 clean probe sections. The 648 retained block flags remain visible
in the full-corpus reports. E1 does not waive or resolve them.

Consume the additive `final-sub/handoff.json` and its final inventory/index hashes before
any later quality work. Prior R1 and S2-sub artifacts stay immutable. This task remains
DEFERRED, with no renewed repair authorization and no suite-green claim.
