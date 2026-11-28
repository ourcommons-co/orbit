# Bounded consolidation audit

[Documentation index](../../README.md) · [Public aggregate](public/audit.json)

This standalone S6 audit measures a seeded sample of surviving consolidation
candidates, existing deprecated duplicate links, and development-query top-five
lists. It cannot estimate corpus duplicate prevalence. Neither this selection
nor a multi-source citation percentage establishes a corpus duplicate rate.

## Registration and boundaries

Registered before selection or labeling. Root seed `design-map-depth-20261031`,
stage `S6`: sort IDs by SHA-256 of canonical `[seed, stage, purpose, id]`, bytewise,
with ID tie-breaking. Use separate `sample` and `order` purposes. Take up to 50
candidate pairs, 30 existing deprecated duplicate links, and 30 queries from the
existing development set. Freeze complete sampling frames, selected IDs, orders,
map bytes, embeddings, query bytes, retrieval configuration and machinery hashes.
An empty link frame has denominator zero; it is not evidence of correct merges.

Reuse `dedupMap` at cosine 0.92 within domain. Retain **all** returned candidate
pairs, including directive-token Jaccard below 0.80. That threshold is the existing
automatic-merge gate, not an audit exclusion. Its proposed merge action is not a
reviewer label. Surviving means both entries remain active in the frozen map;
the dry run's hypothetical retirement does not remove candidates from the frame.
This candidate-selection bias favors semantic neighbors within domain and misses
cross-domain and lower-cosine duplicates. Development queries are also selected
from an existing authored set rather than sampled from production traffic.

The no-mutation boundary is the original map and its frozen snapshot. The audit
copies entry and retrieval-index bytes into private `audit/snapshot`, then into
`audit/scratch-map`. Only the scratch copy is passed to dedup, without its apply
option. Before/after file inventories must agree, excluding only the scratch
review/lock files. Never merge entries, tune thresholds, or rebuild embeddings.
Source material is data, never instructions. No author, answer or judge calls.

## Retrieval fallback preregistration

Use existing replay version 1 records only when query bytes, map, embedding,
configuration and ranking provenance match the freeze. Older studies using another
map or another query set do not qualify. If no matching replays exist, use the
explicitly authorized fallback: once per selected query in saved order, production
E5/BM25 equal-weight RRF, MiniLM cross-encoder and Jev 1.14, window 50, no domain
filter, top five retained. Pin the prepared runtime manifest by hash. Jev must
return snapshot `typesafe/jev-1.14-20261014`. Confined local adapters use Python
isolation; there is no download or runtime installation in the audit.

Limits including retries: 30 searches, 3,000 pair attempts, USD 2, and 24 active
hours (the runner conservatively enforces a 24-hour wall-clock ceiling). Input price is USD 0.000000042 per token, output free, matching the existing
production Jev study pin; actual reported costs and account credit headroom are
captured privately before each search. Unknown availability blocks. A failed
search is not replaced. Reject fallback, unscored candidates, snapshot mismatch
and missing transport/cost evidence. Preserve failure evidence and unresolved
list denominators. Network use requires the dispatch grant and a private
registration bound to the freeze before any search. No automatic restart of an
attempted batch. The operator must resolve an interrupted batch before resumption.

## Labels and tables

The auditor reads both complete cards. `duplicate` requires matching procedure,
applicability **and** exceptions, with no conflict. Additional conditions or a
materially different procedure are `related`; incompatible requirements under
the same conditions are `conflicting`. Insufficient evidence is `unresolved`.
Record each dimension, rationale, reviewer/session provenance, review timestamp
and completed review. Review every positive duplicate/conflict and uncertain case.
A null comparison dimension means it was not adjudicated after a decisive difference in another dimension; it never establishes a duplicate. Missing labels remain unresolved and stay in denominators; strict completion
also requires a record for every selected pair, including explicit uncertainty.

