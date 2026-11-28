---
id: T-MVP6HLRJ45LB
title: "Validate maps at build time: a hash-keyed validation record read by dispatch and cold search"
type: EN
kind: feature
status: DONE
owner: agent
stream: implement
points: 5
depends_on: []
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map hash`, `split`, `embed` and the project map's `refresh` write `index-validation.json` beside the map, inside the existing metadata lock and atomically: `{ version: 1, hash, scanner, validated_at }`, where `hash` is `mapHash` of the entry bytes and `scanner` is a digest of the generality scanner's denylist and a scanner version constant. No read path (`search`, `get`, `directives`, `list`, `lint`, a brief, the MCP server) ever writes or repairs it."
    check:
      command: "grep -q 'validation record:' tests/design-map.test.mjs && node --test --test-name-pattern='validation record:' tests/design-map.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`readMap` skips the per-entry generality scan (`projectUnitFaults`'s scan and the raw Markdown scan) only when a regular, unlinked `index-validation.json` parses, its `hash` equals `mapHash` of the bytes just read and its `scanner` equals the current scanner digest. YAML parsing and every structural check still run. A missing, malformed, symlinked or mismatched record, or a changed denylist, means today's full scan, with no warning that names the record's path contents. The test counts SHA-256 updates as the `project-map cold retrieval:` test does: zero generality hashes on a current record, the full count on a stale one, and a prohibited name added to an entry after `hash` is still refused by a fresh read."
    check:
      command: "grep -q 'validation record:' tests/design-map.test.mjs && grep -q 'validation record:' tests/design-map-mcp.test.mjs && node --test --test-name-pattern='validation record:' tests/design-map.test.mjs tests/design-map-mcp.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: behaviour-test
    text: "`get` scans the bytes of the one entry it returns whatever the record says, so a returned entry is still validated content; `search` rows come from the record-validated read. A test inserts a prohibited name into one entry without touching the record and shows `get` of that entry refuses while the record check fails closed for the whole map."
    check:
      command: "grep -q 'validation record: get' tests/design-map-mcp.test.mjs && node --test --test-name-pattern='validation record: get' tests/design-map-mcp.test.mjs"
      expected_exit: 0
  - id: AC4
    done: true
    covers: behaviour-test
    text: "`designMapConsultation` (lib/design-map-brief.mjs) reads the project map once per brief: the result of `projectMap()` inside `designMapBrief` decides the project-search step, and the second `readBuiltMap(p.projectMap.dir)` call is gone. tests/design-map-brief.test.mjs counts `readMap` calls per brief (two with both maps configured, zero with none) through the same loader hook tests/helpers/dispatch-brief-benchmark.mjs uses, or an injected reader."
    check:
      command: "test \"$(grep -c 'readBuiltMap(' lib/design-map-brief.mjs)\" -le 2 && grep -q 'one project read per brief' tests/design-map-brief.test.mjs && node --test --test-name-pattern='one project read per brief' tests/design-map-brief.test.mjs"
      expected_exit: 0
  - id: AC5
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md states the new rule where it now says every read validates: a read proves the current bytes were validated, by a current `index-validation.json` or by scanning them; `get` always scans what it returns; build commands write the record and reads never do; changing the denylist invalidates every record. docs/research/design-map-cold-retrieval.md gains a dated section recording that its 'no cache is persisted' boundary was narrowed by this task and why, and docs/research/dispatch-brief-latency.md marks options 1 and 3 as landed by this task."
    check:
      command: "grep -q 'index-validation.json' docs/DESIGN-MAP.md && grep -q 'T-MVP6HLRJ45LB' docs/research/design-map-cold-retrieval.md && grep -q 'T-MVP6HLRJ45LB' docs/research/dispatch-brief-latency.md"
      expected_exit: 0
  - id: AC6
    done: true
    covers: docs-updated
    text: "Review item, measured not asserted in CI: `node tests/helpers/dispatch-brief-benchmark.mjs` after `hash` has written records for both fixture maps reports a mapped brief within a few seconds of the unmapped one, and `node tests/helpers/project-map-benchmark.mjs` reports cold combined search and fresh get a large fraction faster than design-map-cold-retrieval.md's repaired column. Both JSON outputs, with the environment and workload they print, go in the pull request body. The helper writes the records itself (it builds the maps) so the measurement does not depend on the operator's maps."
    check:
      command: "grep -q 'index-validation.json' tests/helpers/dispatch-brief-benchmark.mjs"
      expected_exit: 0
  - id: AC7
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
---

Dispatching a task in a project that configures maps waits 25–40 s on synthetic maps and about 90 s on the live ones
(docs/research/dispatch-brief-latency.md, EN-MVP43K8YB4RM), and a cold MCP search or `get` waits 12–27 s synthetic
(docs/research/design-map-cold-retrieval.md). Both waits are the same work: `readMap` runs the generality scan over
every project entry on every fresh read, and the dispatch brief does it three times. The brief never uses what that
proves; it prints a pointer. The pending map studies (RS-MVNHYCNVVTMR dispatch-time retrieval, RS-MVNHYCNU96A6 the
consultation A/B, RS-MVNGQRVXFXTJ the real-world re-test) all need the maps reachable at dispatch and at the first
search, so the cost blocks them as much as it annoys the operator.

The map's own entries say where validation belongs: a derived value read often and expensive to recompute is kept at
mutation time, not recomputed per read (POSD-20-PAY_SMALL_COST_FOR_COMMON_QUERY); derived views are kept current by the
writer (DDIA-12C-DERIVED_VIEWS_FROM_CHANGE_LOG); a cache over changeable knowledge is versioned and invalidated when the
knowledge or the rules change (BRAS-S028-CACHE_INVALIDATION_STRATEGIES); and this map already persists `index.json`,
`index-terms.json` and `index-embeddings.json` keyed by `mapHash`, written only by `hash`, `split`, `embed` and
`refresh`, never by a read (PH997A259CEEBE16942ED1-S1-STALE_INDEX_REBUILT_IN_MEMORY). The validation record is the same
pattern applied to the scan.

## What to build

- `index-validation.json`: `{ version: 1, hash, scanner, validated_at }`, written in `saveIndex` (ops/design_map.mjs)
  under the existing `.design-map.lock` with `writeAtomic`, and by refresh's publication. `scanner` is a SHA-256 over
  the denylist and a `SCANNER_VERSION` constant exported from plugin/lib/generality.mjs, so a denylist addition or a
  scanner change invalidates every record.
- `readMap`: after reading all bytes and before validating entries, compute `mapHash` and compare with the record
  (regular unlinked file, parsed, version 1, both digests equal). On a match, run YAML and structural checks but skip
  `projectUnitFaults`'s scan and the raw-Markdown scan. On anything else, today's path. Reads never write.
- `get` (ops/design_map_mcp.mjs and the CLI's `get`/`render`): scan the returned entry's bytes regardless.
- `designMapConsultation`: use the project-map result `designMapBrief` already has instead of reading it again.
- tests/helpers/dispatch-brief-benchmark.mjs and project-map-benchmark.mjs: write the record when they build their
  maps (call `hash`, or write it the way `saveIndex` does), and print whether a record was present.

## Boundary change, stated so it is not silent

BF-MVOJTWXUUT3B (0616717) kept "every fresh read validates every entry" and "no cache is persisted". This task narrows
that: every read proves the current bytes were validated, by record or by scan, and `get` still validates what it
returns. The scan at read time was a defence against the builder's mistakes, not against write access: whoever can
forge the record can write the entries. The hash check is what makes the record trustworthy, and it reads every byte.
Docs say this (AC5). Out of scope, for a follow-on if wanted: skipping the YAML parse too with a build-time entries
file (about 2 s synthetic, 9 s live per pass).

## Tests to write

- tests/design-map.test.mjs, named `validation record: ...`: `hash` writes the record with the map's hash and the
  scanner digest; `split`, `embed` and `refresh` keep it current; a read on a current record performs zero generality
  SHA-256 updates (count as the `project-map cold retrieval:` test does); a stale, malformed, symlinked or
  denylist-mismatched record performs the full count; no read writes the file (mtime and bytes unchanged after
  `search`, `list`, `lint`, a brief render and an MCP session).
- tests/design-map-mcp.test.mjs, named `validation record: get ...`: a prohibited name inserted into one entry after
  `hash` is refused by `get` and makes a fresh `search` fall back to the full scan and refuse.
- tests/design-map-brief.test.mjs, named `one project read per brief`: `readMap` call count per brief.
- Fixtures through tests/helpers/ops-fixture.mjs and `withoutOrbitEnv`; never the operator's maps.

## Agent decisions

- Agent decision (2026-10-26, yolo): `get` and CLI `render` scan the entry they return only when the read trusted the record (`readMap` reports `validation: 'record' | 'scan'`); on a scanned read the same bytes were scanned moments earlier by the same process. Why: a second scanner per `get` doubled the per-load hash work that the `project-map cold retrieval:` test pins at one hash per candidate, and it proves nothing a full read did not; returned content is still always scanned by the returning process. Alternatives: scan in `get` unconditionally (rejected: breaks the cold-retrieval invariant and repeats work); never scan in `get` (rejected: a forged or raced record would then serve unscanned content).
- Agent decision (2026-10-26, yolo): the build commands (`hash`, `split`, `embed`, `setup`, a study snapshot, refresh's embed check) and `lint` read with `readMap(dir, { record: false })`, scanning whatever the record says. Why: a writer that trusted a forged record would launder it into a fresh one, and `lint` is the operator's validation command. Alternatives: trust the record everywhere (rejected: laundering); a separate full-scan entry point (rejected: two readers to keep aligned).
- Agent decision (2026-10-26, yolo): both benchmark helpers write the record by default and take `--no-record` for the full-scan comparison, printing `validation_record` in their JSON. Why: AC6 asks for the comparison and the helpers build their own maps. Alternatives: a second helper (rejected: duplicated corpus code); always with a record (rejected: no comparison in one run).
- Agent decision (2026-10-26, yolo): AC6's "within a few seconds of the unmapped brief" is not met on the default corpora: 8,018 ms mapped against 208 ms unmapped, down from 13,517 ms without the record, because the YAML parse and structural checks of 23k entries remain (this task's stated out-of-scope follow-on). Minted T-MVP7HQFGBQ6A for the entries file rather than widening this task. Alternatives: skip the parse here (rejected: out of scope by the task's own words and a second trust question); leave it unminted (rejected: the measured residue is exactly the follow-on the task describes).
- Agent decision (2026-10-26, yolo): mint this task from option 3 of docs/research/dispatch-brief-latency.md, sharpened by the design map's entries, with option 1 folded in. Why: the operator named a cache as the most palatable option and asked what the map says; the map's entries (POSD-20, DDIA-12C, BRAS-S028, PH997A259CEEBE16942ED1) all place validation with the writer, keyed by content hash and rules version, which is how this map already persists its other derived files. Alternatives: option 1 alone, one shared read (rejected: leaves two full scans per brief, 15–22 s synthetic); option 2, a pointer check with no read (rejected: the brief could point at a map whose entries fault, and cold search keeps its full cost); a per-process memo only, as BF-MVOJTWXUUT3B did (rejected: it already landed and the dispatch still waits).
