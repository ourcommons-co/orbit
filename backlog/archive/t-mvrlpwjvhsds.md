---
id: T-MVRLPWJVHSDS
title: Embed sends a whole map in one subprocess call and times out on large maps
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-10-28
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "A named test in tests/design-map.test.mjs calls `embedTexts` over five texts with a batch size of two through a stub command that logs each call's input count and encodes each text's position in its vector, and asserts three calls of 2, 2 and 1 texts with vectors in input order; it also pins the default `EMBED_BATCH` between 256 and 4,096. It fails on the parent commit, which makes one call of five, and passes with the fix."
    check:
      command: node --test tests/design-map.test.mjs
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: The final PR head passes ci-ok with run ID, head SHA and result recorded in the PR body.
    check:
      command: npm test
      expected_exit: 0
---

Found on 2026-10-28 while cloning the product repository's history map onto the first machine (NF-MVPWU8SQ5NVB's
follow-up): `orbit design-map embed --dir <map>` over 16,253 entries failed with `design-map: embedding command
failed: spawnSync /bin/sh ETIMEDOUT`. The second machine had embedded the same map in 9:45.

## Cause and fix

Red before the fix: the AC1 test saw one call of five texts. `embedTexts` (ops/design_map_embeddings.mjs) sent
every text to the embedding command in one `spawnSync` call with a fixed 600,000 ms timeout, so whether `embed`
finished depended on the map's size and the machine's speed: project-history entries carry their decision and
incident details, so 16,253 of them took longer than the 17,072-entry design map. `setup --install` and the
post-merge hook reach the same call, so the hook would fail on every pull on the slower machine.

Fix: `embedTexts` sends at most `EMBED_BATCH` (2,048) texts per call, each call keeping the ten-minute limit, and
concatenates the vectors in order; an optional `batchSize` overrides it for tests. 2,048 is a multiple of the
bundled adapter's chunks of 64 rows and its encode batch of 32 (ops/design_map_embed.py), so batching does not change
which texts are encoded together. Green
after it, with the affected files plus setup and assemble at 352 of 352. Callers: `buildEmbeddings` (embed, setup,
assemble), refresh's incremental embed and the one-text query embed all go through `embedTexts`; the resident query
embedder is separate and unaffected.