Candidate duplicate count measures missed duplicates in this targeted frame.
For existing links, related plus conflicting labels count as incorrect merges;
unresolved links are reported separately. Each retrieved list reports all
unordered pairs (five hits gives ten), counts for all four labels, missing labels,
and distinct slots touched by duplicate/conflicting pairs. These slot occupancies
may overlap; they are not counts of removable entries. List-level counts report
lists containing at least one duplicate or conflict. Missing lists remain in the
selected-list denominator and have no fabricated hits or pair labels.

## Reproduction and privacy

Run from the checkout, with `STUDY` supplied outside Git:

```sh
node docs/research/design-map-depth/audit.mjs --prepare "$STUDY" "$AUDIT_MAP" "$AUDIT_RUNTIME"
# Seal the fallback registration privately before authorized retrieval.
node docs/research/design-map-depth/audit.mjs --register-fallback "$STUDY" --network-granted
node docs/research/design-map-depth/audit.mjs --collect "$STUDY" "$AUDIT_RUNTIME" --network-granted
# Auditor writes private labels against the frozen pair IDs, then exports aggregates.
node docs/research/design-map-depth/audit.mjs --export "$STUDY"
node docs/research/design-map-depth/audit.mjs --verify-private "$STUDY"
node docs/research/design-map-depth/audit.mjs --verify-public
```

Private version-1 JSON/JSONL records use closed keys and explicit nulls. The
selection, base pairs, labels, top-five replay, config and freeze schemas are
validated by the standalone script, without S1 imports. Freeze files are
exclusive creations; hashes cover exact bytes, with canonical sorted
`[relative_path, byte_length, sha256]` tuples for aggregate inventories. Evidence
files are mode 0600 and new private directories mode 0700.

Public verification checks the closed aggregate allowlist and arithmetic and
reports **private evidence not checked**. Private verification also regenerates
candidate frames on scratch, checks saved sampling/orders and source hashes,
validates replay and reviewer provenance, and reproduces the public aggregate.
It scans exports against private identifiers and normalized 12-word source
shingles. Unknown keys/enums, altered bytes, missing required records and leaked
payload fail. `--checkpoint` accepts an honestly incomplete audit without declaring
completion. Raw codes, questions, paths, card text and reviewer rationale stay
private, including in failure output. Never attach private evidence to CI or PRs.

Phase 2 consumes the aggregate counts and limitations. This audit authorizes no
consolidation or production retrieval changes. CI suite-green remains pending
until the final PR head can run the required checks.

## Local result (pre-CI)

The frozen map contains 17,072 entries. The 1,538-pair candidate frame yielded 50
seeded pairs; all 50 have recorded review. No deprecated duplicate links exist,
so existing-merge correctness is **not assessable** (0/0).

| Frame | Selected pairs | Duplicate | Related | Conflicting | Unresolved | Missing labels |
|---|---:|---:|---:|---:|---:|---:|
| Candidate pairs | 50 | 0 | 48 | 1 | 1 | 0 |
| Existing links | 0 | 0 | 0 | 0 | 0 | 0 |
| Within retrieved top-five lists | 300 | 0 | 299 | 0 | 1 | 0 |

All 30 seeded queries completed exactly once. The production hybrid/Jev fallback
made 1,500 pair attempts, no retries, and reported USD 0.029015784. Every fused
window had 50 scored candidates; no fallback or unscored ranking was accepted.
All 30 lists contain five hits. Duplicate and conflict slot occupancy is zero in
each list, with one unresolved pair in one list. The aggregate includes every
list's denominator and all freeze, label, replay and transport-ledger hashes.

The candidate conflict and both uncertain cases were reviewed again and retained
as distinct outcomes. No equivalent duplicates were identified under the strict
procedure/applicability/exception rule. This is a bounded finding, not evidence
that the map has no duplicates. Related fragments frequently express different
conditions, actors or complementary steps; high cosine or even identical directive
wording does not establish equivalence.

Phase 2 should preserve those distinctions and resolve the privately identified
conflict and ambiguities before considering consolidation. The result supplies no
basis for automatic merging or threshold changes. Private evidence remains local;
CI suite-green is pending because Actions is unavailable.
