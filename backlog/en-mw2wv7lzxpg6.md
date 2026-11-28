---
id: EN-MW2WV7LZXPG6
title: Give seedlings the design map as a host-side MCP server, for Claude and Codex, so search, reranking and the query log run outside the shell sandbox
type: EN
status: DONE
owner: operator
stream: needs_operator
kind: feature
points: 3
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: behaviour-test
    text: "When the project has a design map, a seedling's Claude --mcp-config and its Codex configuration both carry the design-map MCP server (orbit design-map mcp: search, get and directives, which change nothing), pre-approved like the project's brainstorm servers, and the Codex inventory check accepts it; a project with no design map gets neither. A test pins both argument lists and the inventory verdict."
    check:
      command: "node --test tests/ops-brainstorm.test.mjs"
      expected_exit: 0
  - id: AC2
    done: true
    covers: behaviour-test
    text: "The seedling brief tells the agent to consult the design map through the server's tools first and to use the CLI only when the server is absent, for both agents; a test pins the wording for a project with and without a map."
    check:
      command: "node --test tests/brainstorm-brief.test.mjs"
      expected_exit: 0
  - id: AC3
    done: true
    covers: docs-updated
    text: "docs/OPS-MENU.md's BRAINSTORM section lists the design-map server among the seedling's servers and says it runs outside the shell sandbox, and docs/DESIGN-MAP.md says a seedling consults through it."
    check:
      command: "grep -q 'design-map' docs/OPS-MENU.md && grep -qi 'seedling' docs/DESIGN-MAP.md"
      expected_exit: 0
  - id: AC4
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 5.013948, session: 01fee42a-c33d-488f-93d7-4c0af3667e12, usage: { input: 72, cache_creation: 266383, cache_read: 6817682, output: 75953 }, context_pct: 28.1 }
route: { class: ops, detail: "access: this task's own text requires the operator's personal review before merge (a new host-side process in every seedling; docs/research/seedling-sandbox.md says it is not merged on a green check alone), and the drain's general merge grant does not waive that. Its pull request is open and waits for that review; the merge is the operator's." }
---

A seedling consults the design map with `orbit design-map search` in its sandboxed shell, which is where the two most
common refusals in the record come from: of 18 Claude seedlings with tool calls, 12 ran a search, all 12 lost the
query log (`EPERM` on `<main checkout>/.orbit/design-map-queries.jsonl`) and 11 printed
`jev reranker: network-error`. BF-MVXIJKLGUCDF fixed the reranker's transport; the log still cannot be written from
inside, and the next feature the search grows will meet the same walls.

The design map already has an MCP server (`ops/design_map_mcp.mjs`: `search`, `get`, `directives`; it writes only
its query log). A seedling's MCP servers are started by the agent on the host, outside the shell sandbox, as the
project's brainstorm servers, context7 and the review server are: there the reranker has the network and the key,
and the log is written where every other session writes it. No wall changes: the shell keeps its sandbox, the
server refuses writes itself, and `--strict-mcp-config` and Codex's inventory check still name every server.

This adds a host-side process to the seedling, so the operator reviews this task's pull request personally.

Found by BF-MVXIJKLGUCDF's review of the seedling sandbox (docs/research/seedling-sandbox.md, which ranks this task among its follow-ups).

Agent decision (2026-11-05, yolo): start the server as `node <ops>/design_map.mjs mcp --dir <map>`, not the word `orbit`. Why: it is what `orbit design-map mcp` runs, it is the form docs/DESIGN-MAP.md already gave for this list and the form the socrates server uses, it needs nothing on PATH, and it follows the Orbit copy that launched the seedling. Alternatives: `orbit design-map mcp` (rejected: depends on PATH and could start a different copy from the one that wrote the launch); `--project-dir` and `--log` on the command line as well (rejected: the server already reads both from the session's project, as setup's registration relies on, and a live run proved it from a linked worktree).

Agent decision (2026-11-05, yolo): the launch sets `ORBIT_DESIGN_MAP_RUNTIME` for both agents and names `OPENROUTER_API_KEY` in Codex's `env_vars`, with a 180 s Codex tool timeout. Why: run live, the server with bare arguments fell back to BM25 alone (`no confined runtime manifest`), so the task's reranker would have been lost silently, and Codex 0.166.0 hands a stdio server only a short list of variables, observed on a real launch. A cold ranked search took 27 s and the Jev leg's retries can pass Codex's default 60 s. Alternatives: give the server a default manifest in `readRuntimePolicy` (rejected: it changes every confined caller, which is more than this task needs); name the key for neither (rejected: Codex seedlings would report `missing-credentials` on every search).

Agent decision (2026-11-05, yolo): a project has a design map when `index.json` is a regular file in `designMap.dir`. Why: reading the live map takes about 5 s and the brief already reads it once, and a map that later fails reports through the server's own tool errors. Alternatives: the brief's full read for the server too (rejected: another 5 s or more on every launch); the configured directory alone (rejected: `designMap.dir` has a default, so every adopted project would pass, built or not).

Agent decision (2026-11-05, yolo): a project's own `design-map` under `brainstorm.mcpServers` stands in place of the launch's. Why: it is the opt-in docs/DESIGN-MAP.md documented first, and it is the one way left to change the definition. Alternatives: the launch's entry always wins (rejected: it silently overrides what an operator configured); refuse the launch on a clash (rejected: it would break a working configuration on the next update).

Agent decision (2026-11-05, yolo): leave this pull request open for the operator rather than merging on green, and route the task. Why: this task says the operator reviews it personally and docs/research/seedling-sandbox.md says such a change is not merged on a green check alone, while the drain's grant is general and does not waive that. Alternatives: merge under the drain's grant (rejected: it would remove the review before a new host-side process reaches seedlings); not open the pull request (rejected: the review needs it).

Correction (2026-11-06): #1125 merged without the personal review this task requires. The landing session read the open pull request as an agent that had failed to merge, told the operator so, and merged on the operator's go-ahead without reading this task's review rule, so that go-ahead was given without it. The review is still owed; this task's route stays until it is done.

Agent decision (2026-11-06, yolo): leave the merge in place and ask the operator to review it before the next `orbit update`. Why: nothing reaches a machine's installed copy until that update, so the review can still come first, and the operator can still choose a revert. Alternatives: revert now (rejected: three more CI runs and a re-merge for work the operator may accept, and the choice is theirs once they know); say nothing and treat the go-ahead as the review (rejected: the operator did not know a review was owed).
