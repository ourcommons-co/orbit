---
id: NF-MV8S578P1Q6G
title: Assemble a served design map from several built maps, re-split, embed and swap it in atomically
type: NF
status: DONE
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-10-15
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "`orbit design-map assemble --out <new> <map> [<map> …]` builds a new map folder from several built maps (for example the repaired book entries and the RFC entries): it copies their entries, refuses a code present in two inputs, concatenates each domain's trade-off table with a heading per input, records the inputs and their hashes in map.json, then runs split (the configured seed and held-out percentage), embed (the configured model and command) and lint. It never writes into an input. Tests cover collision refusal, trade-off merging, provenance and a failing lint leaving no output."
    check:
      command: node --test tests/design-map-assemble.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "`orbit design-map swap <new> <live>` replaces the configured live folder by renaming (the old one is kept beside it with a timestamp), only when the new folder lints and its embeddings are current, so the configured path never changes and readers never see a half-written map."
    check:
      command: node --test tests/design-map-assemble.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/DESIGN-MAP.md documents assembling and swapping a served map, and that the original build stays frozen for evaluations that pin its hash."
    check:
      command: "grep -q 'design-map assemble' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: npm test
      expected_exit: 0
---

The live map the operator's agents use (13,059 entries) was assembled on 2026-10-15 by a script outside the repository: the repaired book entries plus 2,077 RFC entries, a fresh split, an embedding run and a rename swap so .orbit/config.json's path stayed fixed. The original build had to stay byte-for-byte because the retrieval and study evaluations pin its hash. Every future intake (more RFCs, the project-history map) needs the same assemble-and-swap, so it belongs in the tooling.

Agent decision (2026-10-15, yolo): assemble into a new folder and swap by rename. Why: readers never see a partial map, and the previous map stays for rollback. Alternatives: merge in place (rejected: a failed embed leaves a broken live map); point the config at a new path each time (rejected: config churn and an MCP re-registration per rebuild).

Agent decision (2026-10-22, yolo): `assemble` takes any number of inputs and names each part by its folder basename, in `map.json`'s `assembled_from` list and as the trade-off heading; the recorded hash is the input's own `map.json` hash (the pinned one), or its entry hash when it was never hashed; `dropped-by-repair.json` lists only codes an input actually held; `--drop-log` repeats and each log applies to every input; `--no-embed` stops after the split, and `swap` refuses a map without current embeddings, checked with the brief pointer's own freshness test. Why: the assemble.py it ports hard-wired two inputs with the labels "Books" and "RFC document history", and the next intake adds a third. Alternatives: fixed labels per input position (rejected: a third input has no label); recording the recomputed entry hash for every input (rejected: the evaluations pin the hash the build's map.json records, and the two agree when the build is current); listing every drop-log code (rejected: a code no input holds was never left out of this map).
