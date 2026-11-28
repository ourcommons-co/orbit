---
id: BF-MVXIJKLGUCDF
title: Design-map reranking and plan-limit fetches fail in sandboxed sessions because Node fetch ignores the proxy; review whether seedlings need the sandbox at all
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 5
depends_on: []
blocked_reason: null
created: 2026-11-01
origin: { by: operator, via: seedling, note: "~/orbit-dev-ideas/2026-11-01-is-there-a-way-to-ensure-that-an-agent-s-plan-wh.md", session: 749b4773-24dd-41d3-ac34-952a927ab69e }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "In a session whose only egress is the HTTP proxy named in HTTPS_PROXY (a seedling's Claude sandbox), the design map's Jev reranking leg reaches its endpoint through that proxy instead of failing with network-error. A test starts a local fake proxy, sets HTTPS_PROXY to it with direct resolution of the endpoint host unavailable, runs the reranker's real transport (not an injected one) against a fake Decisions endpoint behind the proxy, and asserts the request went through the proxy and scored; it fails on the code before the fix. NO_PROXY is honoured. No key or proxy credential appears in any reason or log line."
    check:
      command: node --test tests/design-map-jev-proxy.test.mjs
      expected_exit: 0
  - id: AC2
    done: true
    covers: regression-test
    text: "Every other Orbit caller of Node's fetch gets the same treatment, at least ops/plan-limits.mjs, with a test of each through the fake proxy. Siblings found by grepping ops, chain, plugin and bin for fetch( are listed in the task body; those outside this fix's scope are minted as found work."
    check:
      command: node --test tests/design-map-jev-proxy.test.mjs tests/plan-limits.test.mjs
      expected_exit: 0
  - id: AC3
    done: true
    text: "Review item: docs/research/seedling-sandbox.md has a 'Purpose' section stating the two goals in the operator decision below, and a 'Friction inventory' section listing every tool or feature a seedling was refused, mined from past seedling session transcripts and logs (count, example, the rule that refused it), each classed as serving goal 1, serving goal 2, protecting credentials, or collateral. It includes at least what this session hit: the reranker's network-error (this bug), the design-map query log's EPERM on <main checkout>/.orbit/design-map-queries.jsonl, and clipboard tools refused inside the sandbox. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Purpose$' docs/research/seedling-sandbox.md && grep -q '^## Friction inventory$' docs/research/seedling-sandbox.md"
      expected_exit: 0
  - id: AC4
    done: true
    text: "Review item: docs/research/seedling-sandbox.md has an 'Options and recommendation' section comparing, for Claude and Codex: (a) keep the OS sandbox and fix each collateral refusal (proxy-aware fetch, writable query log, and so on); (b) replace the OS sandbox with guards aimed at the two goals (the Markdown-only edit guard, refusal of git writes, worktree creation, dispatch and non-Markdown writes from the shell, the backlog-worktree landing path unchanged); (c) a hybrid. For each: how well it meets goal 1 (fast exploration and backlog-only landing with no code tests) and goal 2 (the agent cannot start the work), what it costs in friction, how it holds the credential protection recorded in EN-MV3G8Q5KY5XI (open web plus readable secrets), what the shell can still do around it, and relative effort. It ranks them and names the follow-up tasks, minted in the same pull request with ids listed. Because it is a security change, it says the operator reviews any follow-up that removes or weakens a wall personally. Substance is reviewed in the pull request, not proven by this structural check."
    check:
      command: "grep -q '^## Options and recommendation$' docs/research/seedling-sandbox.md && test -f ops/brainstorm.mjs && grep -q 'failIfUnavailable: true' ops/brainstorm.mjs && node ops/backlog_cli.mjs lint"
      expected_exit: 0
  - id: AC5
    covers: suite-green
    text: "The whole suite passes, tests/scan.test.mjs included."
    check:
      command: npm test
      expected_exit: 0
actuals: { model: claude-fable-5-1, harness: claude, cost_usd: 14.512165, session: 24e1d888-795d-49aa-b107-6b24c0a9de7a, usage: { input: 130, cache_creation: 287648, cache_read: 12453218, output: 112892 }, context_pct: 29 }
---

