# RFC procedure citation ranges

Task `T-MVOC7807DOO4`, audited 2026-10-26. **Widen both citation ranges; preserve all
procedure text and requirement strength.** This audits exactly two entries, not the
whole corpus. The scratch candidate stays outside Orbit. No live replacement was
performed. Live writes require separate explicit operator approval.

## Current baseline and scope

The external live map was read from the configured `designMap.dir`, then independently
hashed from its entry bytes. Its 17,072 entries still hash to
`23718074f5c5356d39d20c3bc1224379f3df8aaa6062f742f6fa21f9757a0d62` and have the
32 label faults recorded by the [previous audit](design-map-rfc-procedure-repair.md).
The label-repair candidate (`92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12`)
has **not** been adopted. That conclusion comes from current bytes, not the historical
manifest. The book-only original, RFC sources, live map and indexes remain unchanged.

This candidate changes only citation endpoints, so its 32 label faults remain.
It is a source-checked correction, **not an adoption-ready map**. Combining it with
the previous label repair requires a separately reviewed candidate and new hash evidence.
Neither audit's frozen evidence should be rewritten to pretend that combination was
the input inspected here. No validator or kind template changes are needed.

## Source decisions

Line numbers below are one-based, inclusive physical lines of the local `.txt` files,
including blank lines and form feeds, not the browser's reformatted line numbers.
Window hashes split on CRLF/LF, select the inclusive bounds, join with LF, and add no
extra terminal newline. A blank last selected line still contributes its preceding LF.
Full-file hashes use the original bytes.

### RFC8288-B.2-PARSE_LINK_FIELD_VALUE

