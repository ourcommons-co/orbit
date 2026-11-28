---
id: BF-MW2WV8X0HS9R
title: The research clients default to Node's fetch and fail where the only egress is a proxy
type: BF
status: DONE
owner: agent
stream: implement
kind: bugfix
points: 1
depends_on: []
blocked_reason: null
created: 2026-11-05
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    done: true
    covers: regression-test
    text: "The research clients' default transport is lib/proxy-fetch.mjs's proxyFetch: experiments/jev/cli.mjs (both sites), experiments/jev/design-map-brief-gate.mjs, design-map-rerank.mjs, design-map-rerank-fresh.mjs, design-map-rerank-larger.mjs and docs/research/design-map-depth/audit.mjs. A test runs one client's live path in a child whose host names never resolve, through tests/helpers/fake-proxy.mjs, and asserts the request went through the proxy and was answered (it fails on the code before the fix); a source check asserts none of those files still defaults to globalThis.fetch; the studies' recorded digests and replay keys are unchanged."
    check:
      command: "node --test tests/jev-client.test.mjs"
      expected_exit: 0
  - id: AC2
    covers: suite-green
    text: "The whole suite passes."
    check:
      command: "npm test"
      expected_exit: 0
actuals: { model: claude-opus-5-5, harness: claude, cost_usd: 2.83691, session: 6c6e2e76-2a63-4a92-8270-925f7f03f38a, usage: { input: 56, cache_creation: 167758, cache_read: 3589209, output: 38839 }, context_pct: 18.3 }
---

BF-MVXIJKLGUCDF made Orbit's two production callers of Node's fetch (ops/design_map_jev.mjs, ops/plan-limits.mjs)
honour the proxy variables through lib/proxy-fetch.mjs. Its sibling search found the same default,
`transport = globalThis.fetch`, in the research clients, which were outside that fix:

- experiments/jev/cli.mjs (two sites)
- experiments/jev/design-map-brief-gate.mjs
- experiments/jev/design-map-rerank.mjs, design-map-rerank-fresh.mjs and design-map-rerank-larger.mjs
- docs/research/design-map-depth/audit.mjs (`fetcher=globalThis.fetch`)

Run in a session whose only egress is a proxy (a sandboxed session), each resolves its endpoint directly and fails,
as the reranker did. Nobody has reported it: these are run by hand in ordinary sessions. Root-cause hypothesis: the
same as the parent's, Node's fetch ignoring the proxy variables. The clients belong to pre-registered studies, so the
change is the transport's default only: no question, model, snapshot, attempt policy or recorded output changes.

Found by BF-MVXIJKLGUCDF's sibling search (its task body lists these files).

## Cause and fix (2026-11-05)

Reproduction, before any fix, at 63f18862: `node --test --test-name-pattern='^R1' tests/jev-client.test.mjs` failed.
The CLI's live path (`retrieve --mode live`, no injected transport), in a child whose host names never resolve and
whose only way to the fake endpoint is the fake proxy in `HTTPS_PROXY`, read `jev.status: 'unavailable'` with
`network-error,consecutive-failures` where a scored ranking was expected, and the proxy saw no CONNECT.

Localised: `transport: io.transport ?? globalThis.fetch` at experiments/jev/cli.mjs:174 and :200, handed to the
client, whose `send` (experiments/jev/typesafe.mjs) turns the thrown fetch into `network-error`. The other five
files hold the same default.

Root-cause hypothesis, stated before the fix: the default transport is Node's fetch, which reads the proxy variables
only when the process starts with `NODE_USE_ENV_PROXY=1`, so it resolves the endpoint itself and fails. What would
refute it: the fake proxy seeing a CONNECT while the run still failed. Confirmed: it saw none, and with the default
changed to `proxyFetch` and nothing else, the same run tunnelled two requests and scored both.

Fix: `proxyFetch` is the default at the seven sites. With no proxy named for the URL it calls Node's fetch unchanged,
so an ordinary session's run behaves as before. No question, model, snapshot, attempt policy or record changed: the
`R1` digest case recomputes every recorded replay key of the four design-map studies and compares their question
digests with the values pinned before the change.

Sibling search (`globalThis.fetch` and `fetch(` over `*.mjs`, tests aside): only `lib/proxy-fetch.mjs` itself remains.

Agent decision (2026-11-05, yolo): prove the digests and replay keys with a test over the committed records rather than leave the clause to the study tests alone. Why: the criterion's check is this one file, and the records are what a transport change must not reach. Alternatives: rely on tests/jev-design-map-*.test.mjs (rejected: outside the criterion's check, and the first failure there would not name this change); pin a hash of each record file (rejected: it would also refuse a legitimate new recording, which is not what the clause guards).

Agent decision (2026-11-05, yolo): add no proxy stripping to the jev test helpers, although a `--import` fetch stub loads before lib/proxy-fetch.mjs and so is not covered by its stays-the-transport rule. Why: tests/helpers/hermetic-env.mjs is an allow-list without the proxy variables, so those children never see one. Alternatives: strip the variables in tests/helpers/jev-project.mjs (rejected: dead code against a case that cannot occur); change how proxyFetch detects a stub (rejected: lib/proxy-fetch.mjs is outside this change, which is the default only).