Every design-map search in a seedling prints `jev reranker: network-error; using the cross-encoder order`, so the
reranked ordering the design map was built around is never used when ideas are being shaped. Found in the brainstorm
of 2026-11-01 and verified there:

- The seedling's Claude sandbox allows egress only through a local HTTP proxy named in `HTTPS_PROXY` (and
  `ALL_PROXY`); `curl https://openrouter.ai/api/v1/models` through it answered 200.
- Node 26.10's built-in `fetch` ignores proxy variables by default:
  `node -e "fetch('https://openrouter.ai/api/v1/models')..."` failed with `fetch failed` / `ENOTFOUND`; the same call
  with `NODE_USE_ENV_PROXY=1` returned 200.
- `NODE_USE_ENV_PROXY=1 orbit design-map search --map all --hybrid --rerank "plan continuity"` ran with no reranker
  error and a different, more relevant order (top hit BAAS-S007-CONTEXT_SWITCHING_PRESERVE_RESTORE_MERGE, absent from
  the first results without reranking).
- ops/design_map_jev.mjs posts to `JEV_ENDPOINT` (`https://openrouter.ai/api/alpha/decisions`), turns any thrown fetch
  into `network-error` in `send`, and rests `JEV_COOLDOWN_MS` (5 minutes) after a search where nothing scored. No
  Orbit code sets `NODE_USE_ENV_PROXY` or a proxy dispatcher (grep of ops, chain, plugin, bin). ops/plan-limits.mjs
  also calls fetch: likely the same failure in a sandboxed session, not verified.

Root-cause hypothesis to confirm with the regression test: the transport is Node's default fetch with no proxy
dispatcher, so in a proxy-only sandbox it resolves the host directly and fails. Candidate fixes (the agent chooses
with evidence): a proxy-aware dispatcher built from the proxy variables where Orbit makes requests, or
`NODE_USE_ENV_PROXY=1` set where Orbit launches Node in sandboxed sessions (ops/brainstorm.mjs, Einstein, Aristotle).
The fix should not depend on how the session was launched if a code-level fix is as small.