Decision: **1134–1171 → 1134–1215** in both YAML ranges and the rendered source footer.
The original passage introduces the field-value algorithm and covers its loop, delimiter
failure returns, parameter parsing, URI resolution and relation extraction. It ends at
step 13's empty target-attribute list. Steps 14–16 follow, then step 17 at 1209–1213
emits one object for each relation type; line 1215 returns the list. Thus the summary's
emission clause is supported by the same B.2 section but falls outside the old citation.
The widened range stays within its existing segment 1134–1216; B.3 starts at 1217.
See [RFC 8288 Appendix B.2](https://www.rfc-editor.org/rfc/rfc8288#appendix-B.2).

Appendix B's introduction at 1092–1103 explicitly makes these algorithms advisory and
non-normative, with the specification body controlling disagreements. Retain
`requirement: PROCEDURE` and the existing summary/check; widening adds evidence, not a
mandatory parsing algorithm. The summary remains an overview: its malformed-input phrase
refers to the delimiter failures in its check, not a claim that every malformed parameter
terminates parsing. Narrowing the summary would remove the useful per-relation result
while leaving the procedure citation incomplete. No-change would retain the known gap.

### RFC9110-8.8.2.2-LAST_MODIFIED_IMPLICITLY_WEAK

Decision: **3530–3532 → 3530–3564** in both YAML ranges and the rendered source footer.
The old three lines establish default weakness and refer forward to rules without naming
the actors. The following alternatives supply the summary's actor categories:

- 3534–3539: origin-server comparison with its current validator and reliable knowledge
  that the representation did not change twice in the covered second.
- 3543–3552: a client preparing one of the three listed conditional fields, with a cache
  entry and a Date at least one second later, plus the stated clock/skew assurance.
- 3556–3563: an intermediate cache comparing its stored validator, with the corresponding
  Date-gap and clock/skew assurance. Line 3564 is the separating blank line.

These are alternatives joined by “or”; each actor's conditions are conjunctive.
The existing segment 3528–3569 also includes the explanation at 3565–3568, which supports
the rationale about same-second ambiguity. Keep the summary, rationale, check and
`PROCEDURE` classification unchanged: no unconditional strength upgrade and no new
uppercase obligation. Narrowing to the opening statement would discard the useful actor
overview; no-change would leave its forward reference without the rules it describes.
See [RFC 9110 section 8.8.2.2](https://www.rfc-editor.org/rfc/rfc9110#section-8.8.2.2).

## Evidence and limits

[changes.json](design-map-rfc-citation-ranges/changes.json) contains the exact before/after
entry bytes, hashes, cited and widened windows, and adjacent context.
[evidence.json](design-map-rfc-citation-ranges/evidence.json) records both full-map hashes,
changed-entry hashes, the untouched-entry hash and ledger digest, source-check findings,
trade-off hashes and before/after input fingerprints.

The scratch candidate entry hash is
`f134b362325dce89d13166ffc4e0111c42b3b741abb3229704ab2307c8ee79ff`.

| Source | File SHA-256 | Old-window SHA-256 | Widened-window SHA-256 |
| --- | --- | --- | --- |
| `rfc8288.txt` | `820f624e0b0884af5c732e8087a65182452e49f2f49cd784ad7c30e16a4fc35d` | `aacae43ac8fa413f8b6d16056cd5336e1110e6e606c50f2e56bb6e1a8a39e10d` | `bdffc3259fb7a16eb7286ee1ace5f89c3b340efd3f6643300d08a3c286f565ee` |
| `rfc9110.txt` | `21c1cdce6ab0e5509b04d84a28000836c7a087cf786efe6f04877ebfff47232a` | `8f39cf0ac33b56faeabd06f81471751e1134c7b7e38b25f728ee8d7d4fbc239a` | `beda6dc9cbe1e7457fe63d73057f8d67d497fa273ed630e80fa3feb4c946964f` |

The previous [inventory](design-map-rfc-procedure-repair/inventory.json) is reused as
`[path, requirement, old_hash, label_repair_hash]`; this audit compares against **old_hash**.
All 17,070 unrelated entry files are byte-identical to the current live map, including
every normative entry. The untouched ledger is SHA-256 of compact JSON `[path, old_hash]`
rows in inventory order, excluding just the two audited paths. Full-map and subset hashes
use Orbit's `mapHash` framing.

Offline tests recompute source-window and edited-entry hashes, compare exact metadata and
non-range bytes, and pin the unrelated ledger against that inventory. Full external maps
and original books are not vendored: their hashes are local byte-verification receipts,
reproduced by the read-only verifier below. Source interpretation is a PR review item;
hashes establish identity and edit scope, not semantic faithfulness.

## Reproduce without live writes

Run from this development checkout with dependencies installed. Set `LIVE_MAP`,
`RFC_SOURCES` and `ORIGINAL_MAP` to the existing external directories. Set `SCRATCH` to a
nonexistent external directory with an existing parent. The helper rejects output inside
Orbit, overlapping paths (including parent symlink aliases), and existing output before
writing. A failed preparation may leave partial scratch output: inspect it and use a new
directory, never overwrite it.

```sh
node docs/research/design-map-rfc-citation-ranges/audit.mjs prepare \
  "$LIVE_MAP" "$RFC_SOURCES" "$ORIGINAL_MAP" "$SCRATCH"
node docs/research/design-map-rfc-citation-ranges/audit.mjs verify \
  "$LIVE_MAP" "$RFC_SOURCES" "$ORIGINAL_MAP" "$SCRATCH"
```

`prepare` copies entries and trade-offs, applies exactly six endpoint replacements, and
writes evidence and a two-entry `source-audit` map. It copies no stale indexes/manifest.
`verify` re-reads the external inputs and full candidate, checks every unrelated file,
and compares scratch and committed artifacts without writes. Its mechanical source check
reports only the two known label faults and no quotation findings. If the label candidate
is later adopted, this baseline check deliberately refuses: re-audit using that current
hash instead of bypassing the mismatch or replaying this historical baseline.

The following **current CLI checks are expected to exit 1** for this citation-only
candidate. Run them individually; the refusal is evidence, not an instruction to relax a
guard. Full lint reports the 32 preserved faults; the two-entry map reports two. Structural
lint refuses before `--sources` can reach source checking, which the helper runs directly.

```sh
orbit design-map lint --dir "$SCRATCH/candidate"
orbit design-map lint --dir "$SCRATCH/source-audit" --sources "$RFC_SOURCES"
orbit design-map assemble --out "$SCRATCH/assembled-check" "$SCRATCH/candidate" --no-embed
```

`assemble` refuses faulty inputs before creating output, and refuses an existing output
directory. `--no-embed` only skips embedding after split; even a valid structural assembly
would not be swap-ready without current embeddings. `orbit design-map hash` writes
indexes/metadata; do not run it on read-only inputs. RFC-only `--sources` checks belong on
an RFC-only map, since that source directory does not contain the assembled map's books.

## Later adoption, separately approved

Do not swap this candidate. First compose the prior label repair and these ranges into a
fresh external `REVIEWED` map, review its source interpretation and exact delta, and record
new hashes relative to the then-current live state. This is future work, not an artifact
produced by this audit. Choose nonexistent `NEXT` on the live map's filesystem. The
following existing interfaces apply only after `REVIEWED` passes validation:

```sh
orbit design-map lint --dir "$REVIEWED"
orbit design-map assemble --out "$NEXT" "$REVIEWED"
orbit design-map lint --dir "$NEXT"
```

Assembly normally embeds with the configured model and command; verify current embeddings,
membership and the reviewed entry hash. Recheck the current live inputs against that new
review's baseline. Pause readers/writers, then only with separate explicit operator approval:

```sh
orbit design-map swap "$NEXT" "$LIVE_MAP"
```

Swap takes exactly two positional directories and no force flag. It refuses invalid maps
and missing/stale or configuration-mismatched embeddings before rename. It renames the old
live directory to a timestamped previous directory and prints its path; retain it. The
two renames are not one atomic transaction; failure on the second attempts to restore the
previous directory. Check serving before resuming readers. The original live map retains
32 faults and cannot pass swap validation as a rollback target. Any offline recovery also
requires explicit approval; see the previous audit's
[recovery procedure](design-map-rfc-procedure-repair.md#proposed-operator-adoption-and-recovery).
No live swap is invoked by this audit or its tests.

## Verification

```sh
test -f docs/research/design-map-rfc-citation-ranges.md && node --test tests/design-map-rfc-citation-ranges.test.mjs
```

Operator-doc and operator-help tests pair these claims with code and published help.
Final-head `ci-ok` supplies whole-suite evidence; its run ID, head SHA and result belong
in the PR body. The local suite-green mark stays unset until CI evidence exists.
