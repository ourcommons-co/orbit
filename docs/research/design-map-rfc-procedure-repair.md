# RFC PROCEDURE label repair

Task `T-MVM8EKSDADNQ`, audited 2026-10-26. A separate scratch candidate repairs all
**32 existing PROCEDURE-label refusals** in the configured 17,072-entry assembled map.
The original refusal is `RFC directive for PROCEDURE must not have a label`.
The candidate has zero `readMap` faults. The audit did not replace live data;
[operator adoption](#operator-adoption-on-2026-10-26) subsequently deployed it.
Live writes require separate explicit operator approval, including recovery writes.

The input is the map frozen by the [RFC value study](design-map-rfc-value.md), with
entry hash `23718074f5c5356d39d20c3bc1224379f3df8aaa6062f742f6fa21f9757a0d62`.
All 32 entries have `requirement: PROCEDURE`; none is eligible for that study's normative
questions. Its completed 10/10 closed-book pilot and no-headroom decision remain unchanged.
The shortening guard added by `EN-MV8S57DIMHFW` prevents new labeled procedures but does
not rewrite assembled entries. No validator, runtime registration or frozen original
book-only corpus changed here.

## Repair and source audit

[edits.json](design-map-rfc-procedure-repair/edits.json) records the exact prefix edit and
source-review note for each of the 32 original refusal IDs.
[changes.json](design-map-rfc-procedure-repair/changes.json) contains their before/after
RFC entry bytes, SHA-256 hashes, unchanged citation hashes, and audited source excerpts
with file and excerpt hashes. These are public RFC material; the assembled corpus,
original books, project data and scratch maps stay outside Orbit.

Generic `Apply this procedure:` introductions are removed. Meaningful prefixes become
prose: for example, `After Finished:` becomes `After Finished,`, and `Server: on` becomes
`As server, on`. `Evaluate:` becomes `To evaluate If-None-Match,`, using its cited section
heading. No procedure is recast as an uppercase normative requirement. The procedure
body following each edited prefix is byte-identical. The YAML directive and its rendered
Markdown duplicate both change; every other byte, including all citation fields, remains
identical. The 40-word limit and existing RFC strength/kind checks still apply.

Every cited passage was read. Mechanical source checks additionally verify file/section
metadata, line bounds, requirement consistency and quotation limits on the 32 revised
entries. The full candidate passes structural lint; this is not a new source audit of
all 17,072 entries. The edits preserve existing summaries rather than making them complete
protocol implementations. For example, the body-length overview still needs the cited
RFC for detailed exceptions and error handling.

Two existing citation ranges cover less than the summaries describe. Their source audit
includes adjacent context, with separate excerpt bounds, while preserving the original
citations:

- `RFC8288-B.2-PARSE_LINK_FIELD_VALUE`: cited lines 1134–1171 stop before per-relation
  emission; the same section's lines 1209–1215 supply that step.
- `RFC9110-8.8.2.2-LAST_MODIFIED_IMPLICITLY_WEAK`: cited lines 3530–3532 introduce
  “following rules”; the three actor cases continue through line 3564.

Found work `T-MVOC7807DOO4` tracks those citation-boundary issues separately. They do not
invalidate the label repair's meaning preservation, and no citation repair is included.

## Hash evidence

[inventory.json](design-map-rfc-procedure-repair/inventory.json) records every entry as
`[relative_path, requirement_or_null, before_sha256, after_sha256]`. The 17,040 untouched
entries have equal before/after file hashes; all normative RFC entries are among them.
The 875 frozen normative-question candidates also match the earlier study's individual
entry hashes. [evidence.json](design-map-rfc-procedure-repair/evidence.json) records full
map hashes, normative file/clause hashes, all-citation hashes, source checks, artifact
hashes and before/after input fingerprints, including the untouched book-only map and
its indexes. Entry-set hashes use Orbit's `mapHash` framing, not a hash of the JSON ledger.

| Scope | Before SHA-256 | After SHA-256 |
| --- | --- | --- |
| `Full entry set` | `23718074f5c5356d39d20c3bc1224379f3df8aaa6062f742f6fa21f9757a0d62` | `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12` |
| `32 changed entries` | `2521ee0d66590d7171eac6aa83dccc0f2ef31c55c76ef900d341e844a053f8f9` | `52d01f0c75e913e7cfd9c15778b690e5729da542f59cbd26848e72a07d0b811d` |
| `17,040 untouched entries` | `9c196649922d094d3c6c9d9c4dca7eb50f650de082a3efb7f2941e4904579417` | `9c196649922d094d3c6c9d9c4dca7eb50f650de082a3efb7f2941e4904579417` |
| `1,694 normative RFC entries` | `3edc6319601dc468de4f57f92be329f51214e72b7366e22d02974c4820ca5c17` | `3edc6319601dc468de4f57f92be329f51214e72b7366e22d02974c4820ca5c17` |
| `Normative clauses (canonical JSON)` | `ab68817cad61cf8011a2acc9f2e7b1ca9d816c3cc4465341a7de8cd9e67ac297` | `ab68817cad61cf8011a2acc9f2e7b1ca9d816c3cc4465341a7de8cd9e67ac297` |
| `All citations (canonical JSON)` | `a2bd814f1a1504a2cd1567cd2f278364b47f42d1f11df43136cac4c152d04618` | `a2bd814f1a1504a2cd1567cd2f278364b47f42d1f11df43136cac4c152d04618` |

The targeted artifact test recomputes both changed-entry set hashes, individual repaired
file hashes, citation/excerpt hashes and artifact hashes; it checks every inventory row,
the frozen eligible hashes, and candidate directives against `rfcUnitFaults`. The complete
external corpus is intentionally not vendored into CI. Full-map and untouched-set hashes
are receipts from local byte verification, independently reproduced by `verify` below;
the offline test checks their consistency, not unavailable external bytes. Semantic
faithfulness is a review item, supported by the source excerpts rather than proved by a
hash comparison.

## Reproduce without live writes

Run from this development checkout with its dependencies installed. Set `LIVE_MAP`,
`RFC_SOURCES` and `ORIGINAL_MAP` to the operator's existing external directories. Set
`SCRATCH` to a **nonexistent** external directory whose parent exists. The helper rejects
overlapping input/output paths, output inside Orbit, changed frozen inputs and existing
output. It never overwrites a scratch run. A failed run can leave a partial scratch
folder; inspect it and choose a fresh output for the next run.

```sh
node docs/research/design-map-rfc-procedure-repair/repair.mjs prepare \
  "$LIVE_MAP" "$RFC_SOURCES" "$ORIGINAL_MAP" "$SCRATCH"
node docs/research/design-map-rfc-procedure-repair/repair.mjs verify \
  "$LIVE_MAP" "$RFC_SOURCES" "$ORIGINAL_MAP" "$SCRATCH"
orbit design-map lint --dir "$SCRATCH/candidate"
orbit design-map lint --dir "$SCRATCH/source-audit" --sources "$RFC_SOURCES"
orbit design-map assemble --out "$SCRATCH/assembled-check" "$SCRATCH/candidate" --no-embed
```

`prepare` copies entries and trade-offs into `candidate`, applies the exact reviewed
prefixes, and writes hash evidence plus a 32-entry `source-audit` map. It does not copy
stale indexes or a stale map manifest. `verify` re-reads all external input and candidate
bytes and compares the generated evidence with both scratch and committed artifacts;
it performs no writes. Run it again immediately before considering adoption. If anything
has changed, stop and review a new candidate instead of ignoring a mismatch.

`lint --sources` above is deliberately scoped to the RFC-only audit map: the assembled
map includes books whose sources are not in `RFC_SOURCES`. `assemble` refuses faulty
inputs, so it cannot repair the original map directly. It accepts the validated scratch
candidate, creates a split and indexes, and refuses an existing output directory.
`--no-embed` is a structural assembly check only; its output is not swap-ready.
`orbit design-map hash` writes indexes/metadata, so do not use it on the read-only inputs.

## Proposed operator adoption and recovery

These commands were the audit's proposed, separately approved operation; the dated
adoption record below documents its subsequent execution. Choose `NEXT` as a nonexistent
directory on the live map's filesystem.
Assembly normally embeds using the project's configured model and command; allow its
local compute cost and validate the resulting map before granting the live write.

```sh
orbit design-map assemble --out "$NEXT" "$SCRATCH/candidate"
orbit design-map lint --dir "$NEXT"
```

Confirm `NEXT` has the candidate entry hash in the table, current embeddings and the same
entry membership. Re-run the read-only verifier against the still-unchanged live map.
Pause map readers/writers during adoption: swap uses two directory renames, not a
transaction spanning both names. Only after separate explicit approval:

```sh
orbit design-map swap "$NEXT" "$LIVE_MAP"
```

The current interface accepts exactly two positional directories, with no force flag.
It refuses a new map that fails lint or whose embeddings are missing/stale or do not match
the configured model and command. It renames the old live directory to a timestamped
previous directory and prints that path. Record it as `PREVIOUS`; retain it and all scratch
evidence. If the second rename fails, swap attempts to restore the previous directory.
Check serving after adoption before resuming normal use. This task makes no retrieval
quality claim.

**The old map cannot be swapped back through the current validator:** its 32 original
faults remain. Do not try `swap "$PREVIOUS" "$LIVE_MAP"` or change validation to allow it.
If the operator explicitly chooses to restore that exact prior state, pause all readers
and writers and use an approved offline directory restore. This restores the original
validation failure as well as the original bytes. Choose `RETAINED_CANDIDATE` as a
nonexistent sibling directory, confirm `PREVIOUS` is the recorded backup, then:

```sh
test -d "$PREVIOUS" && test -d "$LIVE_MAP" && test ! -e "$RETAINED_CANDIDATE" || exit 1
mv "$LIVE_MAP" "$RETAINED_CANDIDATE" || exit 1
if ! mv "$PREVIOUS" "$LIVE_MAP"; then
  mv "$RETAINED_CANDIDATE" "$LIVE_MAP"
  exit 1
fi
```

This is an operator-approved offline recovery procedure, not an automatic fallback after
a guard refusal. Retain both directories, verify the restored original entry hash with a
read-only `mapHash(readMap(...).files)` check, then decide whether to resume readers with
the known original fault. No directory is deleted by this procedure. Fixture tests use
temporary maps and test refusal before rename; they never run a live swap.

## Operator adoption on 2026-10-26

The operator explicitly requested deployment after a LOAD test task encountered the
same live-map validation failures. The earlier repair task had closed against a
documentation criterion: a reviewed candidate and adoption procedure, with live writes
requiring separate approval. Its closure did not mean the served map had been repaired.

The approved operation reverified the complete frozen inputs and reviewed candidate,
assembled a fresh map with embeddings, and checked its 17,072 entries, zero faults and
the exact candidate hash `92c315dd16f53fb485dfdeae19ff1377e6ab9a3f5cee6d0a7f68bd85b55cba12`.
The read-only verifier passed again immediately before adoption. Map readers were
paused during `swap` and resumed afterwards. The previous live map was retained with
the swap suffix `-prev-20261026T005303`; it still has the original 32 faults. Use that
retained input, rather than the repaired live directory, to reproduce the frozen
before/after audit. The original book corpus and reviewed scratch candidate were not
changed. All five targeted repair-artifact tests passed.

Both user MCP registrations were also stale: their explicit `--dir` prevented config
discovery, but they omitted `--project-dir` and `--log`. `design-map setup` repaired
both Claude Code and Codex using the existing runtime manifest. All seven setup checks
then passed: environment, embedding model, rerank model, runtime manifest, embeddings
and both clients. No project/profile override was found for this registration. The
connected project map has 6,053 valid entries, current embeddings and unchanged hash
`2d06589ef85e363f8712240e04da90f98d97f46caa5c65766bc81eab4c8b26ff`.
Existing MCP processes retain their old launch arguments and need a client-side restart.

A fresh process launched from an unadopted directory using the repaired registration
passed six retrieval calls: project, design and combined search, one project get,
the repaired `RFC6749-11.2.1-PARAMETER_REGISTRATION_TEMPLATE` get, and concurrency
directives. All six wrote query-log records; no fallback or runtime warning occurred.
The first combined search took 68.539 seconds, above Codex's documented 60-second
default tool timeout, so its registration now has a bounded `tool_timeout_sec = 120`.
Warm searches took 0.794 and 0.463 seconds; project get still took 46.211 seconds.
`design-map setup` remained idempotent with the timeout setting. Found work
`BF-MVOJTWXUUT3B` tracks the underlying retrieval cost; the timeout is an operational
mitigation, not a performance improvement. The default is documented in
[Codex MCP configuration](https://learn.chatgpt.com/docs/extend/mcp#other-configuration-options).

This operation connects the existing project history; it does not refresh that history.
The current refresh implementation supports Claude only. Its weekly reading was 92%,
above the refresh gate of 80%; Codex was also at 90%. No provider turn was launched and
no quota gate was raised. Found work `T-MVOJH3U2TSXU` specifies Codex refresh support with
provider-specific quota and bounded execution, without fabricating dollar costs.

## Verification

```sh
test -f docs/research/design-map-rfc-procedure-repair.md && node --test tests/design-map-rfc-procedure-repair.test.mjs
```

The operator-doc test pairs the command claims here with the current assemble/lint/swap
implementation. Final-head `ci-ok` supplies whole-suite evidence; it remains pending until
the pull request records the final run ID, head SHA and result.