The second half is the operator's broader question: is the OS sandbox the right tool for seedlings at all? The
operator keeps hitting refused tools and loses core features (the design map) exactly when shaping future work. The
seedling's walls are built in ops/brainstorm.mjs (`claudeSettings`: sandbox enabled, `failIfUnavailable`,
`allowUnsandboxedCommands: false`, write paths limited to the ideas folder and the backlog worktree, credential files
and variables denied; Codex gets a read-only permission profile). The earlier decision record is EN-MV3G8Q5KY5XI
("Seedling access: open web, read everything, write Markdown only"), including its Unit 9 finding that Codex cannot
grant writes by `*.md` glob. Related: BF-MV8RZEJAD9HU (a Markdown-only deny broke the backlog CLI's temp folder),
BF-MV3B56KUB30J (backlog worktree lock), NF-MV8UWCMR8ZO6 (host-side landing).

Decisions from the brainstorm (verbatim):

- Operator decision (2026-11-01): mint a bugfix task for the design-map reranker failure on the same backlog branch;
  it must also explore whether the sandbox is appropriate for brainstorm sessions at all: "I am always running into
  permission issues for tools, and end up missing out on core features (like the design map) when it matters most -
  when shaping future work."
- Operator decision (2026-11-01): the purpose of the seedling sandbox, in the operator's words: "the only reason why I
  ever said the word sandbox was because I wanted to (1) streamline the exploration of ideas + if they turn into
  actionable tasks, the addition of new tasks to the backlog without heaps of added delay, tests, etc - just a docs
  change really and (2) prevent the brainstorm agent from accidentally going off and starting the work itself."
  Agent note: this bears on the 2026-10-11 operator decision recorded in EN-MV3G8Q5KY5XI ("give seedlings the
  broadest web access ... The only concern is the code surface: no changes to the codebase, a database or anything
  like that. Writes are Markdown files only"), which the two goals restate; the credential-file deny was an agent
  decision within it, made because open network plus readable secrets is the one high-value leak.

## Cause and fix (2026-11-05)

Reproduction, before any fix, at c31d8882: `node --test tests/design-map-jev-proxy.test.mjs` failed its `R1` cases
with `actual: { reason: 'network-error', codes: null }` where a scored order was expected, and the fake proxy had
seen no connection. The test runs the reranker with its own transport in a child whose host names never resolve
(tests/helpers/no-direct-dns.mjs: `getaddrinfo ENOTFOUND`, the error the seedling's shell saw) and whose only way
to the fake Decisions endpoint is the fake proxy named in `HTTPS_PROXY` (tests/helpers/fake-proxy.mjs).

Localised to ops/design_map_jev.mjs: `createJevReranker`'s default `transport=globalThis.fetch` (line 83 then), called
in `send`, whose catch turns any thrown fetch into `network-error`. ops/plan-limits.mjs had the same default
(`fetch: request = globalThis.fetch`); with it restored, `R2` in tests/plan-limits.test.mjs fails with
`error: 'request failed'` and no reading, so the "likely, not verified" sibling is now verified.

Root cause, confirmed (the hypothesis above held): the transport was Node's fetch with no proxy dispatcher. Node
reads the proxy variables only when the process starts with `NODE_USE_ENV_PROXY=1`, which no Orbit launcher sets, so
in a proxy-only sandbox the request resolved the endpoint's host itself and failed. What would have refuted it: the
fake proxy seeing a CONNECT while the search still failed. It saw none.

Fix: lib/proxy-fetch.mjs, the default transport of both callers. With an `http:` proxy named for the URL
(`https_proxy`, `HTTPS_PROXY`, `all_proxy`, `ALL_PROXY`; `no_proxy`/`NO_PROXY` honoured) it opens a CONNECT tunnel
and runs TLS to the endpoint inside it; otherwise it is Node's fetch, unchanged. It addresses the cause where the
request is made, so it holds however the session was launched.

Agent decision (2026-11-05, yolo): a code-level transport (a CONNECT tunnel on `node:http`/`node:https`, about eighty lines) rather than a launch-time switch. Why: CI and `engines` allow Node 22, where neither `http.setGlobalProxyFromEnv()` (Node 25.4+) nor a runtime `NODE_USE_ENV_PROXY` exists; the task asks that the fix not depend on how the session was launched; and it is testable through a fake proxy on every supported Node (run here on 22.23.4 and 26.10.0, with OpenSSL and LibreSSL). Alternatives: `NODE_USE_ENV_PROXY=1` where Orbit launches Node in sandboxed sessions (rejected: every launcher and every future one must remember it, a seedling runs `orbit` from the agent's own shell which no launcher wraps, and it changes all of Node's requests in those processes, not only Orbit's two); `http.setGlobalProxyFromEnv()` at the entry points (rejected: absent on Node 22 and 24, and it mutates process-wide state); the `undici` package's `EnvHttpProxyAgent` (rejected: a new runtime dependency whose dispatcher must match the Node-bundled undici's version).

Agent decision (2026-11-05, yolo): a proxy scheme the transport cannot speak (`socks5h://`, a TLS proxy) or an unparseable value leaves the request on Node's fetch instead of failing. Why: that is exactly the behaviour before this change, so no machine with such a variable set regresses. Alternatives: refuse the request (rejected: a machine with direct egress and `ALL_PROXY=socks5://...` would lose reranking it has today); implement SOCKS (rejected: no evidence any Orbit session needs it).

Agent decision (2026-11-05, yolo): a fetch that a test or caller has put in Node's place after the module loaded stays the transport, whatever the proxy variables say. Why: tests stub `globalThis.fetch` to stay offline, and a suite run inside a sandbox inherits `HTTPS_PROXY`; without this a stubbed test could reach a real endpoint. Alternatives: strip proxy variables in each such test (rejected: every future test must remember to); no safeguard (rejected: a real request with a real key from a unit test).

Live check (2026-11-05, not part of the suite): with host names unresolvable in the process and a local CONNECT
forwarder as the only egress, `createJevReranker().rank(...)` scored three passages against the real Decisions
endpoint (three CONNECTs to `openrouter.ai:443`); without the proxy variable, and with `NO_PROXY=openrouter.ai`, it
returned `network-error`.

Siblings (grep for `fetch(`, `globalThis.fetch`, `node:http`, `node:https` and `WebSocket` over ops, chain, plugin,
bin, lib and workers): ops/design_map_jev.mjs and ops/plan-limits.mjs are the only callers of Node's fetch there;
both are fixed and tested through the fake proxy. No other file in those folders opens an HTTP connection itself
(the rest go through `git`, `gh` and `curl`, which read the proxy variables). Outside those folders, the research
clients still default to `globalThis.fetch`: experiments/jev/cli.mjs (two sites),
experiments/jev/design-map-brief-gate.mjs, experiments/jev/design-map-rerank.mjs,
experiments/jev/design-map-rerank-fresh.mjs, experiments/jev/design-map-rerank-larger.mjs and
docs/research/design-map-depth/audit.mjs. They are outside this fix (frozen study clients run by hand in ordinary
sessions) and are minted as found work, listed below.

## Sandbox review and found work (2026-11-05)

docs/research/seedling-sandbox.md holds the review: the purpose, the friction inventory mined from every recorded
seedling (19 Claude transcripts with 22 subagent transcripts, 25 Codex rollouts, 2026-10-06 to 2026-11-05), the
three options compared for Claude and Codex, and the ranking. It recommends the hybrid: keep the OS sandbox on the
shell, where nothing else can hold goal 2 or the credential protection, and move Orbit's own features to host-side
read-only servers. Two findings beyond the brief: the clipboard refusal was not observed in any transcript (only
the platform's notice mentions it), and the Codex walls were not in force in 24 of 25 rollouts
(`sandbox_policy: danger-full-access`), counted by the scan and again by hand from the rollouts.

Found work, minted in this pull request:

- BF-MW2WV1RCCLZQ: Codex seedlings run with no sandbox: 24 of 25 rollouts record danger-full-access instead of the
  brainstorm permission profile
- BF-MW2WV7DAYZPC: A sandboxed Codex seedling cannot create a shell temp file: here-documents and git's launcher
  cache are refused
- EN-MW2WV7LZXPG6: Give seedlings the design map as a host-side MCP server, for Claude and Codex, so search,
  reranking and the query log run outside the shell sandbox
- BF-MW2WV7YH4M1J: Orbit's own read commands lose their log or fail inside a seedling: the design-map query log and
  the backlog-state cache need a writable place
- EN-MW2WV8AY6IYA: Read-only GitHub lookups for seedlings through a host-side door, since the sandboxed shell cannot
  read gh's configuration
- EN-MW2WV8NHSRBN: A seedling with no backlog worktree gets Edit and Write behind the edit guard, for Markdown in
  the ideas folder
- BF-MW2WV8X0HS9R: The research clients default to Node's fetch and fail where the only egress is a proxy (the
  sibling search above)

Agent decision (2026-11-05, yolo): recommend the hybrid and mint its tasks; mint nothing for replacing the sandbox with guards. Why: the hybrid fixes every observed refusal but nine diagnostic calls without removing a wall, while guards alone cannot hold the credential protection on a shell with an open network and have no Codex form, so choosing them is a decision to remove walls that only the operator can make. Alternatives: mint a guard-only build task as well (rejected: it would put a wall removal on the backlog as ready work before the operator has decided it); mint only the in-place fixes (rejected: it cannot restore gh reads and leaves each new feature to meet the wall again).

Agent decision (2026-11-05, yolo): record the clipboard refusal as not observed rather than as a counted row. Why: no seedling transcript holds a clipboard call, the criterion asks for counts mined from the record, and a count invented to match the brief would mislead the review. Alternatives: count the originating session's report as one occurrence (rejected: the transcript of that session shows a guess about the handoff command, not a refused call); leave the row out (rejected: the criterion names it and the platform does refuse those tools).

Agent decision (2026-11-05, yolo): queue this pull request's merge under the yolo landing rule. Why: it changes no wall (a transport, tests, a research note and task files), and the tasks that do touch a wall each say the operator reviews their pull request personally. Alternatives: leave the pull request open for the operator (rejected: the yolo rules grant the merge and nothing here weakens the seedling's protection); merge without the queued check (rejected: main requires ci-ok).
