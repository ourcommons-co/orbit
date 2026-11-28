---
id: T-MVP7HQFGBQ6A
title: Skip the YAML parse on record-validated reads with a build-time entries file
type: EN
kind: feature
status: DONE
owner: agent
stream: implement
points: 3
depends_on: [T-MVP6HLRJ45LB]
blocked_reason: null
created: 2026-10-26
origin: { by: operator }
unblock: { kind: build, effort: hard }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "When `readMap` trusts a current `index-validation.json` (its `hash` equals the map hash of the bytes just read and its `scanner` is current), it takes the parsed entries from `index.json` instead of parsing each entry's YAML, provided `index.json` is a regular unlinked file whose entry fingerprint (`index-terms.json`'s `entries_hash` rule, or a digest the record carries) matches. Every byte is still read and hashed; a missing, linked, malformed or mismatched `index.json` means today's YAML parse and structural checks. A test counts YAML `parse` calls through the same kind of load hook tests/helpers/count-readmap-hook.mjs uses: zero on a current record with a matching index, the full count otherwise, and a stale index beside a current record still parses."
    check:
      command: "grep -q 'entries file:' tests/design-map.test.mjs && node --test --test-name-pattern='entries file:' tests/design-map.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`get`, CLI `render`, `search` rows and `directives` behave as docs/DESIGN-MAP.md's Validation record section says over an index-served read: `get` scans the one entry it returns; a prohibited name written into an entry after `hash` is still refused by a fresh read (the hash no longer matches)."
    check:
      command: "grep -q 'entries file:' tests/design-map-mcp.test.mjs && node --test --test-name-pattern='entries file:' tests/design-map-mcp.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's Validation record section says which checks an index-served read performs and which it takes from `index.json`, and docs/research/dispatch-brief-latency.md records the mapped-brief time after this task beside T-MVP6HLRJ45LB's 8,018 ms (default corpus), from `node tests/helpers/dispatch-brief-benchmark.mjs`."
    check:
      command: "grep -q 'T-MVP7HQFGBQ6A' docs/DESIGN-MAP.md && grep -q 'T-MVP7HQFGBQ6A' docs/research/dispatch-brief-latency.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found while landing T-MVP6HLRJ45LB (the hash-keyed validation record). With the record in place a mapped dispatch brief
on the default synthetic corpora (6,053 project and 17,072 design entries) takes 8,018 ms against 208 ms unmapped:
the design pass 4,296 ms and the project pass 3,501 ms, both now YAML parsing and structural checks of every entry,
since the generality scan is skipped. A fresh MCP `get` on the design map costs the same 5,009 ms. T-MVP6HLRJ45LB
named this follow-on as out of its scope.

## What to build

The record already proves the bytes were read in full by a build command. `index.json` is written by the same
commands, in the same lock, from the same read, so a read that trusts the record can take the parsed entries from
`index.json` when that file is regular, unlinked and fingerprinted to the same read (`buildTermIndex` already keys
`index-terms.json` by `entries_hash`; carry that digest, or the index file's own hash, in `index-validation.json`
version 2 so the record names both the bytes and the parsed entries). The structural checks that `readMap` runs on
parsed entries were run by the build command on those same entries; a mismatch anywhere falls back to today's path.
Reads still open and hash every entry byte, still refuse symlinks and special files, and never write. `lint` and the
build commands keep parsing (`readMap(dir, { record: false })`).

## Tests that prove it

- tests/design-map.test.mjs, `entries file: ...`: YAML `parse` call counts per read through a load hook; stale, linked
  or malformed `index.json` beside a current record falls back; a changed entry after `hash` is parsed and, if
  prohibited, refused.
- tests/design-map-mcp.test.mjs, `entries file: get ...`: `get` over an index-served read returns the current bytes
  and scans them.
- Fixtures through tests/helpers/ops-fixture.mjs and `withoutOrbitEnv`; never the operator's maps.
- Measure, not assert: `node tests/helpers/dispatch-brief-benchmark.mjs` and `node tests/helpers/project-map-benchmark.mjs`
  outputs in the pull request body.

## Agent decisions

- Agent decision (2026-10-29, yolo): the version 2 record carries `entries_hash`, `index-terms.json`'s fingerprint rule (SHA-256 of the entries' JSON), and a read serves `index.json` only when its parsed array has one entry per Markdown file and that fingerprint. Why: both writers (`saveIndex` and merge's publish) pass the entries they wrote, whatever their JSON formatting, and the rule already keys the term index. Alternatives: a digest of index.json's bytes (rejected: ties the record to each writer's serialization, and the two writers format differently); trusting any index.json beside a current record (rejected: an index left from another build would be served in place of the current entries).
- Agent decision (2026-10-29, yolo): a version 1 record (T-MVP6HLRJ45LB) still stands in for the scan alone; only version 2 serves entries. Why: the live maps carry version 1 records until their next `hash` or `refresh` publication, and dropping them would put every dispatch back on the full scan in the meantime (PHFEDD1E5A9180F0E6EE4E, keep reading the older index version). Alternatives: refuse version 1 (rejected: a slower read until a rebuild nobody is prompted to run); serve entries on a version 1 record (rejected: it names no entries, so nothing ties index.json to the bytes).
- Agent decision (2026-10-29, yolo): tests/helpers/count-readmap-hook.mjs also counts YAML `parse` calls per readMap pass, and the `entries file:` tests and the dispatch benchmark read them from its output. Why: one load hook already rewrites ops/design_map.mjs for the pass count, so the parse count comes from the same injection point (JCIP-12A, count through the hook). Alternatives: a second hook rewriting the same module (rejected: two rewrites of one file to keep aligned); stubbing the yaml module in process (rejected: stubs the module under test).
- Agent decision (2026-10-29, yolo): both benchmark helpers build each map's indexes with `writeIndexes` (what `hash` writes, from a full read) and take `--no-entries-file` for the record-only path. Why: index.json then matches the record by construction, so a run cannot silently measure the fallback; the hook's per-pass parse count shows which path ran. Alternatives: write index.json from the corpus generator's entries (rejected: any difference from readMap's entries would fall back unnoticed); keep the old placeholder index.json (rejected: it names no entries, so every read would parse).
