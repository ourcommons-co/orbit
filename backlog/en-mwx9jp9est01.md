---
id: EN-MWX9JP9EST01
title: Stop the design-map server's embed and rerank children after an idle period and restart them on the next search
type: EN
status: WONTFIX
owner: agent
stream: implement
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-26
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: behaviour-test
    text: "tests/design-map-mcp.test.mjs has the test 'idle resident children stop and the next search restarts them': over a stub embedding command and a stub rerank command and an idle period injected in milliseconds, one hybrid reranked search starts both children, both have exited once the idle period passes with no search, the next search starts them again and returns the same ranked rows, and a search that arrives while the timer fires is answered, not failed. It fails on the code before the change, where the children outlive the idle period."
    check:
      command: "grep -q 'idle resident children stop and the next search restarts them' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: behaviour-test
    text: "tests/design-map-mcp.test.mjs has the test 'an idle stop is not a crash: the restart cap counts failures only': a child stopped for idleness three times in a row still restarts on the next search, while a child that dies twice within one request still fails that request with 'embedding child restart exhausted' and the searcher falls back as it does today."
    check:
      command: "grep -q 'an idle stop is not a crash: the restart cap counts failures only' tests/design-map-mcp.test.mjs && node --test tests/design-map-mcp.test.mjs"
      expected_exit: 0
      timeout_s: 300
  - id: AC3
    covers: behaviour-test
    text: "Review item, measured on macOS and recorded in the pull request: `node docs/research/harness-memory/design-map-server.mjs --hold 5,900` on the real maps lists no embed.py or rerank.py process in its sample 900 s after the last search (before this change: four, 1,542 MB by footprint(1), on 2026-11-26), and its `stdin closed` row still reports no process left alive. The pull request also records the seconds the first search after an idle stop took (before: 18.3 s to start both pairs cold, against 1.7 to 2.3 s warm)."
    check:
      command: "grep -q 'idle' ops/design_map_resident.mjs && test -f docs/research/harness-memory/design-map-server.mjs"
      expected_exit: 0
  - id: AC4
    covers: docs-updated
    text: "docs/DESIGN-MAP.md's account of the resident MCP session says the embed and rerank children stop after an idle period (in those words), names the period and how to change it, says what the next search then costs, and no longer says a child is restarted at most once for the life of the session."
    check:
      command: "grep -q 'idle period' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: The whole suite passes.
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: path, ref: ops/design_map_resident.mjs }
    - { kind: path, ref: ops/design_map.mjs }
    - { kind: path, ref: ops/design_map_mcp.mjs }
    - { kind: doc, ref: docs/research/harness-memory.md }
  outputs:
    - { kind: path, ref: ops/design_map_resident.mjs, ac: [AC1, AC2, AC3] }
    - { kind: path, ref: tests/design-map-mcp.test.mjs, ac: [AC1, AC2] }
    - { kind: doc, ref: docs/DESIGN-MAP.md, ac: [AC4] }
  effects:
    writes: ["ops/design_map_resident.mjs", "ops/design_map.mjs", "ops/design_map_mcp.mjs", "ops/design_map_rerank.mjs", "tests/design-map-mcp.test.mjs", "docs/DESIGN-MAP.md", "changelog.d/*.md"]
    changes: []
  capabilities:
    required: [node-tests, macos-only]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

Minted by BF-MWX7469EX092 (docs/research/harness-memory.md, finding F1). A design-map MCP server that has searched
once keeps its embedding and reranking Python children for the life of the Claude or Codex session that started it.
Measured on 2026-11-26 on a 16 GB laptop (8 cores, load average about 4), with this repository's two maps: four
children (two `design_map_embed.py`, two `design_map_rerank.py`) held 1,542 MB by footprint(1) 15 minutes after the
last search, 97 to 99% of it compressed, and exited 0.8 s after the server's stdin closed. A session lives for hours
or days, so the cost is paid by every session that has ever searched.

## Root cause

- `ops/design_map_resident.mjs:18` `stop()` runs only from a request timeout (line 85), `close()` (line 93), the
  process's exit (line 34) or a child failure (line 60). No timer watches for idleness.
- `ops/design_map_mcp.mjs:209` `handle.close` closes the searchers, and its only caller is the `finally` at
  `ops/design_map_mcp.mjs:246`, after the server's stdin ends.
- `ops/design_map_resident.mjs:43` `if(starts>=2)throw new Error('embedding child restart exhausted')` counts every
  start for the life of the worker. An idle stop followed by a restart would spend that allowance, so the cap must
  come to count failed starts, not starts.

## What to build

An idle timer in the resident worker: after a period with no request (default five minutes; a constructor option the
tests set in milliseconds, and one documented way for an operator to change it), stop the child the way `stop()`
does and start it again on the next request. The restart cap keeps its meaning for crashes: two failed starts within
one request still fail that request. The timer must not keep the server's event loop alive (`unref`), must not fire
during a request, and a request that arrives as it fires is served by a fresh child.

The cost side, to report in the pull request: the first search after an idle stop pays the model loads again. Measured
cold on the same day, one embedder and one reranker took 10.4 s for the design map and 7.8 s for the project map, so
a `source: all` search took 18.3 s instead of 1.7 to 2.3 s. EN-MWX9MLTC7AZK halves that by sharing one pair.

## Out of scope

- Sharing workers across sessions. EN-MV847S0OFNGI rejected "a background embedding daemon shared across sessions"
  as "a service to supervise, and a socket other users of the machine could reach"; this task keeps one private
  child tree for each server.
- What the server's node process holds (EN-MWX9MLYYB9C8).

## Tests that prove it

tests/design-map-mcp.test.mjs already drives the real server over stub provider commands ('MCP hybrid search cleanup
waits for controlled delayed child reaping (BF-MV8969RUQ0T0)' shows the fixture). Add the two named tests there. A
failure mode belongs with them: a stub child that ignores the stop signal is still killed by its process group and
the next search is answered.

The project map records a trap in this code (PH0D8E4EEB1879EE0C8DB2-S1-LATE_EXIT_AFTER_TIMEOUT_NO_RESTART, from
BF-MV87RQJCY3XP): stopping a child clears it, so an exit event that arrives afterwards is discarded. An idle stop
adds a third way to stop one. Test the idle, timeout and death paths separately with controlled exit timing, and
assert the exact start counts: the late exit of an idle-stopped child must neither count as a crash nor fail the
request that follows.
