---
id: BF-MUZFXD8FC0IW
title: Bound the age of the cached CI reading program admission uses
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 2
depends_on: []
blocked_reason: null
created: 2026-10-08
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "Program admission (chain/program.mjs `observations`, which reads headroom with `cachedOnly: true`) treats a cached CI reading older than a documented bound (a small multiple of `CI_TTL` in chain/headroom.mjs) as unknown and refreshes it, or ignores it for admission, instead of holding on it indefinitely. A test reproduces the report: a cache file with a busy CI reading two hours old no longer holds admission; it fails on the code before the fix."
    check:
      command: "node --test tests/headroom.test.mjs tests/program.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    text: "The Ops pane's headroom line still reads only the cache (no `gh` call from the pane), and a stale CI reading is shown as stale with its age."
    check:
      command: "node --test tests/headroom.test.mjs tests/ops-load.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
---

Found by program 2026-10-08-1, unit 5 (run 2026-10-08-1-research-0-5): "program admission reads CI headroom
cached-only with no age bound (chain/program.mjs:283, chain/headroom.mjs:181): a reading GitHub had contradicted
since about 02:57 held admission until 03:34". This is the hold the operator saw: start attempt research-0-2 was
refused for `headroom-ci`, and the program then sat under an untimed headroom hold.

`readCi` with `cachedOnly` returns `cache.reading` whatever its age when the cache is past `CI_TTL`.

Agent decision (2026-10-08, yolo): minted by program 2026-10-08-2's planning session after the operator asked that found follow-ups no longer be skipped for the mint cap; program 2026-10-08-1 had reached its three slots and would have held this discovery. Criteria written by that session. Alternatives: leave it held for a brainstorm or /unblock.

Agent decision (2026-10-09, yolo): a cached-only CI reading older than `CI_MAX_AGE` (ten times `CI_TTL`, ten minutes) reads unknown (`headroom-unknown`, never a hold) with its age in `stale_ms`, and the pane shows `CI stale <age>`; admission does not run `gh` itself. Why: `cachedOnly` already promises never to run `gh` (the pane and admission share it), unknown headroom already admits, and the pre-flight (`orbit chain ready`) still reads CI live before each start. Alternatives: have admission refresh the cache with `gh run list` when it is stale.
